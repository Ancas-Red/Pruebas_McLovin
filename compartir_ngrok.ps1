# Arranca GeoBot Áncash unificado en puerto 8000 (modo público seguro) + ngrok con URL fija
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

# Leer NGROK_DOMAIN desde .env (sin exponer secretos en código)
$ngrokDomain = ""
$envFile = Join-Path $root ".env"
if (Test-Path $envFile) {
    foreach ($line in Get-Content $envFile) {
        if ($line -match '^\s*NGROK_DOMAIN\s*=\s*(.+)\s*$') {
            $ngrokDomain = $Matches[1].Trim().Trim('"').Trim("'")
        }
    }
}

$ng = Get-Command ngrok -ErrorAction SilentlyContinue
if ($ng) {
    $ngExe = $ng.Source
} else {
    $ngExe = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\Ngrok*\ngrok.exe","$env:LOCALAPPDATA\Microsoft\WindowsApps\ngrok.exe" -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $ngExe) {
    Write-Host "ngrok no encontrado. Instálalo con: winget install Ngrok.Ngrok" -ForegroundColor Red
    exit 1
}

# Cerrar cualquier túnel ngrok colgado de una sesión anterior (el plan gratis permite 1 túnel a la vez)
$oldNgrok = Get-Process -Name ngrok -ErrorAction SilentlyContinue
if ($oldNgrok) {
    Write-Host "0) Cerrando sesión anterior de ngrok..." -ForegroundColor Yellow
    $oldNgrok | Stop-Process -Force
    Start-Sleep -Seconds 1
}

# Arrancar FastAPI unificado en puerto 8000 si no está ya escuchando
$portBusy = Test-NetConnection -ComputerName 127.0.0.1 -Port 8000 -InformationLevel Quiet -WarningAction SilentlyContinue
if (-not $portBusy) {
    Write-Host "1) Iniciando servidor unificado GeoBot Áncash en http://127.0.0.1:8000 (modo público seguro)..." -ForegroundColor Green
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root'; `$env:GEOBOT_PUBLIC_READONLY='1'; & '$root\.venv\Scripts\python.exe' -m uvicorn src.backend.app.geobot_main:app --host 127.0.0.1 --port 8000"
    Start-Sleep -Seconds 3
} else {
    Write-Host "1) Servidor en puerto 8000 ya está corriendo." -ForegroundColor Green
}

if ($ngrokDomain) {
    Write-Host "2) Abriendo túnel ngrok en tu URL FIJA: https://$ngrokDomain" -ForegroundColor Cyan
    Write-Host "   Para apagar el enlace público, cierra esta ventana o pulsa Ctrl+C." -ForegroundColor DarkGray
    & $ngExe http --url=$ngrokDomain http://127.0.0.1:8000
} else {
    Write-Host "2) Aviso: NGROK_DOMAIN está vacío en .env (usando URL temporal hasta que pongas tu dominio fijo)." -ForegroundColor Yellow
    & $ngExe http http://127.0.0.1:8000
}
