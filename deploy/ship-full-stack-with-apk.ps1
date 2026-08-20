# 전체 스택 빌드·배포·APK 한 번에
#   1) 계약 검증 (verify:all)
#   2) 관리자 SPA 빌드·배포
#   3) 모바일 Web 빌드·배포
#   4) Node API 재시작
#   5) Release APK 생성
#
# 사용 (PowerShell):
#   cd C:\ilkkun
#   $env:DEPLOY_SSH_TARGET = "root@YOUR_HOST"
#   .\deploy\ship-full-stack-with-apk.ps1
#
# 매개변수:
#   -SshTarget root@host
#   -SkipVerify         계약 검증 건너뛰기
#   -SkipApk            APK 생성 건너뛰기
#   -ReloadNginx        nginx reload
#   -NpmInstall         원격 npm ci
#
# 환경 변수:
#   DEPLOY_SSH_TARGET / ILKKUN_DEPLOY_TARGET
#   DEPLOY_REMOTE_PATH, ILKKUN_NODE_REMOTE_INDEX, ILKKUN_NODE_SERVICE
#   ILKKUN_MOBILE_ROOT

param(
  [string] $SshTarget = "",
  [switch] $SkipVerify,
  [switch] $SkipApk,
  [switch] $ReloadNginx,
  [switch] $NpmInstall
)

$ErrorActionPreference = "Stop"

function Resolve-SshTarget {
  $t = [string]$SshTarget
  if ($t.Trim()) { return $t.Trim() }
  $e = [string]$env:DEPLOY_SSH_TARGET
  if ($e.Trim()) { return $e.Trim() }
  $m = [string]$env:ILKKUN_DEPLOY_TARGET
  if ($m.Trim()) { return $m.Trim() }
  return ""
}

$target = Resolve-SshTarget
if (-not $target) {
  Write-Host "SSH 대상이 없습니다. DEPLOY_SSH_TARGET 또는 -SshTarget 을 설정하세요." -ForegroundColor Red
  exit 1
}

$root = Split-Path -Parent $PSScriptRoot
$adminRoot = Join-Path $root "admin"
$mobileRoot = Join-Path $root "mobile"

# SSH 대상 환경 변수 설정
$env:DEPLOY_SSH_TARGET = $target
if ([string]::IsNullOrWhiteSpace([string]$env:ILKKUN_DEPLOY_TARGET)) {
  $env:ILKKUN_DEPLOY_TARGET = $target
}

# One SSH session for the whole ship — avoids mid-deploy password/Enter stalls
$muxHelper = Join-Path $root "deploy\ilkkun-ssh-mux.ps1"
$muxStarted = $false
if (([string]$env:ILKKUN_SSH_NO_MUX).Trim() -ne "1" -and (Test-Path -LiteralPath $muxHelper)) {
  . $muxHelper
  $muxStarted = [bool](Start-IlkkunSshMux -Target $target)
}

try {
  Write-Host "`n========== [1/5] 계약 검증 (verify:all) ==========`n" -ForegroundColor Cyan
  Set-Location $root
  if ($SkipVerify) {
    Write-Host "계약 검증 건너뜀 — verify:menu-isolation 만 실행 (-SkipVerify)" -ForegroundColor Yellow
    npm run verify:menu-isolation-extra
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  } else {
    npm run verify:all
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }

  Write-Host "`n========== [2/5] 관리자 SPA 빌드·배포 + Node API 재시작 ==========`n" -ForegroundColor Cyan
  Set-Location $adminRoot
  $depArgs = @{ SshTarget = $target }
  if ($NpmInstall) { $depArgs['NpmInstall'] = $true }
  & (Join-Path $adminRoot "scripts\deploy-admin-spa-and-node-api.ps1") @depArgs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  Write-Host "`n========== [3/5] 모바일 Web 빌드·배포 ==========`n" -ForegroundColor Cyan
  Set-Location $mobileRoot
  $bdw = Join-Path $mobileRoot "scripts\build-deploy-web.ps1"
  $bdwArgs = @{ Target = $target }
  if ($ReloadNginx) { $bdwArgs['ReloadNginx'] = $true }
  & $bdw @bdwArgs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  if ($SkipApk) {
    Write-Host "`n========== [4/5] APK 생성 건너뜀 (-SkipApk) ==========`n" -ForegroundColor Yellow
  } else {
    Write-Host "`n========== [4/5] Release APK 생성 ==========`n" -ForegroundColor Cyan
    Write-Host "    산출물: mobile\android\app\build\outputs\apk\release\app-release.apk`n" -ForegroundColor DarkGray
    Set-Location $mobileRoot
    node (Join-Path $mobileRoot "scripts\build-release-apk.mjs")
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }

  Write-Host "`n========== [5/5] 완료 ==========`n" -ForegroundColor Green
  Write-Host "    관리자 SPA + Node API + 모바일 Web$(if (-not $SkipApk) { ' + APK' }) 배포 완료" -ForegroundColor Green
  Write-Host "    브라우저 강력 새로고침(Ctrl+Shift+R), 앱은 WebView 캐시에 따라 재실행이 필요할 수 있습니다.`n" -ForegroundColor DarkGray
}
finally {
  if ($muxStarted -and (Get-Command Stop-IlkkunSshMux -ErrorAction SilentlyContinue)) {
    Stop-IlkkunSshMux
  }
}
