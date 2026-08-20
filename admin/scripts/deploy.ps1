# Build (npm run build) then upload dist to the server via scp.
# Requires: OpenSSH (ssh, scp), SSH key or password.
#
# 간단 실행: scripts\publish.ps1 상단에 서버 주소만 넣고 실행 (또는 npm run publish)
#
# Example:
#   .\scripts\deploy.ps1 -SshTarget "deploy@your-server.com" -RemotePath "/var/www/ilkkun-admin"
#
# Or env vars:
#   $env:DEPLOY_SSH_TARGET = "deploy@your-server.com"
#   $env:DEPLOY_REMOTE_PATH = "/var/www/ilkkun-admin"
#   .\scripts\deploy.ps1
#
# Optional: ILKKUN_SSH_MUX_PATH from deploy/ilkkun-ssh-mux.ps1 — reuses one SSH session (no mid-deploy Enter/password).

param(
  [string] $SshTarget = $env:DEPLOY_SSH_TARGET,
  [string] $RemotePath = $(if ($env:DEPLOY_REMOTE_PATH) { $env:DEPLOY_REMOTE_PATH } else { "/var/www/ilkkun-admin" }),
  # publish.ps1 등에서 이미 빌드한 경우 중복 빌드 생략
  [switch] $SkipBuild
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $ProjectRoot

$muxHelper = Join-Path (Split-Path -Parent $ProjectRoot) "deploy\ilkkun-ssh-mux.ps1"
if (Test-Path -LiteralPath $muxHelper) {
  . $muxHelper
}

function Get-DeploySshExtraArgs {
  if (Get-Command Get-IlkkunSshExtraArgs -ErrorAction SilentlyContinue) {
    return @(Get-IlkkunSshExtraArgs)
  }
  return @()
}

if (-not $SkipBuild) {
  Write-Host ">>> npm run build" -ForegroundColor Cyan
  npm run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} else {
  Write-Host ">>> SkipBuild: using existing dist/" -ForegroundColor DarkGray
}

$dist = Join-Path $ProjectRoot "dist"
if (-not (Test-Path $dist)) {
  Write-Error "dist folder missing after build."
  exit 1
}

if ([string]::IsNullOrWhiteSpace($SshTarget)) {
  Write-Host ""
  Write-Host "Build OK: $dist" -ForegroundColor Green
  Write-Host "To upload via SSH, run:" -ForegroundColor Yellow
  Write-Host '  .\scripts\deploy.ps1 -SshTarget "user@your-server" -RemotePath "/var/www/your-site"' -ForegroundColor Gray
  Write-Host "Or upload the contents of dist/ with FTP/SFTP or your host panel." -ForegroundColor Gray
  exit 0
}

$sshExtra = @(Get-DeploySshExtraArgs)

Write-Host ">>> ssh mkdir + scp dist -> ${SshTarget}:${RemotePath}/" -ForegroundColor Cyan
# 원격 폴더 없으면 scp 실패할 수 있어 먼저 생성 (Linux 배포 서버 기준)
& ssh @sshExtra $SshTarget "mkdir -p `"$RemotePath`""
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
# PowerShell에서 *. 글로브 이슈 회피: dist/. 는 OpenSSH scp에서 "내용물" 업로드
& scp @sshExtra -r "${dist}/." "${SshTarget}:${RemotePath}/"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# Windows scp 가 assets 를 누락하는 경우가 있어 index.html 이 가리키는 번들 존재 여부 확인
$indexHtmlLocal = Join-Path $dist "index.html"
$bundleName = $null
if (Test-Path -LiteralPath $indexHtmlLocal) {
  $indexText = Get-Content -LiteralPath $indexHtmlLocal -Raw
  if ($indexText -match '/assets/(index-[A-Za-z0-9_-]+\.js)') {
    $bundleName = $Matches[1]
  }
}
if ($bundleName) {
  $remoteBundle = "${RemotePath}/assets/${bundleName}"
  & ssh @sshExtra $SshTarget "test -f `"$remoteBundle`""
  if ($LASTEXITCODE -ne 0) {
    Write-Host ">>> assets bundle missing on server — re-uploading dist/assets + index.html" -ForegroundColor Yellow
    $assetsDir = Join-Path $dist "assets"
    if (Test-Path -LiteralPath $assetsDir) {
      & scp @sshExtra -r "${assetsDir}" "${SshTarget}:${RemotePath}/"
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
  }
}

# dist/. 업로드 후 index.html 이 갱신되지 않는 경우가 있어 핵심 파일을 한 번 더 덮어씁니다.
$indexHtml = Join-Path $dist "index.html"
if (Test-Path -LiteralPath $indexHtml) {
  & scp @sshExtra $indexHtml "${SshTarget}:${RemotePath}/index.html"
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# 선택: 배포 직후 원격 명령 (예: nginx 리로드)
#   $env:DEPLOY_SSH_POST_CMD = "sudo nginx -s reload"
if (-not [string]::IsNullOrWhiteSpace($env:DEPLOY_SSH_POST_CMD)) {
  Write-Host ">>> ssh post: $($env:DEPLOY_SSH_POST_CMD)" -ForegroundColor Cyan
  & ssh @sshExtra $SshTarget $env:DEPLOY_SSH_POST_CMD
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host ">>> Deploy finished: ${SshTarget}:${RemotePath}" -ForegroundColor Green
