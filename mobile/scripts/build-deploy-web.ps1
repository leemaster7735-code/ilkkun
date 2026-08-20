# Build -> dist zip -> scp/ssh deploy (one shot)
# push-web-zip-to-server.ps1 기본: nginx (A) /var/www/ilkkun-mobile + (B) /var/www/ilkkun-web/mobile 둘 다 동일 zip 적용
# 단일 경로만: -SinglePathOnly -RemotePath /path (고급)
# See deploy/MOBILE-DEPLOY-PATH.txt
#
param(
  [Parameter(Mandatory = $false)]
  [string]$Target = "",
  [string]$RemotePath = "/var/www/ilkkun-mobile",
  [switch]$Sudo,
  [switch]$ReloadNginx,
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

Write-Host "`n>>> [1/3] npm run build`n" -ForegroundColor Cyan
npm run build
Assert-LastExitCode "build"

Write-Host "`n>>> [2/3] dist -> ilkkun-web-dist.zip`n" -ForegroundColor Cyan
& (Join-Path $root "scripts\package-dist-web-zip.ps1") -SkipBuild
Assert-ScriptOk "package-dist-web-zip"

$step3 = if ($ReloadNginx) { "upload + unzip + nginx reload" } else { "upload + unzip" }
Write-Host "`n>>> [3/3] $step3`n" -ForegroundColor Cyan
$push = Join-Path $root "scripts\push-web-zip-to-server.ps1"
$pushArgs = @{
  Target     = $Target
  RemotePath = $RemotePath
  SkipPack   = $true
}
if ($ReloadNginx) { $pushArgs['ReloadNginx'] = $true }
if ($Sudo) { $pushArgs['Sudo'] = $true }
if ($SinglePathOnly) { $pushArgs['SinglePathOnly'] = $true }
& $push @pushArgs
Assert-ScriptOk "push-web-zip-to-server"

if ($SinglePathOnly) {
  Write-Host "`n>>> Done. Files deployed under: $RemotePath" -ForegroundColor Green
  Write-Host "    SHIP_WEB_DONE path=$RemotePath" -ForegroundColor DarkCyan
  $deployOkPaths = @('/var/www/ilkkun-mobile', '/var/www/ilkkun-web/mobile')
  if ($RemotePath -notin $deployOkPaths) {
    Write-Host "    NOTE: Common layouts: /var/www/ilkkun-mobile (repo nginx-ilkkun-site.conf) OR /var/www/ilkkun-web/mobile (root+try_files /mobile/)." -ForegroundColor Yellow
    Write-Host "    If RemotePath does not match nginx, the live site shows OLD files. See deploy/MOBILE-DEPLOY-PATH.txt" -ForegroundColor Yellow
  }
}
else {
  Write-Host "`n>>> Done. Files deployed to BOTH /var/www/ilkkun-mobile and /var/www/ilkkun-web/mobile (default)." -ForegroundColor Green
  Write-Host "    SHIP_WEB_DONE dual=ilkkun-mobile+ilkkun-web/mobile" -ForegroundColor DarkCyan
}
Write-Host "    Browser: hard refresh; console: window.__ILKKUN_BUILD__. Native app: cap sync + reinstall." -ForegroundColor DarkGray
Write-Host ""
