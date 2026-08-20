# 한 번에: npm run build → 웹(zip) 듀얼 배포 → 서버 번들 + ilkkun-node 재시작 → Release APK
# 모바일 웹·앱(APK) UI 불일치 방지 — 기본은 웹과 APK를 항상 같이 빌드·배포합니다.
#
# SSH 기본: root@175.126.82.222 (-Target 또는 ILKKUN_DEPLOY_TARGET이 있으면 그쪽 우선)
#
# 예:
#   npm run ship:production
#   다른 서버: npm run ship:production -- -Target root@OTHER
#
#   웹+APK (Node 생략): npm run deploy:web
#   Node만:              npm run deploy:node
#   APK 생략(비상):      npm run ship:production -- -SkipApk
#
param(
  [Parameter(Mandatory = $false)]
  [string]$Target = "",
  [string]$RemotePath = "/var/www/ilkkun-mobile",
  [string]$AppRoot = "/var/www/ilkkun-mobile",
  [switch]$ReloadNginx,
  [switch]$SinglePathOnly,
  [switch]$SkipWeb,
  [switch]$SkipNode,
  [switch]$SkipBuild,
  [switch]$RunNpmCi,
  [switch]$Sudo,
  [switch]$SkipAppReleaseSync,
  [switch]$SkipApk,
  [switch]$SetMinVersion
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "ps-console-utf8.ps1")
Initialize-IlkkunConsoleUtf8

$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

. (Join-Path $PSScriptRoot "resolve-deploy-target.ps1")
$Target = Get-IlkkunDeployTarget -ExplicitTarget $Target

if ($SkipWeb -and $SkipNode) {
  Write-Host "Nothing to do (-SkipWeb and -SkipNode)." -ForegroundColor Yellow
  exit 2
}

function Assert-LastExitCode {
  param([string]$Step)
  if ($null -ne $LASTEXITCODE -and $LASTEXITCODE -ne 0) {
    Write-Host "FAILED: $Step (exit $LASTEXITCODE)" -ForegroundColor Red
    exit $LASTEXITCODE
  }
}

function Assert-ScriptOk {
  param([string]$Step)
  if ($null -ne $LASTEXITCODE -and $LASTEXITCODE -ne 0) {
    Write-Host "FAILED: $Step (exit $LASTEXITCODE)" -ForegroundColor Red
    exit $LASTEXITCODE
  }
  if (-not $?) {
    Write-Host "FAILED: $Step" -ForegroundColor Red
    exit 1
  }
}

if (-not $SkipBuild) {
  Write-Host "`n>>> [build] npm run build`n" -ForegroundColor Cyan
  # APK 는 ILKKUN_APK_SKIP_VITE_BUILD=1 로 이 dist 재사용 — FCM 은 google-services.json 있을 때만 ON
  $prevFcm = $env:VITE_FCM_ENABLED
  $gsPath = Join-Path $root "android\app\google-services.json"
  $gsSecrets = Join-Path $root "secrets\google-services.json"
  if (-not (Test-Path $gsPath) -and (Test-Path $gsSecrets)) {
    New-Item -ItemType Directory -Force -Path (Split-Path $gsPath) | Out-Null
    Copy-Item -Force $gsSecrets $gsPath
    Write-Host "    secrets/google-services.json → android/app/ 복사" -ForegroundColor DarkGray
  }
  if ($env:VITE_FCM_ENABLED -and ($env:VITE_FCM_ENABLED.Trim() -eq "0" -or $env:VITE_FCM_ENABLED.Trim().ToLower() -eq "false")) {
    $env:VITE_FCM_ENABLED = "0"
  } elseif (Test-Path $gsPath) {
    $env:VITE_FCM_ENABLED = "1"
  } else {
    $env:VITE_FCM_ENABLED = "0"
    Write-Host "    google-services.json 없음 → VITE_FCM_ENABLED=0 (fcmTokens=0). secrets/README-FCM.md 참고" -ForegroundColor Yellow
  }
  Write-Host "    VITE_FCM_ENABLED=$($env:VITE_FCM_ENABLED)`n" -ForegroundColor DarkGray
  try {
    npm run build
    Assert-LastExitCode "build"
  } finally {
    if ($null -eq $prevFcm) {
      Remove-Item Env:VITE_FCM_ENABLED -ErrorAction SilentlyContinue
    } else {
      $env:VITE_FCM_ENABLED = $prevFcm
    }
  }
}

