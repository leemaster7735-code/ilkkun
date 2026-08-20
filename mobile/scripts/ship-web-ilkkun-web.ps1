# (레거시 이름) 기본 push 는 이제 ilkkun-mobile + ilkkun-web/mobile 둘 다 갱신함.
# SSH 기본: root@175.126.82.222
# 예전처럼 try_files 경로만 단독으로 쓰려면: npm run ship:web -- -SinglePathOnly -RemotePath /var/www/ilkkun-web/mobile ...

param(
  [Parameter(Mandatory = $false)]
  [string]$Target = "",
  [switch]$Sudo,
  [switch]$ReloadNginx
)

$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
. (Join-Path $here "resolve-deploy-target.ps1")
$Target = Get-IlkkunDeployTarget -ExplicitTarget $Target

$bdArgs = @{
  Target     = $Target
  RemotePath = '/var/www/ilkkun-web/mobile'
}
if ($ReloadNginx) { $bdArgs['ReloadNginx'] = $true }
if ($Sudo) { $bdArgs['Sudo'] = $true }
& (Join-Path $here "build-deploy-web.ps1") @bdArgs
