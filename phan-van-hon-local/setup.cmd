@echo off
setlocal
cd /d "%~dp0"
py -3.12 -m venv .venv
if errorlevel 1 goto failed
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 goto failed
echo Python dependencies installed. Run start.cmd to open the local project.
exit /b 0
:failed
echo Setup failed. Check Python 3.12 and your network connection.
pause
exit /b 1
