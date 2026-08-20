@echo off
chcp 65001 >nul
echo ========================================
echo   ILKKUN MOBILE - WEB + APK BUILD
echo ========================================

REM 1. Web Build
echo [1/4] Building Web...
call npm run build
if errorlevel 1 exit /b 1

REM 2. Capacitor Sync
echo [2/4] Syncing Capacitor...
call npx cap sync android
if errorlevel 1 exit /b 1

REM 3. APK Build
echo [3/4] Building APK...
cd android
call .\gradlew assembleRelease --no-daemon
cd ..
if errorlevel 1 exit /b 1

REM 4. Done
echo [4/4] Build Complete!
echo ========================================
echo  WEB: dist\
echo  APK: android\app\build\outputs\apk\release\
echo ========================================
pause
