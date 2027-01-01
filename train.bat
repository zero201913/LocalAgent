@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
if not exist ".venv\Scripts\python.exe" (
  py -3.12 -m venv .venv || python -m venv .venv || goto fail
)
".venv\Scripts\python.exe" -c "import sklearn; assert sklearn.__version__=='1.8.0'" 2>nul || ".venv\Scripts\python.exe" -m pip install -r requirements.txt || goto fail
".venv\Scripts\python.exe" train.py || goto fail
echo Model updated. Reload index.html to use it.
pause
exit /b 0
:fail
echo Training failed. Check Python 3.12 and package installation above.
pause
exit /b 1
