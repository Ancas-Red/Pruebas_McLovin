"""Generador de dataset calibrado físicamente para las 5 quebradas piloto.

Reproduce condiciones secas, lluvias ligeras/moderadas, pre-humedecimiento
antecedente y eventos extremos (perfil El Niño Costero 2017 y Ciclón Yaku 2023)
respetando los umbrales publicados para el Perú:
- Goyburo et al. (2025): I >= 1.13 mm/h sostenida o > 1.25 mm/h; eventos > 10 mm.
- Muñiz & Esenarro (2026): Chosica Libertad CN = 87.0, 19.5 mm/24 h en enero 2017.
- Flores et al. (2026): umbral operativo SAT andino de 20 mm en 24 h.
"""

from __future__ import annotations

import csv
import math
import random
from pathlib import Path
from typing import Dict, List

from src.huaicos.config import QUEBRADAS_PILOTO, calcular_escorrentia_scs_mm

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATASET_PATH = ROOT / "data" / "huaicos" / "dataset_quebradas_piloto.csv"

FEATURE_COLUMNS: List[str] = [
    "rain_intensity_mm_h",
    "rain_24h_mm",
    "rain_72h_mm",
    "soil_moisture_m3_m3",
    "flow_depth_m",
    "vibration_rms_m_s2",
    "slope_pct",
    "curve_number",
    "runoff_scs_mm",
]


def _sigmoid(x: float) -> float:
    if x >= 0:
        return 1.0 / (1.0 + math.exp(-x))
    e = math.exp(x)
    return e / (1.0 + e)


def generar_dataset_piloto(
    output_path: Path = DEFAULT_DATASET_PATH,
    n_muestras: int = 2500,
    seed: int = 2026,
) -> Dict[str, object]:
    """Genera el archivo CSV calibrado y devuelve estadísticas de balance de clases."""
    rng = random.Random(seed)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    filas: List[Dict[str, object]] = []
    positivos = 0

    for idx in range(n_muestras):
        q = QUEBRADAS_PILOTO[idx % len(QUEBRADAS_PILOTO)]
        regimen = rng.random()

        # Distribución realista desbalanceada (predominan días secos/llovizna)
        if regimen < 0.52:
            # Seco o garúa ligera
            rain_intensity = max(0.0, rng.gauss(0.15, 0.20))
            rain_24h = max(0.0, rng.gauss(1.2, 1.5))
            rain_72h = rain_24h + max(0.0, rng.gauss(1.8, 2.0))
            soil_moisture = min(0.48, max(0.06, rng.gauss(0.12, 0.04)))
            flow_depth = max(0.0, rng.gauss(0.02, 0.02))
            vibration = max(0.0, rng.gauss(0.03, 0.02))
        elif regimen < 0.78:
            # Lluvia moderada / vigilancia
            rain_intensity = max(0.2, rng.gauss(1.3, 0.7))
            rain_24h = max(2.0, rng.gauss(9.5, 4.0))
            rain_72h = rain_24h + max(0.0, rng.gauss(7.0, 4.5))
            soil_moisture = min(0.48, max(0.12, rng.gauss(0.24, 0.06)))
            flow_depth = max(0.02, rng.gauss(0.12, 0.07))
            vibration = max(0.02, rng.gauss(0.15, 0.09))
        elif regimen < 0.90:
            # Pre-huaico / tormenta convectiva fuerte
            rain_intensity = max(1.0, rng.gauss(4.2, 1.8))
            rain_24h = max(10.0, rng.gauss(18.5, 4.5))
            rain_72h = rain_24h + max(2.0, rng.gauss(14.0, 6.0))
            soil_moisture = min(0.49, max(0.22, rng.gauss(0.34, 0.05)))
            flow_depth = max(0.08, rng.gauss(0.32, 0.14))
            vibration = max(0.08, rng.gauss(0.55, 0.25))
        else:
            # Evento extremo tipo El Niño 2017 / Ciclón Yaku 2023
            rain_intensity = max(2.5, rng.gauss(11.5, 4.5))
            rain_24h = max(18.0, rng.gauss(31.0, 9.0))
            rain_72h = rain_24h + max(5.0, rng.gauss(22.0, 10.0))
            soil_moisture = min(0.50, max(0.30, rng.gauss(0.42, 0.04)))
            flow_depth = max(0.25, rng.gauss(0.95, 0.45))
            vibration = max(0.30, rng.gauss(1.45, 0.55))

        runoff_scs = calcular_escorrentia_scs_mm(rain_24h, q.curve_number)

        # Función física latente de susceptibilidad a activación de huaico
        # Integra umbral de 20 mm/24 h, intensidad > 1.25 mm/h, saturación, pendiente y respuesta en cauce
        z = (
            -6.40
            + 0.145 * rain_24h
            + 0.260 * rain_intensity
            + 0.025 * rain_72h
            + 4.200 * soil_moisture
            + 2.850 * flow_depth
            + 1.350 * vibration
            + 0.035 * (q.pendiente_cauce_pct - 35.0)
            + 0.180 * runoff_scs
            + rng.gauss(0.0, 0.45)  # incertidumbre natural / ruido de sensor
        )
        prob_latente = _sigmoid(z)
        etiqueta_huaico = 1 if prob_latente >= 0.5 else 0
        positivos += etiqueta_huaico

        filas.append(
            {
                "quebrada_id": q.quebrada_id,
                "rain_intensity_mm_h": round(rain_intensity, 3),
                "rain_24h_mm": round(rain_24h, 3),
                "rain_72h_mm": round(rain_72h, 3),
                "soil_moisture_m3_m3": round(soil_moisture, 4),
                "flow_depth_m": round(flow_depth, 3),
                "vibration_rms_m_s2": round(vibration, 3),
                "slope_pct": round(q.pendiente_cauce_pct, 2),
                "curve_number": round(q.curve_number, 2),
                "runoff_scs_mm": round(runoff_scs, 3),
                "huaico_activo": etiqueta_huaico,
            }
        )

    fieldnames = ["quebrada_id", *FEATURE_COLUMNS, "huaico_activo"]
    with output_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(filas)

    return {
        "ruta": str(output_path),
        "total_registros": len(filas),
        "eventos_huaico": positivos,
        "porcentaje_positivos": round(100.0 * positivos / len(filas), 2),
    }


if __name__ == "__main__":
    resumen = generar_dataset_piloto()
    print("Dataset generado:", resumen)
