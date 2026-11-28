@echo off
title GeoBot Ancash - Hosting Publico (Cloudflare Sin Bloqueos)
cd /d "%~dp0"
echo ====================================================================
echo   GeoBot Ancash - Arrancando Tunel Publico Cloudflare (Sin Avisos)
echo ====================================================================
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0compartir_publico.ps1"
pause
