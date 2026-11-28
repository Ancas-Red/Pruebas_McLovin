@echo off
title GeoBot Ancash - Modo Edicion Local
cd /d "%~dp0"
echo ============================================================
echo   GeoBot Ancash - Arrancando Modo Edicion Local (:8000 + :5173)
echo ============================================================
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start_geobot.ps1"
