#Requires -Version 5.1
<#
  Reset LOCAL PostgreSQL 'postgres' password to match .env (default A2f56808).
  Uses temporary pg_hba.conf 'trust' method, then restores it.

  Run (auto-elevates to Administrator):
    powershell -ExecutionPolicy Bypass -File deploy\reset-local-postgres-password.ps1

  Or via npm:
    npm run reset:local-pg-pass
#>
param(
  [string]$NewPassword = 'A2f56808',
  [string]$PgBin = 'C:\Program Files\PostgreSQL\16\bin',
  [string]$PgData = 'C:\Program Files\PostgreSQL\16\data',
  [string]$Service = 'postgresql-x64-16'
)
$ErrorActionPreference = 'Stop'

# --- Self-elevate to Administrator ---
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Write-Host 'Requesting Administrator rights...' -ForegroundColor Yellow
  $psi = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -NewPassword `"$NewPassword`""
  Start-Process powershell -Verb RunAs -ArgumentList $psi
  exit
}

$hba = Join-Path $PgData 'pg_hba.conf'
$backup = Join-Path $PgData 'pg_hba.conf.ilkkun-bak'
$psql = Join-Path $PgBin 'psql.exe'

if (-not (Test-Path -LiteralPath $hba)) { Write-Host "Not found: $hba" -ForegroundColor Red; exit 1 }
if (-not (Test-Path -LiteralPath $psql)) { Write-Host "Not found: $psql" -ForegroundColor Red; exit 1 }

Write-Host '[1/6] Backup pg_hba.conf' -ForegroundColor Cyan
Copy-Item -LiteralPath $hba -Destination $backup -Force

try {
  Write-Host '[2/6] Set temporary trust auth' -ForegroundColor Cyan
  $orig = Get-Content -LiteralPath $hba
  $trust = foreach ($line in $orig) {
    if ($line -match '^\s*#' -or $line -match '^\s*$') { $line }
    elseif ($line -match '^\s*(local|host)\s') { $line -replace '(scram-sha-256|md5|password|peer|ident|trust)\s*$', 'trust' }
    else { $line }
  }
  $trust | Set-Content -LiteralPath $hba -Encoding ASCII

  Write-Host '[3/6] Restart service' -ForegroundColor Cyan
  Restart-Service -Name $Service -Force
  Start-Sleep -Seconds 3

  Write-Host '[4/6] ALTER USER postgres PASSWORD' -ForegroundColor Cyan
  & $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -c "ALTER USER postgres WITH PASSWORD '$NewPassword';"
  if ($LASTEXITCODE -ne 0) { throw "ALTER USER failed (exit $LASTEXITCODE)" }
}
finally {
  Write-Host '[5/6] Restore pg_hba.conf' -ForegroundColor Cyan
  Copy-Item -LiteralPath $backup -Destination $hba -Force
  Restart-Service -Name $Service -Force
  Start-Sleep -Seconds 3
}

Write-Host '[6/6] Verify new password' -ForegroundColor Cyan
$env:PGPASSWORD = $NewPassword
& $psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -c 'SELECT current_user;'
if ($LASTEXITCODE -eq 0) {
  Write-Host ''
  Write-Host "OK: postgres password set to: $NewPassword" -ForegroundColor Green
  Write-Host 'Next: cd C:\ilkkun\mobile ; npm run migrate:geocode-cache' -ForegroundColor Cyan
} else {
  Write-Host 'Verify failed. Check service status.' -ForegroundColor Red
}
Write-Host ''
Write-Host 'Press Enter to close...'
Read-Host | Out-Null