if (-not $SkipWeb) {
  Write-Host "`n>>> [web zip] package-dist-web-zip -SkipBuild`n" -ForegroundColor Cyan
  & (Join-Path $root "scripts\package-dist-web-zip.ps1") -SkipBuild
  Assert-ScriptOk "package-dist-web-zip"

  Write-Host "`n>>> [web deploy] push-web-zip-to-server`n" -ForegroundColor Cyan
  $pushWeb = Join-Path $root "scripts\push-web-zip-to-server.ps1"
  $webArgs = @{
    Target     = $Target
    RemotePath = $RemotePath
    SkipPack   = $true
  }
  if ($ReloadNginx) { $webArgs['ReloadNginx'] = $true }
  if ($Sudo) { $webArgs['Sudo'] = $true }
  if ($SinglePathOnly) { $webArgs['SinglePathOnly'] = $true }
  & $pushWeb @webArgs
  Assert-ScriptOk "push-web-zip-to-server"
}

if (-not $SkipNode) {
  Write-Host "`n>>> [node pack] package-for-server (dist already built)`n" -ForegroundColor Cyan
  & (Join-Path $root "scripts\package-for-server.ps1")
  Assert-ScriptOk "package-for-server"

  Write-Host "`n>>> [node deploy] push-server-bundle-and-restart`n" -ForegroundColor Cyan
  $pushNode = Join-Path $root "scripts\push-server-bundle-and-restart.ps1"
  $nodeArgs = @{
    Target   = $Target
    AppRoot  = $AppRoot
    SkipPack = $true
  }
  if ($RunNpmCi) { $nodeArgs['RunNpmCi'] = $true }
  if ($Sudo) { $nodeArgs['Sudo'] = $true }
  & $pushNode @nodeArgs
  Assert-ScriptOk "push-server-bundle-and-restart"
}

if (-not $SkipApk) {
  Write-Host "`n>>> [apk] Release APK (웹과 동일 dist → cap sync → assembleRelease)`n" -ForegroundColor Cyan
  Write-Host "    산출물: android\app\build\outputs\apk\release\app-release.apk`n" -ForegroundColor DarkGray
  # 방금 웹에 올린 동일 dist 로 APK 맞춤 (vite 재빌드 생략)
  $prevSkipVite = $env:ILKKUN_APK_SKIP_VITE_BUILD
  if (-not $SkipBuild -and (Test-Path (Join-Path $root "dist\index.html"))) {
    $env:ILKKUN_APK_SKIP_VITE_BUILD = "1"
  }
  try {
    node (Join-Path $root "scripts\build-release-apk.mjs")
    Assert-LastExitCode "build-release-apk"
  } finally {
    if ($null -eq $prevSkipVite) {
      Remove-Item Env:ILKKUN_APK_SKIP_VITE_BUILD -ErrorAction SilentlyContinue
    } else {
      $env:ILKKUN_APK_SKIP_VITE_BUILD = $prevSkipVite
    }
  }
}

if (-not $SkipAppReleaseSync) {
  Write-Host "`n>>> [app-release] sync mobile.appRelease to server`n" -ForegroundColor Cyan
  $syncRelease = Join-Path $root "scripts\sync-mobile-app-release-to-server.ps1"
  $syncArgs = @{
    Target  = $Target
    AppRoot = $AppRoot
  }
  if ($SetMinVersion) { $syncArgs['SetMinVersion'] = $true }
  & $syncRelease @syncArgs
  Assert-ScriptOk "sync-mobile-app-release-to-server"
}

$apkNote = if ($SkipApk) { "apk=skipped" } else { "apk=built" }
Write-Host "`n>>> SHIP_PRODUCTION_DONE (web=$(-not $SkipWeb), node=$(-not $SkipNode), $apkNote)" -ForegroundColor Green
Write-Host "    Browser: hard refresh. APK: android\app\build\outputs\apk\release\app-release.apk" -ForegroundColor DarkGray
Write-Host "    Verify: npm run verify:api (BASE_URL 설정 시)" -ForegroundColor DarkGray
Write-Host ""
