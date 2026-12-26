@echo off
setlocal

cd /d "%~dp0"

python -c "from PIL import Image; im=Image.open(r'%~dp0MV-LED GOLD SK.jpeg').convert('RGBA'); im.save(r'%~dp0mv-logo.ico', format='ICO', sizes=[(16,16),(32,32),(48,48),(64,64),(128,128),(256,256)])" >nul 2>&1

powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$ws=New-Object -ComObject WScript.Shell; $shortcut=$ws.CreateShortcut([Environment]::GetFolderPath('Desktop')+'\MASTER VAPE.lnk'); $shortcut.TargetPath='%~dp0autostart.bat'; $shortcut.WorkingDirectory='%~dp0'; $shortcut.IconLocation='%~dp0mv-logo.ico'; $shortcut.Description='MASTER VAPE'; $shortcut.Save()"

start "MASTER VAPE Server" /min cmd /k "npm run dev"

timeout /t 4 /nobreak >nul

set "APP_URL=http://localhost:3000"
set "CHROME_X86=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
set "EDGE_X86=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"

if exist "%CHROME%" (
    start "" "%CHROME%" --start-maximized "%APP_URL%"
) else if exist "%CHROME_X86%" (
    start "" "%CHROME_X86%" --start-maximized "%APP_URL%"
) else if exist "%EDGE%" (
    start "" "%EDGE%" --start-maximized "%APP_URL%"
) else if exist "%EDGE_X86%" (
    start "" "%EDGE_X86%" --start-maximized "%APP_URL%"
) else (
    start "" "%APP_URL%"
)

endlocal
