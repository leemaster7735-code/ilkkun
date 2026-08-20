#requires -Version 5.1
<#
  Ilkkun 모노레포 — 검증(선택) → 관리자 → 모바일(Web·Node·APK) → DB → 헬스체크

  사용 (PowerShell, 모노레포 루트 c:\ilkkun):
    $env:DEPLOY_SSH_TARGET = "root@175.126.82.222"
    $env:ILKKUN_DEPLOY_TARGET = $env:DEPLOY_SSH_TARGET
    npm run ship:all

  빠른 배포(검증 생략):
    npm run ship:all:fast

  APK 생략:
    npm run ship:all -- -SkipApk

  DB·헬스 생략:
    npm run ship:all -- -SkipDb -SkipHealth

  옵션:
    -SkipVerify     verify:all 생략
    -SkipApk        APK 빌드 생략
    -SkipAdmin      관리자 배포 생략
    -SkipMobile     모바일 배포 생략
    -SkipDb         PostgreSQL 마이그레이션 생략
    -SkipHealth     배포 후 API 헬스체크 생략
    -NpmInstall     원격 npm ci (관리자 Node API)
    -Sudo           모바일 Node unzip/systemctl sudo 사용
    -Target         SSH 대상
    -AppRoot        원격 앱 루트 (기본 /var/www/ilkkun-mobile)
    -AllMigrations  errand(012~014) 외 server/migrations 전체 적용

  산출물:
    APK: mobile\android\app\build\outputs\apk\release\app-release.apk
#>
param(
  [string] $Target = "",
  [switch] $SkipVerify,
  [switch] $SkipApk,
  [switch] $SkipAdmin,
  [switch] $SkipMobile,
  [switch] $SkipDb,
  [switch] $SkipHealth,
  [switch] $SkipPostGIS,
  [switch] $NpmInstall,
  [switch] $Sudo,
  [switch] $AllMigrations,
  [string] $AppRoot = "/var/www/ilkkun-mobile",
  [string] $HealthBase = "https://ilkkun.store"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
if ((Split-Path -Leaf $root) -eq "deploy") {
  $root = Split-Path -Parent $root
}
Set-Location $root

function Assert-Ok {
  param([string] $Step)
  if ($LASTEXITCODE -ne 0) {
    Write-Host "FAILED: $Step (exit $LASTEXITCODE)" -ForegroundColor Red
    exit $LASTEXITCODE
  }
}

if ($Target.Trim()) {
  $env:DEPLOY_SSH_TARGET = $Target.Trim()
  $env:ILKKUN_DEPLOY_TARGET = $Target.Trim()
}
if (-not [string]$env:DEPLOY_SSH_TARGET) {
  $env:DEPLOY_SSH_TARGET = "root@175.126.82.222"
}
if (-not [string]$env:ILKKUN_DEPLOY_TARGET) {
  $env:ILKKUN_DEPLOY_TARGET = $env:DEPLOY_SSH_TARGET
}

Write-Host "`n=== Ilkkun ship-all (DB + Admin + Mobile + APK) ===" -ForegroundColor Cyan
Write-Host "  SSH: $($env:DEPLOY_SSH_TARGET)" -ForegroundColor DarkGray
Write-Host "  AppRoot: $AppRoot`n" -ForegroundColor DarkGray

if (-not $SkipVerify) {
  Write-Host ">>> [0/4] npm run verify:all`n" -ForegroundColor Cyan
  npm run verify:all
  Assert-Ok "verify:all"
} else {
  Write-Host ">>> [0/4] npm run verify:menu-isolation (SkipVerify — 최소 격리 검증)`n" -ForegroundColor Cyan
  npm run verify:menu-isolation-extra
  Assert-Ok "verify:menu-isolation"
}

$adminDir = Join-Path $root "admin"
$mobileDir = Join-Path $root "mobile"

if (-not $SkipAdmin) {
  if (-not (Test-Path (Join-Path $adminDir "package.json"))) {
    Write-Host "admin 폴더 없음: $adminDir" -ForegroundColor Red
    exit 2
  }
  Write-Host ">>> [1/4] PC 관리자 SPA + Node API`n" -ForegroundColor Cyan
  Push-Location $adminDir
  $depArgs = @{ SshTarget = $env:DEPLOY_SSH_TARGET }
  if ($NpmInstall) { $depArgs["NpmInstall"] = $true }
  & (Join-Path $adminDir "scripts\deploy-admin-spa-and-node-api.ps1") @depArgs
  $adminExit = $LASTEXITCODE
  Pop-Location
  if ($adminExit -ne 0) { exit $adminExit }
}

if (-not $SkipMobile) {
  if (-not (Test-Path (Join-Path $mobileDir "package.json"))) {
    Write-Host "mobile 폴더 없음: $mobileDir" -ForegroundColor Red
    exit 3
  }
  Write-Host ">>> [2/4] 모바일 Web + Node + APK (웹·앱 동시, -SkipApk 로만 APK 생략)`n" -ForegroundColor Cyan
  Push-Location $mobileDir
  $shipArgs = @{
    Target  = $env:DEPLOY_SSH_TARGET
    AppRoot = $AppRoot
  }
  if ($Sudo) { $shipArgs["Sudo"] = $true }
  if ($SkipApk) { $shipArgs["SkipApk"] = $true }
  & (Join-Path $mobileDir "scripts\ship-production.ps1") @shipArgs
  Assert-Ok "ship-production (web+node+apk)"
  Pop-Location
}

if (-not $SkipDb) {
  if (-not $SkipPostGIS) {
    Write-Host ">>> [3a/4] PostGIS apt install (Ubuntu)`n" -ForegroundColor Cyan
    $postgisArgs = @{
      Target  = $env:DEPLOY_SSH_TARGET
      AppRoot = $AppRoot
    }
    & (Join-Path $mobileDir "deploy\install-postgis-from-pc.ps1") @postgisArgs
    if ($LASTEXITCODE -ne 0) {
      Write-Host "PostGIS install failed — fix manually then npm run deploy:db" -ForegroundColor Red
      exit $LASTEXITCODE
    }
  }

  Write-Host ">>> [3b/4] PostgreSQL migrations (012~014 errand$(if ($AllMigrations) { ' + all' }))`n" -ForegroundColor Cyan
  $migArgs = @{
    Target   = $env:DEPLOY_SSH_TARGET
    AppRoot  = $AppRoot
  }
  if ($AllMigrations) { $migArgs["AllMigrations"] = $true } else { $migArgs["ErrandOnly"] = $true }
  & (Join-Path $mobileDir "deploy\run-remote-sql-migrations.ps1") @migArgs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

if (-not $SkipHealth) {
  Write-Host ">>> [4/4] Remote API health check`n" -ForegroundColor Cyan
  $healthArgs = @{
    Target     = $env:DEPLOY_SSH_TARGET
    HealthBase = $HealthBase
  }
  & (Join-Path $mobileDir "deploy\verify-remote-health.ps1") @healthArgs
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Health check failed (non-fatal if nginx still warming). See output above." -ForegroundColor Yellow
  }
}

Write-Host "`n=== SHIP_ALL_DONE ===" -ForegroundColor Green
if (-not $SkipApk -and -not $SkipMobile) {
  Write-Host "  APK: mobile\android\app\build\outputs\apk\release\app-release.apk" -ForegroundColor DarkGray
}
Write-Host "  브라우저: Ctrl+Shift+R | DB: 012/013/014 errand dispatch`n" -ForegroundColor DarkGray
