@echo off
setlocal
pushd "%~dp0" || (pause & exit /b 1)
node.exe server.mjs --open
if errorlevel 1 (
  echo The author workspace could not start. See the error above.
  pause
  popd
  exit /b 1
)
popd
