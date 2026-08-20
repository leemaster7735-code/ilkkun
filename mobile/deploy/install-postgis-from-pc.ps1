#requires -Version 5.1

<#

  원격 Ubuntu 서버에 PostGIS apt 패키지 설치 (012 마이그레이션 선행)



  cd C:\ilkkun\mobile

  npm run deploy:postgis

#>

param(

  [string]$Target = "",

  [string]$AppRoot = "/var/www/ilkkun-mobile"

)



$ErrorActionPreference = "Stop"

. (Join-Path (Split-Path $PSScriptRoot -Parent) "scripts\ps-console-utf8.ps1")

Initialize-IlkkunConsoleUtf8



$mobileRoot = Split-Path $PSScriptRoot -Parent

$localSh = Join-Path $mobileRoot "deploy\install-postgis-ubuntu.sh"



. (Join-Path $mobileRoot "scripts\resolve-deploy-target.ps1")

$Target = Get-IlkkunDeployTarget -ExplicitTarget $Target



if (-not (Test-Path $localSh)) {

  Write-Error "Missing: $localSh"

}



# Windows CRLF → LF (원격 bash chmod/실행 오류 방지)

$utf8 = [System.Text.UTF8Encoding]::new($false)

$shNorm = (Get-Content -LiteralPath $localSh -Raw) -replace "`r`n", "`n" -replace "`r", "`n"

$tmpLf = Join-Path $env:TEMP ("install-postgis-ubuntu-{0}.sh" -f ([Guid]::NewGuid().ToString("n")))

try {

  [System.IO.File]::WriteAllText($tmpLf, $shNorm.TrimEnd() + "`n", $utf8)



  Write-Host ">>> scp install-postgis-ubuntu.sh -> ${Target}:/tmp/" -ForegroundColor Cyan

  scp $tmpLf "${Target}:/tmp/install-postgis-ubuntu.sh"

  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

}

finally {

  if (Test-Path $tmpLf) { Remove-Item $tmpLf -Force -ErrorAction SilentlyContinue }

}



Write-Host ">>> ssh: install PostGIS (root — sudo 불필요)" -ForegroundColor Cyan

ssh $Target 'sed -i "s/\r$//" /tmp/install-postgis-ubuntu.sh 2>/dev/null || true; chmod +x /tmp/install-postgis-ubuntu.sh; if [ "$(id -u)" -eq 0 ]; then bash /tmp/install-postgis-ubuntu.sh; else sudo bash /tmp/install-postgis-ubuntu.sh; fi; ec=$?; rm -f /tmp/install-postgis-ubuntu.sh; exit $ec'

if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }



Write-Host "`n>>> POSTGIS_INSTALL_OK — run: npm run deploy:db`n" -ForegroundColor Green

