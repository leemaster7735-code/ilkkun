# Node API 번들(ilkkun-server-upload.zip) 업로드 → APP_ROOT 에 덮어쓰기 → ilkkun-node 재시작
# 로컬 생성: npm run pack:server  (또는 빌드 후 .\scripts\package-for-server.ps1)
#
# SSH 기본: root@175.126.82.222
#
# 예:
#   npm run deploy:node
#   npm run deploy:node -- -Target root@OTHER -RunNpmCi
#
param(
  [Parameter(Mandatory = $false)]
  [string]$Target = "",
  [string]$AppRoot = "/var/www/ilkkun-mobile",
  [switch]$SkipPack,
  [switch]$RunNpmCi,
  [string]$ServiceName = "ilkkun-node",
  [switch]$Sudo
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "ps-console-utf8.ps1")
Initialize-IlkkunConsoleUtf8

$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

. (Join-Path $PSScriptRoot "resolve-deploy-target.ps1")
$Target = Get-IlkkunDeployTarget -ExplicitTarget $Target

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

if (-not $SkipPack) {
  Write-Host "`n>>> pack:server (build + ilkkun-server-upload.zip)`n" -ForegroundColor Cyan
  npm run pack:server
  Assert-LastExitCode "pack:server"
}

$zip = Join-Path $root "ilkkun-server-upload.zip"
if (-not (Test-Path $zip)) {
  Write-Error "ilkkun-server-upload.zip not found (npm run pack:server or drop -SkipPack)"
}

$remoteZip = "/tmp/ilkkun-server-upload.zip"

Write-Host ">>> scp -> ${Target}:${remoteZip}" -ForegroundColor Cyan
scp $zip "${Target}:${remoteZip}"
Assert-LastExitCode "scp"

$npmBlock = if ($RunNpmCi) {
  if ($Sudo) {
    @'

echo ">>> npm ci --omit=dev (deps, sudo)"
cd "$ROOT" || exit 4
if command -v npm >/dev/null 2>&1; then
  sudo npm ci --omit=dev || exit 5
else
  echo "FAIL: npm not found on server"; exit 6
fi

'@
  }
  else {
    @'

echo ">>> npm ci --omit=dev (deps)"
cd "$ROOT" || exit 4
if command -v npm >/dev/null 2>&1; then
  npm ci --omit=dev || exit 5
else
  echo "FAIL: npm not found on server"; exit 6
fi

'@
  }
}
else {
  ""
}

$bashBody = @"
set -euo pipefail
ROOT="$AppRoot"
ZIP="$remoteZip"
"@ + "`n"

if ($Sudo) {
  $bashBody += @"
test -f "`$ZIP" || { echo "ILKKUN_FAIL missing_zip `$ZIP"; ls -la /tmp || true; exit 10; }
command -v unzip >/dev/null || { echo "ILKKUN_FAIL unzip_not_found"; exit 11; }
sudo mkdir -p "`$ROOT"
echo ">>> clean old server/lib"
sudo rm -rf "`$ROOT/server/lib"
echo ">>> unzip -> `$ROOT"
sudo unzip -oq "`$ZIP" -d "`$ROOT"
sudo rm -f "`$ZIP"
$npmBlock
echo ">>> systemctl restart $ServiceName"
sudo systemctl restart $ServiceName
if ! sudo systemctl is-active --quiet $ServiceName; then
  echo "ILKKUN_FAIL service_not_active"
  sudo systemctl status $ServiceName --no-pager -l || true
  exit 12
fi
echo "OK: $ServiceName is active"
echo ">>> verify purge auth rev in deployed server"
IDX="`$ROOT/server/index.mjs"
if [ -f "`$IDX" ]; then
  grep -q "v3-20260530-ultimate-cleanup" "`$IDX" "`$ROOT/server/lib/purgeByListingReceiptAuth.mjs" 2>/dev/null || {
    echo "ILKKUN_WARN purge auth rev not found in `$ROOT/server — stale bundle?"
  }
  grep -q "_menu_api_probe" "`$IDX" || { echo "ILKKUN_FAIL index.mjs missing five-menu routes (_menu_api_probe)"; exit 13; }
  grep -q "api/guin" "`$IDX" || { echo "ILKKUN_FAIL index.mjs missing GET /api/guin"; exit 14; }
