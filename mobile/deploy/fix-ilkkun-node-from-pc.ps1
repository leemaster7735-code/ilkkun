# PC에서: systemd 경로 수정 스크립트 업로드 + Node 번들 배포
#   cd C:\ilkkun\mobile
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\fix-ilkkun-node-from-pc.ps1
#
param(
  [string] $Target = "",
  [string] $AppRoot = "/var/www/ilkkun-mobile"
)

$ErrorActionPreference = "Stop"
$mobileRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
if ((Split-Path -Leaf $mobileRoot) -eq "deploy") {
  $mobileRoot = Split-Path -Parent $mobileRoot
}
Set-Location $mobileRoot

. (Join-Path $mobileRoot "scripts\resolve-deploy-target.ps1")
$Target = Get-IlkkunDeployTarget -ExplicitTarget $Target

Write-Host "`n>>> [1] fix script -> server" -ForegroundColor Cyan
scp (Join-Path $mobileRoot "deploy\fix-ilkkun-node-service-path.sh") "${Target}:/tmp/fix-ilkkun-node.sh"

Write-Host "`n>>> [2] deploy:node (full server bundle -> $AppRoot)" -ForegroundColor Cyan
npm run deploy:node -- -Target $Target -AppRoot $AppRoot

Write-Host "`n>>> [3] fix WorkingDirectory + restart" -ForegroundColor Cyan
ssh $Target "chmod +x /tmp/fix-ilkkun-node.sh && sudo ILKKUN_APP_ROOT=$AppRoot bash /tmp/fix-ilkkun-node.sh"

Write-Host "`n>>> DONE — https://ilkkun.store/api/health 확인`n" -ForegroundColor Green
