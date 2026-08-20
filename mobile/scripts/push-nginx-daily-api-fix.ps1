# Nginx: /api/daily → Node(8888) (Spring 404 복구)
# 사용: cd C:\ilkkun\mobile
#       .\scripts\push-nginx-daily-api-fix.ps1
#       .\scripts\push-nginx-daily-api-fix.ps1 -Target root@175.126.82.222
param(
  [string]$Target = "",
  [switch]$Sudo
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "resolve-deploy-target.ps1")
$Target = Get-IlkkunDeployTarget -ExplicitTarget $Target

$root = Split-Path $PSScriptRoot -Parent
$snippet = Join-Path $root "deploy\snippets\ilkkun-menu-segment-api.conf"
$fiveMenu = Join-Path $root "deploy\snippets\ilkkun-five-menu-api.conf"
$installSh = Join-Path $root "deploy\install-five-menu-nginx-snippet.sh"
$fixSh = Join-Path $root "deploy\fix-menu-segment-api-404.sh"

if (-not (Test-Path $snippet)) {
  throw "Missing: $snippet"
}

Write-Host ">>> scp nginx snippets + fix script -> server" -ForegroundColor Cyan
scp $snippet "${Target}:/var/www/ilkkun-mobile/deploy/snippets/ilkkun-menu-segment-api.conf"
if (Test-Path $fiveMenu) {
  scp $fiveMenu "${Target}:/var/www/ilkkun-mobile/deploy/snippets/ilkkun-five-menu-api.conf"
}
if (Test-Path $installSh) {
  scp $installSh "${Target}:/var/www/ilkkun-mobile/deploy/install-five-menu-nginx-snippet.sh"
}
if (Test-Path $fixSh) {
  scp $fixSh "${Target}:/var/www/ilkkun-mobile/deploy/fix-menu-segment-api-404.sh"
}

$remote = @'
set -eu
for f in /var/www/ilkkun-mobile/deploy/install-five-menu-nginx-snippet.sh /var/www/ilkkun-mobile/deploy/fix-menu-segment-api-404.sh; do
  [ -f "$f" ] && sed -i 's/\r$//' "$f" || true
done
if [ -f /var/www/ilkkun-mobile/deploy/install-five-menu-nginx-snippet.sh ]; then
  sudo sh /var/www/ilkkun-mobile/deploy/install-five-menu-nginx-snippet.sh
else
  sudo bash /var/www/ilkkun-mobile/deploy/fix-menu-segment-api-404.sh
fi
code=$(curl -sS -o /dev/null -w '%{http_code}' 'https://ilkkun.store/api/gujik?_probe=1' || echo 000)
echo "HTTPS GET /api/gujik -> $code (expect 200)"
code=$(curl -sS -o /dev/null -w '%{http_code}' 'https://ilkkun.store/api/daily?_probe=1' || echo 000)
echo "HTTPS GET /api/daily -> $code (expect 200)"
'@

if (-not $Sudo) {
  $remote = $remote -replace 'sudo ', ''
}

Write-Host ">>> ssh: apply nginx + probe /api/daily" -ForegroundColor Cyan
ssh $Target $remote

Write-Host ">>> Done. Re-run: node scripts/verify-production-integration.mjs" -ForegroundColor Green
