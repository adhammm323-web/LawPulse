@echo off
rem Starts the Law Pulse NER model service on http://127.0.0.1:8000 (keep this window open).
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo The Python environment is missing. See README.md, section "First time".
  pause
  exit /b 1
)
".venv\Scripts\python.exe" main.py
pause
