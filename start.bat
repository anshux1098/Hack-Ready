@echo off
title Hack-Ready (HackPulse)
setlocal

REM Ensure we run inside the project folder
cd /d "%~dp0"

REM Prefer Node 24 installed at standard Windows path if nvm points to an older version
if exist "C:\Program Files\nodejs\node.exe" (
  set "PATH=C:\Program Files\nodejs;%PATH%"
)

if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
)

REM Build once for instant startup (skip on subsequent launches)
if not exist ".next\BUILD_ID" (
  echo First-time setup: building Hack-Ready for fast launches...
  node .\node_modules\next\dist\bin\next build
  if errorlevel 1 (
    echo Build failed. Press any key to close.
    pause >nul
    exit /b 1
  )
)

echo Starting Hack-Ready at http://localhost:3000 ...

REM Open the browser immediately once the lightweight API responds
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "$url = 'http://localhost:3000'; $probe = 'http://localhost:3000/api/settings'; for ($i = 0; $i -lt 40; $i++) { try { $r = Invoke-WebRequest -Uri $probe -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { break } } catch { Start-Sleep -Milliseconds 250 } }; Start-Process $url"

node .\node_modules\next\dist\bin\next start -H 0.0.0.0 -p 3000
if errorlevel 1 (
  echo.
  echo Hack-Ready stopped with an error. Press any key to close.
  pause >nul
)
