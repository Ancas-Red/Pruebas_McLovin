"""Asistente conversacional en tiempo real para GeoBot Áncash con Gemini (gemini-3.8-flash).

Usa exclusivamente la variable de entorno GEMINI_API_KEY (nunca en código)
y el SDK oficial `google-genai` (Interactions API).
"""

from __future__ import annotations

import json
import os
import threading
import time
from collections import defaultdict, deque
from typing import Any

DEFAULT_CHAT_MODEL = os.getenv("GEOBOT_CHAT_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"

_RATE_LOCK = threading.Lock()
_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)
_MAX_REQ_PER_MIN = 20


def is_chat_configured() -> bool:
    return bool(os.getenv("GEMINI_API_KEY", "").strip())


def check_rate_limit(client_ip: str) -> None:
    now = time.monotonic()
    with _RATE_LOCK:
        bucket = _RATE_BUCKETS[client_ip or "anon"]
        while bucket and (now - bucket[0]) > 60.0:
            bucket.popleft()
        if len(bucket) >= _MAX_REQ_PER_MIN:
            raise PermissionError("Has superado el límite temporal de consultas (20/min). Espera unos segundos.")
        bucket.append(now)


def _build_system_instruction(
    model_cache: dict[str, Any],
    eval_context: dict[str, Any] | None = None,
) -> str:
    metrics = model_cache.get("metrics") or {}
    ds = model_cache.get("dataset") or {}
    env = model_cache.get("environmental_summary") or {}
    top_vars = (model_cache.get("feature_importance") or [])[:6]
    top_str = ", ".join(f"{v['variable']} ({v['weight_pct']}%)" for v in top_vars)

    base = (
        "Eres GeoBot IA, el asistente científico y técnico en tiempo real de la plataforma web GeoBot Áncash "
        "(https://geobot-web-production.up.railway.app), desarrollada en la FIA-UNI (curso GA144) para estimar "
        "la susceptibilidad espacial a botaderos informales en el departamento de Áncash, Perú.\n\n"
        "REGLAS ESTRICTAS:\n"
        "1. Responde siempre en español claro, directo y sin tecnicismos innecesarios (explica términos cuando los uses).\n"
        "2. Basa TODAS tus cifras exclusivamente en los datos reales proporcionados abajo; nunca inventes números.\n"
        "3. Recuerda siempre que la susceptibilidad (0%–100%) es una estimación basada en condiciones ambientales y "
        "espaciales, NO una prueba decisiva ni verificación oficial (requiere comprobación en campo; margen de error "
        "~4,1% en validación espacial).\n"
        "4. Sé conciso (máximo 2–3 párrafos cortos o viñetas claras), útil y orientado a resolver la duda del usuario.\n\n"
        "DATOS REALES DEL MODELO ACTIVO (170 OEFA · BALANCEO 1:1 · EPSG:32718 · 30 m):\n"
        f"- Algoritmo: smileRandomForest (100 árboles, 17 variables, variablesPerSplit=4, minLeafPopulation=2, bootstrap ~63,2%).\n"
        f"- Muestras: {ds.get('oefa_botaderos', 170)} botaderos OEFA (Clase 1) + 170 pseudoausencias (Clase 0, buffer 1 km) = 340 muestras.\n"
        f"- Validación espacial independiente (98 bloques de 25x25 km; 267 Train / 73 Test): "
        f"ROC-AUC = {metrics.get('roc_auc', 0.9959)}, Exactitud = {metrics.get('accuracy_pct', 95.89)}%, "
        f"Kappa = {metrics.get('kappa', 0.9179)}, Precisión = {metrics.get('precision_pct', 100)}%, "
        f"Recall = {metrics.get('recall_pct', 92.31)}%, F1 = {metrics.get('f1_pct', 96.0)}%.\n"
        f"- Campana de variabilidad (340 muestras): Botaderos C1 = 78,01% ± 14,35%, No-Botadero C0 = 17,72% ± 14,99%, "
        f"d de Cohen = 4,11 (4,47 en Test), solapamiento = 4,0% (2,1% en Test).\n"
        f"- Variables más influyentes (reducción de impureza de Gini G = 1 - (p0^2 + p1^2)): {top_str}.\n"
        f"- Orden real en los 100 árboles (r = 0,853): Dist_Vias aparece en 99/100 árboles y 20/100 en la raíz; "
        f"Densidad_Pob no se pregunta en 93/100 árboles, Uso_Suelo en 82/100 y Delta_Pob en 74/100.\n"
        f"- Hallazgos ambientales: {env.get('oefa_lt_500m_water', 100)} de 170 botaderos OEFA ({env.get('oefa_lt_500m_water_pct', 58.82)}%) "
        f"están a < 500 m de agua; mediana LST Áncash = {env.get('lst_median_ancash_c', 28.26)} °C, LST media OEFA = {env.get('lst_oefa_mean_c', 29.32)} °C.\n"
        "- Funciones de la web: Exploración (Punto WGS84/UTM 18S, Radio, Polígono, 18 capas GEE, 4 líneas punteadas a vía/agua/CCPP/OEFA), "
        "Descargas SIG en EPSG:32718 arriba a la derecha (GeoPackage .gpkg, Shapefile .zip, GeoJSON y GeoTIFF .tif), "
        "Validación (Campana, ROC, Matriz), Modelo IA (Gini, orden real, 100 árboles, glosario) y Metodología (Fechas y Deltas 2020->2025).\n"
    )

    if eval_context and isinstance(eval_context, dict) and eval_context.get("has_data"):
        compact = {
            "tipo_consulta": eval_context.get("query_type"),
            "provincia": eval_context.get("province"),
            "etiqueta": eval_context.get("selected_label"),
            "susceptibilidad_pct": eval_context.get("susceptibility_pct"),
            "categoria": f"{eval_context.get('risk_level')} ({eval_context.get('category_code')})",
            "prediccion": eval_context.get("prediction_label"),
            "area_ha": eval_context.get("area_ha"),
            "utm_18s": eval_context.get("utm_18s"),
            "oefa": eval_context.get("oefa_status") or eval_context.get("oefa_botaderos_count"),
            "uso_suelo": eval_context.get("uso_suelo_label"),
            "variables": eval_context.get("variables"),
            "distancias_punteadas": [
                {
                    "tipo": lk.get("type"),
                    "nombre": lk.get("feature_name"),
                    "distancia_m": lk.get("distance_m"),
                    "alerta": lk.get("alert"),
                }
                for lk in (eval_context.get("nearest_links") or [])
            ],
        }
        base += (
            "\nCONTEXTO EN VIVO DEL PUNTO / ÁREA ACTUALMENTE SELECCIONADO POR EL USUARIO EN EL MAPA:\n"
            + json.dumps(compact, ensure_ascii=False)
        )
    return base


