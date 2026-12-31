@echo off
setlocal
set "APP_DIR=%~dp0"
set "TARGET=%APP_DIR%start.bat"
set "SHORTCUT=%USERPROFILE%\Desktop\Hack-Ready.lnk"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut('%SHORTCUT%'); $s.TargetPath = '%TARGET%'; $s.WorkingDirectory = '%APP_DIR%'; $s.WindowStyle = 7; $s.Description = 'Launch Hack-Ready (HackPulse)'; $s.Save()"

echo.
echo Created desktop shortcut: %SHORTCUT%
echo Double-click "Hack-Ready" on your Desktop anytime to launch!
echo.
pause
