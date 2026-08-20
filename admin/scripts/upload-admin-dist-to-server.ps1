# PC 관리자(Vite) dist만 서버 /var/www/ilkkun-admin 에 올립니다.
# 모바일 프로젝트의 admin.html 등과 혼동하지 않도록 이 스크립트만 사용하는 것을 권장합니다.
#
# 사용 (PowerShell):
#   cd C:\ilkkun\admin
#   .\scripts\upload-admin-dist-to-server.ps1
#   $env:DEPLOY_SSH_TARGET = "root@175.126.82.222"; .\scripts\upload-admin-dist-to-server.ps1

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $Root

$Target = $env:DEPLOY_SSH_TARGET
if (-not $Target) {
  $Target = "root@175.126.82.222"
}
$RemotePath = if ($env:DEPLOY_REMOTE_PATH) { $env:DEPLOY_REMOTE_PATH } else { "/var/www/ilkkun-admin" }

Write-Host ">>> npm run build ($Root)"
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$indexPath = Join-Path $Root "dist\index.html"
if (-not (Test-Path $indexPath)) { throw "dist\index.html 없음 — 빌드 실패" }
$head = Get-Content -Raw -Path $indexPath
if ($head -notmatch "ILKKUN_ADMIN_REACT_DIST") {
  Write-Warning "dist\index.html에 ILKKUN_ADMIN_REACT_DIST 마커가 없습니다. 올바른 admin 프로젝트인지 확인하세요."
}
if ($head -notmatch "ilkkun - admin") {
  throw "dist\index.html 제목이 예상과 다릅니다. 모바일 admin.html을 dist로 복사한 것은 아닌지 확인하세요."
}

Write-Host ">>> scp dist/* -> ${Target}:${RemotePath}/"
$dist = Join-Path $Root "dist\*"
& scp -r $dist "${Target}:${RemotePath}/"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host ">>> 완료. 서버에서 head -3 $RemotePath/index.html 로 ILKKUN_ADMIN_REACT_DIST 주석 확인 권장."
