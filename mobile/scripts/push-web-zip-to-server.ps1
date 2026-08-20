# Web deploy: npm run deploy:web | npm run release:web
# Server needs: sudo apt install -y unzip
#
# 기본: nginx (A) alias /var/www/ilkkun-mobile 과 (B) root+try_files /var/www/ilkkun-web/mobile 둘 다에 동일 zip 적용
# (한쪽만 풀면 실서버가 다른 쪽을 서빙할 때 "배포했는데 안 바뀜" 발생 — deploy/MOBILE-DEPLOY-PATH.txt)
#
# 원격 실행: base64 | bash -s (Windows OpenSSH 따옴표·CRLF 이슈 회피)
#
param(
  [Parameter(Mandatory = $false)]
  [string]$Target = "",
  [string]$RemotePath = "/var/www/ilkkun-mobile",
  [switch]$Sudo,
  [switch]$ReloadNginx,
  [switch]$SkipPack,
  # 단일 경로만 갱신(테스트 서버 등). 미지정 시 기본은 듀얼 레이아웃(권장)
  [switch]$SinglePathOnly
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

if (-not $SkipPack) {
  Write-Host ">>> npm run pack:web (build + zip)" -ForegroundColor Cyan
  npm run pack:web
  Assert-LastExitCode "pack:web"
}
else {
  Write-Host ">>> SkipPack: upload existing ilkkun-web-dist.zip only" -ForegroundColor Cyan
}

$zip = Join-Path $root "ilkkun-web-dist.zip"
if (-not (Test-Path $zip)) {
  Write-Error "ilkkun-web-dist.zip not found (run pack:web or drop -SkipPack)"
}

$remoteZip = "/tmp/ilkkun-web-dist.zip"

$muxHelper = Join-Path (Split-Path $root -Parent) "deploy\ilkkun-ssh-mux.ps1"
if (Test-Path -LiteralPath $muxHelper) { . $muxHelper }
$sshExtra = @()
if (Get-Command Get-IlkkunSshExtraArgs -ErrorAction SilentlyContinue) {
  $sshExtra = @(Get-IlkkunSshExtraArgs)
}

Write-Host ">>> scp -> ${Target}:${remoteZip}  (SSH auth only if session not already open)" -ForegroundColor Cyan
& scp @sshExtra $zip "${Target}:${remoteZip}"
Assert-LastExitCode "scp"

function Expand-BashDeployTemplate {
  param([string]$Template, [string]$Path0, [string]$Path1)
  return $Template.Replace('{0}', $Path0).Replace('{1}', $Path1)
}

function Expand-BashZipOnly {
  param([string]$Template, [string]$ZipPath)
  return $Template.Replace('{0}', $ZipPath)
}

# --- 단일 경로 (RemotePath + zip) ---
$bashTemplatePlain = @'
ROOT="{0}"
mkdir -p "$ROOT"
# assets 를 rm 하면 구 index.html(브라우저 캐시)이 예전 해시 JS 를 요청해 404 — 덮어쓰기만
unzip -oq "{1}" -d "$ROOT"
ec=$?
rm -f "{1}"
if [ $ec -gt 1 ]; then exit $ec; fi
echo ""
echo "=== DEPLOY_VERIFY $ROOT/index.html ==="
test -f "$ROOT/index.html" || { echo "FAIL: missing $ROOT/index.html"; exit 3; }
grep ILKKUN_BUILD "$ROOT/index.html" | head -c 220 || true
echo ""
stat -c "mtime bytes: %y %s" "$ROOT/index.html" 2>/dev/null || ls -la "$ROOT/index.html"
'@

$bashTemplateSudo = @'
ROOT="{0}"
sudo mkdir -p "$ROOT"
sudo unzip -oq "{1}" -d "$ROOT"
ec=$?
sudo rm -f "{1}"
if [ $ec -gt 1 ]; then exit $ec; fi
echo ""
echo "=== DEPLOY_VERIFY $ROOT/index.html ==="
test -f "$ROOT/index.html" || { echo "FAIL: missing $ROOT/index.html"; exit 3; }
grep ILKKUN_BUILD "$ROOT/index.html" | head -c 220 || true
echo ""
stat -c "mtime bytes: %y %s" "$ROOT/index.html" 2>/dev/null || ls -la "$ROOT/index.html"
'@

# --- nginx (A)+(B) 공통: 두 디렉터리 모두 (ZIP 만 치환) ---
$bashTemplateDualPlain = @'
ZIP="{0}"
for ROOT in /var/www/ilkkun-mobile /var/www/ilkkun-web/mobile; do
  mkdir -p "$ROOT"
  # assets rm 금지: 구 index.html 캐시가 예전 해시 chunk 를 요청하면 404 (덮어쓰기만)
  unzip -oq "$ZIP" -d "$ROOT"
  ec=$?
  if [ $ec -gt 1 ]; then exit $ec; fi
done
# 구 manifest: https://ilkkun.store/icons/* (루트) — nginx alias 전이라도 파일 복사
if [ -d /var/www/ilkkun-mobile/icons ]; then
  mkdir -p /var/www/ilkkun-web/icons
  cp -a /var/www/ilkkun-mobile/icons/. /var/www/ilkkun-web/icons/ 2>/dev/null || true
fi
rm -f "$ZIP"
for ROOT in /var/www/ilkkun-mobile /var/www/ilkkun-web/mobile; do
  echo ""
  echo "=== DEPLOY_VERIFY $ROOT/index.html ==="
  test -f "$ROOT/index.html" || { echo "FAIL: missing $ROOT/index.html"; exit 3; }
  grep ILKKUN_BUILD "$ROOT/index.html" | head -c 220 || true
  echo ""
  stat -c "mtime bytes: %y %s" "$ROOT/index.html" 2>/dev/null || ls -la "$ROOT/index.html"
done
'@

$bashTemplateDualSudo = @'
ZIP="{0}"
for ROOT in /var/www/ilkkun-mobile /var/www/ilkkun-web/mobile; do
  sudo mkdir -p "$ROOT"
  sudo unzip -oq "$ZIP" -d "$ROOT"
  ec=$?
  if [ $ec -gt 1 ]; then exit $ec; fi
done
if [ -d /var/www/ilkkun-mobile/icons ]; then
  sudo mkdir -p /var/www/ilkkun-web/icons
  sudo cp -a /var/www/ilkkun-mobile/icons/. /var/www/ilkkun-web/icons/ 2>/dev/null || true
fi
sudo rm -f "$ZIP"
for ROOT in /var/www/ilkkun-mobile /var/www/ilkkun-web/mobile; do
  echo ""
  echo "=== DEPLOY_VERIFY $ROOT/index.html ==="
  test -f "$ROOT/index.html" || { echo "FAIL: missing $ROOT/index.html"; exit 3; }
  grep ILKKUN_BUILD "$ROOT/index.html" | head -c 220 || true
  echo ""
  stat -c "mtime bytes: %y %s" "$ROOT/index.html" 2>/dev/null || ls -la "$ROOT/index.html"
done
'@

if ($SinglePathOnly) {
  Write-Host ">>> Mode: SinglePathOnly -> $RemotePath" -ForegroundColor DarkCyan
  $bashBody = if ($Sudo) {
    Expand-BashDeployTemplate $bashTemplateSudo $RemotePath $remoteZip
  } else {
    Expand-BashDeployTemplate $bashTemplatePlain $RemotePath $remoteZip
  }
}
else {
  Write-Host ">>> Mode: dual nginx roots (ilkkun-mobile + ilkkun-web/mobile)" -ForegroundColor DarkCyan
  $bashBody = if ($Sudo) {
    Expand-BashZipOnly $bashTemplateDualSudo $remoteZip
  } else {
    Expand-BashZipOnly $bashTemplateDualPlain $remoteZip
  }
}

if ($ReloadNginx) {
  if ($Sudo) {
    $bashBody = $bashBody + "`nsudo systemctl reload nginx`necho OK: nginx reloaded"
  }
  else {
    $bashBody = $bashBody + "`nsystemctl reload nginx`necho OK: nginx reloaded"
  }
}

$utf8 = [System.Text.UTF8Encoding]::new($false)
$bashNorm = ($bashBody -replace "`r`n", "`n" -replace "`r", "`n").TrimEnd() + "`n"
$b64 = [Convert]::ToBase64String($utf8.GetBytes($bashNorm))

$sshLabel = if ($SinglePathOnly) { "unzip into $RemotePath" } else { "unzip into BOTH /var/www/ilkkun-mobile and /var/www/ilkkun-web/mobile" }
Write-Host ">>> ssh: $sshLabel$(if ($ReloadNginx) { ' + nginx reload' })" -ForegroundColor Cyan
$remoteSh = "printf '%s' $b64 | base64 -d | bash -s"
& ssh @sshExtra $Target "$remoteSh"
Assert-LastExitCode "ssh unzip$(if ($ReloadNginx) { ' + nginx' })"

Write-Host ">>> OK: deployed" -ForegroundColor Green
if ($SinglePathOnly) {
  Write-Host "    DEPLOY_OK remote=$RemotePath" -ForegroundColor DarkCyan
}
else {
  Write-Host "    DEPLOY_OK dual=/var/www/ilkkun-mobile + /var/www/ilkkun-web/mobile" -ForegroundColor DarkCyan
}
Write-Host ""
Write-Host "    nginx /mobile/ 는 (A) ilkkun-mobile alias 이거나 (B) ilkkun-web 아래 try_files 일 수 있습니다." -ForegroundColor DarkGray
Write-Host "    둘 다 갱신했으면 어느 레이아웃이든 같은 빌드가 보입니다." -ForegroundColor DarkGray
Write-Host "    단일 경로만 쓰려면: -SinglePathOnly -RemotePath ..." -ForegroundColor DarkGray
Write-Host "    서버 점검: .\deploy\verify-mobile-path-from-pc.ps1 -Target $Target" -ForegroundColor Gray
Write-Host ""
Write-Host "    See deploy/MOBILE-DEPLOY-PATH.txt" -ForegroundColor DarkGray
