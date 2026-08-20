# 빌드 → dist SSH 업로드 한 번에 (npm ci 생략, 빠른 배포용)
#   npm run build:deploy
#
# 대상 변경:
#   $env:DEPLOY_SSH_TARGET = "user@host"
#   $env:DEPLOY_REMOTE_PATH = "/var/www/ilkkun-admin"
#   npm run build:deploy

$ErrorActionPreference = "Stop"

$SshTarget = "root@175.126.82.222"
$RemotePath = "/var/www/ilkkun-admin"

if (-not [string]::IsNullOrWhiteSpace($env:DEPLOY_SSH_TARGET)) {
  $SshTarget = $env:DEPLOY_SSH_TARGET.Trim()
}
if (-not [string]::IsNullOrWhiteSpace($env:DEPLOY_REMOTE_PATH)) {
  $RemotePath = $env:DEPLOY_REMOTE_PATH.Trim()
}

if ($SshTarget -match "YOUR_SERVER_HOST|PLACEHOLDER") {
  Write-Host "ERROR: scripts/build-deploy.ps1 상단 `$SshTarget 수정 또는 DEPLOY_SSH_TARGET 설정 후 실행하세요." -ForegroundColor Red
  exit 1
}

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host ">>> npm run build" -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$env:DEPLOY_SSH_TARGET = $SshTarget
$env:DEPLOY_REMOTE_PATH = $RemotePath
& (Join-Path $PSScriptRoot "deploy.ps1") -SkipBuild
