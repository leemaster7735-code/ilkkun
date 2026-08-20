#Requires -Version 5.1
<#
  Setup .env for geocode cache (ILKKUN_DATABASE_URL + NAVER_MAP_NCP_CLIENT_SECRET)

  cd C:\ilkkun\mobile
  npm run setup:geocode-env

  Korean guide (open in Notepad): deploy/WHERE-TO-FIND-ENV-VALUES-KO.txt
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

try {
  chcp 65001 | Out-Null
  [Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
  [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
} catch {
  # ignore — English prompts still readable on legacy code pages
}

$MobileRoot = Split-Path -Parent $PSScriptRoot
$Template = Join-Path $MobileRoot '.env.local-dev-complete'
$EnvFile = Join-Path $MobileRoot '.env'
$DefaultSsh = if ($env:DEPLOY_SSH_TARGET) { $env:DEPLOY_SSH_TARGET.Trim() } else { 'root@175.126.82.222' }

function Set-EnvKeyValue {
  param([string]$Path, [string]$Key, [string]$Value)
  if ($null -eq $Value) { $Value = '' }
  $lines = Get-Content -LiteralPath $Path -Encoding UTF8
  $found = $false
  $out = foreach ($line in $lines) {
    if ($line -match "^\s*$([regex]::Escape($Key))\s*=") {
      $found = $true
      "$Key=$Value"
    } else { $line }
  }
  if (-not $found) { $out += "$Key=$Value" }
  $out | Set-Content -LiteralPath $Path -Encoding UTF8
}

function Read-SshTarget {
  param([string]$Default)
  while ($true) {
    Write-Host ''
    Write-Host '  SSH login = user@server-ip   (NOT your DB password, NOT NCP secret)' -ForegroundColor DarkGray
    Write-Host "  Default: $Default" -ForegroundColor DarkGray
    $typed = Read-Host 'SSH target [Enter=default]'
    if ([string]::IsNullOrWhiteSpace($typed)) { return $Default }
    $typed = $typed.Trim()
    if ($typed -match '@') { return $typed }
    Write-Host ''
    Write-Host '  WRONG: you must type user@host (contains @).' -ForegroundColor Red
    Write-Host '  Example: root@175.126.82.222' -ForegroundColor Red
    Write-Host '  Do NOT paste DB password or NCP secret here.' -ForegroundColor Red
  }
}

Write-Host ''
Write-Host '=== Ilkkun .env setup (geocode cache) ===' -ForegroundColor Cyan
Write-Host '    Help: notepad deploy\WHERE-TO-FIND-ENV-VALUES-KO.txt' -ForegroundColor DarkGray
Write-Host ''

if (-not (Test-Path $Template)) {
  Write-Host "Missing template: $Template" -ForegroundColor Red
  exit 1
}

Copy-Item -Force $Template $EnvFile
Write-Host '[1/4] Copied .env.local-dev-complete -> .env' -ForegroundColor Green

Write-Host ''
Write-Host '[2/4] ILKKUN_DATABASE_URL (PostgreSQL)' -ForegroundColor Yellow
Write-Host '  Try read from server via SSH? [Y/n]' -ForegroundColor Yellow
$trySsh = Read-Host 'Fetch from server'
$dbUrl = ''

if ($trySsh -notmatch '^[nN]') {
  $sshTarget = Read-SshTarget -Default $DefaultSsh
  $remoteCmd = @'
for f in /var/www/ilkkun-api/.env /var/www/ilkkun-mobile/.env; do
  if [ -f "$f" ]; then grep -E '^ILKKUN_DATABASE_URL=' "$f" 2>/dev/null | head -1 && exit 0
done
exit 1
'@ -replace "`r`n", "`n"
  Write-Host ''
  Write-Host "  Connecting: ssh $sshTarget ... (enter SERVER password if asked)" -ForegroundColor DarkGray
  try {
    $raw = & ssh -o ConnectTimeout=20 $sshTarget $remoteCmd 2>&1
    $exit = $LASTEXITCODE
    if ($exit -eq 0 -and $raw) {
      $line = ($raw | Select-Object -First 1).ToString().Trim()
      $dbUrl = ($line -replace '^ILKKUN_DATABASE_URL=', '').Trim()
      Write-Host '  OK: read ILKKUN_DATABASE_URL from server.' -ForegroundColor Green
      if ($dbUrl -match '@127\.0\.0\.1:5432/') {
        Write-Host ''
        Write-Host '  From PC you need SSH tunnel (keep open in another window):' -ForegroundColor Yellow
        Write-Host "    ssh -L 5433:127.0.0.1:5432 $sshTarget" -ForegroundColor White
        $useTunnel = Read-Host 'Change port 5432 -> 5433 for tunnel? [Y/n]'
        if ($useTunnel -notmatch '^[nN]') {
          $dbUrl = $dbUrl -replace '@127\.0\.0\.1:5432/', '@127.0.0.1:5433/'
          Write-Host '  OK: using 127.0.0.1:5433' -ForegroundColor Green
        }
      }
    } else {
      Write-Host '  SSH fetch failed. Paste URL manually below.' -ForegroundColor DarkYellow
      if ($raw) { Write-Host "  ssh said: $raw" -ForegroundColor DarkYellow }
    }
  } catch {
    Write-Host "  SSH error: $($_.Exception.Message)" -ForegroundColor DarkYellow
  }
}

if (-not $dbUrl) {
  Write-Host ''
  Write-Host '  Manual: on server run:' -ForegroundColor Yellow
  Write-Host '    grep ILKKUN_DATABASE_URL /var/www/ilkkun-api/.env'
  Write-Host ''
  Write-Host '  Paste FULL line value after ILKKUN_DATABASE_URL=' -ForegroundColor Yellow
  Write-Host '  Example: postgresql://ilkkun_config:PASSWORD@127.0.0.1:5433/ilkkun'
  Write-Host '  (empty Enter = skip, edit .env later)' -ForegroundColor DarkGray
  $dbUrl = Read-Host 'ILKKUN_DATABASE_URL'
  $dbUrl = $dbUrl.Trim()
}

if ($dbUrl) {
  Set-EnvKeyValue -Path $EnvFile -Key 'ILKKUN_DATABASE_URL' -Value $dbUrl
  Write-Host '[2/4] Saved ILKKUN_DATABASE_URL' -ForegroundColor Green
} else {
  Write-Host '[2/4] ILKKUN_DATABASE_URL empty — edit top of .env later' -ForegroundColor DarkYellow
}

Write-Host ''
Write-Host '[3/4] NAVER_MAP_NCP_CLIENT_SECRET' -ForegroundColor Yellow
Write-Host '  Get from: https://console.ncloud.com'
Write-Host '  AI·NAVER API -> Application (Client ID b1vido22rz) -> Client Secret'
Write-Host '  (empty Enter = skip, edit .env later)' -ForegroundColor DarkGray
$secret = Read-Host 'NAVER_MAP_NCP_CLIENT_SECRET'
$secret = $secret.Trim()

if ($secret) {
  Set-EnvKeyValue -Path $EnvFile -Key 'NAVER_MAP_NCP_CLIENT_SECRET' -Value $secret
  Write-Host '[3/4] Saved NAVER_MAP_NCP_CLIENT_SECRET' -ForegroundColor Green
} else {
  Write-Host '[3/4] Secret empty — edit top of .env later' -ForegroundColor DarkYellow
}

Write-Host ''
Write-Host '[4/4] Next commands:' -ForegroundColor Cyan
Write-Host '  npm run migrate:geocode-cache'
Write-Host '  npm run server'
Write-Host '  npm run test:geocode-cache'
Write-Host ''
Write-Host "Done: $EnvFile" -ForegroundColor Green
Write-Host ''
