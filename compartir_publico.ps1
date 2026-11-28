# Arranca GeoBot Áncash unificado en puerto 8000 (modo público seguro) + Cloudflare Quick Tunnel HTTPS
# Ventaja: SIN pantalla intermedia "Visit Site" (entra directo en Opera GX, Brave, Chrome, Safari y móvil).
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

# Cerrar túneles previos si quedaron abiertos
Get-Process -Name cloudflared,ngrok -ErrorAction SilentlyContinue | Stop-Process -Force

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

# Arrancar FastAPI unificado en puerto 8000 (modo público seguro) si no está corriendo
$portBusy = Test-NetConnection -ComputerName 127.0.0.1 -Port 8000 -InformationLevel Quiet -WarningAction SilentlyContinue
if (-not $portBusy) {
    Write-Host "1) Iniciando servidor GeoBot Áncash en http://127.0.0.1:8000 (modo público seguro)..." -ForegroundColor Green
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root'; `$env:GEOBOT_PUBLIC_READONLY='1'; & '$root\.venv\Scripts\python.exe' -m uvicorn src.backend.app.geobot_main:app --host 127.0.0.1 --port 8000"
    Start-Sleep -Seconds 3
} else {
    Write-Host "1) Servidor en puerto 8000 ya está corriendo." -ForegroundColor Green
}

Write-Host "2) Abriendo túnel público HTTPS en Cloudflare (100% gratis, sin pantalla intermedia)..." -ForegroundColor Cyan
Write-Host "   Espera ~5 segundos y aparecerá tu enlace en verde (también se copiará al portapapeles)." -ForegroundColor Yellow
Write-Host ""

$urlMostrada = $false
& $cfExe tunnel --url http://127.0.0.1:8000 --no-autoupdate 2>&1 | ForEach-Object {
    $line = $_.ToString()
    if (-not $urlMostrada -and $line -match '(https://[a-z0-9-]+\.trycloudflare\.com)') {
        $url = $Matches[1]
        $urlMostrada = $true
        try { Set-Clipboard -Value $url } catch {}
        Write-Host ""
        Write-Host "========================================================================" -ForegroundColor Green
        Write-Host "  ENLACE PUBLICO LISTO (ya copiado al portapapeles - solo haz Ctrl+V):" -ForegroundColor Green
        Write-Host ""
        Write-Host "    Publico (compartir): $url" -ForegroundColor Yellow
        Write-Host "    Local (tu laptop):   http://localhost:8000/" -ForegroundColor Cyan
        Write-Host ""
        Write-Host "  (Entra directo en Opera GX, Chrome, Edge, Safari y celular)" -ForegroundColor Cyan
        Write-Host "  Para APAGAR todo: cierra estas 2 ventanas negras (o pulsa Ctrl+C)." -ForegroundColor DarkGray
        Write-Host "========================================================================" -ForegroundColor Green
        Write-Host ""
    } elseif ($line -match 'ERR|WRN|Registered tunnel connection') {
        Write-Host $line -ForegroundColor DarkGray
    }
}
