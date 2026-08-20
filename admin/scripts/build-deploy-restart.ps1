# 빌드 → dist SSH 업로드 → 원격 적용(선택: nginx 리로드 등)
#   npm run deploy:restart
#
# 환경 변수 (선택):
#   DEPLOY_SSH_TARGET, DEPLOY_REMOTE_PATH — build-deploy.ps1 과 동일
#   DEPLOY_SSH_POST_CMD — 배포 직후 SSH로 실행할 명령 (미설정 시 nginx 리로드 시도)
#   DEPLOY_SSH_SKIP_POST=1 — 배포 후 원격 명령 생략

$ErrorActionPreference = "Stop"

if ($env:DEPLOY_SSH_SKIP_POST -ne "1" -and [string]::IsNullOrWhiteSpace($env:DEPLOY_SSH_POST_CMD)) {
  $env:DEPLOY_SSH_POST_CMD = "sudo nginx -s reload"
}

$ProjectRoot = Split-Path -Parent $PSScriptRoot
& (Join-Path $ProjectRoot "scripts\build-deploy.ps1")