def ask_geobot_chat(
    message: str,
    model_cache: dict[str, Any],
    previous_interaction_id: str | None = None,
    eval_context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("Falta configurar la variable de entorno GEMINI_API_KEY en el servidor.")

    user_msg = (message or "").strip()
    if not user_msg:
        raise ValueError("Escribe una pregunta para consultar a GeoBot IA.")
    if len(user_msg) > 1500:
        user_msg = user_msg[:1500]

    from google import genai

    client = genai.Client(api_key=api_key)
    sys_inst = _build_system_instruction(model_cache, eval_context)

    kwargs: dict[str, Any] = {
        "model": DEFAULT_CHAT_MODEL,
        "input": user_msg,
        "system_instruction": sys_inst,
        "generation_config": {
            "thinking_level": "low",
            "max_output_tokens": 550,
        },
    }
    if previous_interaction_id:
        kwargs["previous_interaction_id"] = previous_interaction_id

    try:
        interaction = client.interactions.create(**kwargs)
    except Exception:
        # Si expiró el previous_interaction_id, reintentamos en sesión limpia sin fallar
        if "previous_interaction_id" in kwargs:
            kwargs.pop("previous_interaction_id", None)
            interaction = client.interactions.create(**kwargs)
        else:
            raise

    reply = (getattr(interaction, "output_text", None) or "").strip()
    if not reply:
        reply = "No pude generar una respuesta en este momento. Intenta reformular tu pregunta."

    return {
        "reply": reply,
        "interaction_id": getattr(interaction, "id", None),
        "model": DEFAULT_CHAT_MODEL,
    }