fi
journalctl -u $ServiceName -n 3 --no-pager 2>/dev/null | grep -F "purge-by-listing-receipt auth" || true
"@
}
else {
  $bashBody += @"
test -f "`$ZIP" || { echo "ILKKUN_FAIL missing_zip `$ZIP"; ls -la /tmp || true; exit 10; }
command -v unzip >/dev/null || { echo "ILKKUN_FAIL unzip_not_found"; exit 11; }
mkdir -p "`$ROOT"
echo ">>> clean old server/lib"
rm -rf "`$ROOT/server/lib"
echo ">>> unzip -> `$ROOT"
unzip -oq "`$ZIP" -d "`$ROOT"
rm -f "`$ZIP"
$npmBlock
echo ">>> systemctl restart $ServiceName"
systemctl restart $ServiceName
if ! systemctl is-active --quiet $ServiceName; then
  echo "ILKKUN_FAIL service_not_active"
  systemctl status $ServiceName --no-pager -l || true
  exit 12
fi
echo "OK: $ServiceName is active"
echo ">>> verify purge auth rev in deployed server"
IDX="`$ROOT/server/index.mjs"
if [ -f "`$IDX" ]; then
  grep -q "v3-20260530-ultimate-cleanup" "`$IDX" "`$ROOT/server/lib/purgeByListingReceiptAuth.mjs" 2>/dev/null || {
    echo "ILKKUN_WARN purge auth rev not found in `$ROOT/server — stale bundle?"
  }
  grep -q "_menu_api_probe" "`$IDX" || { echo "ILKKUN_FAIL index.mjs missing five-menu routes (_menu_api_probe)"; exit 13; }
  grep -q "api/guin" "`$IDX" || { echo "ILKKUN_FAIL index.mjs missing GET /api/guin"; exit 14; }
fi
journalctl -u $ServiceName -n 3 --no-pager 2>/dev/null | grep -F "purge-by-listing-receipt auth" || true
"@
}

$utf8 = [System.Text.UTF8Encoding]::new($false)
$bashNorm = ($bashBody -replace "`r`n", "`n" -replace "`r", "`n").TrimEnd() + "`n"

# Avoid base64-on-SSH-command-line (Windows/OpenSSH: '+' / length / quoting → corrupt script, unzip exit 9).
$remoteShPath = "/tmp/ilkkun-node-deploy.sh"
$localSh = Join-Path $env:TEMP ("ilkkun-node-deploy-{0}.sh" -f [Guid]::NewGuid().ToString("n"))
try {
  [System.IO.File]::WriteAllText($localSh, $bashNorm, $utf8)
  Write-Host ">>> scp deploy script -> ${Target}:${remoteShPath}" -ForegroundColor Cyan
  scp $localSh "${Target}:${remoteShPath}"
  Assert-LastExitCode "scp deploy script"
}
finally {
  if (Test-Path $localSh) { Remove-Item $localSh -Force -ErrorAction SilentlyContinue }
}

Write-Host ">>> ssh: run $remoteShPath (unzip -> $AppRoot + restart $ServiceName)$(if ($RunNpmCi) { ' + npm ci' })" -ForegroundColor Cyan
ssh $Target ('chmod +x {0} && bash {0}; ec=$?; rm -f {0}; exit $?' -f $remoteShPath)
Assert-LastExitCode "ssh deploy node"

Write-Host "`n>>> DEPLOY_NODE_OK app=$AppRoot service=$ServiceName" -ForegroundColor Green
Write-Host "    Hint: journalctl -u $ServiceName -f --no-pager" -ForegroundColor DarkGray
Write-Host ""
