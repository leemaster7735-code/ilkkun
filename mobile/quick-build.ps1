#!/usr/bin/env pwsh
# Quick Build Script - for npm scripts

param(
    [switch]$WebOnly,
    [switch]$ApkOnly
)

$ErrorActionPreference = "Stop"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  ILKKUN MOBILE - QUICK BUILD" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# Check dependencies
if (-not (Test-Path "node_modules")) {
    Write-Host "Installing dependencies..." -ForegroundColor Yellow
    npm ci
}

if ($ApkOnly) {
    Write-Host "`n[1/3] Building Web Assets..." -ForegroundColor Yellow
    npm run build

    Write-Host "`n[2/3] Syncing Capacitor..." -ForegroundColor Yellow
    npx cap sync android

    Write-Host "`n[3/3] Building APK..." -ForegroundColor Yellow
    Push-Location android
    .\gradlew assembleRelease --no-daemon
    Pop-Location

    Write-Host "`n[OK] APK Build Complete!" -ForegroundColor Green
    Write-Host "  Output: android\app\build\outputs\apk\release\app-release.apk" -ForegroundColor Cyan
}
elseif ($WebOnly) {
    Write-Host "`n[1/1] Building Web..." -ForegroundColor Yellow
    npm run build

    Write-Host "`n[OK] Web Build Complete!" -ForegroundColor Green
    Write-Host "  Output: dist\" -ForegroundColor Cyan
}
else {
    # Full Build
    Write-Host "`n[1/4] Building Web..." -ForegroundColor Yellow
    npm run build

    Write-Host "`n[2/4] Syncing Capacitor..." -ForegroundColor Yellow
    npx cap sync android

    Write-Host "`n[3/4] Building APK..." -ForegroundColor Yellow
    Push-Location android
    .\gradlew assembleRelease --no-daemon
    Pop-Location

    Write-Host "`n[4/4] Verifying Builds..." -ForegroundColor Yellow
    $webOk = Test-Path "dist\index.html"
    $apkOk = Test-Path "android\app\build\outputs\apk\release\app-release.apk"

    $webMark = if ($webOk) { "[OK]" } else { "[X]" }
    $apkMark = if ($apkOk) { "[OK]" } else { "[X]" }

    Write-Host "`n========================================" -ForegroundColor Green
    Write-Host "  BUILD COMPLETE" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "  Web: $webMark dist\" -ForegroundColor White
    Write-Host "  APK: $apkMark android\app\build\outputs\apk\release\" -ForegroundColor White
}

Write-Host ""
