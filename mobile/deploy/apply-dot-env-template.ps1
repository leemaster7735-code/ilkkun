#Requires -Version 5.1
# Copy deploy/dot-env-complete.env -> .env and open Notepad (ASCII-only script)
$MobileRoot = Split-Path -Parent $PSScriptRoot
$Src = Join-Path $PSScriptRoot 'dot-env-complete.env'
$Dst = Join-Path $MobileRoot '.env'

if (-not (Test-Path -LiteralPath $Src)) {
  Write-Host "Missing template: $Src" -ForegroundColor Red
  exit 1
}

Copy-Item -LiteralPath $Src -Destination $Dst -Force
Write-Host "Copied -> $Dst" -ForegroundColor Green
Write-Host "Edit the ILKKUN_DATABASE_URL line: replace CHANGE_ME_PG_PASSWORD" -ForegroundColor Yellow
Write-Host "Guide: deploy\LOCAL-POSTGRES-SETUP-KO.txt" -ForegroundColor Cyan
Start-Process notepad.exe $Dst
