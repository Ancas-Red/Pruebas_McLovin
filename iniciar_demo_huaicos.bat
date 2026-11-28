@echo off
setlocal
cd /d "%~dp0"
echo ============================================================
echo   SAT Hiperlocal de Huaicos - Huawei ICT Competition
echo   Iniciando entorno, modelo IA y Dashboard web...
echo ============================================================
echo.

python -m pip install -q fastapi uvicorn
if not exist "data\huaicos\dataset_quebradas_piloto.csv" (
    python -m src.huaicos.dataset_generator
)
if not exist "data\huaicos\modelo_huaicos_pesos.json" (
    python -m src.huaicos.model_mindspore
)

echo.
echo Abriendo el Dashboard en http://127.0.0.1:8010 ...
start "" http://127.0.0.1:8010
python -m uvicorn src.huaicos.api_demo:app --port 8010
pause
