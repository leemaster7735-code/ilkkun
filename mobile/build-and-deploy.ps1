#!/usr/bin/env pwsh
# Build & Deploy Script for Ilkkun Mobile (Web + APK)
# Usage: .\build-and-deploy.ps1 [-SkipWeb] [-SkipApk] [-SkipDeploy]

param(
    [switch]$SkipWeb,
    [switch]$SkipApk,
    [switch]$SkipDeploy,
    [string]$DeployTarget = "production"
)

$ErrorActionPreference = "Stop"
$startTime = Get-Date

function Write-Step {
    param([string]$Message)
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host "  $Message" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
}

function Write-Ok {
    param([string]$Message)
    Write-Host "[OK] $Message" -ForegroundColor Green
}

function Write-Fail {
    param([string]$Message)
    Write-Host "[X] $Message" -ForegroundColor Red
}

try {
    # 1. Environment check
    Write-Step "1. Environment check"

    if (-not (Test-Path "package.json")) {
        throw "package.json not found. Run this script from the mobile directory."
    }

    $nodeVersion = node --version
    Write-Host "Node.js: $nodeVersion"

    # 2. Dependency check
    Write-Step "2. Dependency check"
    if (-not (Test-Path "node_modules")) {
        Write-Host "node_modules not found. Running npm ci..."
        npm ci
    } else {
        Write-Ok "node_modules exists"
    }

    # 3. Lint
    Write-Step "3. Code quality check"
    npm run lint 2>$null
    if ($LASTEXITCODE -eq 0) {
        Write-Ok "Lint passed"
    } else {
        Write-Warning "Lint issues found (continuing...)"
    }

    # 4. Web build
    if (-not $SkipWeb) {
        Write-Step "4. Web build (Vite)"
        npm run build
        Write-Ok "Web build completed - dist/ folder ready"

        if (-not (Test-Path "dist\index.html")) {
            throw "Build verification failed: index.html not found in dist/"
        }
        Write-Ok "Build verification passed"
    } else {
        Write-Host "[SKIP] Web build skipped"
    }

    # 5. Capacitor sync + APK build
    if (-not $SkipApk) {
        Write-Step "5. Android Capacitor sync"
        npx cap sync android
        Write-Ok "Capacitor sync completed"

        Write-Step "6. APK build (Gradle)"
        $androidPath = Join-Path $PWD "android"
        if (-not (Test-Path $androidPath)) {
            throw "Android directory not found. Run 'npx cap add android' first."
        }

        Push-Location $androidPath
        try {
            .\gradlew assembleRelease --no-daemon
            if ($LASTEXITCODE -ne 0) {
                throw "Gradle build failed"
            }
            Write-Ok "APK build completed"

            $apkPath = "app\build\outputs\apk\release\app-release.apk"
            $fullApkPath = Join-Path $PWD $apkPath

            if (Test-Path $fullApkPath) {
                Write-Ok "APK created: $fullApkPath"
                $apkSize = (Get-Item $fullApkPath).Length / 1MB
                Write-Host "APK Size: $([math]::Round($apkSize, 2)) MB" -ForegroundColor Yellow
            } else {
                Write-Warning "APK file not found at expected path"
            }
        } finally {
            Pop-Location
        }
    } else {
        Write-Host "[SKIP] APK build skipped"
    }

    # 7. Web deploy
    if (-not $SkipDeploy) {
        Write-Step "7. Web deploy"

        switch ($DeployTarget) {
            "production" {
                Write-Host "Deploying to production..."
                if (Test-Path ".\deploy-web.ps1") {
                    .\deploy-web.ps1
                } else {
                    Write-Warning "No deploy script found. Skipping deployment."
                    Write-Host "Deploy the 'dist/' folder manually to your server."
                }
            }
            default {
                Write-Warning "Unknown deploy target: $DeployTarget"
            }
        }

        Write-Ok "Web deployment step completed"
    } else {
        Write-Host "[SKIP] Web deployment skipped"
    }

    # 8. Summary
    Write-Step "8. Summary"
    $endTime = Get-Date
    $duration = $endTime - $startTime

    $webMark = if (-not $SkipWeb) { "[OK]" } else { "[SKIP]" }
    $apkMark = if (-not $SkipApk) { "[OK]" } else { "[SKIP]" }
    $deployMark = if (-not $SkipDeploy) { "[OK]" } else { "[SKIP]" }

    Write-Host "========================================" -ForegroundColor Green
    Write-Host "  BUILD & DEPLOY COMPLETED" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "Duration: $([math]::Round($duration.TotalMinutes, 2)) minutes" -ForegroundColor White
    Write-Host "Web Build:  $webMark" -ForegroundColor White
    Write-Host "APK Build:  $apkMark" -ForegroundColor White
    Write-Host "Web Deploy: $deployMark" -ForegroundColor White

    if (-not $SkipWeb) {
        Write-Host "`nWeb Output: $(Join-Path $PWD 'dist')" -ForegroundColor Cyan
    }
    if (-not $SkipApk) {
        Write-Host "APK Output: $(Join-Path $PWD 'android\app\build\outputs\apk\release')" -ForegroundColor Cyan
    }

} catch {
    Write-Fail "Build failed: $_"
    exit 1
}
