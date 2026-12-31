@echo off
setlocal
set "APP_DIR=%~dp0"
set "TARGET=%APP_DIR%start.bat"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$desk = [Environment]::GetFolderPath('Desktop'); $lnk = Join-Path $desk 'Hack-Ready.lnk'; $ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut($lnk); $s.TargetPath = '%TARGET%'; $s.WorkingDirectory = '%APP_DIR%'; $s.WindowStyle = 7; $s.Description = 'Launch Hack-Ready (HackPulse)'; $s.Save(); Write-Host ('Created desktop shortcut: ' + $lnk)"

echo.
echo Double-click "Hack-Ready" on your Desktop anytime to launch!
echo.
pause
