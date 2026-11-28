"""API REST de demostración del Sistema de Alerta Temprana Hiperlocal de Huaicos.

Ejecución local:
    uvicorn src.huaicos.api_demo:app --reload --port 8010
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Dict, List

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from src.huaicos.config import QUEBRADAS_PILOTO
from src.huaicos.iot_simulator import (
    ESCENARIOS_VALIDOS,
    simular_todas_las_quebradas,
)
from src.huaicos.model_mindspore import (
    DEFAULT_METRICS_PATH,
    entrenar_y_evaluar,
    predecir_desde_propiedades,
)
from src.huaicos.weather_live import obtener_clima_real_todas

STATIC_DASHBOARD = Path(__file__).resolve().parent / "static" / "index.html"

app = FastAPI(
    title="SAT Hiperlocal de Huaicos — Huawei ICT Competition 2026–2027",
    description=(
        "API de alerta temprana hiperlocal por quebrada urbana (Chosica / Chaclacayo) "
        "compatible con tramas Huawei Cloud IoTDA e inferencia MindSpore / ModelArts."
    ),
    version="0.1.0",
)


class TelemetriaEntrada(BaseModel):
    quebrada_id: str = Field(..., examples=["Q01_LIBERTAD"])
    rain_intensity_mm_h: float = Field(..., ge=0.0, description="Intensidad de lluvia [mm/h]")
    rain_24h_mm: float = Field(..., ge=0.0, description="Lluvia acumulada en 24 h [mm]")
    rain_72h_mm: float = Field(..., ge=0.0, description="Lluvia antecedente en 72 h [mm]")
    soil_moisture_m3_m3: float = Field(..., ge=0.0, le=1.0, description="Humedad volumétrica [m³/m³]")
    flow_depth_m: float = Field(..., ge=0.0, description="Tirante / nivel en cauce [m]")
    vibration_rms_m_s2: float = Field(..., ge=0.0, description="Vibración del terreno [m/s²]")


@app.get("/", include_in_schema=False)
def dashboard() -> FileResponse:
    return FileResponse(STATIC_DASHBOARD)


@app.get("/api/huaicos/status")
def estado() -> Dict[str, str]:
    return {
        "proyecto": "SAT Hiperlocal de Huaicos (Huawei ICT Competition 2026-2027)",
        "estado": "operativo",
        "documentacion": "/docs",
    }


@app.get("/api/huaicos/quebradas")
def listar_quebradas() -> Dict[str, object]:
    return {
        "total": len(QUEBRADAS_PILOTO),
        "quebradas": [q.to_dict() for q in QUEBRADAS_PILOTO],
    }


@app.get("/api/huaicos/metricas")
def obtener_metricas() -> Dict[str, object]:
    if not DEFAULT_METRICS_PATH.exists():
        return entrenar_y_evaluar()
    return json.loads(DEFAULT_METRICS_PATH.read_text(encoding="utf-8"))


@app.post("/api/huaicos/predecir")
def predecir_riesgo(payload: TelemetriaEntrada) -> Dict[str, object]:
    try:
        return predecir_desde_propiedades(payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/huaicos/simular/{escenario}")
def simular_escenario(escenario: str) -> Dict[str, object]:
    if escenario not in ESCENARIOS_VALIDOS:
        raise HTTPException(
            status_code=400,
            detail=f"Escenario inválido '{escenario}'. Opciones: {ESCENARIOS_VALIDOS}",
        )
    tramas = simular_todas_las_quebradas(escenario=escenario)
    evaluaciones: List[Dict[str, object]] = []
    for trama in tramas:
        props = trama["services"][0]["properties"]  # type: ignore[index]
        evaluaciones.append(predecir_desde_propiedades(props))
    return {
        "escenario": escenario,
        "formato_telemetria": "Huawei Cloud IoTDA JSON",
        "tramas_iotda": tramas,
        "evaluaciones": evaluaciones,
    }


@app.get("/api/huaicos/clima-real")
def consultar_clima_real(offline: bool = False) -> Dict[str, object]:
    lecturas = obtener_clima_real_todas(permitir_red=not offline)
    evaluaciones: List[Dict[str, object]] = []
    fuentes = set()
    for item in lecturas:
        fuentes.add(str(item["fuente"]))
        props = item["properties"]  # type: ignore[index]
        evaluaciones.append(predecir_desde_propiedades(props))  # type: ignore[arg-type]
    return {
        "escenario": "clima_real_open_meteo",
        "fuentes": sorted(fuentes),
        "evaluaciones": evaluaciones,
    }
