# Deploy admin SPA (Vite dist) + Node API server (.mjs files) and restart service.
#
# Usage (PowerShell, from admin repo root):
#   cd C:\ilkkun\admin
#   $env:DEPLOY_SSH_TARGET = "root@175.126.82.222"
#   npm run deploy:admin-node
#
# Optional env vars:
#   DEPLOY_REMOTE_PATH        admin static path        (default /var/www/ilkkun-admin)
#   ILKKUN_NODE_REMOTE_INDEX  remote index.mjs path    (default /var/www/ilkkun-api/server/index.mjs)
#   ILKKUN_NODE_SERVICE       systemd service name     (default ilkkun-node)
#   ILKKUN_MOBILE_ROOT        local mobile folder      (default <admin-parent>\mobile)
#   DEPLOY_SSH_SKIP_POST=1    skip nginx reload step in build-deploy-restart.ps1
#   ILKKUN_REMOTE_NPM_INSTALL=1   원격에서 npm ci 실행 (-NpmInstall 과 동일 효과)
#   ILKKUN_SSH_NO_MUX=1       disable SSH ControlMaster (each ssh/scp may prompt)
#
# -NpmInstall : server 업로드 후 mobile package.json·lock 을 원격 앱 루트에 복사하고
#               `npm ci --omit=dev`(lock 있음) 또는 `npm install --omit=dev` 실행.
#
# Non-interactive: opens one SSH mux session (password/key at most once), then
# uploads Node API as a single zip + one remote extract/restart (no mid-step Enter).

param(
  [string] $SshTarget = "",
  [switch] $NpmInstall
)

$ErrorActionPreference = "Stop"

function Resolve-SshTarget {
  $t = [string]$SshTarget
  if ($t.Trim()) { return $t.Trim() }
  $e = [string]$env:DEPLOY_SSH_TARGET
  if ($e.Trim()) { return $e.Trim() }
  return "root@175.126.82.222"
}

$target = Resolve-SshTarget
if ($target -match "175\.126\.82\.222" -and -not $env:DEPLOY_SSH_TARGET -and -not $SshTarget.Trim()) {
  Write-Host ("Default SSH target: {0} (override with DEPLOY_SSH_TARGET or -SshTarget)" -f $target) -ForegroundColor DarkGray
}

function Normalize-SshUnixPath([string]$path) {
  if ([string]::IsNullOrWhiteSpace($path)) { return $path }
  return ($path.Trim() -replace '\\', '/')
}

$adminRoot = Split-Path -Parent $PSScriptRoot
$ilkkunRoot = Split-Path -Parent $adminRoot
$muxHelper = Join-Path $ilkkunRoot "deploy\ilkkun-ssh-mux.ps1"
$useMux = ([string]$env:ILKKUN_SSH_NO_MUX).Trim() -ne "1"
if ($useMux -and (Test-Path -LiteralPath $muxHelper)) {
  . $muxHelper
}

function Get-DeploySshExtraArgs {
  if (Get-Command Get-IlkkunSshExtraArgs -ErrorAction SilentlyContinue) {
    return @(Get-IlkkunSshExtraArgs)
  }
  return @()
}

$envMobile = [string]$env:ILKKUN_MOBILE_ROOT
$mobileRoot = if (-not [string]::IsNullOrWhiteSpace($envMobile)) {
  $envMobile.Trim()
} else {
  Join-Path $ilkkunRoot "mobile"
}

$localServerDir = Join-Path $mobileRoot "server"
$localIndex = Join-Path $localServerDir "index.mjs"
if (-not (Test-Path $localIndex)) {
  Write-Host ("Local Node entry not found: {0}" -f $localIndex) -ForegroundColor Red
  Write-Host "  Set ILKKUN_MOBILE_ROOT to point to your mobile folder." -ForegroundColor Yellow
  exit 2
}

