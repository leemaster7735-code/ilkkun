# build.gradle versionName/versionCode → 운영 서버 mobile.appRelease + .env ILKKUN_APP_*
#
# 예:
#   npm run sync:app-release
#   npm run sync:app-release -- -Target root@175.126.82.222
#   npm run sync:app-release -- -SetMinVersion
#
param(
  [Parameter(Mandatory = $false)]
  [string]$Target = "",
  [string]$AppRoot = "/var/www/ilkkun-mobile",
  [switch]$SetMinVersion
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

Write-Host "`n>>> [app-release] read android/app/build.gradle`n" -ForegroundColor Cyan
$versionJson = node (Join-Path $PSScriptRoot "read-android-app-version.mjs")
Assert-LastExitCode "read-android-app-version"
$version = $versionJson | ConvertFrom-Json
$versionName = [string]$version.versionName
$versionCode = [int]$version.versionCode

Write-Host "    versionName=$versionName  versionCode=$versionCode" -ForegroundColor DarkGray

$setMinFlag = if ($SetMinVersion) { " --set-min" } else { "" }
$remoteCmd = "cd '$AppRoot' && node server/scripts/upsert-mobile-app-release.mjs '$versionName' $versionCode$setMinFlag"

Write-Host "`n>>> [app-release] ssh $Target`n" -ForegroundColor Cyan
ssh $Target $remoteCmd
Assert-LastExitCode "upsert-mobile-app-release"

Write-Host "`n>>> SYNC_APP_RELEASE_DONE ($versionName / $versionCode)`n" -ForegroundColor Green
Write-Host "    GET https://ilkkun.store/api/mobile/app-release" -ForegroundColor DarkGray
Write-Host ""
