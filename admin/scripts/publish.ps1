# 한방 배포: npm ci → 빌드 → SSH로 서버에 dist 동기화
# 사용: 프로젝트 루트에서
#   .\scripts\publish.ps1
#
# 필요: OpenSSH(ssh, scp), 서버에 SSH 키 또는 암호 접속

# ========= 배포 대상 (환경변수가 있으면 그 값이 우선) =========
$SshTarget = "root@175.126.82.222"
$RemotePath = "/var/www/ilkkun-admin"
$UseNpmCi = $true
# ==============================================================

$ErrorActionPreference = "Stop"

if (-not [string]::IsNullOrWhiteSpace($env:DEPLOY_SSH_TARGET)) {
  $SshTarget = $env:DEPLOY_SSH_TARGET.Trim()
}
if (-not [string]::IsNullOrWhiteSpace($env:DEPLOY_REMOTE_PATH)) {
  $RemotePath = $env:DEPLOY_REMOTE_PATH.Trim()
}

if ($SshTarget -match "YOUR_SERVER_HOST|PLACEHOLDER") {
  Write-Host "ERROR: Set server in scripts/publish.ps1 (`$SshTarget), OR run:" -ForegroundColor Red
  Write-Host '  $env:DEPLOY_SSH_TARGET = "root@175.126.82.222"; npm run ship' -ForegroundColor Yellow
  exit 1
}
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

if ($UseNpmCi) {
  Write-Host ">>> npm ci" -ForegroundColor Cyan
  npm ci
} else {
  Write-Host ">>> npm install" -ForegroundColor Cyan
  npm install
}
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ">>> npm run build" -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$env:DEPLOY_SSH_TARGET = $SshTarget
$env:DEPLOY_REMOTE_PATH = $RemotePath
& (Join-Path $PSScriptRoot "deploy.ps1") -SkipBuild
