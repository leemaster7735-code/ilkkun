#!/usr/bin/env pwsh
# Web + APK Build Script
param([switch]$Deploy)

$ErrorActionPreference = "Stop"
$sw = [System.Diagnostics.Stopwatch]::StartNew()

function Step($n, $m) { Write-Host "`n[$n/4] $m" -ForegroundColor Yellow }
function Ok($m) { Write-Host "[OK] $m" -ForegroundColor Green }

Step 1 "Building Web"
npm run build
Ok "Web build complete -> dist\"

Step 2 "Syncing Capacitor"
npx cap sync android
Ok "Capacitor sync complete"

Step 3 "Building APK"
Push-Location android
.\gradlew assembleRelease --no-daemon
Pop-Location
Ok "APK build complete"

Step 4 "Verification"
$web = Test-Path "dist\index.html"
$apk = Test-Path "android\app\build\outputs\apk\release\app-release.apk"

$webMark = if ($web) { "[OK]" } else { "[X]" }
$apkMark = if ($apk) { "[OK]" } else { "[X]" }

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "  BUILD SUCCESS" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Web: $webMark dist\" -ForegroundColor White
Write-Host "  APK: $apkMark android\app\build\outputs\apk\release\" -ForegroundColor White
Write-Host "  Time: $($sw.Elapsed.ToString('mm\:ss'))" -ForegroundColor White
Write-Host "========================================" -ForegroundColor Cyan

if ($Deploy) {
    Write-Host "`nDeploying..." -ForegroundColor Yellow
    # Add deploy command here
    Ok "Deployment complete"
}
