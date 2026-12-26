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
from pathlib import Path
from typing import Any

DEFAULT_CHAT_MODEL = os.getenv("GEOBOT_CHAT_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"
ROOT = Path(__file__).resolve().parents[4]
OPT16_AI_CONTEXT_PATH = ROOT / "data" / "processed" / "geobot" / "opt16" / "geobot_ai_context.json"

_RATE_LOCK = threading.Lock()
_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)
_MAX_REQ_PER_MIN = 20


def _load_opt16_ai_context() -> dict[str, Any]:
    if not OPT16_AI_CONTEXT_PATH.exists():
        return {}
    try:
        return json.loads(OPT16_AI_CONTEXT_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {}


def is_chat_configured() -> bool:
    return bool(os.getenv("GEMINI_API_KEY", "").strip())


def check_rate_limit(client_ip: str) -> None:
    now = time.monotonic()
    with _RATE_LOCK:
        expired_keys: list[str] = []
        for key, q in _RATE_BUCKETS.items():
            while q and (now - q[0]) > 60.0:
                q.popleft()
            if not q:
                expired_keys.append(key)
        for key in expired_keys:
            del _RATE_BUCKETS[key]
        bucket = _RATE_BUCKETS[client_ip or "anon"]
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
    ai_ctx = _load_opt16_ai_context()

    base = (
        "Eres GeoBot IA, el asistente científico y técnico en tiempo real de la plataforma web GeoBot Áncash "
        "(https://geobot-web-production.up.railway.app), desarrollada en la FIA-UNI (curso GA144) para estimar "
        "la susceptibilidad espacial a botaderos informales en el departamento de Áncash, Perú.\n\n"
        "REGLAS ESTRICTAS:\n"
        "1. Responde siempre en español claro, directo y sin tecnicismos innecesarios (explica términos cuando los uses).\n"
        "2. Basa TODAS tus cifras exclusivamente en los datos reales proporcionados abajo; nunca inventes números.\n"
        "3. Recuerda siempre que la susceptibilidad (0%–100%) es una estimación basada en condiciones ambientales y "
        "espaciales, NO una prueba decisiva ni verificación oficial (requiere comprobación en campo; margen de error "
        "~4,1% en validación espacial GEE).\n"
        "4. Diferencia siempre entre presencia confirmada de un botadero (registro OEFA) y susceptibilidad espacial relativa.\n"
        "5. No confundas importancia por permutación (Dev CV5) con importancia Gini (MDI).\n"
        "6. Sé conciso (máximo 2–3 párrafos cortos o viñetas claras), útil y orientado a resolver la duda del usuario.\n\n"
        "DATOS REALES DEL MODELO ACTIVO OPT16 (16 VARIABLES · 170 OEFA · BALANCEO 1:1 · EPSG:32718 · 30 m):\n"
        "- Algoritmo: smileRandomForest (100 árboles, 16 variables activas, variablesPerSplit=4, minLeafPopulation=2, bootstrap ~63,2%).\n"
        "- Depuración OPT16 vs REF17 (17V): se eliminaron NDBI (r=0.9778 con BSI) y Anom_Termica regional (r=1.0 con LST_C) del RF "
        "(se mantienen en el visor solo como capas informativas fuera del RF), y se incorporó Cob_Disp_Adec "
        "(cobertura distrital de disposición adecuada de residuos sólidos, MINAM 2023). Colinealidad resuelta: VIF máximo ∞ → 2.93.\n"
        f"- Muestras: {ds.get('oefa_botaderos', 170)} botaderos OEFA (Clase 1) + 170 pseudoausencias (Clase 0, buffer 1 km) = 340 muestras.\n"
        f"- Validación espacial GEE smileRF (65 bloques de 25×25 km; 267 Train / 73 Test histórico): "
        f"ROC-AUC = {metrics.get('roc_auc', 0.9955)}, Exactitud = {metrics.get('accuracy_pct', 95.89)}%, "
        f"Kappa = {metrics.get('kappa', 0.9179)}, Precisión = {metrics.get('precision_pct', 100)}%, "
        f"Recall = {metrics.get('recall_pct', 92.31)}%, F1 = {metrics.get('f1_pct', 96.0)}%.\n"
        "- Validación cruzada Python equivalente (OPT16): Hist73 Acc = 97,26% (ROC-AUC 0,9970), "
        "Dev CV5 ROC-AUC = 0,9411, Full CV5 ROC-AUC = 0,9527, Nested Spatial CV 5×4 ROC-AUC = 0,9497.\n"
        f"- Variables más influyentes en OPT16: {top_str}.\n"
        f"- Hallazgos ambientales: {env.get('oefa_lt_500m_water', 100)} de 170 botaderos OEFA ({env.get('oefa_lt_500m_water_pct', 58.82)}%) "
        f"están a < 500 m de agua; mediana LST Áncash = {env.get('lst_median_ancash_c', 28.26)} °C, LST media OEFA = {env.get('lst_oefa_mean_c', 29.32)} °C.\n"
        "- Funciones de la web: Exploración (Punto WGS84/UTM 18S, Radio, Polígono, 16 capas activas OPT16 + 2 informativas NDBI/Anom_Termica, "
        "4 líneas punteadas a vía/agua/CCPP/OEFA), Descargas SIG en EPSG:32718 (GeoPackage .gpkg, Shapefile .zip, GeoJSON y GeoTIFF .tif), "
        "Validación (protocolos Hist73/Dev CV5/Full CV5/Nested 5×4 y comparador de modelos), Modelo IA (Permutación vs Gini, VIF ∞→2.93, "
        "8 algoritmos, 100 árboles OPT16), Metodología (catálogo de 33 variables) y Experimentos (1 055 configuraciones únicas, 8 algoritmos, Pareto).\n"
    )

    if ai_ctx:
        base += "\nCONTEXTO VERIFICADO OPT16 (geobot_ai_context.json):\n" + json.dumps(ai_ctx, ensure_ascii=False) + "\n"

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
