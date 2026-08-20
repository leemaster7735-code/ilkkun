# 호환 래퍼 — ship-production.ps1 이 기본으로 웹+Node+APK 를 함께 처리합니다.
# (모바일 웹·앱 UI 불일치 방지)
#
# 예:
#   npm run ship:production:apk
#   npm run ship:production:apk -- -SkipNode   # 웹+APK
#   npm run ship:production:apk -- -SkipApk    # 비상: APK 생략
#
param(
  [Parameter(Mandatory = $false)]
  [string]$Target = "",
  [string]$RemotePath = "/var/www/ilkkun-mobile",
  [string]$AppRoot = "/var/www/ilkkun-mobile",
  [switch]$ReloadNginx,
  [switch]$SinglePathOnly,
  [switch]$SkipWeb,
  [switch]$SkipNode,
  [switch]$SkipBuild,
  [switch]$RunNpmCi,
  [switch]$Sudo,
  [switch]$SkipApk,
  [switch]$SkipAppReleaseSync,
  [switch]$SetMinVersion
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "ps-console-utf8.ps1")
Initialize-IlkkunConsoleUtf8

$shipArgs = @{
  Target     = $Target
  RemotePath = $RemotePath
  AppRoot    = $AppRoot
}
if ($ReloadNginx) { $shipArgs['ReloadNginx'] = $true }
if ($SinglePathOnly) { $shipArgs['SinglePathOnly'] = $true }
if ($SkipWeb) { $shipArgs['SkipWeb'] = $true }
if ($SkipNode) { $shipArgs['SkipNode'] = $true }
if ($SkipBuild) { $shipArgs['SkipBuild'] = $true }
if ($RunNpmCi) { $shipArgs['RunNpmCi'] = $true }
if ($Sudo) { $shipArgs['Sudo'] = $true }
if ($SkipApk) { $shipArgs['SkipApk'] = $true }
if ($SkipAppReleaseSync) { $shipArgs['SkipAppReleaseSync'] = $true }
if ($SetMinVersion) { $shipArgs['SetMinVersion'] = $true }

Write-Host "`n>>> ship-production (web + node + APK 기본 동시)`n" -ForegroundColor Cyan
& (Join-Path $PSScriptRoot "ship-production.ps1") @shipArgs
exit $LASTEXITCODE
