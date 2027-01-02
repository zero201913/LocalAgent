@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" -c "import sklearn" 2>nul && goto venv
)
python lab.py --open
goto end
:venv
".venv\Scripts\python.exe" lab.py --open
:end
if errorlevel 1 pause
