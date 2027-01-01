@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
if not exist ".venv\Scripts\python.exe" (
  py -3.12 -m venv .venv || python -m venv .venv || goto fail
)
".venv\Scripts\python.exe" -c "import playwright" 2>nul || ".venv\Scripts\python.exe" -m pip install playwright || goto fail
".venv\Scripts\python.exe" browser_check.py || goto fail
".venv\Scripts\python.exe" browser_check.py --external || goto fail
pause
exit /b 0
:fail
echo Check failed. Check Python 3.12, Playwright and Microsoft Edge.
pause
exit /b 1
