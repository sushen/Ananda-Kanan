@echo off
cd /d "%~dp0"
set "OPEN_AUTHOR=1"
call npm.cmd start
if errorlevel 1 pause
