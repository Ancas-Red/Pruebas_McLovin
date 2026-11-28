# Script auxiliar para arrancar GeoBot Áncash en MODO EDICIÓN LOCAL (con botones admin activos)
Write-Host "Iniciando backend GeoBot FastAPI (puerto 8000, modo EDICIÓN) y frontend Vite (puerto 5173)..." -ForegroundColor Green
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root'; `$env:GEOBOT_PUBLIC_READONLY='0'; & '$root\.venv\Scripts\python.exe' -m uvicorn src.backend.app.geobot_main:app --reload --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\src\frontend'; npm.cmd run dev"

Write-Host "Listo. Abre http://localhost:5173/ en tu navegador para editar en vivo." -ForegroundColor Cyan
