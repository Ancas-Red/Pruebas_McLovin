# Script auxiliar para arrancar GeoBot Áncash (aplicación independiente en local)
Write-Host "Iniciando backend GeoBot FastAPI (puerto 8000) y frontend Vite (puerto 5173)..." -ForegroundColor Green
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root'; & '$root\.venv\Scripts\python.exe' -m uvicorn src.backend.app.geobot_main:app --reload --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\src\frontend'; npm.cmd run dev"

Write-Host "Listo. Abre http://localhost:5173/ en tu navegador." -ForegroundColor Cyan
