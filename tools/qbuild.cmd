@echo off
rem Build runner the worker agents are allowed to call: bundle cards + extension.
cd /d "%~dp0.."
set "PATH=E:\Tools\nodejs;%PATH%"
call npm run build:ext