$envRemoteIndex = [string]$env:ILKKUN_NODE_REMOTE_INDEX
$remoteIndex = if (-not [string]::IsNullOrWhiteSpace($envRemoteIndex)) {
  $envRemoteIndex.Trim()
} else {
  "/var/www/ilkkun-api/server/index.mjs"
}
$remoteIndex = Normalize-SshUnixPath $remoteIndex
$remoteServerDir = Normalize-SshUnixPath (Split-Path -Parent $remoteIndex)

$env:DEPLOY_SSH_TARGET = $target

$staging = $null
$zipPath = $null
$muxStartedHere = $false
if ($useMux -and (Get-Command Start-IlkkunSshMux -ErrorAction SilentlyContinue)) {
  if ([string]::IsNullOrWhiteSpace([string]$env:ILKKUN_SSH_MUX_PATH)) {
    $muxStartedHere = [bool](Start-IlkkunSshMux -Target $target)
  }
}

try {
  Write-Host "`n========== [1/2] Admin SPA: build + scp dist + post (nginx) ==========`n" -ForegroundColor Cyan
  Set-Location $adminRoot
  & (Join-Path $adminRoot "scripts\build-deploy-restart.ps1")
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  Write-Host "`n========== [2/2] Node API: one zip + restart (non-interactive) ==========`n" -ForegroundColor Cyan

  if (-not (Test-Path -LiteralPath $localServerDir)) {
    Write-Host ("Directory not found: {0}" -f $localServerDir) -ForegroundColor Red
    exit 3
  }

  $allFiles = [System.IO.Directory]::GetFiles($localServerDir, "*", [System.IO.SearchOption]::TopDirectoryOnly)
  $mjsFiles = @($allFiles | Where-Object { $_.ToLowerInvariant().EndsWith(".mjs") })
  Write-Host (">>> .mjs files found: {0}" -f $mjsFiles.Count) -ForegroundColor DarkGray
  if ($mjsFiles.Count -eq 0) {
    Write-Host ("No .mjs files in {0}" -f $localServerDir) -ForegroundColor Red
    exit 3
  }

  $staging = Join-Path $env:TEMP ("ilkkun-node-deploy-" + [guid]::NewGuid().ToString("n"))
  $stagingServer = Join-Path $staging "server"
  New-Item -ItemType Directory -Force -Path $stagingServer | Out-Null

  foreach ($p in $mjsFiles) {
    Copy-Item -LiteralPath $p -Destination (Join-Path $stagingServer (Split-Path -Leaf $p)) -Force
  }

  $localLibDir = Join-Path $localServerDir "lib"
  if (Test-Path -LiteralPath $localLibDir) {
    $libFiles = @(
      [System.IO.Directory]::GetFiles($localLibDir, "*.mjs", [System.IO.SearchOption]::AllDirectories) |
        Where-Object { -not $_.ToLowerInvariant().EndsWith(".test.mjs") }
    )
    foreach ($p in $libFiles) {
      $rel = $p.Substring($localLibDir.Length).TrimStart('\', '/')
      $dest = Join-Path (Join-Path $stagingServer "lib") $rel
      $destDir = Split-Path -Parent $dest
      if (-not (Test-Path -LiteralPath $destDir)) {
        New-Item -ItemType Directory -Force -Path $destDir | Out-Null
      }
      Copy-Item -LiteralPath $p -Destination $dest -Force
    }
    Write-Host (">>> packed server/lib .mjs: {0}" -f $libFiles.Count) -ForegroundColor DarkGray
  }

  $localJobsSvc = Join-Path $mobileRoot "services\jobs"
  $jobFiles = @()
  if (Test-Path -LiteralPath $localJobsSvc) {
    $jobFiles = @([System.IO.Directory]::GetFiles($localJobsSvc, "*.mjs", [System.IO.SearchOption]::TopDirectoryOnly))
    if ($jobFiles.Count -gt 0) {
      $stagingJobs = Join-Path $staging "services\jobs"
      New-Item -ItemType Directory -Force -Path $stagingJobs | Out-Null
      foreach ($p in $jobFiles) {
        Copy-Item -LiteralPath $p -Destination (Join-Path $stagingJobs (Split-Path -Leaf $p)) -Force
      }
      Write-Host (">>> packed services/jobs .mjs: {0}" -f $jobFiles.Count) -ForegroundColor DarkGray
    }
  }

  $doNpm = $NpmInstall -or ([string]$env:ILKKUN_REMOTE_NPM_INSTALL).Trim() -eq "1" -or `
    ([string]$env:ILKKUN_REMOTE_NPM_INSTALL).Trim().ToLowerInvariant() -eq "true"
  if ($doNpm) {
    $pkgJson = Join-Path $mobileRoot "package.json"
    $pkgLock = Join-Path $mobileRoot "package-lock.json"
    if (Test-Path -LiteralPath $pkgJson) {
      Copy-Item -LiteralPath $pkgJson -Destination (Join-Path $staging "package.json") -Force
      if (Test-Path -LiteralPath $pkgLock) {
        Copy-Item -LiteralPath $pkgLock -Destination (Join-Path $staging "package-lock.json") -Force
      }
    }
  }

  $zipPath = Join-Path $env:TEMP ("ilkkun-node-api-" + [guid]::NewGuid().ToString("n") + ".zip")
  if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
  # Compress-Archive embeds backslash paths; unzip on Linux can corrupt files (null-filled).
  Write-Host ">>> zip (tar -a, Linux-friendly paths)" -ForegroundColor DarkGray
  & tar.exe -a -c -f $zipPath -C $staging .
  if ($LASTEXITCODE -ne 0) {
    Write-Host "FAILED: tar.exe zip (exit $LASTEXITCODE)" -ForegroundColor Red
    exit $LASTEXITCODE
  }
  Write-Host (">>> zip ready: {0} ({1:N0} bytes)" -f $zipPath, (Get-Item -LiteralPath $zipPath).Length) -ForegroundColor DarkGray

  $envMobileRemote = ''
  $rawMobileServerDir = Get-Item -LiteralPath 'Env:ILKKUN_NODE_MOBILE_SERVER_DIR' -ErrorAction SilentlyContinue
  if ($null -ne $rawMobileServerDir) {
    $envMobileRemote = [string]$rawMobileServerDir.Value
  }
  if ([string]::IsNullOrWhiteSpace($envMobileRemote)) {
    $mobileRemoteServerDir = '/var/www/ilkkun-mobile/server'
  } else {
    $mobileRemoteServerDir = Normalize-SshUnixPath $envMobileRemote.Trim()
  }
  $mobileAppRoot = Normalize-SshUnixPath (Split-Path -Parent $mobileRemoteServerDir)
  $apiAppRoot = Normalize-SshUnixPath (Split-Path -Parent $remoteServerDir)

  $svc = ''
  $rawNodeSvc = Get-Item -LiteralPath 'Env:ILKKUN_NODE_SERVICE' -ErrorAction SilentlyContinue
  if ($null -ne $rawNodeSvc) { $svc = [string]$rawNodeSvc.Value }
  if ([string]::IsNullOrWhiteSpace($svc)) { $svc = 'ilkkun-node' }
  $svc = $svc.Trim()

  $remoteZip = "/tmp/ilkkun-node-api-upload.zip"
  $sshExtra = @(Get-DeploySshExtraArgs)

  Write-Host (">>> scp zip -> {0}:{1} (single upload, no mid-step prompt)" -f $target, $remoteZip) -ForegroundColor Cyan
  & scp @sshExtra $zipPath "${target}:${remoteZip}"
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  $npmRemote = if ($doNpm) { "1" } else { "0" }
  $bashBody = @"
set -euo pipefail
ZIP='$remoteZip'
API_SERVER='$remoteServerDir'
MOBILE_SERVER='$mobileRemoteServerDir'
API_ROOT='$apiAppRoot'
MOBILE_ROOT='$mobileAppRoot'
SVC='$svc'
DO_NPM='$npmRemote'
test -f "`$ZIP" || { echo "FAIL: missing `$ZIP"; exit 10; }
command -v unzip >/dev/null || { echo "FAIL: unzip not found"; exit 11; }
TMP=`$(mktemp -d /tmp/ilkkun-node-XXXXXX)
# unzip exit 1 = warnings only (e.g. Windows backslash paths in zip)
unzip -oq "`$ZIP" -d "`$TMP" || { ec=`$?; [ "`$ec" -eq 1 ] || exit "`$ec"; }
mkdir -p "`$API_SERVER" "`$MOBILE_SERVER"
# server/* → both API and mobile WorkingDirectory trees
if [ -d "`$TMP/server" ]; then
  cp -a "`$TMP/server/." "`$API_SERVER/"
  cp -a "`$TMP/server/." "`$MOBILE_SERVER/"
fi
if [ -d "`$TMP/services/jobs" ]; then
  mkdir -p "`$API_ROOT/services/jobs" "`$MOBILE_ROOT/services/jobs"
  cp -a "`$TMP/services/jobs/." "`$API_ROOT/services/jobs/"
  cp -a "`$TMP/services/jobs/." "`$MOBILE_ROOT/services/jobs/"
fi
if [ "`$DO_NPM" = "1" ] && [ -f "`$TMP/package.json" ]; then
  cp -f "`$TMP/package.json" "`$MOBILE_ROOT/"
  [ -f "`$TMP/package-lock.json" ] && cp -f "`$TMP/package-lock.json" "`$MOBILE_ROOT/"
  cd "`$MOBILE_ROOT"
  if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi
fi
rm -rf "`$TMP"
rm -f "`$ZIP"
UNIT="/etc/systemd/system/`${SVC}.service"
if [ ! -f "`$UNIT" ]; then
  echo "WARN: `$UNIT missing — skip restart (install unit first)"
  exit 0
fi
sudo systemctl restart "`$SVC"
sudo systemctl is-active --quiet "`$SVC" || { sudo systemctl status "`$SVC" --no-pager -l || true; exit 12; }
echo "OK: `$SVC restarted"
grep -rl 'v3-20260530-ultimate-cleanup' "`$MOBILE_SERVER" "`$API_SERVER" 2>/dev/null | head -5 || true
"@

  $utf8 = [System.Text.UTF8Encoding]::new($false)
  $bashNorm = ($bashBody -replace "`r`n", "`n" -replace "`r", "`n").TrimEnd() + "`n"
  $b64 = [Convert]::ToBase64String($utf8.GetBytes($bashNorm))

  Write-Host (">>> ssh: extract + systemctl restart {0}" -f $svc) -ForegroundColor Cyan
  & ssh @sshExtra $target ("printf '%s' $b64 | base64 -d | bash -s")
  if ($LASTEXITCODE -ne 0) {
    Write-Host ("systemctl/extract failed. Manual: ssh {0} sudo systemctl restart {1}" -f $target, $svc) -ForegroundColor Yellow
    exit $LASTEXITCODE
  }

  Write-Host ("`n>>> Done: admin dist + Node API updated, {0} restarted`n" -f $svc) -ForegroundColor Green
  Write-Host "Tip: hard refresh browser (Ctrl+Shift+R)." -ForegroundColor DarkGray
}
finally {
  if ($muxStartedHere -and (Get-Command Stop-IlkkunSshMux -ErrorAction SilentlyContinue)) {
    Stop-IlkkunSshMux
  }
  if ($staging -and (Test-Path -LiteralPath $staging)) {
    Remove-Item -LiteralPath $staging -Recurse -Force -ErrorAction SilentlyContinue
  }
  if ($zipPath -and (Test-Path -LiteralPath $zipPath)) {
    Remove-Item -LiteralPath $zipPath -Force -ErrorAction SilentlyContinue
  }
}
