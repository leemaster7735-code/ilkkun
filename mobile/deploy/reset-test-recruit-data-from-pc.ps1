# PC PowerShell → Linux 서버에서 초기화 (WSL 불필요)
#
#   cd C:\ilkkun\mobile
#   .\deploy\reset-test-recruit-data-from-pc.ps1
#   .\deploy\reset-test-recruit-data-from-pc.ps1 -Apply
#
# 선행: npm run ship:production -- -SkipWeb  로 server 스크립트를 서버에 배포

param(
  [Parameter(Mandatory = $false)]
  [string]$Target = '',
  [string]$RemotePath = '/var/www/ilkkun-mobile',
  [switch]$Apply,
  [ValidateSet('recruit', 'mh', 'all-jobs')]
  [string]$Scope = 'recruit'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
. (Join-Path $root 'scripts\ps-console-utf8.ps1')
Initialize-IlkkunConsoleUtf8

. (Join-Path $root 'scripts\resolve-deploy-target.ps1')
$Target = Get-IlkkunDeployTarget -ExplicitTarget $Target

$sh = Join-Path $PSScriptRoot 'reset-test-recruit-data.sh'
if (-not (Test-Path $sh)) {
  Write-Error "Missing: $sh"
}

$sr = New-Object System.IO.StreamReader($sh, [System.Text.UTF8Encoding]::new($false), $true)
$raw = $sr.ReadToEnd()
$sr.Close()
$raw = $raw.TrimStart([char]0xFEFF)
$raw = $raw -replace "`r`n", "`n" -replace "`r", "`n"

$header = @"
export ILKKUN_MOBILE_ROOT='$RemotePath'
export SCOPE='$Scope'
"@
$raw = $header + "`n" + $raw

$utf8 = New-Object System.Text.UTF8Encoding $false
$b64 = [Convert]::ToBase64String($utf8.GetBytes($raw))

$applyArg = if ($Apply) { '--apply' } else { '' }
Write-Host ">>> ssh $Target ($RemotePath, reset-test-recruit-data.sh $applyArg, SCOPE=$Scope)`n" -ForegroundColor Cyan
ssh $Target "echo $b64 | base64 -d | bash -s -- $applyArg"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if (-not $Apply) {
  Write-Host ""
  Write-Host "Apply on server:" -ForegroundColor Yellow
  Write-Host "  .\deploy\reset-test-recruit-data-from-pc.ps1 -Apply" -ForegroundColor Yellow
}
