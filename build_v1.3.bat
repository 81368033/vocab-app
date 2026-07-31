@echo off
echo === Building vocab-app v1.3 (Letter-by-Letter Spelling) ===

cd /d C:\workspace\vocab-gzh

echo.
echo [1/3] Syncing Capacitor...
call npx cap sync android
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: cap sync failed
    pause
    exit /b 1
)

echo.
echo [2/3] Building APK...
cd android
call gradlew assembleDebug
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: build failed
    cd ..
    pause
    exit /b 1
)
cd ..

echo.
echo [3/3] Copying APK to release...
copy android\app\build\outputs\apk\debug\app-debug.apk release\vocab-app-v1.3-debug.apk

echo.
echo === BUILD COMPLETE ===
echo APK: release\vocab-app-v1.3-debug.apk
dir release\vocab-app-v*.apk

pause
