@echo off
cd /d "%~dp0"
set "PYTHONUTF8=1"
if exist "runtime\python.exe" ("runtime\python.exe" start_submission.py) else (py -3.12 start_submission.py)
if errorlevel 1 pause
