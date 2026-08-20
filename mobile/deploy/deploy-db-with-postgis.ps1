#requires -Version 5.1
<#
  PostGIS 설치 → SQL 마이그레이션 (한 번에)

  cd C:\ilkkun\mobile
  npm run deploy:db
#>
param(
  [string]$Target = "",
  [string]$AppRoot = "/var/www/ilkkun-mobile",
  [switch]$ErrandOnly,
  [switch]$AllMigrations,
  [switch]$SkipPostGIS,
  [switch]$SkipUpload
)

$ErrorActionPreference = "Stop"
$deployDir = $PSScriptRoot

if (-not $SkipPostGIS) {
  Write-Host "`n>>> [1/2] PostGIS install`n" -ForegroundColor Cyan
  $postgisArgs = @{
    Target  = $Target
    AppRoot = $AppRoot
  }
  & (Join-Path $deployDir "install-postgis-from-pc.ps1") @postgisArgs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host "`n>>> [2/2] SQL migrations`n" -ForegroundColor Cyan
$migArgs = @{
  Target     = $Target
  AppRoot    = $AppRoot
  SkipUpload = $SkipUpload
}
if ($AllMigrations) { $migArgs["AllMigrations"] = $true }
elseif ($ErrandOnly) { $migArgs["ErrandOnly"] = $true }

& (Join-Path $deployDir "run-remote-sql-migrations.ps1") @migArgs
exit $LASTEXITCODE
