# Arranca GeoBot Áncash unificado en puerto 8000 (modo solo lectura público) + Cloudflare Quick Tunnel HTTPS
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$cf = Get-Command cloudflared -ErrorAction SilentlyContinue
if ($cf) {
    $cfExe = $cf.Source
} else {
    $cfExe = Get-ChildItem "C:\Program Files*\cloudflared\cloudflared.exe" -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $cfExe) {
    Write-Host "cloudflared no encontrado. Instálalo con: winget install Cloudflare.cloudflared" -ForegroundColor Red
    exit 1
}

Write-Host "1) Iniciando servidor unificado GeoBot Áncash en http://127.0.0.1:8000 (modo público seguro)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root'; `$env:GEOBOT_PUBLIC_READONLY='1'; & '$root\.venv\Scripts\python.exe' -m uvicorn src.backend.app.geobot_main:app --host 127.0.0.1 --port 8000"

Start-Sleep -Seconds 3
Write-Host "2) Abriendo túnel público HTTPS en Cloudflare (100% gratis, sin tarjeta)..." -ForegroundColor Cyan
Write-Host "   Copia el enlace https://xxxx.trycloudflare.com que aparecerá abajo y compártelo." -ForegroundColor Yellow
Write-Host "   Para apagar el enlace público, cierra esta ventana o pulsa Ctrl+C." -ForegroundColor DarkGray
& $cfExe tunnel --url http://127.0.0.1:8000
