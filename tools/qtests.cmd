@echo off
rem Test runner the worker agents are allowed to call: typecheck + unit tests + CLI dry run.
rem The demo prompt is piped from a UTF-8 fixture because cmd misparses non-ASCII batch lines.
cd /d "%~dp0.."
set "PATH=E:\Tools\nodejs;%PATH%"
call npm run typecheck || exit /b 1
call npm test || exit /b 1
node src/cli/sya.ts --dry --cards tests/fixtures/cards < tests/fixtures/demo-prompt.txt
