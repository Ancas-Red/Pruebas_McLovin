"""Simulador IoT (Gemelo Digital) compatible con Huawei Cloud IoTDA.

Genera tramas JSON en el formato oficial de propiedades de Huawei Cloud IoTDA
para las 5 quebradas piloto en 4 escenarios operativos:
- normal
- lluvia_moderada
- pre_huaico
- extremo_yaku

Nota de seguridad: si se desea publicar hacia un broker MQTT real de Huawei
Cloud IoTDA, las credenciales se leen exclusivamente desde variables de entorno:
HUAWEI_IOTDA_HOST, HUAWEI_IOTDA_PORT, HUAWEI_IOTDA_DEVICE_ID, HUAWEI_IOTDA_SECRET.
"""

from __future__ import annotations

import json
import os
import random
from datetime import datetime, timezone
from typing import Dict, List

from src.huaicos.config import QUEBRADAS_PILOTO, QUEBRADAS_POR_ID, QuebradaPiloto

ESCENARIOS_VALIDOS = ("normal", "lluvia_moderada", "pre_huaico", "extremo_yaku")


def generar_telemetria_quebrada(
    quebrada_id: str,
    escenario: str = "normal",
    seed: int | None = None,
) -> Dict[str, object]:
    """Genera una trama JSON oficial Huawei Cloud IoTDA para una quebrada."""
    if quebrada_id not in QUEBRADAS_POR_ID:
        raise ValueError(f"Quebrada desconocida: {quebrada_id}")
    if escenario not in ESCENARIOS_VALIDOS:
        raise ValueError(
            f"Escenario '{escenario}' inválido. Opciones: {ESCENARIOS_VALIDOS}"
        )

    q: QuebradaPiloto = QUEBRADAS_POR_ID[quebrada_id]
    rng = random.Random(seed) if seed is not None else random.Random()

    # Factor ligero por pendiente de la quebrada (quebradas más empinadas responden antes)
    factor_pendiente = q.pendiente_cauce_pct / 38.0

    if escenario == "normal":
        rain_i = round(max(0.0, rng.uniform(0.0, 0.3)), 2)
        rain_24 = round(max(0.0, rng.uniform(0.0, 2.5)), 2)
        rain_72 = round(rain_24 + rng.uniform(0.0, 3.0), 2)
        soil_m = round(rng.uniform(0.08, 0.16), 3)
        depth = round(rng.uniform(0.00, 0.04), 3)
        vib = round(rng.uniform(0.01, 0.05), 3)
    elif escenario == "lluvia_moderada":
        rain_i = round(rng.uniform(0.9, 1.8), 2)
        rain_24 = round(rng.uniform(6.5, 11.5), 2)
        rain_72 = round(rain_24 + rng.uniform(4.0, 9.0), 2)
        soil_m = round(rng.uniform(0.20, 0.29), 3)
        depth = round(rng.uniform(0.08, 0.18) * factor_pendiente, 3)
        vib = round(rng.uniform(0.08, 0.22), 3)
    elif escenario == "pre_huaico":
        rain_i = round(rng.uniform(2.8, 6.0), 2)
        rain_24 = round(rng.uniform(15.0, 22.0), 2)
        rain_72 = round(rain_24 + rng.uniform(10.0, 18.0), 2)
        soil_m = round(rng.uniform(0.32, 0.40), 3)
        depth = round(rng.uniform(0.24, 0.48) * factor_pendiente, 3)
        vib = round(rng.uniform(0.35, 0.85), 3)
    else:  # extremo_yaku
        rain_i = round(rng.uniform(8.5, 18.0), 2)
        rain_24 = round(rng.uniform(24.0, 42.0), 2)
        rain_72 = round(rain_24 + rng.uniform(18.0, 32.0), 2)
        soil_m = round(rng.uniform(0.40, 0.48), 3)
        depth = round(rng.uniform(0.65, 1.85) * factor_pendiente, 3)
        vib = round(rng.uniform(0.95, 2.40), 3)

    event_time = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    return {
        "services": [
            {
                "service_id": "HuaicoTelemetry",
                "properties": {
                    "quebrada_id": q.quebrada_id,
                    "rain_intensity_mm_h": rain_i,
                    "rain_24h_mm": rain_24,
                    "rain_72h_mm": rain_72,
                    "soil_moisture_m3_m3": soil_m,
                    "flow_depth_m": depth,
                    "vibration_rms_m_s2": vib,
                },
                "event_time": event_time,
            }
        ]
    }


def simular_todas_las_quebradas(
    escenario: str = "pre_huaico",
    seed: int | None = 42,
) -> List[Dict[str, object]]:
    """Genera una ráfaga de telemetría IoTDA para las 5 quebradas piloto."""
    resultados = []
    for idx, q in enumerate(QUEBRADAS_PILOTO):
        s = (seed + idx) if seed is not None else None
        resultados.append(generar_telemetria_quebrada(q.quebrada_id, escenario, seed=s))
    return resultados


def publicar_mqtt_huawei_iotda(payload: Dict[str, object]) -> Dict[str, object]:
    """Publica una trama hacia Huawei Cloud IoTDA si hay credenciales en variables de entorno.

    En modo sin credenciales (presupuesto cero / desarrollo local), opera en modo
    simulación segura sin abrir conexiones externas.
    """
    host = os.getenv("HUAWEI_IOTDA_HOST")
    device_id = os.getenv("HUAWEI_IOTDA_DEVICE_ID")
    secret = os.getenv("HUAWEI_IOTDA_SECRET")
    topic = f"$oc/devices/{device_id}/sys/properties/report" if device_id else "local/simulado"

    if not (host and device_id and secret):
        return {
            "modo": "SIMULACION_LOCAL_IOTDA",
            "topic": topic,
            "publicado": False,
            "nota": "Configure HUAWEI_IOTDA_HOST, HUAWEI_IOTDA_DEVICE_ID y HUAWEI_IOTDA_SECRET para envío real MQTT.",
        }

    try:
        import paho.mqtt.client as mqtt  # type: ignore
    except ImportError:
        return {
            "modo": "SIMULACION_LOCAL_IOTDA",
            "topic": topic,
            "publicado": False,
            "nota": "Instale paho-mqtt para publicar hacia Huawei Cloud IoTDA.",
        }

    port = int(os.getenv("HUAWEI_IOTDA_PORT", "1883"))
    client = mqtt.Client(client_id=device_id)
    client.username_pw_set(device_id, secret)
    client.connect(host, port, keepalive=60)
    client.publish(topic, json.dumps(payload), qos=1)
    client.disconnect()
    return {"modo": "HUAWEI_CLOUD_IOTDA_MQTT", "topic": topic, "publicado": True}


if __name__ == "__main__":
    muestra = generar_telemetria_quebrada("Q01_LIBERTAD", "extremo_yaku", seed=2026)
    print(json.dumps(muestra, indent=2, ensure_ascii=False))
