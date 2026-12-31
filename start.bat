@echo off
title Hack-Ready (HackPulse)
setlocal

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
echo Keep this window open while using the app.
echo.
start "" http://localhost:3000
node .\node_modules\next\dist\bin\next dev -H 0.0.0.0 -p 3000
