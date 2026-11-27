@echo off
setlocal
powershell.exe -NoProfile -File "%~dp0infra\scripts\native-demo.ps1" -Action Start %*
if errorlevel 1 (
  echo Demo failed. See .runtime logs and SETUP.md.
  pause
  exit /b 1
)
pause
