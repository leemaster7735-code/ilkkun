# Zip dist (index.html, assets/, styles/, ...)
#   npm run pack:web       -> build then zip
#   npm run pack:web:dist  -> zip dist only (SkipBuild)

param(
  [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "ps-console-utf8.ps1")
Initialize-IlkkunConsoleUtf8

Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not $SkipBuild) {
  Write-Host ">>> npm run build" -ForegroundColor Cyan
  npm run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
else {
  Write-Host ">>> SkipBuild: zipping existing dist/ (no npm run build)" -ForegroundColor Cyan
}

$dist = Join-Path (Get-Location) "dist"
if (-not (Test-Path (Join-Path $dist "index.html"))) {
  Write-Error "Missing dist/index.html"
}

Start-Sleep -Seconds 1
$stamp = [DateTime]::UtcNow.ToString("yyyyMMddHHmmssfff")
$tempPack = Join-Path $env:TEMP "ilkkun-web-pack-$stamp"
$zipName = "ilkkun-web-dist.zip"
$out = Join-Path (Get-Location) $zipName
$tempZip = Join-Path $env:TEMP "ilkkun-web-dist-$stamp.zip"

Write-Host ">>> copy dist -> $tempPack" -ForegroundColor Cyan
New-Item -ItemType Directory -Path $tempPack -Force | Out-Null
try {
  Copy-Item -Path (Join-Path $dist "*") -Destination $tempPack -Recurse -Force
  Write-Host ">>> $zipName (tar -a, Linux-friendly paths)" -ForegroundColor Cyan
  if (Test-Path $tempZip) { Remove-Item $tempZip -Force -ErrorAction SilentlyContinue }
  & tar.exe -a -c -f $tempZip -C $tempPack .
  if ($LASTEXITCODE -ne 0) {
    Write-Error "tar.exe failed (exit $LASTEXITCODE). Windows 10+ built-in tar required."
  }

  $placed = $false
  for ($attempt = 1; $attempt -le 6; $attempt++) {
    try {
      Copy-Item -Path $tempZip -Destination $out -Force -ErrorAction Stop
      $placed = $true
      break
    }
    catch {
      if ($attempt -lt 6) {
        Write-Host ">>> zip locked, retry $attempt/5..." -ForegroundColor DarkYellow
        Start-Sleep -Milliseconds 700
      }
    }
  }
  if (-not $placed) {
    $fallback = Join-Path (Get-Location) "ilkkun-web-dist.$stamp.zip"
    Copy-Item -Path $tempZip -Destination $fallback -Force
    Write-Host ">>> WARN: $zipName is locked (Explorer/IDE/antivirus?). Wrote $fallback" -ForegroundColor Yellow
    Write-Host "    Close the lock or run deploy with that file copied to $zipName" -ForegroundColor DarkGray
    exit 1
  }
}
finally {
  Remove-Item -Path $tempPack -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -Path $tempZip -Force -ErrorAction SilentlyContinue
}

Write-Host ">>> done: $out" -ForegroundColor Green
Write-Host "    Next: npm run deploy:web -- -Target root@HOST  (or ship:web)" -ForegroundColor DarkGray
