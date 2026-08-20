# Admin API — 접수번호 기준 유령 글·연결 MH 삭제 (SSH 불필요, PS 5.1 호환)
#
#   $env:ILKKUN_ADMIN_TOKEN = '<운영 Node .env 와 동일>'
#   .\deploy\purge-receipt-admin-api.ps1 -Receipt 20260522-L3PAVL
#   .\deploy\purge-receipt-admin-api.ps1 -Receipt 20260522-L3PAVL -Apply
#
param(
  [Parameter(Mandatory = $false)]
  [string]$Receipt = '20260522-L3PAVL',
  [string]$ApiBase = 'https://ilkkun.store/api',
  [string]$AdminToken = '',
  [switch]$Apply
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
. (Join-Path $root 'scripts\ps-console-utf8.ps1')
Initialize-IlkkunConsoleUtf8
. (Join-Path $root 'scripts\ilkkun-invoke-api.ps1')

$token = [string]$AdminToken
if (-not $token.Trim()) { $token = [string]$env:ILKKUN_ADMIN_TOKEN }
$token = $token.Trim()
if (-not $token) {
  Write-Error 'ILKKUN_ADMIN_TOKEN 이 비어 있습니다. 운영 서버 .env 의 값과 동일하게 설정하세요.'
}

$base = $ApiBase.TrimEnd('/')
$uri = "$base/admin/jobs/purge-by-listing-receipt"
$headers = @{
  Authorization          = "Bearer $token"
  'X-Ilkkun-Admin-Token' = $token
  'Content-Type'         = 'application/json'
}
$bodyObj = @{
  listingReceiptNo = [string]$Receipt
  dryRun           = -not $Apply.IsPresent
}
$body = $bodyObj | ConvertTo-Json -Compress

Write-Host ">>> POST $uri" -ForegroundColor Cyan
Write-Host "    receipt=$Receipt dryRun=$($bodyObj.dryRun)" -ForegroundColor DarkGray

$r = Invoke-IlkkunApi -Uri $uri -Method POST -Headers $headers -Body $body
Write-Host "Status: $($r.StatusCode)" -ForegroundColor $(if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 300) { 'Green' } else { 'Red' })
$json = ConvertFrom-IlkkunApiJson -Content $r.Content
if ($json) {
  $json | ConvertTo-Json -Depth 8
} else {
  Write-Host $r.Content
}

if ($r.StatusCode -lt 200 -or $r.StatusCode -ge 300) { exit 1 }
if (-not $Apply) {
  Write-Host ''
  Write-Host '실제 삭제:' -ForegroundColor Yellow
  Write-Host "  .\deploy\purge-receipt-admin-api.ps1 -Receipt $Receipt -Apply" -ForegroundColor Yellow
}
