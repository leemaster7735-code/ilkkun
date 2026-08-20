# PC → 운영 서버: 접수번호(listingReceiptNo) 기준 구인·MH 행 완전 삭제
#
#   cd C:\ilkkun\mobile
#   .\deploy\purge-receipt-from-pc.ps1 -Receipt 20260522-L3PAVL
#   .\deploy\purge-receipt-from-pc.ps1 -Receipt 20260522-L3PAVL -Apply
#
param(
  [Parameter(Mandatory = $false)]
  [string]$Receipt = '20260522-L3PAVL',
  [string]$Target = '',
  [switch]$Apply
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
. (Join-Path $root 'scripts\ps-console-utf8.ps1')
Initialize-IlkkunConsoleUtf8
. (Join-Path $root 'scripts\resolve-deploy-target.ps1')
$Target = Get-IlkkunDeployTarget -ExplicitTarget $Target

$dry = if ($Apply) { '0' } else { '1' }
$confirm = if ($Apply) { 'CONFIRM_PURGE=by-receipt ' } else { '' }

Write-Host ">>> ssh $Target — purge listingReceiptNo=$Receipt (DRY_RUN=$dry)`n" -ForegroundColor Cyan
$cmd = "cd /var/www/ilkkun-mobile && LISTING_RECEIPT_NO=$Receipt DRY_RUN=$dry ${confirm}node server/scripts/purge-job-by-receipt.mjs"
ssh -o ConnectTimeout=15 $Target $cmd
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if (-not $Apply) {
  Write-Host ""
  Write-Host "실제 삭제:" -ForegroundColor Yellow
  Write-Host "  .\deploy\purge-receipt-from-pc.ps1 -Receipt $Receipt -Apply" -ForegroundColor Yellow
}
