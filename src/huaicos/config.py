"""Parámetros físicos de las quebradas piloto y funciones hidrológicas base.

Unidades estándar empleadas en todo el sistema:
- Área de aporte (A): km²
- Pendiente media del cauce (S): %
- Número de Curva SCS (CN): adimensional (0 a 100)
- Intensidad de precipitación (I): mm/h (1 mm/h = 1 L/m² por hora)
- Precipitación acumulada (P24h, P72h): mm (1 mm = 1 L/m²)
- Escorrentía directa SCS-CN (Q_esc): mm
- Humedad volumétrica del suelo (theta): m³/m³ (adimensional, 0 a 1)
- Tirante o nivel de flujo en cauce (h): m
- Vibración RMS del terreno: m/s²
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Dict, List


@dataclass(frozen=True)
class QuebradaPiloto:
    """Caracterización geomorfológica e hidrológica de una quebrada urbana piloto."""

    quebrada_id: str
    nombre: str
    distrito: str
    latitud_deg: float
    longitud_deg: float
    area_km2: float
    pendiente_cauce_pct: float
    curve_number: float
    referencia_calibracion: str

    def to_dict(self) -> Dict[str, object]:
        return asdict(self)


# Catálogo de 5 quebradas piloto en el corredor Lurigancho-Chosica y Chaclacayo (Lima Este)
QUEBRADAS_PILOTO: List[QuebradaPiloto] = [
    QuebradaPiloto(
        quebrada_id="Q01_LIBERTAD",
        nombre="Quebrada Libertad",
        distrito="Lurigancho-Chosica",
        latitud_deg=-11.9365,
        longitud_deg=-76.6952,
        area_km2=0.54,
        pendiente_cauce_pct=42.6,
        curve_number=87.0,
        referencia_calibracion="Muñiz & Esenarro (2026) — Infrastructures 11(7), 226",
    ),
    QuebradaPiloto(
        quebrada_id="Q02_QUIRIO",
        nombre="Quebrada Quirio",
        distrito="Lurigancho-Chosica",
        latitud_deg=-11.9398,
        longitud_deg=-76.7064,
        area_km2=2.85,
        pendiente_cauce_pct=36.5,
        curve_number=86.0,
        referencia_calibracion="Inventario histórico de quebradas críticas — Chosica",
    ),
    QuebradaPiloto(
        quebrada_id="Q03_CAROSSIO",
        nombre="Quebrada Carossio",
        distrito="Lurigancho-Chosica",
        latitud_deg=-11.9432,
        longitud_deg=-76.6989,
        area_km2=1.12,
        pendiente_cauce_pct=39.8,
        curve_number=86.5,
        referencia_calibracion="Corredor crítico sobre Carretera Central — Chosica",
    ),
    QuebradaPiloto(
        quebrada_id="Q04_PEDREGAL",
        nombre="Quebrada Pedregal",
        distrito="Lurigancho-Chosica",
        latitud_deg=-11.9341,
        longitud_deg=-76.6885,
        area_km2=4.20,
        pendiente_cauce_pct=34.2,
        curve_number=85.5,
        referencia_calibracion="Eventos históricos documentados 1987, 2015 y 2017",
    ),
    QuebradaPiloto(
        quebrada_id="Q05_CONDORES",
        nombre="Quebrada Los Cóndores",
        distrito="Chaclacayo",
        latitud_deg=-11.9765,
        longitud_deg=-76.7680,
        area_km2=3.10,
        pendiente_cauce_pct=33.0,
        curve_number=85.0,
        referencia_calibracion="Corredor urbano Chaclacayo — cuenca baja río Rímac",
    ),
]

QUEBRADAS_POR_ID: Dict[str, QuebradaPiloto] = {
    q.quebrada_id: q for q in QUEBRADAS_PILOTO
}


def calcular_escorrentia_scs_mm(rain_24h_mm: float, curve_number: float) -> float:
    """Calcula la lámina de escorrentía directa Q_esc [mm] mediante el método SCS-CN.

    Fórmulas:
        S_ret = (25400 / CN) - 254   [mm]
        Ia = 0.2 * S_ret             [mm] (abstracción inicial)
        Q_esc = (P - Ia)^2 / (P + 0.8 * S_ret)  [mm] si P > Ia, else 0.0
    """
    cn = max(1.0, min(99.9, float(curve_number)))
    p = max(0.0, float(rain_24h_mm))
    s_ret = (25400.0 / cn) - 254.0
    ia = 0.2 * s_ret
    if p <= ia:
        return 0.0
    return ((p - ia) ** 2) / (p + 0.8 * s_ret)


def clasificar_nivel_alerta(probabilidad_huaico: float) -> Dict[str, str]:
    """Traduce la probabilidad de activación [0, 1] a un semáforo operativo hiperlocal."""
    p = max(0.0, min(1.0, float(probabilidad_huaico)))
    if p >= 0.80:
        return {
            "nivel": "ROJO",
            "estado": "Evacuación Inmediata",
            "accion": "Evacuación inmediata de zonas ribereñas y cierre preventivo de cruces viales.",
        }
    if p >= 0.55:
        return {
            "nivel": "NARANJA",
            "estado": "Preparación",
            "accion": "Alerta preventiva en cono deyectivo; activar rutas de evacuación y sirenas locales.",
        }
    if p >= 0.25:
        return {
            "nivel": "AMARILLO",
            "estado": "Vigilancia",
            "accion": "Aviso al comité distrital; aumentar frecuencia de telemetría a 1 min.",
        }
    return {
        "nivel": "VERDE",
        "estado": "Normal",
        "accion": "Monitoreo rutinario cada 15 min sin anomalías hidrológicas.",
    }
