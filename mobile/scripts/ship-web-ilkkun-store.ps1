# ship:web 와 동일하나 ilkkun.store 용 이름. push 기본값이 nginx (A)+(B) 두 루트 모두 갱신(배포 경로 불일치 방지).
# SSH 기본: root@175.126.82.222
# 레포 nginx 템플릿만 쓰는 서버 등 단일 경로만 필요하면: build-deploy-web.ps1 -SinglePathOnly -RemotePath /var/www/ilkkun-mobile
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
  RemotePath = '/var/www/ilkkun-mobile'
}
if ($ReloadNginx) { $bdArgs['ReloadNginx'] = $true }
if ($Sudo) { $bdArgs['Sudo'] = $true }
& (Join-Path $here "build-deploy-web.ps1") @bdArgs
