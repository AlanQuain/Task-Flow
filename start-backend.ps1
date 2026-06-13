# TaskFlow 后端启动脚本：自动创建虚拟环境、安装依赖并启动 FastAPI
# 数据库为 MySQL（backend/.env 配置）。若未启动，请先执行: docker compose up -d db
$ErrorActionPreference = 'Stop'
Set-Location -Path (Join-Path $PSScriptRoot 'backend')

if (-not (Test-Path '.venv')) {
    Write-Host '[TaskFlow] 创建 Python 虚拟环境...' -ForegroundColor Cyan
    python -m venv .venv
}

Write-Host '[TaskFlow] 安装后端依赖...' -ForegroundColor Cyan
& .\.venv\Scripts\python.exe -m pip install -q -r requirements.txt

Write-Host '[TaskFlow] 启动后端  http://127.0.0.1:8000  (API 文档: /docs)' -ForegroundColor Green
& .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
