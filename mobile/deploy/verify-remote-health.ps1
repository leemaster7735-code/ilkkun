#requires -Version 5.1
<#
  배포 후 원격 Node API 헬스·심부름 배차 스키마 확인
#>
param(
  [string]$Target = "",
  [string]$HealthBase = "https://ilkkun.store"
)

$ErrorActionPreference = "Stop"
. (Join-Path (Split-Path $PSScriptRoot -Parent) "scripts\ps-console-utf8.ps1")
Initialize-IlkkunConsoleUtf8

. (Join-Path (Split-Path $PSScriptRoot -Parent) "scripts\resolve-deploy-target.ps1")
$Target = Get-IlkkunDeployTarget -ExplicitTarget $Target

$checks = @(
  @{ Name = "node-health"; Url = "$HealthBase/api/health" },
  @{ Name = "errand-dispatch-health"; Url = "$HealthBase/api/errand/dispatch/health" }
)

$fail = 0
foreach ($c in $checks) {
  Write-Host ">>> GET $($c.Url)" -ForegroundColor Cyan
  try {
    $resp = Invoke-RestMethod -Uri $c.Url -Method Get -TimeoutSec 20
    $json = $resp | ConvertTo-Json -Compress -Depth 5
    Write-Host ("    OK: {0}" -f $json) -ForegroundColor Green
  } catch {
    Write-Host ("    FAIL: {0}" -f $_.Exception.Message) -ForegroundColor Red
    $fail++
  }
}

if ($fail -gt 0) {
  Write-Host "`nVERIFY_HEALTH_WARN: $fail check(s) failed (nginx/SSL/Node 확인)`n" -ForegroundColor Yellow
  exit 1
}

Write-Host "`n>>> VERIFY_HEALTH_OK`n" -ForegroundColor Green
