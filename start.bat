@echo off
title Hack-Ready (HackPulse)
setlocal

REM Ensure we run inside the project folder
cd /d "%~dp0"

REM Prefer Node 24 installed at standard Windows path if nvm points to an older version
if exist "C:\Program Files\nodejs\node.exe" (
  set "PATH=C:\Program Files\nodejs;%PATH%"
)

node -v
if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
)

echo.
echo Starting Hack-Ready at http://localhost:3000 ...
echo Keep this window open (minimized is fine) while using the app.
echo.

REM Open the browser ONLY after port 3000 is actually listening
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "$url = 'http://localhost:3000'; for ($i = 0; $i -lt 60; $i++) { try { $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -ge 200) { break } } catch { Start-Sleep -Milliseconds 500 } }; Start-Process $url"

node .\node_modules\next\dist\bin\next dev -H 0.0.0.0 -p 3000
if errorlevel 1 (
  echo.
  echo Hack-Ready stopped with an error. Press any key to close.
  pause >nul
)
