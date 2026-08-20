# Diagnose admin API endpoints quickly from local PC.
#
# Usage:
#   cd C:\ilkkun\admin
#   $env:DEPLOY_SSH_TARGET = "root@175.126.82.222"   # not required, just for context
#   $env:VITE_ADMIN_API_BEARER = "<token>"           # if not set, .env is read automatically
#   npm run diagnose:admin

param(
  [string] $Origin = "",
  [string] $Bearer = ""
)

$ErrorActionPreference = "Stop"

function Read-EnvValue {
  param([string] $Path, [string] $Key)
  if (-not (Test-Path $Path)) { return "" }
  $line = Get-Content $Path -ErrorAction SilentlyContinue |
    Where-Object { $_ -and ($_ -notmatch "^\s*#") -and ($_ -match ("^\s*" + [regex]::Escape($Key) + "\s*=")) } |
    Select-Object -First 1
  if (-not $line) { return "" }
  $v = ($line -split "=", 2)[1]
  return $v.Trim().Trim('"').Trim("'")
}

if (-not $Origin.Trim()) {
  $envPath = Join-Path (Split-Path -Parent $PSScriptRoot) ".env"
  $admin = Read-EnvValue $envPath "VITE_ADMIN_API_BASE_URL"
  if (-not $admin) { $admin = Read-EnvValue $envPath "VITE_CONFIG_API_BASE_URL" }
  if (-not $admin) { $admin = "https://ilkkun.store" }
  if ($admin.EndsWith("/api")) { $admin = $admin.Substring(0, $admin.Length - 4) }
  $Origin = $admin
}

if (-not $Bearer.Trim()) {
  $envPath = Join-Path (Split-Path -Parent $PSScriptRoot) ".env"
  $Bearer = Read-EnvValue $envPath "VITE_ADMIN_API_BEARER"
}

Write-Host "========== Admin API Diagnosis ==========" -ForegroundColor Cyan
Write-Host ("Origin : {0}" -f $Origin)
$bLabel = if ($Bearer) { "(present, len " + $Bearer.Length + ")" } else { "(missing)" }
Write-Host ("Bearer : {0}" -f $bLabel)
Write-Host ""

function Test-ApiPath {
  param([string] $Path)
  $url = "$Origin$Path"
  Write-Host ("GET {0}" -f $url) -ForegroundColor Yellow
  try {
    $tmp = Join-Path $env:TEMP "ilkkun_diag_body.txt"
    $resp = curl.exe -sS -o $tmp -w "%{http_code} %{time_total}s %{size_download}B" -H ("Authorization: Bearer " + $Bearer) -H "Accept: application/json" $url
    $code = ($resp -split " ")[0]
    $body = Get-Content $tmp -ErrorAction SilentlyContinue -Raw
    if (-not $body) { $body = "" }
    if ($body.Length -gt 240) { $body = $body.Substring(0, 240) + "..." }
    Write-Host ("  -> {0}" -f $resp)
    if ($code -ne "200") {
      Write-Host ("  body: {0}" -f $body) -ForegroundColor DarkGray
    } else {
      Write-Host ("  ok  : {0}" -f $body) -ForegroundColor DarkGray
    }
  } catch {
    Write-Host ("  failed: {0}" -f $_.Exception.Message) -ForegroundColor Red
  }
  Write-Host ""
}

Test-ApiPath "/api/admin/system-overview"
Test-ApiPath "/api/admin/member-directory"
Test-ApiPath "/api/v2/messages/summary"
Test-ApiPath "/api/v2/messages/rooms"

Write-Host "401 -> match VITE_ADMIN_API_BEARER (admin .env) with ILKKUN_ADMIN_TOKEN (server .env)." -ForegroundColor DarkGray
Write-Host "502/504 -> ssh server: 'sudo systemctl status ilkkun-node; journalctl -u ilkkun-node -n 200'." -ForegroundColor DarkGray
