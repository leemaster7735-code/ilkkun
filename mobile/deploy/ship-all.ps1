#requires -Version 5.1
# mobile 폴더에서 npm run ship:all → 모노레포 deploy/ship-all.ps1 위임
param(
  [string] $Target = "",
  [switch] $SkipVerify,
  [switch] $SkipApk,
  [switch] $SkipAdmin,
  [switch] $SkipMobile,
  [switch] $SkipDb,
  [switch] $SkipHealth,
  [switch] $SkipPostGIS,
  [switch] $NpmInstall,
  [switch] $Sudo,
  [switch] $AllMigrations,
  [string] $AppRoot = "/var/www/ilkkun-mobile",
  [string] $HealthBase = "https://ilkkun.store"
)

$monoRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$script = Join-Path $monoRoot "deploy\ship-all.ps1"
if (-not (Test-Path $script)) {
  Write-Error "ship-all not found: $script"
}

& $script @PSBoundParameters
exit $LASTEXITCODE
