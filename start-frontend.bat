@echo off
rem TaskFlow 前端启动脚本 (cmd 版)
cd /d "%~dp0frontend"

if not exist "node_modules" (
    echo [TaskFlow] Installing frontend dependencies...
    call npm install --no-fund --no-audit
)

echo [TaskFlow] Frontend running at http://localhost:5173
call npm run dev
