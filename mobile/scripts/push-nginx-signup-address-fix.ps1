# signup-address API nginx 프록시 반영 (Spring 404 → Node)
#   .\scripts\push-nginx-signup-address-fix.ps1
#   .\scripts\push-nginx-signup-address-fix.ps1 -Target root@175.126.82.222

param(
  [string]$Target = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
. (Join-Path $root 'scripts\resolve-deploy-target.ps1')
if (-not $Target) { $Target = Get-IlkkunDeployTarget }

$nginxConf = Join-Path $root 'deploy\nginx-ilkkun-site.conf'
$fixSh = Join-Path $root 'deploy\fix-nginx-signup-address-api-404.sh'
$applySh = Join-Path $root 'deploy\apply-nginx-ilkkun-active-site.sh'

Write-Host ">>> scp nginx conf + fix scripts -> $Target" -ForegroundColor Cyan
scp $nginxConf "${Target}:/var/www/ilkkun-mobile/deploy/nginx-ilkkun-site.conf"
scp $fixSh "${Target}:/var/www/ilkkun-mobile/deploy/fix-nginx-signup-address-api-404.sh"
scp $applySh "${Target}:/var/www/ilkkun-mobile/deploy/apply-nginx-ilkkun-active-site.sh"

$remote = @'
set -eu
chmod +x /var/www/ilkkun-mobile/deploy/fix-nginx-signup-address-api-404.sh
chmod +x /var/www/ilkkun-mobile/deploy/apply-nginx-ilkkun-active-site.sh
if [ -f /var/www/ilkkun-mobile/deploy/apply-nginx-ilkkun-active-site.sh ]; then
  sudo bash /var/www/ilkkun-mobile/deploy/apply-nginx-ilkkun-active-site.sh
else
  sudo sh /var/www/ilkkun-mobile/deploy/fix-nginx-signup-address-api-404.sh
fi
curl -sS -o /dev/null -w "HTTPS leemaster7735 signup-address -> %{http_code}\n" \
  https://ilkkun.store/api/users/leemaster7735/signup-address || true
'@

Write-Host ">>> ssh: apply nginx + probe" -ForegroundColor Cyan
ssh $Target $remote

Write-Host ">>> Done" -ForegroundColor Green
