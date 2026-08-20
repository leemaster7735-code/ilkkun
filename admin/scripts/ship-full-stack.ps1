# PC 관리자(Vite dist) + 모바일 Web(zip) + Node API(mobile/server 루트 *.mjs) 빌드·업로드·재시작 한 번에
#
# 사용 (PowerShell):
#   cd C:\ilkkun\admin
#   $env:DEPLOY_SSH_TARGET = "root@YOUR_HOST"
#   npm run ship:full:reload
#
# 매개변수:
#   -SshTarget root@host
#   -ReloadNginx        모바일 웹 배포 후 nginx reload (정적 파일 즉시 반영 권장)
#   -MobileRoot path     모바일 레포 (기본: 관리자 상위\mobile)
#
# 환경 변수 (선택):
#   DEPLOY_SSH_TARGET / ILKKUN_DEPLOY_TARGET
#   DEPLOY_REMOTE_PATH, ILKKUN_NODE_REMOTE_INDEX, ILKKUN_NODE_SERVICE
#   ILKKUN_MOBILE_ROOT
#   ILKKUN_REMOTE_NPM_INSTALL=1  (또는 -NpmInstall)  원격 npm ci — package.json 의존성(예: redis) 반영
#
# 참고: Node 쪽은 mobile/server 디렉터리 바로 아래 *.mjs 만 업로드합니다(운영 API 진입점·동료 모듈).
#       DB 마이그레이션용 server/scripts/*.mjs 는 별도 실행입니다.

param(
  [string] $SshTarget = "",
  [switch] $ReloadNginx,
  [switch] $NpmInstall,
  [string] $MobileRoot = ""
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

$adminRoot = Split-Path -Parent $PSScriptRoot
$ilkkunRoot = Split-Path -Parent $adminRoot
$mobileRepo = if ($MobileRoot.Trim()) { $MobileRoot.Trim() } else {
  $envM = [string]$env:ILKKUN_MOBILE_ROOT
  if ($envM.Trim()) { $envM.Trim() } else { Join-Path $ilkkunRoot "mobile" }
}

if (-not (Test-Path (Join-Path $mobileRepo "package.json"))) {
  Write-Host "모바일 프로젝트 없음: $mobileRepo" -ForegroundColor Red
  exit 3
}

$env:DEPLOY_SSH_TARGET = $target
if ([string]::IsNullOrWhiteSpace([string]$env:ILKKUN_DEPLOY_TARGET)) {
  $env:ILKKUN_DEPLOY_TARGET = $target
}

Write-Host "`n========== [1/2] 관리자 SPA + Node API (server/*.mjs + systemctl restart) ==========`n" -ForegroundColor Cyan
Set-Location $adminRoot
$depArgs = @{ SshTarget = $target }
if ($NpmInstall) { $depArgs['NpmInstall'] = $true }
& (Join-Path $adminRoot "scripts\deploy-admin-spa-and-node-api.ps1") @depArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n========== [2/2] 모바일 Web (빌드 + zip + 업로드$(if ($ReloadNginx) { ' + nginx reload' } else { '' })) ==========`n" -ForegroundColor Cyan
Set-Location $mobileRepo
$bdw = Join-Path $mobileRepo "scripts\build-deploy-web.ps1"
if (-not (Test-Path $bdw)) {
  Write-Host "없음: $bdw" -ForegroundColor Red
  exit 4
}
$bdwArgs = @{ Target = $target }
if ($ReloadNginx) { $bdwArgs['ReloadNginx'] = $true }
& $bdw @bdwArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n>>> 전체 반영 완료: 관리자 dist + Node API 재시작 + 모바일 Web" -ForegroundColor Green
Write-Host "    브라우저 강력 새로고침(Ctrl+Shift+R), 앱은 WebView 캐시에 따라 재실행이 필요할 수 있습니다.`n" -ForegroundColor DarkGray
