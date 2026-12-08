@echo off
rem Build the extension and run the real-browser e2e test (fake model server, no API key).
cd /d "%~dp0.."
set "PATH=E:\Tools\nodejs;%PATH%"
set "PLAYWRIGHT_BROWSERS_PATH=E:\Tools\ms-playwright"
call npm run build:ext || exit /b 1
node tests/e2e/extension.e2e.mjs "%~dp0..\test-results\e2e"
