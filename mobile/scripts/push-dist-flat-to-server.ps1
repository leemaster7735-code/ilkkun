# dist 평탄 배포: npm run build → scp(tar.gz) → ssh(원격에서 tar 풀기)
#
# - scp 와 ssh 가 각각 1번씩 비밀번호를 묻습니다. 두 번 모두 같은 암호를 입력하세요.
# - root@ 로 붙는다면 기본은 sudo 없이 tar 만 실행합니다(원격에서 sudo 비밀번호가 또 나오는 경우 방지).
# - ubuntu@ 등 일반 계정이면: npm run push:server -- -Target ubuntu@IP -Sudo
#
param(
  [Parameter(Mandatory = $false, HelpMessage = "미지정 시 root@175.126.82.222 (또는 ILKKUN_DEPLOY_TARGET)")]
  [string]$Target = "",
  # Nginx root /var/www/ilkkun-web + location /mobile/ 일 때 dist 는 이 경로에 풀림
  [string]$RemotePath = "/var/www/ilkkun-web/mobile",
  [switch]$Sudo
)

$ErrorActionPreference = "Stop"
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

Write-Host ">>> npm run build" -ForegroundColor Cyan
npm run build
Assert-LastExitCode "npm run build"

$dist = Join-Path (Get-Location) "dist"
if (-not (Test-Path (Join-Path $dist "index.html"))) {
  Write-Error "dist\index.html 이 없습니다."
}

$stamp = Get-Date -Format "yyyyMMddHHmmss"
$archive = Join-Path $env:TEMP "ilkkun-dist-$stamp.tar.gz"
$remoteArchive = "/tmp/ilkkun-dist-upload.tar.gz"

Write-Host ">>> tar (local file): $archive" -ForegroundColor Cyan
Push-Location $dist
try {
  tar -czf $archive .
  if (-not (Test-Path $archive)) { Write-Error "tar 생성 실패" }
}
finally {
  Pop-Location
}

try {
  Write-Host ">>> scp -> ${Target}:${remoteArchive}  (password 1/2)" -ForegroundColor Cyan
  scp $archive "${Target}:${remoteArchive}"
  Assert-LastExitCode "scp"

  if ($Sudo) {
    $remoteCmd = "sudo mkdir -p $RemotePath && sudo tar -xzf $remoteArchive -C $RemotePath && sudo rm -f $remoteArchive"
  }
  else {
    $remoteCmd = "mkdir -p $RemotePath && tar -xzf $remoteArchive -C $RemotePath && rm -f $remoteArchive"
  }

  Write-Host ">>> ssh: extract to $RemotePath  (password 2/2)" -ForegroundColor Cyan
  ssh $Target $remoteCmd
  Assert-LastExitCode "ssh (remote tar)"
}
finally {
  if (Test-Path $archive) { Remove-Item $archive -Force }
}

Write-Host ">>> OK. curl.exe https://ilkkun.store/mobile/" -ForegroundColor Green
