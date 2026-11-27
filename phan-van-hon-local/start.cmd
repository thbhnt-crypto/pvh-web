@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" -X utf8 scripts\run_local.py %*
) else if exist "D:\DICH\re-toolkit\runtimes\python\Scripts\python.exe" (
  "D:\DICH\re-toolkit\runtimes\python\Scripts\python.exe" -X utf8 scripts\run_local.py %*
) else (
  py -3.12 -X utf8 scripts\run_local.py %*
)
if errorlevel 1 pause
