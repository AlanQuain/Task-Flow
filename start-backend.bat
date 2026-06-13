@echo off
rem TaskFlow 后端启动脚本 (cmd 版)
cd /d "%~dp0backend"

if not exist ".venv" (
    echo [TaskFlow] Creating Python venv...
    python -m venv .venv
)

echo [TaskFlow] Installing backend dependencies...
".venv\Scripts\python.exe" -m pip install -q -r requirements.txt

echo [TaskFlow] Backend running at http://127.0.0.1:8000  (docs at /docs)
".venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
