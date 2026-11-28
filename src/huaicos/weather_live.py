"""Conector de clima en tiempo real (Open-Meteo, sin API key) para Chosica y Chaclacayo.

Consulta precipitación horaria [mm/h], acumulado de 24 h [mm], acumulado de 72 h [mm]
y humedad superficial del suelo [m³/m³] para las coordenadas reales de cada quebrada.
Si no hay conectividad o el servicio externo falla, devuelve un respaldo determinista
claramente etiquetado como `RESPALDO_OFFLINE` sin romper el sistema.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Dict, List

from src.huaicos.config import QUEBRADAS_PILOTO, QuebradaPiloto


def _consultar_open_meteo(lat: float, lon: float, timeout_s: float = 4.0) -> Dict[str, object]:
    url = (
        "https://api.open-meteo.com/v1/forecast"
        f"?latitude={lat}&longitude={lon}"
        "&hourly=precipitation,soil_moisture_0_to_1cm"
        "&past_days=3&forecast_days=1&timezone=UTC"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "SAT-Huaicos-UNI/1.0"})
    with urllib.request.urlopen(req, timeout=timeout_s) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _extraer_metricas_horarias(data: Dict[str, object]) -> Dict[str, float]:
    hourly = data.get("hourly", {})
    times: List[str] = hourly.get("time", [])  # type: ignore[assignment]
    precips: List[float | None] = hourly.get("precipitation", [])  # type: ignore[assignment]
    moistures: List[float | None] = hourly.get("soil_moisture_0_to_1cm", [])  # type: ignore[assignment]

    ahora_str = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:00")
    idx_actual = len(times) - 1
    for i, t in enumerate(times):
        if t >= ahora_str:
            idx_actual = max(0, i)
            break

    serie_p = [float(p or 0.0) for p in precips[: idx_actual + 1]]
    rain_now = serie_p[-1] if serie_p else 0.0
    rain_24h = sum(serie_p[-24:]) if serie_p else 0.0
    rain_72h = sum(serie_p[-72:]) if serie_p else 0.0

    serie_m = [m for m in moistures[: idx_actual + 1] if m is not None]
    soil_m = float(serie_m[-1]) if serie_m else 0.14

    return {
        "rain_intensity_mm_h": round(rain_now, 2),
        "rain_24h_mm": round(rain_24h, 2),
        "rain_72h_mm": round(rain_72h, 2),
        "soil_moisture_m3_m3": round(min(0.50, max(0.05, soil_m)), 4),
    }


def obtener_telemetria_climatica_real(
    quebrada: QuebradaPiloto,
    permitir_red: bool = True,
) -> Dict[str, object]:
    """Obtiene variables meteorológicas reales para una quebrada (o respaldo offline)."""
    if permitir_red:
        try:
            raw = _consultar_open_meteo(quebrada.latitud_deg, quebrada.longitud_deg)
            metricas = _extraer_metricas_horarias(raw)
            fuente = "OPEN_METEO_EN_VIVO"
        except (urllib.error.URLError, TimeoutError, ValueError, KeyError):
            metricas = {
                "rain_intensity_mm_h": 0.1,
                "rain_24h_mm": 0.8,
                "rain_72h_mm": 1.5,
                "soil_moisture_m3_m3": 0.12,
            }
            fuente = "RESPALDO_OFFLINE"
    else:
        metricas = {
            "rain_intensity_mm_h": 0.1,
            "rain_24h_mm": 0.8,
            "rain_72h_mm": 1.5,
            "soil_moisture_m3_m3": 0.12,
        }
        fuente = "RESPALDO_OFFLINE"

    # En condiciones sin sensor físico en cauce, estimamos tirante base proporcional a lluvia 24 h
    rain_24 = float(metricas["rain_24h_mm"])
    flow_depth = round(min(0.45, 0.01 + 0.008 * rain_24), 3)
    vib = round(min(0.30, 0.02 + 0.005 * float(metricas["rain_intensity_mm_h"])), 3)

    return {
        "fuente": fuente,
        "properties": {
            "quebrada_id": quebrada.quebrada_id,
            **metricas,
            "flow_depth_m": flow_depth,
            "vibration_rms_m_s2": vib,
        },
    }


def obtener_clima_real_todas(permitir_red: bool = True) -> List[Dict[str, object]]:
    """Consulta el clima real actual para las 5 quebradas piloto."""
    return [
        obtener_telemetria_climatica_real(q, permitir_red=permitir_red)
        for q in QUEBRADAS_PILOTO
    ]
