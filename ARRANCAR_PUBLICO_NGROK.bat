@echo off
title GeoBot Ancash - Hosting Publico (URL Fija ngrok)
cd /d "%~dp0"
echo ============================================================
echo   GeoBot Ancash - Arrancando Servidor Publico (URL Fija)
echo ============================================================
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0compartir_ngrok.ps1"
pause
