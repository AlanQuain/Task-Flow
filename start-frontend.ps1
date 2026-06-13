# TaskFlow 前端启动脚本：自动安装依赖并启动 Vite 开发服务器
$ErrorActionPreference = 'Stop'
Set-Location -Path (Join-Path $PSScriptRoot 'frontend')

if (-not (Test-Path 'node_modules')) {
    Write-Host '[TaskFlow] 安装前端依赖...' -ForegroundColor Cyan
    npm install --no-fund --no-audit
}

Write-Host '[TaskFlow] 启动前端  http://localhost:5173' -ForegroundColor Green
npm run dev
