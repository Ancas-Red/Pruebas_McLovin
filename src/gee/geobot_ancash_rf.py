"""Motor Python de Google Earth Engine para GeoBot Áncash OPT16 (16 variables + Random Forest 100 árboles).

Usa el Asset definitivo OPT16 (`GeoBot_Ancash_OPT16_Definitivo_Stack_30m_v2`) o, en respaldo,
las 15 bandas del stack `GeoBot_Ancash_17Vars_Stack_30m_v170` + `Cob_Disp_Adec` desde
`11_distritos_gestion_rrss_ancash_minam2023`, manteniendo `NDBI` y `Anom_Termica` como
capas informativas (`used_in_rf=False`) fuera del Random Forest.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env", override=False)

GEOBOT_DATA_DIR = ROOT / "data" / "processed" / "geobot"
DEFAULT_CACHE_PATH = GEOBOT_DATA_DIR / "model_cache.json"
DEFAULT_SAMPLES_PATH = GEOBOT_DATA_DIR / "samples_partition.geojson"
DEFAULT_BLOCKS_PATH = GEOBOT_DATA_DIR / "blocks_25km.geojson"
DEFAULT_PROVINCES_PATH = GEOBOT_DATA_DIR / "provincias_ancash.geojson"

GEE_PROJECT_ID = os.getenv("GEE_PROJECT_ID", "geobot-ancash-2026").strip()
ASSETS_PREFIX = os.getenv(
    "GEOBOT_ASSETS_PREFIX", f"projects/{GEE_PROJECT_ID}/assets/"
).strip()
if ASSETS_PREFIX and not ASSETS_PREFIX.endswith("/"):
    ASSETS_PREFIX += "/"

MODEL_VERSION = "OPT16"
STACK_ASSET_OPT16_ID = os.getenv(
    "GEOBOT_OPT16_STACK_ASSET_ID",
    f"projects/{GEE_PROJECT_ID}/assets/experimental_v33/GeoBot_Ancash_OPT16_Definitivo_Stack_30m_v2",
).strip()
STACK_ASSET_ID = os.getenv(
    "GEOBOT_STACK_ASSET_ID",
    f"projects/{GEE_PROJECT_ID}/assets/GeoBot_Ancash_17Vars_Stack_30m_v170",
).strip()
FALLBACK_STACK_ASSET_ID = f"projects/{GEE_PROJECT_ID}/assets/GeoBot_Ancash_17Vars_Stack_30m"
DISTRITOS_RRSS_ASSET_ID = f"projects/{GEE_PROJECT_ID}/assets/experimental_v33/11_distritos_gestion_rrss_ancash_minam2023"
# 0 = balanceo 1:1 dinámico (170 OEFA vs 170 pseudoausencias)
DEFAULT_BG_POINTS = int(os.getenv("GEOBOT_BACKGROUND_POINTS", "0"))

# Nombres exactos de las 7 capas en projects/geobot-ancash-2026/assets/
ASSET_NAMES = {
    "provincias": "01_provincias_ancash_inei_2023",
    "limite": "02_lim_ancash_inei_2023",
    "ccpp": "03_centros_poblados_ancash_ign",
    "rios": "04_rios_quebradas_ancash_ign",
    "lagunas": "05_lagunas_ancash_ana",
    "botaderos": "06_botaderos_oefa_ancash_170",
    "vias": "07_red_vial_osm_ancash",
}

BANDAS_OPT16 = [
    "NDVI",
    "BSI",
    "LST_C",
    "Pendiente",
    "Elevacion",
    "Dist_Vias",
    "Dist_CCPP",
    "Dist_Hidrica",
    "Densidad_Pob",
    "Pob_Influencia_1km",
    "Uso_Suelo",
    "Delta_NDVI",
    "Delta_BSI",
    "Delta_LST",
    "Delta_Pob",
    "Cob_Disp_Adec",
]
BANDAS_INFORMATIVAS = ["NDBI", "Anom_Termica"]
BANDAS_MODELO = BANDAS_OPT16

VARIABLES_PROVENANCE = [
    {
        "variable": "NDVI",
        "grupo": "Espectral (Sentinel-2)",
        "fuente": "COPERNICUS/S2_SR_HARMONIZED (B8, B4; máscara SCL)",
        "periodo": "2025-01-01 a 2025-12-31 (< 40 % nubes, mediana anual)",
        "resolucion": "10–30 m",
        "formula_o_delta": "(B8 − B4) / (B8 + B4)",
    },
    {
        "variable": "NDBI",
        "grupo": "Espectral (Sentinel-2)",
        "fuente": "COPERNICUS/S2_SR_HARMONIZED (B11, B8; máscara SCL)",
        "periodo": "2025-01-01 a 2025-12-31 (< 40 % nubes, mediana anual)",
        "resolucion": "20–30 m",
        "formula_o_delta": "(B11 − B8) / (B11 + B8)",
    },
    {
        "variable": "BSI",
        "grupo": "Espectral (Sentinel-2)",
        "fuente": "COPERNICUS/S2_SR_HARMONIZED (B11, B4, B8, B2)",
        "periodo": "2025-01-01 a 2025-12-31 (< 40 % nubes, mediana anual)",
        "resolucion": "20–30 m",
        "formula_o_delta": "((B11 + B4) − (B8 + B2)) / ((B11 + B4) + (B8 + B2))",
    },
    {
        "variable": "LST_C",
        "grupo": "Térmica (Landsat 8/9)",
        "fuente": "LANDSAT/LC08 + LC09 C02 T1_L2 (ST_B10, QA_PIXEL)",
        "periodo": "2025-01-01 a 2025-12-31 (< 50 % nubes, mediana anual)",
        "resolucion": "30 m (térmica reescalada)",
        "formula_o_delta": "ST_B10 × 0,00341802 + 149,0 − 273,15 (°C)",
    },
    {
        "variable": "Anom_Termica",
        "grupo": "Térmica (Landsat 8/9)",
        "fuente": "Derivada de LST_C 2025 respecto a mediana regional Áncash",
        "periodo": "2025-01-01 a 2025-12-31",
        "resolucion": "30 m (mediana regional a 1 000 m)",
        "formula_o_delta": "LST_C(2025) − Mediana_Regional_Áncash(2025) (°C)",
    },
    {
        "variable": "Pendiente",
        "grupo": "Topográfica (SRTM)",
        "fuente": "USGS/SRTMGL1_003 (ee.Terrain.slope)",
        "periodo": "Modelo digital estático de referencia (SRTM v3)",
        "resolucion": "30 m",
        "formula_o_delta": "Pendiente del terreno en grados (°)",
    },
    {
        "variable": "Elevacion",
        "grupo": "Topográfica (SRTM)",
        "fuente": "USGS/SRTMGL1_003 (banda elevation)",
        "periodo": "Modelo digital estático de referencia (SRTM v3)",
        "resolucion": "30 m",
        "formula_o_delta": "Altitud sobre el nivel del mar (m s. n. m.)",
    },
    {
        "variable": "Dist_Vias",
        "grupo": "Proximidad espacial",
        "fuente": "OpenStreetMap 2026 (07_red_vial_osm_ancash, 27 757 tramos)",
        "periodo": "Corte vectorial 2026 (incluye trochas y caminos rurales)",
        "resolucion": "100 m (tpe. máx. 20 000 m)",
        "formula_o_delta": "Distancia euclidiana al tramo vial más cercano (m)",
    },
    {
        "variable": "Dist_CCPP",
        "grupo": "Proximidad espacial",
        "fuente": "INEI / IGN (03_centros_poblados_ancash_ign, 7 411 centros)",
        "periodo": "Cartografía oficial vigente INEI/IGN",
        "resolucion": "100 m (tpe. máx. 20 000 m)",
        "formula_o_delta": "Distancia euclidiana al centro poblado más cercano (m)",
    },
    {
        "variable": "Dist_Hidrica",
        "grupo": "Proximidad espacial",
        "fuente": "IGN (9 644 ríos) + ANA (2 038 lagunas) + JRC GSW (>= 25 %)",
        "periodo": "Hidrografía oficial IGN/ANA + serie histórica JRC 1984–2021",
        "resolucion": "100 m en EPSG:32718 (fastDistanceTransform)",
        "formula_o_delta": "Distancia al cuerpo de agua más cercano (m; umbral MINAM 500 m)",
    },
    {
        "variable": "Densidad_Pob",
        "grupo": "Demográfica (GHSL)",
        "fuente": "JRC/GHSL/P2023A/GHS_POP/2025",
        "periodo": "Época demográfica 2025",
        "resolucion": "100 m (EPSG:32718)",
        "formula_o_delta": "Habitantes estimados por celda de 100 m × 100 m",
    },
    {
        "variable": "Pob_Influencia_1km",
        "grupo": "Demográfica (GHSL)",
        "fuente": "JRC/GHSL/P2023A/GHS_POP/2025 (focalMean radio 10 px)",
        "periodo": "Época demográfica 2025",
        "resolucion": "100 m (ventana circular fija de 1 km)",
        "formula_o_delta": "Media poblacional en radio de 1 km alrededor del píxel",
    },
    {
        "variable": "Uso_Suelo",
        "grupo": "Cobertura terrestre",
        "fuente": "GOOGLE/DYNAMICWORLD/V1 (banda label, moda anual)",
        "periodo": "2025-01-01 a 2025-12-31",
        "resolucion": "10 m",
        "formula_o_delta": "Clase modal 0–8 (Agua, Árboles, Pasto, Cultivos, Matorral, Urbano, Suelo desnudo, Nieve)",
    },
    {
        "variable": "Delta_NDVI",
        "grupo": "Cambio multitemporal (2020 → 2025)",
        "fuente": "Sentinel-2 2025 (<40% nubes) − Sentinel-2 2020 (<30% nubes)",
        "periodo": "2020-01-01..2020-12-31 vs. 2025-01-01..2025-12-31",
        "resolucion": "30 m",
        "formula_o_delta": "NDVI(2025) − NDVI(2020) · Negativo = pérdida de vegetación",
    },
    {
        "variable": "Delta_BSI",
        "grupo": "Cambio multitemporal (2020 → 2025)",
        "fuente": "Sentinel-2 2025 (<40% nubes) − Sentinel-2 2020 (<30% nubes)",
        "periodo": "2020-01-01..2020-12-31 vs. 2025-01-01..2025-12-31",
        "resolucion": "30 m",
        "formula_o_delta": "BSI(2025) − BSI(2020) · Positivo = mayor suelo desnudo / residuo expuesto",
    },
    {
        "variable": "Delta_LST",
        "grupo": "Cambio multitemporal (2020 → 2025)",
        "fuente": "Landsat 8/9 2025 (<50% nubes) − Landsat 8 2020 (<50% nubes)",
        "periodo": "2020-01-01..2020-12-31 vs. 2025-01-01..2025-12-31",
        "resolucion": "30 m",
        "formula_o_delta": "LST_C(2025) − LST_C(2020) (°C) · Positivo = calentamiento superficial",
    },
    {
        "variable": "Delta_Pob",
        "grupo": "Cambio multitemporal (2020 → 2025)",
        "fuente": "JRC GHSL POP 2025 − JRC GHSL POP 2020",
        "periodo": "Época 2020 vs. Época 2025",
        "resolucion": "100 m (EPSG:32718)",
        "formula_o_delta": "Densidad_Pob(2025) − Densidad_Pob(2020) · Positivo = expansión demográfica",
    },
    {
        "variable": "Cob_Disp_Adec",
        "grupo": "Gestión municipal (MINAM / SIGERSOL)",
        "fuente": "MINAM / SIGERSOL 2023 (11_distritos_gestion_rrss_ancash_minam2023)",
        "periodo": "Reporte distrital vigente 2023",
        "resolucion": "Nivel distrital rasterizado a 30 m (EPSG:32718)",
        "formula_o_delta": "Porcentaje de residuos sólidos con disposición final adecuada (%)",
    },
]

NOMBRES_DW = {
    0: "Agua",
    1: "Árboles",
    2: "Pasto",
    3: "Veg. inundada",
    4: "Cultivos",
    5: "Matorral",
    6: "Urbano",
    7: "Suelo desnudo",
    8: "Nieve/Hielo",
}

PROVINCIAS_ANCASH = [
    "HUARAZ",
    "HUARI",
    "BOLOGNESI",
    "SANTA",
    "HUAYLAS",
    "YUNGAY",
    "CARHUAZ",
    "RECUAY",
    "CASMA",
    "HUARMEY",
    "OCROS",
    "PALLASCA",
    "SIHUAS",
    "CORONGO",
    "POMABAMBA",
    "MARISCAL LUZURIAGA",
    "ANTONIO RAYMONDI",
    "AIJA",
    "ASUNCION",
    "CARLOS FERMIN FITZCARRALD",
]

PALETA_RIESGO = {
    "min": 0.0,
    "max": 1.0,
    "palette": ["#1a9850", "#91cf60", "#d9ef8b", "#fee08b", "#fc8d59", "#d73027"],
}
PALETA_DW = {
    "min": 0,
    "max": 8,
    "palette": [
        "#419bdf",
        "#397d49",
        "#88b053",
        "#7a87c6",
        "#e49635",
        "#dfc35a",
        "#c4281b",
        "#a59b8f",
        "#b39fe1",
    ],
}
PALETA_LST_ANOM = {"min": -5, "max": 10, "palette": ["#2c7bb6", "#ffffbf", "#d7191c"]}
PALETA_HIDRICA = {"min": 0, "max": 5000, "palette": ["#08519c", "#6baed6", "#eff3ff"]}

# Configuración de capas raster del visor (Susceptibilidad OPT16 + 16 predictoras RF + 2 informativas)
LAYER_CONFIGS: dict[str, dict[str, Any]] = {
    "susceptibilidad": {
        "band": "Susceptibilidad",
        "name": "Susceptibilidad a botaderos (RF OPT16 · 16 vars)",
        "group": "Resultado del modelo",
        "min": 0.0,
        "max": 1.0,
        "palette": PALETA_RIESGO["palette"],
        "min_label": "0% Muy baja",
        "mid_label": "50% Umbral",
        "max_label": "100% Muy alta",
        "used_in_rf": True,
    },
    "ndvi": {
        "band": "NDVI",
        "name": "01 · NDVI (Vegetación S2 2025)",
        "group": "Espectrales (Sentinel-2)",
        "min": -0.2,
        "max": 0.8,
        "palette": ["#964B00", "#FFFFCC", "#006400"],
        "min_label": "-0.2 (Sin veg.)",
        "mid_label": "0.3",
        "max_label": "0.8 (Densa)",
        "used_in_rf": True,
    },
    "ndbi": {
        "band": "NDBI",
        "name": "02 · NDBI (Área construida S2 2025 · Informativa)",
        "group": "Espectrales (Sentinel-2)",
        "min": -0.5,
        "max": 0.5,
        "palette": ["#006400", "#FFFFFF", "#B22222"],
        "min_label": "-0.5 (Veg.)",
        "mid_label": "0.0",
        "max_label": "+0.5 (Urbano/Exp.)",
        "used_in_rf": False,
    },
    "bsi": {
        "band": "BSI",
        "name": "03 · BSI (Suelo desnudo S2 2025)",
        "group": "Espectrales (Sentinel-2)",
        "min": -0.5,
        "max": 0.5,
        "palette": ["#006400", "#FFFFCC", "#8B4513"],
        "min_label": "-0.5 (Cubierto)",
        "mid_label": "0.0",
        "max_label": "+0.5 (Suelo desnudo)",
        "used_in_rf": True,
    },
    "lst_c": {
        "band": "LST_C",
        "name": "04 · LST_C (Temperatura superficial °C)",
        "group": "Térmicas (Landsat 8/9)",
        "min": 0,
        "max": 45,
        "palette": ["#313695", "#FFFFBF", "#A50026"],
        "min_label": "0 °C",
        "mid_label": "22.5 °C",
        "max_label": "45 °C",
        "used_in_rf": True,
    },
    "anom_termica": {
        "band": "Anom_Termica",
        "name": "05 · Anomalía térmica LST (°C · Informativa)",
        "group": "Térmicas (Landsat 8/9)",
        "min": -5,
        "max": 10,
        "palette": PALETA_LST_ANOM["palette"],
        "min_label": "-5 °C (Frío)",
        "mid_label": "+2.5 °C",
        "max_label": "+10 °C (Cálido)",
        "used_in_rf": False,
    },
    "pendiente": {
        "band": "Pendiente",
        "name": "06 · Pendiente del terreno (°)",
        "group": "Topografía (SRTM 30 m)",
        "min": 0,
        "max": 60,
        "palette": ["#FFFFCC", "#FD8D3C", "#800026"],
        "min_label": "0° (Plano)",
        "mid_label": "30°",
        "max_label": "60° (Escarpado)",
        "used_in_rf": True,
    },
    "elevacion": {
        "band": "Elevacion",
        "name": "07 · Elevación SRTM (m s. n. m.)",
        "group": "Topografía (SRTM 30 m)",
        "min": 0,
        "max": 6000,
        "palette": ["#006837", "#FFFFBF", "#8C510A", "#FFFFFF"],
        "min_label": "0 m",
        "mid_label": "3 000 m",
        "max_label": "6 000 m",
        "used_in_rf": True,
    },
    "dist_vias": {
        "band": "Dist_Vias",
        "name": "08 · Distancia a vías OSM (m)",
        "group": "Proximidad espacial",
        "min": 0,
        "max": 10000,
        "palette": ["#d73027", "#fee08b", "#08306B"],
        "min_label": "0 m (Junto a vía)",
        "mid_label": "5 000 m",
        "max_label": ">= 10 000 m",
        "used_in_rf": True,
    },
    "dist_ccpp": {
        "band": "Dist_CCPP",
        "name": "09 · Distancia a centros poblados INEI (m)",
        "group": "Proximidad espacial",
        "min": 0,
        "max": 15000,
        "palette": ["#d73027", "#fee08b", "#08306B"],
        "min_label": "0 m (Cerca CCPP)",
        "mid_label": "7 500 m",
        "max_label": ">= 15 000 m",
        "used_in_rf": True,
    },
    "dist_hidrica": {
        "band": "Dist_Hidrica",
        "name": "10 · Proximidad hídrica IGN+ANA+JRC (m)",
        "group": "Proximidad espacial",
        "min": 0,
        "max": 5000,
        "palette": PALETA_HIDRICA["palette"],
        "min_label": "0 m (Cauce)",
        "mid_label": "2 500 m",
        "max_label": ">= 5 000 m",
        "used_in_rf": True,
    },
    "densidad_pob": {
        "band": "Densidad_Pob",
        "name": "11 · Densidad poblacional GHSL 2025",
        "group": "Demografía (GHSL)",
        "min": 0,
        "max": 50,
        "palette": ["#ffffff", "#feb24c", "#e31a1c"],
        "min_label": "0 hab/ha",
        "mid_label": "25 hab/ha",
        "max_label": ">= 50 hab/ha",
        "used_in_rf": True,
    },
    "pob_influencia_1km": {
        "band": "Pob_Influencia_1km",
        "name": "12 · Influencia poblacional 1 km (GHSL)",
        "group": "Demografía (GHSL)",
        "min": 0,
        "max": 50,
        "palette": ["#ffffff", "#feb24c", "#e31a1c"],
        "min_label": "0 hab",
        "mid_label": "25 hab",
        "max_label": ">= 50 hab",
        "used_in_rf": True,
    },
    "uso_suelo": {
        "band": "Uso_Suelo",
        "name": "13 · Uso de suelo (Dynamic World 2025)",
        "group": "Cobertura terrestre",
        "min": 0,
        "max": 8,
        "palette": PALETA_DW["palette"],
        "min_label": "0 Agua",
        "mid_label": "4 Cultivos",
        "max_label": "8 Nieve",
        "used_in_rf": True,
    },
    "delta_ndvi": {
        "band": "Delta_NDVI",
        "name": "14 · Delta NDVI (2020 → 2025)",
        "group": "Cambio multitemporal (2020→2025)",
        "min": -0.4,
        "max": 0.4,
        "palette": ["#D73027", "#FFFFFF", "#1A9850"],
        "min_label": "-0.4 (Pérdida veg.)",
        "mid_label": "0.0",
        "max_label": "+0.4 (Ganancia)",
        "used_in_rf": True,
    },
    "delta_bsi": {
        "band": "Delta_BSI",
        "name": "15 · Delta BSI (2020 → 2025)",
        "group": "Cambio multitemporal (2020→2025)",
        "min": -0.4,
        "max": 0.4,
        "palette": ["#2166AC", "#FFFFFF", "#B2182B"],
        "min_label": "-0.4 (Menos suelo)",
        "mid_label": "0.0",
        "max_label": "+0.4 (Más suelo/res.)",
        "used_in_rf": True,
    },
    "delta_lst": {
        "band": "Delta_LST",
        "name": "16 · Delta LST térmica (2020 → 2025 °C)",
        "group": "Cambio multitemporal (2020→2025)",
        "min": -10,
        "max": 10,
        "palette": ["#2166AC", "#FFFFFF", "#B2182B"],
        "min_label": "-10 °C",
        "mid_label": "0 °C",
        "max_label": "+10 °C",
        "used_in_rf": True,
    },
    "delta_pob": {
        "band": "Delta_Pob",
        "name": "17 · Delta población (2020 → 2025)",
        "group": "Cambio multitemporal (2020→2025)",
        "min": -20,
        "max": 20,
        "palette": ["#2166AC", "#FFFFFF", "#B2182B"],
        "min_label": "-20 hab",
        "mid_label": "0",
        "max_label": "+20 hab",
        "used_in_rf": True,
    },
    "cob_disp_adec": {
        "band": "Cob_Disp_Adec",
        "name": "18 · Cobertura disposición adecuada RR.SS. (%)",
        "group": "Gestión municipal (MINAM 2023)",
        "min": 0,
        "max": 100,
        "palette": ["#d73027", "#fee08b", "#1a9850"],
        "min_label": "0% (Sin cob.)",
        "mid_label": "50%",
        "max_label": "100% (Adecuada)",
        "used_in_rf": True,
    },
}

_EE_LOCK = threading.Lock()
_EE_INITIALIZED = False
_EE_LAST_ERROR: str | None = None
_RESOLVED_ASSET_ID: str | None = None
_ASSET_CHECKED_AT: float = 0.0

_LAYER_TILES_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_CONTRAST_CACHE: tuple[float, list[dict[str, Any]]] | None = None
_TILES_TTL_S = 2 * 3600.0
_SESSION_PIPELINE: dict[str, Any] | None = None


def _import_ee():
    import ee  # type: ignore

    return ee


def init_ee(force: bool = False) -> tuple[bool, str | None]:
    global _EE_INITIALIZED, _EE_LAST_ERROR
    with _EE_LOCK:
        if _EE_INITIALIZED and not force:
            return True, None
        try:
            ee = _import_ee()
            sa_raw = os.getenv("GEE_SERVICE_ACCOUNT_JSON", "").strip()
            if sa_raw:
                import base64

                if not sa_raw.startswith("{"):
                    sa_raw = base64.b64decode(sa_raw).decode("utf-8")
                sa_info = json.loads(sa_raw)
                sa_email = sa_info.get("client_email") or os.getenv("GEE_SERVICE_ACCOUNT_EMAIL", "").strip()
                if not sa_email:
                    raise ValueError("GEE_SERVICE_ACCOUNT_JSON no contiene client_email")
                creds = ee.ServiceAccountCredentials(sa_email, key_data=sa_raw)
                ee.Initialize(credentials=creds, project=GEE_PROJECT_ID)
            else:
                ee.Initialize(project=GEE_PROJECT_ID)
            _EE_INITIALIZED = True
            _EE_LAST_ERROR = None
            return True, None
        except Exception as exc:
            _EE_INITIALIZED = False
            _EE_LAST_ERROR = str(exc)
            return False, _EE_LAST_ERROR


def resolve_precomputed_asset(force_refresh: bool = False) -> str | None:
    global _RESOLVED_ASSET_ID, _ASSET_CHECKED_AT
    now = time.monotonic()
    ttl = 600 if _RESOLVED_ASSET_ID else 30
    if not force_refresh and _ASSET_CHECKED_AT > 0 and (now - _ASSET_CHECKED_AT) < ttl:
        return _RESOLVED_ASSET_ID

    ok, _ = init_ee()
    if not ok:
        return None
    ee = _import_ee()
    candidates = [STACK_ASSET_OPT16_ID, STACK_ASSET_ID]
    if FALLBACK_STACK_ASSET_ID not in candidates:
        candidates.append(FALLBACK_STACK_ASSET_ID)

    found = None
    for cid in candidates:
        if not cid:
            continue
        try:
            info = ee.data.getAsset(cid)
            if info and info.get("type") in {"IMAGE", "Image"}:
                found = cid
                break
        except Exception:
            continue

    _RESOLVED_ASSET_ID = found
    _ASSET_CHECKED_AT = now
    return found


def get_ee_status() -> dict[str, Any]:
    ok, err = init_ee()
    asset_id = resolve_precomputed_asset() if ok else None
    return {
        "model_version": MODEL_VERSION,
        "n_variables": len(BANDAS_OPT16),
        "project_id": GEE_PROJECT_ID,
        "assets_prefix": ASSETS_PREFIX,
        "configured_stack_asset": STACK_ASSET_OPT16_ID,
        "fallback_stack_asset": STACK_ASSET_ID,
        "ee_initialized": ok,
        "ee_error": err,
        "precomputed_asset_ready": bool(asset_id),
        "active_stack_asset": asset_id,
        "mode": "precomputed_asset" if asset_id else ("gee_live_on_the_fly" if ok else "offline_cache_only"),
    }


def generate_spatial_blocks_geojson(
    provinces_path: Path = DEFAULT_PROVINCES_PATH,
    output_path: Path = DEFAULT_BLOCKS_PATH,
    block_size_m: int = 25000,
) -> dict[str, Any]:
    """Genera la malla exacta de bloques espaciales 25 km × 25 km (EPSG:32718 → WGS84)
    usando la misma fórmula hash que GEE (`abs(sin(bx*17.13 + by*53.87)*10000) % 1 < 0.8`)."""
    from pyproj import Transformer

    to_utm = Transformer.from_crs("EPSG:4326", "EPSG:32718", always_xy=True)
    to_wgs = Transformer.from_crs("EPSG:32718", "EPSG:4326", always_xy=True)

    prov_geo = json.loads(provinces_path.read_text(encoding="utf-8"))
    # Calcular envolvente UTM 18S y cajas por provincia para filtrar celdas sobre Áncash
    xs: list[float] = []
    ys: list[float] = []
    prov_bboxes: list[tuple[float, float, float, float]] = []

    def _collect_xy(coords, px, py):
        if not coords:
            return
        if isinstance(coords[0], (int, float)):
            ux, uy = to_utm.transform(coords[0], coords[1])
            px.append(ux)
            py.append(uy)
        else:
            for c in coords:
                _collect_xy(c, px, py)

    for feat in prov_geo.get("features", []):
        px: list[float] = []
        py: list[float] = []
        _collect_xy(feat.get("geometry", {}).get("coordinates", []), px, py)
        if px and py:
            xs.extend(px)
            ys.extend(py)
            prov_bboxes.append((min(px), min(py), max(px), max(py)))

    min_bx = math.floor(min(xs) / block_size_m)
    max_bx = math.floor(max(xs) / block_size_m)
    min_by = math.floor(min(ys) / block_size_m)
    max_by = math.floor(max(ys) / block_size_m)

    features = []
    for bx in range(min_bx, max_bx + 1):
        for by in range(min_by, max_by + 1):
            x0, x1 = bx * block_size_m, (bx + 1) * block_size_m
            y0, y1 = by * block_size_m, (by + 1) * block_size_m
            # Mantener bloques que intersectan la envolvente de alguna provincia de Áncash
            intersects = any(not (x1 < p[0] or x0 > p[2] or y1 < p[1] or y0 > p[3]) for p in prov_bboxes)
            if not intersects:
                continue
            h = abs(math.sin(bx * 17.13 + by * 53.87) * 10000.0) % 1.0
            particion = "train" if h < 0.8 else "test"
            corners_utm = [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]
            ring_wgs = [list(to_wgs.transform(cx, cy)) for cx, cy in corners_utm]
            features.append(
                {
                    "type": "Feature",
                    "geometry": {"type": "Polygon", "coordinates": [ring_wgs]},
                    "properties": {
                        "bloque_id": f"{bx}_{by}",
                        "bloque_x": bx,
                        "bloque_y": by,
                        "particion": particion,
                        "hash": round(h, 4),
                        "size_km": block_size_m // 1000,
                    },
                }
            )

    fc = {"type": "FeatureCollection", "features": features}
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(fc, ensure_ascii=False), encoding="utf-8")
    return fc


def build_feature_stack_and_training(background_points: int = DEFAULT_BG_POINTS) -> dict[str, Any]:
    ok, err = init_ee()
    if not ok:
        raise RuntimeError(f"No se pudo inicializar Google Earth Engine: {err}")
    ee = _import_ee()

    ancash = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["limite"])
    geom_ancash = ancash.geometry()
    proj_utm18s = ee.Projection("EPSG:32718")
    provincias_ancash = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["provincias"])
    red_vial_total = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["vias"])
    centros_poblados = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["ccpp"])
    botaderos_oefa = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["botaderos"]).filterBounds(geom_ancash)
    rios_ancash = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["rios"])
    lagunas_ancash = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["lagunas"])

    # Sentinel-2 2025
    def enmascarar_s2(imagen):
        scl = imagen.select("SCL")
        mascara = (
            scl.neq(0)
            .And(scl.neq(1))
            .And(scl.neq(3))
            .And(scl.neq(8))
            .And(scl.neq(9))
            .And(scl.neq(10))
            .And(scl.neq(11))
        )
        return imagen.updateMask(mascara).select(["B2", "B4", "B8", "B11"]).divide(10000).toFloat()

    s2_col_2025 = (
        ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
        .filterBounds(geom_ancash)
        .filterDate("2025-01-01", "2026-01-01")
        .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", 40))
    )
    s2_comp = s2_col_2025.map(enmascarar_s2).median().clip(geom_ancash)
    ndvi = s2_comp.normalizedDifference(["B8", "B4"]).unmask(0).rename("NDVI")
    ndbi = s2_comp.normalizedDifference(["B11", "B8"]).unmask(0).rename("NDBI")
    bsi = (
        s2_comp.expression(
            "((B11 + B4) - (B8 + B2)) / ((B11 + B4) + (B8 + B2))",
            {
                "B11": s2_comp.select("B11"),
                "B4": s2_comp.select("B4"),
                "B8": s2_comp.select("B8"),
                "B2": s2_comp.select("B2"),
            },
        )
        .unmask(0)
        .rename("BSI")
    )

    # Sentinel-2 2020 (línea base deltas)
    def indices_s2_2020(imagen):
        scl = imagen.select("SCL")
        mascara = (
            scl.neq(0)
            .And(scl.neq(1))
            .And(scl.neq(3))
            .And(scl.neq(8))
            .And(scl.neq(9))
            .And(scl.neq(10))
            .And(scl.neq(11))
        )
        img = imagen.updateMask(mascara).select(["B2", "B4", "B8", "B11"]).divide(10000)
        ndvi20 = img.normalizedDifference(["B8", "B4"]).rename("NDVI_2020")
        bsi20 = img.expression(
            "((B11 + B4) - (B8 + B2)) / ((B11 + B4) + (B8 + B2))",
            {
                "B11": img.select("B11"),
                "B4": img.select("B4"),
                "B8": img.select("B8"),
                "B2": img.select("B2"),
            },
        ).rename("BSI_2020")
        return ee.Image.cat([ndvi20, bsi20]).toFloat()

    s2_col_2020 = (
        ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
        .filterBounds(geom_ancash)
        .filterDate("2020-01-01", "2021-01-01")
        .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", 30))
    )
    s2_hist_2020 = s2_col_2020.map(indices_s2_2020).median().clip(geom_ancash)
    delta_ndvi = ndvi.subtract(s2_hist_2020.select("NDVI_2020")).unmask(0).rename("Delta_NDVI")
    delta_bsi = bsi.subtract(s2_hist_2020.select("BSI_2020")).unmask(0).rename("Delta_BSI")

    uso_suelo = (
        ee.ImageCollection("GOOGLE/DYNAMICWORLD/V1")
        .filterBounds(geom_ancash)
        .filterDate("2025-01-01", "2026-01-01")
        .select("label")
        .mode()
        .unmask(-1)
        .clip(geom_ancash)
        .rename("Uso_Suelo")
    )

    # Térmica Landsat 8/9 (2025 y línea base 2020)
    def procesar_lst(img):
        qa = img.select("QA_PIXEL")
        mask = (
            qa.bitwiseAnd(1 << 1)
            .eq(0)
            .And(qa.bitwiseAnd(1 << 2).eq(0))
            .And(qa.bitwiseAnd(1 << 3).eq(0))
            .And(qa.bitwiseAnd(1 << 4).eq(0))
        )
        lst_c = img.select("ST_B10").multiply(0.00341802).add(149.0).subtract(273.15).rename("LST_C")
        return lst_c.updateMask(mask).toFloat()

    landsat_col = (
        ee.ImageCollection("LANDSAT/LC08/C02/T1_L2")
        .merge(ee.ImageCollection("LANDSAT/LC09/C02/T1_L2"))
        .filterBounds(geom_ancash)
        .filterDate("2025-01-01", "2026-01-01")
        .filter(ee.Filter.lt("CLOUD_COVER", 50))
        .map(procesar_lst)
    )
    lst_raw = landsat_col.median().clip(geom_ancash)
    lst_mediana_regional = ee.Number(
        lst_raw.reduceRegion(
            reducer=ee.Reducer.median(),
            geometry=geom_ancash,
            scale=1000,
            tileScale=8,
            maxPixels=1e8,
        ).get("LST_C")
    )
    lst_c = lst_raw.unmask(lst_mediana_regional).rename("LST_C")
    anomalia_termica = lst_c.subtract(lst_mediana_regional).rename("Anom_Termica")

    landsat_col_2020 = (
        ee.ImageCollection("LANDSAT/LC08/C02/T1_L2")
        .filterBounds(geom_ancash)
        .filterDate("2020-01-01", "2021-01-01")
        .filter(ee.Filter.lt("CLOUD_COVER", 50))
        .map(procesar_lst)
    )
    lst_2020 = landsat_col_2020.median().clip(geom_ancash).unmask(lst_mediana_regional).rename("LST_2020")
    delta_lst = lst_c.subtract(lst_2020).rename("Delta_LST")

    # Topografía
    srtm = ee.Image("USGS/SRTMGL1_003").clip(geom_ancash)
    elevacion = srtm.select("elevation").unmask(0).rename("Elevacion")
    pendiente = ee.Terrain.slope(elevacion).unmask(0).rename("Pendiente")

    # Distancias y demografía GHSL 2020/2025
    dist_vias = red_vial_total.distance(20000, 100).unmask(20000).clip(geom_ancash).rename("Dist_Vias")
    dist_ccpp = centros_poblados.distance(20000, 100).unmask(20000).clip(geom_ancash).rename("Dist_CCPP")

    agua_jrc = ee.Image("JRC/GSW1_4/GlobalSurfaceWater").select("occurrence").gte(25).unmask(0).byte()
    mascara_agua = (
        ee.Image(0)
        .byte()
        .paint(rios_ancash, 1)
        .paint(lagunas_ancash, 1)
        .max(agua_jrc)
        .reproject(crs=proj_utm18s, scale=100)
    )
    dist_hidrica = (
        mascara_agua.fastDistanceTransform(256).sqrt().multiply(100).unmask(20000).clip(geom_ancash).rename("Dist_Hidrica")
    )

    pop_ghsl = (
        ee.Image("JRC/GHSL/P2023A/GHS_POP/2025")
        .select("population_count")
        .unmask(0)
        .reproject(crs=proj_utm18s, scale=100)
        .clip(geom_ancash)
        .rename("Densidad_Pob")
    )
    pop_ghsl_2020 = (
        ee.Image("JRC/GHSL/P2023A/GHS_POP/2020")
        .select("population_count")
        .unmask(0)
        .reproject(crs=proj_utm18s, scale=100)
        .clip(geom_ancash)
        .rename("Densidad_Pob_2020")
    )
    delta_pob = pop_ghsl.subtract(pop_ghsl_2020).rename("Delta_Pob")
    pop_influencia_1km = pop_ghsl.focalMean(radius=10, units="pixels").rename("Pob_Influencia_1km")

    dist_rrss = ee.FeatureCollection(DISTRITOS_RRSS_ASSET_ID)
    cob_disp_adec = (
        dist_rrss.reduceToImage(["cob_disp_p"], ee.Reducer.first())
        .unmask(0)
        .toFloat()
        .rename("Cob_Disp_Adec")
        .clip(geom_ancash)
    )

    raster_variables = ee.Image.cat(
        [
            ndvi,
            ndbi,
            bsi,
            lst_c,
            anomalia_termica,
            pendiente,
            elevacion,
            dist_vias,
            dist_ccpp,
            dist_hidrica,
            pop_ghsl,
            pop_influencia_1km,
            uso_suelo,
            delta_ndvi,
            delta_bsi,
            delta_lst,
            delta_pob,
            cob_disp_adec,
        ]
    ).toFloat()
    raster_opt16 = raster_variables.select(BANDAS_OPT16)

    # Muestreo balanceado 1:1 (170 OEFA vs 170 pseudoausencias) y partición espacial 25 km
    puntos_positivos = botaderos_oefa.map(
        lambda f: ee.Feature(
            f.geometry().centroid(1),
            {
                "clase": 1,
                "nombre": f.get("NOMBRE"),
                "provincia": f.get("PROVINCIA"),
                "distrito": f.get("DISTRITO"),
                "anio": f.get("ANIO"),
            },
        )
    )
    buffer_exclusion = botaderos_oefa.map(lambda f: f.buffer(1000))
    area_no_botadero = geom_ancash.difference(buffer_exclusion.geometry(), ee.ErrorMargin(100))

    n_fondo = botaderos_oefa.size() if background_points <= 0 else background_points
    puntos_comparacion = ee.FeatureCollection.randomPoints(
        region=area_no_botadero, points=n_fondo, seed=42, maxError=50
    ).map(lambda f: f.set({"clase": 0, "nombre": "Pseudoausencia (No-Botadero)"}))

    muestras_pos = raster_opt16.sampleRegions(
        collection=puntos_positivos,
        properties=["clase", "nombre", "provincia", "distrito", "anio"],
        projection=proj_utm18s,
        scale=30,
        tileScale=16,
        geometries=True,
    )
    muestras_comp = raster_opt16.sampleRegions(
        collection=puntos_comparacion,
        properties=["clase", "nombre"],
        projection=proj_utm18s,
        scale=30,
        tileScale=16,
        geometries=True,
    )
    dataset_total = muestras_pos.merge(muestras_comp)

    def asignar_bloque(f):
        coords = f.geometry().transform(proj_utm18s, 1).coordinates()
        bx = ee.Number(coords.get(0)).divide(25000).floor()
        by = ee.Number(coords.get(1)).divide(25000).floor()
        bloque_id = bx.format("%d").cat("_").cat(by.format("%d"))
        h = bx.multiply(17.13).add(by.multiply(53.87)).sin().multiply(10000).abs().mod(1)
        return f.set({"particion": ee.Algorithms.If(h.lt(0.8), "train", "test"), "bloque_id": bloque_id})

    dataset_part = dataset_total.map(asignar_bloque)
    train_set = dataset_part.filter(ee.Filter.eq("particion", "train"))
    test_set = dataset_part.filter(ee.Filter.eq("particion", "test"))

    rf_clasificador = ee.Classifier.smileRandomForest(
        numberOfTrees=100, variablesPerSplit=4, minLeafPopulation=2, seed=42
    ).train(features=train_set, classProperty="clase", inputProperties=BANDAS_OPT16)

    rf_prob = (
        ee.Classifier.smileRandomForest(numberOfTrees=100, variablesPerSplit=4, minLeafPopulation=2, seed=42)
        .setOutputMode("MULTIPROBABILITY")
        .train(features=train_set, classProperty="clase", inputProperties=BANDAS_OPT16)
    )

    mapa_susceptibilidad = (
        raster_opt16.classify(rf_prob).arrayGet([1]).rename("Susceptibilidad").clip(geom_ancash).toFloat()
    )
    full_stack = ee.Image.cat([mapa_susceptibilidad, raster_variables]).toFloat()

    return {
        "ancash": ancash,
        "geom_ancash": geom_ancash,
        "proj_utm18s": proj_utm18s,
        "provincias_ancash": provincias_ancash,
        "botaderos_oefa": botaderos_oefa,
        "red_vial_total": red_vial_total,
        "s2_col_2025": s2_col_2025,
        "s2_col_2020": s2_col_2020,
        "landsat_col": landsat_col,
        "landsat_col_2020": landsat_col_2020,
        "lst_mediana_regional": lst_mediana_regional,
        "lst_c": lst_c,
        "anomalia_termica": anomalia_termica,
        "delta_lst": delta_lst,
        "dist_hidrica": dist_hidrica,
        "uso_suelo": uso_suelo,
        "raster_variables": raster_variables,
        "puntos_positivos": puntos_positivos,
        "puntos_comparacion": puntos_comparacion,
        "dataset_part": dataset_part,
        "train_set": train_set,
        "test_set": test_set,
        "rf_clasificador": rf_clasificador,
        "rf_prob": rf_prob,
        "mapa_susceptibilidad": mapa_susceptibilidad,
        "full_stack": full_stack,
    }


def _get_session_pipeline() -> dict[str, Any]:
    global _SESSION_PIPELINE
    if _SESSION_PIPELINE is None:
        _SESSION_PIPELINE = build_feature_stack_and_training(DEFAULT_BG_POINTS)
    return _SESSION_PIPELINE


def get_active_stack_image():
    ee = _import_ee()
    asset_id = resolve_precomputed_asset()
    if asset_id == STACK_ASSET_OPT16_ID:
        opt16_img = ee.Image(asset_id)
        susc_band = opt16_img.select(["Susceptibilidad_OPT16"], ["Susceptibilidad"])
        # Adjunta NDBI y Anom_Termica del stack base únicamente como capas informativas (used_in_rf=False)
        try:
            info_bands = ee.Image(STACK_ASSET_ID).select(BANDAS_INFORMATIVAS)
            return ee.Image.cat([susc_band, opt16_img.select(BANDAS_OPT16), info_bands]).toFloat(), "precomputed_asset", asset_id
        except Exception:
            return ee.Image.cat([susc_band, opt16_img.select(BANDAS_OPT16)]).toFloat(), "precomputed_asset", asset_id
    if asset_id:
        base_img = ee.Image(asset_id)
        dist_rrss = ee.FeatureCollection(DISTRITOS_RRSS_ASSET_ID)
        cob_disp_adec = (
            dist_rrss.reduceToImage(["cob_disp_p"], ee.Reducer.first())
            .unmask(0)
            .toFloat()
            .rename("Cob_Disp_Adec")
        )
        return base_img.addBands(cob_disp_adec, overwrite=True).toFloat(), "precomputed_asset", asset_id
    if os.getenv("GEOBOT_PUBLIC_READONLY", "0").strip().lower() in {"1", "true", "yes"}:
        raise RuntimeError("Asset OPT16 no disponible en modo público readonly.")
    pipe = _get_session_pipeline()
    return pipe["full_stack"], "gee_live_on_the_fly", None


def parse_smile_tree(raw_tree: str, tree_number: int) -> dict[str, Any]:
    lines = [ln.rstrip() for ln in str(raw_tree).splitlines() if ln.strip()]
    parsed_nodes: list[dict[str, Any]] = []
    feature_counts: dict[str, int] = {}
    max_depth = 0
    leaf_count = 0

    rule_re = re.compile(
        r"^(?P<indent>\s*)(?P<node_id>\d+)\)\s+(?P<rule>[^;]+?)(?:\s+(?P<count>\d+)\s+(?P<loss>[-0-9.eE]+)\s+(?P<label>\d+)(?:\s+\((?P<probs>[^)]+)\))?)?\s*(?P<leaf>\*)?$"
    )
    split_re = re.compile(r"^([A-Za-z0-9_]+)\s*(<=|>=|<|>|=)\s*([-0-9.eE]+)")

    for ln in lines:
        m = rule_re.match(ln)
        if not m:
            continue
        indent = len(m.group("indent"))
        depth = indent
        if depth > max_depth:
            max_depth = depth
        rule = m.group("rule").strip()
        is_leaf = bool(m.group("leaf"))
        if is_leaf:
            leaf_count += 1
        sm = split_re.match(rule)
        feature = sm.group(1) if sm else None
        operator = sm.group(2) if sm else None
        threshold = float(sm.group(3)) if sm else None
        if feature and feature != "root":
            feature_counts[feature] = feature_counts.get(feature, 0) + 1
        parsed_nodes.append(
            {
                "node_id": int(m.group("node_id")),
                "depth": depth,
                "rule": rule,
                "feature": feature,
                "operator": operator,
                "threshold": threshold,
                "samples": int(m.group("count")) if m.group("count") else None,
                "impurity": float(m.group("loss")) if m.group("loss") else None,
                "predicted_class": int(m.group("label")) if m.group("label") else None,
                "is_leaf": is_leaf,
            }
        )

    top_features = sorted(feature_counts.items(), key=lambda x: x[1], reverse=True)
    return {
        "tree_number": tree_number,
        "total_nodes": len(parsed_nodes),
        "leaf_nodes": leaf_count,
        "max_depth": max_depth,
        "top_split_features": [{"feature": k, "splits": v} for k, v in top_features[:8]],
        "nodes": parsed_nodes,
        "raw_text": str(raw_tree),
    }


def _classify_category(s: float) -> dict[str, str]:
    if s < 0.2:
        return {"level": "Muy baja", "code": "CAT-1", "range": "0 % – 19,9 %"}
    if s < 0.4:
        return {"level": "Baja", "code": "CAT-2", "range": "20 % – 39,9 %"}
    if s < 0.6:
        return {"level": "Media", "code": "CAT-3", "range": "40 % – 59,9 %"}
    if s < 0.8:
        return {"level": "Alta", "code": "CAT-4", "range": "60 % – 79,9 %"}
    return {"level": "Muy alta", "code": "CAT-5", "range": "80 % – 100 %"}


def build_and_save_model_cache(
    output_path: Path = DEFAULT_CACHE_PATH,
    samples_path: Path = DEFAULT_SAMPLES_PATH,
    blocks_path: Path = DEFAULT_BLOCKS_PATH,
    background_points: int = DEFAULT_BG_POINTS,
) -> dict[str, Any]:
    """Ejecuta UNA sola vez el entrenamiento global en GEE en UNA única llamada getInfo()
    (100 árboles + ROC + muestras train/test + casos contraste) y genera la malla 25 km."""
    ee = _import_ee()
    pipe = build_feature_stack_and_training(background_points=background_points)

    rf_clf = pipe["rf_clasificador"]
    rf_prob = pipe["rf_prob"]
    train_set = pipe["train_set"]
    test_set = pipe["test_set"]
    dataset_part = pipe["dataset_part"]

    test_validado = test_set.classify(rf_clf)
    cm = test_validado.errorMatrix("clase", "classification", [0, 1])
    test_prob = test_set.classify(rf_prob).map(lambda f: f.set("prob", ee.Array(f.get("classification")).get([1])))

    # Simplificar muestras particionadas para exportar coordenadas exactas (Train/Test x C0/C1)
    samples_light = dataset_part.select(["clase", "particion", "bloque_id", "nombre", "provincia", "distrito", "anio"])

    casos_fc = ee.FeatureCollection(
        [
            ee.Feature(
                ee.Geometry.Point([-77.54, -9.46]),
                {"caso": "Relleno Sanitario de Pongor (Independencia)", "lat": -9.46, "lon": -77.54},
            ),
            ee.Feature(
                ee.Geometry.Point([-78.48, -9.12]),
                {"caso": "Celda Transitoria El Santa (Km 413)", "lat": -9.12, "lon": -78.48},
            ),
            ee.Feature(
                ee.Geometry.Point([-78.49, -9.13]),
                {"caso": "Pampa La Carbonera (Nuevo Chimbote)", "lat": -9.13, "lon": -78.49},
            ),
        ]
    )

    bundle = ee.Dictionary(
        {
            "explain": rf_clf.explain(),
            "cm_array": cm.array(),
            "accuracy": cm.accuracy(),
            "kappa": cm.kappa(),
            "probs": test_prob.aggregate_array("prob"),
            "clases": test_prob.aggregate_array("clase"),
            "oefa_total": pipe["botaderos_oefa"].size(),
            "osm_tramos": pipe["red_vial_total"].size(),
            "s2_2025_scenes": pipe["s2_col_2025"].size(),
            "s2_2020_scenes": pipe["s2_col_2020"].size(),
            "landsat_2025_scenes": pipe["landsat_col"].size(),
            "landsat_2020_scenes": pipe["landsat_col_2020"].size(),
            "lst_median_ancash_c": pipe["lst_mediana_regional"],
            "lst_oefa_stats": ee.Image.cat([pipe["lst_c"], pipe["anomalia_termica"]]).reduceRegion(
                reducer=ee.Reducer.mean(),
                geometry=pipe["botaderos_oefa"].geometry(),
                scale=30,
                tileScale=16,
                maxPixels=int(1e9),
            ),
            "train_count": train_set.size(),
            "test_count": test_set.size(),
            "train_c0": train_set.filter(ee.Filter.eq("clase", 0)).size(),
            "train_c1": train_set.filter(ee.Filter.eq("clase", 1)).size(),
            "test_c0": test_set.filter(ee.Filter.eq("clase", 0)).size(),
            "test_c1": test_set.filter(ee.Filter.eq("clase", 1)).size(),
            "oefa_lt_500m_water": pipe["dist_hidrica"]
            .reduceRegions(collection=pipe["puntos_positivos"], reducer=ee.Reducer.first(), scale=100)
            .filter(ee.Filter.lt("first", 500))
            .size(),
        }
    ).getInfo()

    # FeatureCollections se obtienen directo con .getInfo() para preservar GeoJSON completo
    samples_fc = samples_light.getInfo() or {"type": "FeatureCollection", "features": []}
    samples_path.parent.mkdir(parents=True, exist_ok=True)
    samples_path.write_text(json.dumps(samples_fc, ensure_ascii=False), encoding="utf-8")

    casos_eval = pipe["full_stack"].reduceRegions(
        collection=casos_fc, reducer=ee.Reducer.first(), scale=30
    ).getInfo() or {}

    # Generar malla exacta 25 km × 25 km (0 EECU)
    if DEFAULT_PROVINCES_PATH.exists():
        generate_spatial_blocks_geojson(DEFAULT_PROVINCES_PATH, blocks_path, block_size_m=25000)

    explain_info = bundle.get("explain") or {}
    raw_trees: list[str] = explain_info.get("trees", [])
    raw_importance: dict[str, float] = explain_info.get("importance", {})
    total_imp = sum(float(v) for v in raw_importance.values()) or 1.0
    weights_pct = sorted(
        [
            {"variable": k, "importance_raw": round(float(v), 4), "weight_pct": round(float(v) / total_imp * 100.0, 2)}
            for k, v in raw_importance.items()
        ],
        key=lambda x: x["weight_pct"],
        reverse=True,
    )

    cm_arr = bundle["cm_array"]
    tn, fp = int(cm_arr[0][0]), int(cm_arr[0][1])
    fn, tp = int(cm_arr[1][0]), int(cm_arr[1][1])
    acc = float(bundle["accuracy"])
    kappa = float(bundle["kappa"])
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    specificity = tn / (tn + fp) if (tn + fp) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0

    probs = bundle["probs"]
    clases = bundle["clases"]
    total_pos = sum(1 for c in clases if int(c) == 1)
    total_neg = sum(1 for c in clases if int(c) == 0)

    roc_curve = []
    for step in range(101, -2, -1):
        t = round(step / 100.0, 2)
        tp_t = sum(1 for p, c in zip(probs, clases) if p >= t and int(c) == 1)
        fp_t = sum(1 for p, c in zip(probs, clases) if p >= t and int(c) == 0)
        roc_curve.append(
            {
                "threshold": t,
                "fpr": round(fp_t / total_neg, 4) if total_neg else 0.0,
                "tpr": round(tp_t / total_pos, 4) if total_pos else 0.0,
            }
        )
    roc_auc = 0.0
    for i in range(len(roc_curve) - 1):
        p1, p2 = roc_curve[i], roc_curve[i + 1]
        roc_auc += (p2["fpr"] - p1["fpr"]) * (p1["tpr"] + p2["tpr"]) / 2.0

    contrast_cases = []
    for feat in casos_eval.get("features", []):
        props = feat.get("properties", {})
        s = float(props.get("Susceptibilidad") or 0.0)
        cat = _classify_category(s)
        contrast_cases.append(
            {
                "name": props.get("caso"),
                "lat": props.get("lat"),
                "lon": props.get("lon"),
                "susceptibility": round(s, 4),
                "susceptibility_pct": round(s * 100.0, 1),
                "level": cat["level"],
                "category_code": cat["code"],
                "dist_vias_m": round(float(props.get("Dist_Vias") or 0.0), 1),
                "dist_hidrica_m": round(float(props.get("Dist_Hidrica") or 0.0), 1),
                "lst_c": round(float(props.get("LST_C") or 0.0), 2),
            }
        )

    lst_stats = bundle.get("lst_oefa_stats") or {}
    payload = {
        "schema_version": "2.0",
        "model_version": MODEL_VERSION,
        "source": "gee_live_sync_170_balanced",
        "trees_synced": True,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "gee_project_id": GEE_PROJECT_ID,
        "assets_prefix": ASSETS_PREFIX,
        "background_points_config": background_points,
        "sampling_mode": "1:1 balanceado dinámico" if background_points <= 0 else f"Fijo ({background_points} fondo)",
        "oefa_audit_note": (
            "La capa oficial 06_botaderos_oefa_ancash_170 contiene 170 botaderos únicos dentro de Áncash: "
            "los 167 del inventario previo más 3 incorporaciones de 2026 (Botadero Huayllash y Botadero de Sector "
            "Pagarin según Resolución N.° 00037-2026-OEFA/DSIS, más Botadero Yanaco en Huaylas)."
        ),
        "model_config": {
            "model_version": MODEL_VERSION,
            "algorithm": "smileRandomForest",
            "number_of_trees": 100,
            "variables_per_split": 4,
            "min_leaf_population": 2,
            "seed": 42,
            "spatial_block_km": 25,
            "exclusion_buffer_m": 1000,
            "crs": "EPSG:32718",
            "scale_m": 30,
            "n_variables": len(BANDAS_MODELO),
        },
        "dataset": {
            "oefa_botaderos": int(bundle["oefa_total"]),
            "osm_road_segments": int(bundle["osm_tramos"]),
            "s2_2025_scenes": int(bundle["s2_2025_scenes"]),
            "s2_2020_scenes": int(bundle["s2_2020_scenes"]),
            "landsat_2025_scenes": int(bundle["landsat_2025_scenes"]),
            "landsat_2020_scenes": int(bundle["landsat_2020_scenes"]),
            "train_samples": int(bundle["train_count"]),
            "test_samples": int(bundle["test_count"]),
            "train_class_0": int(bundle["train_c0"]),
            "train_class_1": int(bundle["train_c1"]),
            "test_class_0": int(bundle["test_c0"]),
            "test_class_1": int(bundle["test_c1"]),
        },
        "metrics": {
            "roc_auc": round(roc_auc, 4),
            "accuracy": round(acc, 4),
            "accuracy_pct": round(acc * 100.0, 2),
            "kappa": round(kappa, 4),
            "precision": round(precision, 4),
            "precision_pct": round(precision * 100.0, 2),
            "recall": round(recall, 4),
            "recall_pct": round(recall * 100.0, 2),
            "specificity": round(specificity, 4),
            "specificity_pct": round(specificity * 100.0, 2),
            "f1_score": round(f1, 4),
            "f1_pct": round(f1 * 100.0, 2),
            "confusion_matrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp, "matrix": [[tn, fp], [fn, tp]]},
        },
        "environmental_summary": {
            "lst_median_ancash_c": round(float(bundle["lst_median_ancash_c"]), 2),
            "lst_oefa_mean_c": round(float(lst_stats.get("LST_C") or 0.0), 2),
            "lst_oefa_anomaly_c": round(float(lst_stats.get("Anom_Termica") or 0.0), 2),
            "oefa_lt_500m_water": int(bundle["oefa_lt_500m_water"]),
            "oefa_lt_500m_water_pct": round(
                int(bundle["oefa_lt_500m_water"]) / max(1, int(bundle["oefa_total"])) * 100.0, 2
            ),
        },
        "variables_provenance": VARIABLES_PROVENANCE,
        "feature_importance": weights_pct,
        "roc_curve": roc_curve,
        "contrast_cases_ancash": contrast_cases,
        "tree_limitations_note": (
            "Cada árbol individual del Random Forest se entrena con una muestra bootstrap (~63,2 % del "
            "conjunto de entrenamiento) y evalúa solo 4 variables aleatorias por corte (variablesPerSplit=4), "
            "deteniéndose con minLeafPopulation=2. La susceptibilidad final es el voto promedio de los 100 árboles."
        ),
        "trees_raw": raw_trees,
    }

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return payload


def start_asset_export(
    asset_id: str = STACK_ASSET_OPT16_ID,
    background_points: int = DEFAULT_BG_POINTS,
) -> dict[str, Any]:
    ee = _import_ee()
    pipe = build_feature_stack_and_training(background_points=background_points)
    export_image = pipe["full_stack"]
    if asset_id == STACK_ASSET_OPT16_ID:
        export_image = export_image.regexpRename("^Susceptibilidad$", "Susceptibilidad_OPT16")
    task = ee.batch.Export.image.toAsset(
        image=export_image,
        description="Asset_GeoBot_Ancash_OPT16_Stack_30m_v2",
        assetId=asset_id,
        region=pipe["geom_ancash"],
        scale=30,
        crs="EPSG:32718",
        maxPixels=int(1e13),
        pyramidingPolicy={".default": "mean", "Uso_Suelo": "mode"},
    )
    task.start()
    return {
        "task_id": task.id,
        "asset_id": asset_id,
        "state": task.status().get("state"),
        "message": "Exportación del modelo 170-OEFA (1:1) iniciada en GEE (~5-15 min).",
    }


def get_tile_layers(layer_key: str = "susceptibilidad", force_refresh: bool = False) -> dict[str, Any]:
    """Genera bajo demanda la URL XYZ (`getMapId`) de la capa solicitada (Susceptibilidad o
    cualquiera de las 17 variables) y la cachea 2 horas en memoria para ahorrar EECU."""
    key = (layer_key or "susceptibilidad").strip().lower()
    if key not in LAYER_CONFIGS:
        raise ValueError(f"Capa GEE desconocida: {layer_key}")

    ok, err = init_ee()
    if not ok:
        raise RuntimeError(f"GEE no disponible: {err}")

    now = time.monotonic()
    hit = _LAYER_TILES_CACHE.get(key)
    stack, mode, asset_id = get_active_stack_image()

    if not force_refresh and hit and (now - hit[0]) < _TILES_TTL_S:
        layer_payload = hit[1]
    else:
        cfg = LAYER_CONFIGS[key]
        vis = {"min": cfg["min"], "max": cfg["max"], "palette": cfg["palette"]}
        map_id = stack.select(cfg["band"]).getMapId(vis)
        layer_payload = {
            "key": key,
            "band": cfg["band"],
            "name": cfg["name"],
            "group": cfg["group"],
            "used_in_rf": cfg.get("used_in_rf", True),
            "url": map_id["tile_fetcher"].url_format,
            "palette": cfg["palette"],
            "min": cfg["min"],
            "max": cfg["max"],
            "min_label": cfg["min_label"],
            "mid_label": cfg["mid_label"],
            "max_label": cfg["max_label"],
        }
        _LAYER_TILES_CACHE[key] = (now, layer_payload)

    available = [
        {"key": k, "name": v["name"], "group": v["group"], "used_in_rf": v.get("used_in_rf", True)}
        for k, v in LAYER_CONFIGS.items()
    ]
    return {
        "mode": mode,
        "active_asset": asset_id,
        "cached_at": datetime.now(timezone.utc).isoformat(),
        "ttl_seconds": int(_TILES_TTL_S),
        "layer_key": key,
        "layer": layer_payload,
        "layers": {key: layer_payload},
        "available_layers": available,
    }


def get_contrast_cases(force_refresh: bool = False) -> list[dict[str, Any]]:
    """Evalúa los 3 casos de contraste de Áncash directamente sobre el Asset activo (sin datos fijos)."""
    global _CONTRAST_CACHE
    now = time.monotonic()
    if not force_refresh and _CONTRAST_CACHE and (now - _CONTRAST_CACHE[0]) < _TILES_TTL_S:
        return _CONTRAST_CACHE[1]

    ok, err = init_ee()
    if not ok:
        raise RuntimeError(f"GEE no disponible: {err}")
    ee = _import_ee()

    stack, _, _ = get_active_stack_image()
    casos_fc = ee.FeatureCollection(
        [
            ee.Feature(
                ee.Geometry.Point([-77.54, -9.46]),
                {"caso": "Relleno Sanitario de Pongor (Independencia)", "lat": -9.46, "lon": -77.54},
            ),
            ee.Feature(
                ee.Geometry.Point([-78.48, -9.12]),
                {"caso": "Celda Transitoria El Santa (Km 413)", "lat": -9.12, "lon": -78.48},
            ),
            ee.Feature(
                ee.Geometry.Point([-78.49, -9.13]),
                {"caso": "Pampa La Carbonera (Nuevo Chimbote)", "lat": -9.13, "lon": -78.49},
            ),
        ]
    )
    res = stack.reduceRegions(collection=casos_fc, reducer=ee.Reducer.first(), scale=30).getInfo() or {}
    out: list[dict[str, Any]] = []
    for feat in res.get("features", []):
        props = feat.get("properties", {})
        s = float(props.get("Susceptibilidad") or 0.0)
        cat = _classify_category(s)
        out.append(
            {
                "name": props.get("caso"),
                "lat": props.get("lat"),
                "lon": props.get("lon"),
                "susceptibility": round(s, 4),
                "susceptibility_pct": round(s * 100.0, 1),
                "level": cat["level"],
                "category_code": cat["code"],
                "dist_vias_m": round(float(props.get("Dist_Vias") or 0.0), 1),
                "dist_hidrica_m": round(float(props.get("Dist_Hidrica") or 0.0), 1),
                "lst_c": round(float(props.get("LST_C") or 0.0), 2),
            }
        )
    _CONTRAST_CACHE = (now, out)
    return out


_RASTER_DL_CACHE: dict[tuple[str, int], tuple[float, dict[str, Any]]] = {}


def get_raster_download_url(layer_key: str = "susceptibilidad", scale: int = 100) -> dict[str, Any]:
    """Genera una URL temporal de descarga GeoTIFF (.tif) proyectada en EPSG:32718 desde GEE.

    Para respetar el límite de 32 MB de `Image.getDownloadURL` en todo el departamento de Áncash,
    usa 100 m por defecto y aplica respaldo automático a 150 m o 200 m si una banda supera el límite.
    """
    key = (layer_key or "susceptibilidad").strip().lower()
    if key not in LAYER_CONFIGS:
        raise ValueError(f"Capa raster desconocida: {layer_key}")

    req_scale = max(60, min(500, int(scale)))
    now = time.monotonic()
    hit = _RASTER_DL_CACHE.get((key, req_scale))
    if hit and (now - hit[0]) < 1800.0:
        return hit[1]

    ok, err = init_ee()
    if not ok:
        raise RuntimeError(f"GEE no disponible: {err}")
    ee = _import_ee()

    cfg = LAYER_CONFIGS[key]
    band = cfg["band"]
    stack, mode, asset_id = get_active_stack_image()
    ancash = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["limite"])
    geom_ancash = ancash.geometry()

    img = stack.select(band).clip(geom_ancash).toFloat()
    safe_band = re.sub(r"[^A-Za-z0-9_]", "_", band)

    candidate_scales = [req_scale]
    for fallback in (120, 150, 200, 250):
        if fallback > req_scale:
            candidate_scales.append(fallback)

    last_exc: Exception | None = None
    for sc in candidate_scales:
        try:
            name = f"GeoBot_Ancash_{safe_band}_{sc}m_UTM18S"
            url = img.getDownloadURL(
                {
                    "name": name,
                    "region": geom_ancash,
                    "scale": sc,
                    "crs": "EPSG:32718",
                    "format": "GEO_TIFF",
                }
            )
            payload = {
                "layer_key": key,
                "band": band,
                "layer_name": cfg["name"],
                "filename": f"{name}.tif",
                "crs": "EPSG:32718",
                "scale_m": sc,
                "format": "GEO_TIFF",
                "mode": mode,
                "active_asset": asset_id,
                "url": url,
            }
            _RASTER_DL_CACHE[(key, req_scale)] = (now, payload)
            return payload
        except Exception as exc:
            last_exc = exc
            if "must be less than or equal to" in str(exc).lower() or "too large" in str(exc).lower() or "bytes" in str(exc).lower():
                continue
            raise

    raise RuntimeError(f"No se pudo generar el enlace GeoTIFF para {band}: {last_exc}")


def _round_vars(vals: dict[str, Any]) -> dict[str, float | None]:
    cleaned: dict[str, float | None] = {}
    for band in BANDAS_OPT16:
        raw = vals.get(band)
        if raw is None or (isinstance(raw, float) and math.isnan(raw)):
            cleaned[band] = None
        else:
            cleaned[band] = round(float(raw), 4)
    for band in BANDAS_INFORMATIVAS:
        if band in vals:
            raw = vals.get(band)
            cleaned[band] = None if raw is None or (isinstance(raw, float) and math.isnan(raw)) else round(float(raw), 4)
    return cleaned


_TRANSFORM_4326_TO_32718 = None
_TRANSFORM_32718_TO_4326 = None


def _get_utm_transformers():
    global _TRANSFORM_4326_TO_32718, _TRANSFORM_32718_TO_4326
    if _TRANSFORM_4326_TO_32718 is None:
        from pyproj import Transformer

        _TRANSFORM_4326_TO_32718 = Transformer.from_crs("EPSG:4326", "EPSG:32718", always_xy=True)
        _TRANSFORM_32718_TO_4326 = Transformer.from_crs("EPSG:32718", "EPSG:4326", always_xy=True)
    return _TRANSFORM_4326_TO_32718, _TRANSFORM_32718_TO_4326


def utm18s_to_wgs84(east_m: float, north_m: float) -> tuple[float, float]:
    """Convierte coordenadas UTM Zona 18S (EPSG:32718) a (lat, lon) WGS84."""
    _, inv = _get_utm_transformers()
    lon, lat = inv.transform(float(east_m), float(north_m))
    return float(lat), float(lon)


def _closest_point_on_segment_xy(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> tuple[float, float, float]:
    dx = bx - ax
    dy = by - ay
    seg_len2 = dx * dx + dy * dy
    if seg_len2 <= 1e-12:
        qx, qy = ax, ay
    else:
        t = ((px - ax) * dx + (py - ay) * dy) / seg_len2
        t = max(0.0, min(1.0, t))
        qx = ax + t * dx
        qy = ay + t * dy
    dist = math.hypot(px - qx, py - qy)
    return qx, qy, dist


def _closest_point_on_geojson_geom(lat: float, lon: float, geom: dict[str, Any] | None) -> tuple[float, float, float] | None:
    """Devuelve (target_lat, target_lon, distance_m) proyectando en EPSG:32718."""
    if not geom or not geom.get("type") or not geom.get("coordinates"):
        return None

    fwd, inv = _get_utm_transformers()
    px, py = fwd.transform(float(lon), float(lat))
    gtype = geom["type"]
    coords = geom["coordinates"]

    best_dist = float("inf")
    best_xy: tuple[float, float] | None = None

    def _check_pt(c: list[float]) -> None:
        nonlocal best_dist, best_xy
        x, y = fwd.transform(float(c[0]), float(c[1]))
        d = math.hypot(px - x, py - y)
        if d < best_dist:
            best_dist = d
            best_xy = (x, y)

    def _check_ring_or_line(seq: list[list[float]]) -> None:
        nonlocal best_dist, best_xy
        if not seq:
            return
        if len(seq) == 1:
            _check_pt(seq[0])
            return
        utm_pts = [fwd.transform(float(c[0]), float(c[1])) for c in seq]
        for i in range(len(utm_pts) - 1):
            ax, ay = utm_pts[i]
            bx, by = utm_pts[i + 1]
            qx, qy, d = _closest_point_on_segment_xy(px, py, ax, ay, bx, by)
            if d < best_dist:
                best_dist = d
                best_xy = (qx, qy)

    if gtype == "Point":
        _check_pt(coords)
    elif gtype == "MultiPoint":
        for c in coords:
            _check_pt(c)
    elif gtype == "LineString":
        _check_ring_or_line(coords)
    elif gtype == "MultiLineString":
        for line in coords:
            _check_ring_or_line(line)
    elif gtype == "Polygon":
        for ring in coords:
            _check_ring_or_line(ring)
    elif gtype == "MultiPolygon":
        for poly in coords:
            for ring in poly:
                _check_ring_or_line(ring)

    if best_xy is None:
        return None
    tlon, tlat = inv.transform(best_xy[0], best_xy[1])
    return round(float(tlat), 6), round(float(tlon), 6), round(float(best_dist), 1)


def _ee_nearest_feature_info(ee, fc, pt, search_radius_m: int = 20000):
    """Retorna un ee.Dictionary con el objeto más cercano (geometría + propiedades) o nulo."""
    near = fc.filterBounds(pt.buffer(search_radius_m))

    def _with_dist(f):
        return f.set("_geobot_d", f.geometry().distance(pt, 10))

    closest = ee.Feature(near.map(_with_dist).sort("_geobot_d").first())
    return ee.Algorithms.If(
        near.size().gt(0),
        ee.Dictionary({"geom": closest.geometry(), "props": closest.toDictionary()}),
        None,
    )


def _build_nearest_links(lat: float, lon: float, raw_nearest: dict[str, Any]) -> list[dict[str, Any]]:
    links: list[dict[str, Any]] = []

    # 1. Ruta vial más cercana (OSM)
    via = raw_nearest.get("via")
    if isinstance(via, dict) and via.get("geom"):
        hit = _closest_point_on_geojson_geom(lat, lon, via["geom"])
        if hit:
            tlat, tlon, dist_m = hit
            p = via.get("props") or {}
            vname = str(p.get("name") or "").strip()
            vref = str(p.get("ref") or "").strip()
            vclass = str(p.get("fclass") or "vía").strip()
            desc = vname or vref or f"Vía ({vclass})"
            if vname and vref and vref not in vname:
                desc = f"{vname} ({vref})"
            links.append(
                {
                    "type": "vias",
                    "label": "Ruta vial más cercana",
                    "feature_name": desc,
                    "from": [round(lat, 6), round(lon, 6)],
                    "to": [tlat, tlon],
                    "distance_m": dist_m,
                    "color": "#ffb224",
                }
            )

    # 2. Cuerpo de agua más cercano (el más próximo entre Ríos/Quebradas IGN y Lagunas ANA)
    water_candidates: list[tuple[float, float, float, str]] = []
    rio = raw_nearest.get("rio")
    if isinstance(rio, dict) and rio.get("geom"):
        hit = _closest_point_on_geojson_geom(lat, lon, rio["geom"])
        if hit:
            p = rio.get("props") or {}
            rname = str(p.get("NOMBRE") or "").strip()
            rasgo = str(p.get("RASGO_PRIN") or "Río/Quebrada").strip()
            water_candidates.append((hit[2], hit[0], hit[1], rname or rasgo))
    lag = raw_nearest.get("laguna")
    if isinstance(lag, dict) and lag.get("geom"):
        hit = _closest_point_on_geojson_geom(lat, lon, lag["geom"])
        if hit:
            p = lag.get("props") or {}
            lname = str(p.get("NOMBREOFIC") or p.get("NOMBRECUER") or "Laguna ANA").strip()
            water_candidates.append((hit[2], hit[0], hit[1], f"Laguna {lname}" if "laguna" not in lname.lower() else lname))

    if water_candidates:
        water_candidates.sort(key=lambda x: x[0])
        dist_m, tlat, tlon, wname = water_candidates[0]
        links.append(
            {
                "type": "agua",
                "label": "Cuerpo de agua más cercano",
                "feature_name": wname,
                "from": [round(lat, 6), round(lon, 6)],
                "to": [tlat, tlon],
                "distance_m": dist_m,
                "color": "#38bdf8",
                "alert": "Alerta < 500 m (umbral MINAM)" if dist_m < 500 else None,
            }
        )

    # 3. Centro poblado más cercano (INEI/IGN)
    ccpp = raw_nearest.get("ccpp")
    if isinstance(ccpp, dict) and ccpp.get("geom"):
        hit = _closest_point_on_geojson_geom(lat, lon, ccpp["geom"])
        if hit:
            tlat, tlon, dist_m = hit
            p = ccpp.get("props") or {}
            cname = str(p.get("NOM_POBLAD") or "Centro poblado").strip()
            cdist = str(p.get("DIST") or "").strip()
            desc = f"{cname} ({cdist})" if cdist and cdist.lower() != cname.lower() else cname
            links.append(
                {
                    "type": "ccpp",
                    "label": "Centro poblado más cercano",
                    "feature_name": desc,
                    "from": [round(lat, 6), round(lon, 6)],
                    "to": [tlat, tlon],
                    "distance_m": dist_m,
                    "color": "#d8ff33",
                }
            )

    # 4. Botadero OEFA registrado más cercano (170 sitios)
    oefa = raw_nearest.get("oefa")
    if isinstance(oefa, dict) and oefa.get("geom"):
        hit = _closest_point_on_geojson_geom(lat, lon, oefa["geom"])
        if hit:
            tlat, tlon, dist_m = hit
            p = oefa.get("props") or {}
            oname = str(p.get("NOMBRE") or "Botadero OEFA").strip()
            links.append(
                {
                    "type": "oefa",
                    "label": "Botadero OEFA más cercano",
                    "feature_name": oname,
                    "from": [round(lat, 6), round(lon, 6)],
                    "to": [tlat, tlon],
                    "distance_m": dist_m,
                    "color": "#ff4da6",
                }
            )

    return links


def evaluate_point(lat: float, lon: float) -> dict[str, Any]:
    ok, err = init_ee()
    if not ok:
        raise RuntimeError(f"GEE no disponible: {err}")
    ee = _import_ee()

    stack, mode, asset_id = get_active_stack_image()
    proj_utm18s = ee.Projection("EPSG:32718")
    provincias = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["provincias"])
    botaderos = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["botaderos"])
    vias = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["vias"])
    ccpp = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["ccpp"])
    rios = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["rios"])
    lagunas = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["lagunas"])

    pt = ee.Geometry.Point([lon, lat])
    info = ee.Dictionary(
        {
            "vals": stack.reduceRegion(
                reducer=ee.Reducer.first(),
                geometry=pt,
                scale=30,
                tileScale=4,
                maxPixels=int(1e6),
                bestEffort=True,
            ),
            "utm": pt.transform(proj_utm18s, 1).coordinates(),
            "prov": ee.Algorithms.If(
                provincias.filterBounds(pt).size().gt(0),
                provincias.filterBounds(pt).first().get("PROVINCIA"),
                "Fuera de Áncash",
            ),
            "oefa_cerca": botaderos.filterBounds(pt.buffer(100)).size(),
            "nearest_via": _ee_nearest_feature_info(ee, vias, pt, 20000),
            "nearest_ccpp": _ee_nearest_feature_info(ee, ccpp, pt, 25000),
            "nearest_rio": _ee_nearest_feature_info(ee, rios, pt, 20000),
            "nearest_laguna": _ee_nearest_feature_info(ee, lagunas, pt, 25000),
            "nearest_oefa": _ee_nearest_feature_info(ee, botaderos, pt, 40000),
        }
    ).getInfo()

    vals = info.get("vals") or {}
    utm = info.get("utm") or [0, 0]
    prov = info.get("prov") or "Fuera de Áncash"
    oefa_cerca = int(info.get("oefa_cerca") or 0)
    susc = vals.get("Susceptibilidad")
    nearest_links = _build_nearest_links(
        lat,
        lon,
        {
            "via": info.get("nearest_via"),
            "ccpp": info.get("nearest_ccpp"),
            "rio": info.get("nearest_rio"),
            "laguna": info.get("nearest_laguna"),
            "oefa": info.get("nearest_oefa"),
        },
    )

    if susc is None:
        return {
            "query_type": "point",
            "mode": mode,
            "active_asset": asset_id,
            "in_ancash": prov != "Fuera de Áncash",
            "province": prov,
            "lat": round(lat, 5),
            "lon": round(lon, 5),
            "utm_18s": {"east_m": round(float(utm[0])), "north_m": round(float(utm[1]))},
            "has_data": False,
            "nearest_links": nearest_links,
            "message": "Sin datos del modelo en esta ubicación (punto fuera de Áncash o enmascarado).",
        }

    s_val = float(susc)
    cat = _classify_category(s_val)
    dw_raw = vals.get("Uso_Suelo")
    dw_code = int(round(float(dw_raw))) if dw_raw is not None else -1
    return {
        "query_type": "point",
        "mode": mode,
        "active_asset": asset_id,
        "has_data": True,
        "in_ancash": prov != "Fuera de Áncash",
        "province": prov,
        "lat": round(lat, 5),
        "lon": round(lon, 5),
        "utm_18s": {"east_m": round(float(utm[0])), "north_m": round(float(utm[1]))},
        "susceptibility": round(s_val, 4),
        "susceptibility_pct": round(s_val * 100.0, 1),
        "prediction_binary": 1 if s_val >= 0.5 else 0,
        "prediction_label": "Clase 1 — Mayor susceptibilidad (Posible botadero)"
        if s_val >= 0.5
        else "Clase 0 — Menor susceptibilidad (No botadero)",
        "risk_level": cat["level"],
        "category_code": cat["code"],
        "category_range": cat["range"],
        "oefa_nearby_100m": oefa_cerca,
        "oefa_status": "Registrado en OEFA (<= 100 m)" if oefa_cerca > 0 else "No registrado en OEFA (<= 100 m)",
        "uso_suelo_code": dw_code,
        "uso_suelo_label": NOMBRES_DW.get(dw_code, "Sin dato"),
        "variables": _round_vars(vals),
        "nearest_links": nearest_links,
    }


def evaluate_area(
    polygon: list[list[float]] | None = None,
    lat: float | None = None,
    lon: float | None = None,
    radius_m: float | None = None,
) -> dict[str, Any]:
    """Evalúa un área seleccionada (polígono libre o círculo por radio) sobre el Asset de 30 m."""
    ok, err = init_ee()
    if not ok:
        raise RuntimeError(f"GEE no disponible: {err}")
    ee = _import_ee()

    if polygon and len(polygon) >= 3:
        ring = [[float(c[0]), float(c[1])] for c in polygon]
        if ring[0] != ring[-1]:
            ring.append(ring[0])
        geom = ee.Geometry.Polygon([ring])
        area_mode = "polygon"
    elif lat is not None and lon is not None and radius_m is not None:
        r_clamped = max(50.0, min(20000.0, float(radius_m)))
        geom = ee.Geometry.Point([float(lon), float(lat)]).buffer(r_clamped)
        area_mode = "radius"
    else:
        raise ValueError("Indica un polígono de >= 3 vértices o (lat, lon, radius_m).")

    stack, mode, asset_id = get_active_stack_image()
    proj_utm18s = ee.Projection("EPSG:32718")
    provincias = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["provincias"])
    botaderos = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["botaderos"])
    vias = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["vias"])
    ccpp = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["ccpp"])
    rios = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["rios"])
    lagunas = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["lagunas"])

    centroid = geom.centroid(1)
    susc_band = stack.select("Susceptibilidad")
    high_risk = susc_band.gte(0.6).rename("high_risk_frac")
    stats_reducer = ee.Reducer.mean().combine(ee.Reducer.max(), sharedInputs=True).combine(
        ee.Reducer.min(), sharedInputs=True
    )

    info = ee.Dictionary(
        {
            "area_m2": geom.area(1),
            "centroid_wgs84": centroid.coordinates(),
            "centroid_utm": centroid.transform(proj_utm18s, 1).coordinates(),
            "prov": ee.Algorithms.If(
                provincias.filterBounds(centroid).size().gt(0),
                provincias.filterBounds(centroid).first().get("PROVINCIA"),
                "Áncash (área seleccionada)",
            ),
            "susc_stats": susc_band.reduceRegion(
                reducer=stats_reducer,
                geometry=geom,
                scale=30,
                tileScale=8,
                maxPixels=int(1e8),
                bestEffort=True,
            ),
            "high_risk": high_risk.reduceRegion(
                reducer=ee.Reducer.mean(),
                geometry=geom,
                scale=30,
                tileScale=8,
                maxPixels=int(1e8),
                bestEffort=True,
            ),
            "vars_mean": stack.select(BANDAS_MODELO).reduceRegion(
                reducer=ee.Reducer.mean(),
                geometry=geom,
                scale=30,
                tileScale=8,
                maxPixels=int(1e8),
                bestEffort=True,
            ),
            "oefa_count": botaderos.filterBounds(geom).size(),
            "nearest_via": _ee_nearest_feature_info(ee, vias, centroid, 20000),
            "nearest_ccpp": _ee_nearest_feature_info(ee, ccpp, centroid, 25000),
            "nearest_rio": _ee_nearest_feature_info(ee, rios, centroid, 20000),
            "nearest_laguna": _ee_nearest_feature_info(ee, lagunas, centroid, 25000),
            "nearest_oefa": _ee_nearest_feature_info(ee, botaderos, centroid, 40000),
        }
    ).getInfo()

    c_wgs = info.get("centroid_wgs84") or [lon or -77.65, lat or -9.45]
    c_lon, c_lat = float(c_wgs[0]), float(c_wgs[1])
    c_utm = info.get("centroid_utm") or [0, 0]
    area_m2 = float(info.get("area_m2") or 0.0)
    susc_stats = info.get("susc_stats") or {}
    mean_raw = susc_stats.get("Susceptibilidad_mean")

    nearest_links = _build_nearest_links(
        c_lat,
        c_lon,
        {
            "via": info.get("nearest_via"),
            "ccpp": info.get("nearest_ccpp"),
            "rio": info.get("nearest_rio"),
            "laguna": info.get("nearest_laguna"),
            "oefa": info.get("nearest_oefa"),
        },
    )

    if mean_raw is None:
        return {
            "query_type": "area",
            "area_mode": area_mode,
            "mode": mode,
            "active_asset": asset_id,
            "has_data": False,
            "province": info.get("prov") or "Fuera de Áncash",
            "lat": round(c_lat, 5),
            "lon": round(c_lon, 5),
            "utm_18s": {"east_m": round(float(c_utm[0])), "north_m": round(float(c_utm[1]))},
            "area_ha": round(area_m2 / 10000.0, 2),
            "area_km2": round(area_m2 / 1_000_000.0, 3),
            "nearest_links": nearest_links,
            "message": "El área seleccionada está fuera del departamento de Áncash o sin datos del modelo.",
        }

    mean_s = float(mean_raw)
    max_s = float(susc_stats.get("Susceptibilidad_max") or mean_s)
    min_s = float(susc_stats.get("Susceptibilidad_min") or mean_s)
    high_frac = float((info.get("high_risk") or {}).get("high_risk_frac") or 0.0)
    cat = _classify_category(mean_s)

    return {
        "query_type": "area",
        "area_mode": area_mode,
        "radius_m": round(float(radius_m)) if radius_m else None,
        "mode": mode,
        "active_asset": asset_id,
        "has_data": True,
        "province": info.get("prov") or "Áncash",
        "lat": round(c_lat, 5),
        "lon": round(c_lon, 5),
        "utm_18s": {"east_m": round(float(c_utm[0])), "north_m": round(float(c_utm[1]))},
        "area_ha": round(area_m2 / 10000.0, 2),
        "area_km2": round(area_m2 / 1_000_000.0, 3),
        "susceptibility": round(mean_s, 4),
        "susceptibility_pct": round(mean_s * 100.0, 1),
        "susceptibility_max_pct": round(max_s * 100.0, 1),
        "susceptibility_min_pct": round(min_s * 100.0, 1),
        "high_risk_area_pct": round(high_frac * 100.0, 1),
        "prediction_binary": 1 if mean_s >= 0.5 else 0,
        "prediction_label": f"Área evaluada ({round(area_m2 / 10000.0, 1)} ha) · Media {cat['level']}",
        "risk_level": cat["level"],
        "category_code": cat["code"],
        "category_range": cat["range"],
        "oefa_botaderos_count": int(info.get("oefa_count") or 0),
        "variables": _round_vars(info.get("vars_mean") or {}),
        "nearest_links": nearest_links,
    }


def evaluate_province(province_name: str) -> dict[str, Any]:
    ok, err = init_ee()
    if not ok:
        raise RuntimeError(f"GEE no disponible: {err}")
    ee = _import_ee()

    target = province_name.strip().upper()
    if target not in PROVINCIAS_ANCASH:
        raise ValueError(f"Provincia desconocida: {province_name}")

    stack, mode, asset_id = get_active_stack_image()
    provincias = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["provincias"])
    botaderos = ee.FeatureCollection(ASSETS_PREFIX + ASSET_NAMES["botaderos"])

    prov_fc = provincias.filter(ee.Filter.eq("PROVINCIA", target))
    geom = prov_fc.geometry()

    susc_band = stack.select("Susceptibilidad")
    high_risk = susc_band.gte(0.6).rename("high_risk_frac")
    stats_reducer = ee.Reducer.mean().combine(ee.Reducer.max(), sharedInputs=True)

    info = ee.Dictionary(
        {
            "susc_stats": susc_band.reduceRegion(
                reducer=stats_reducer,
                geometry=geom,
                scale=100,
                tileScale=8,
                maxPixels=int(1e8),
                bestEffort=True,
            ),
            "high_risk": high_risk.reduceRegion(
                reducer=ee.Reducer.mean(),
                geometry=geom,
                scale=100,
                tileScale=8,
                maxPixels=int(1e8),
                bestEffort=True,
            ),
            "vars_mean": stack.select(BANDAS_MODELO).reduceRegion(
                reducer=ee.Reducer.mean(),
                geometry=geom,
                scale=250,
                tileScale=8,
                maxPixels=int(1e8),
                bestEffort=True,
            ),
            "oefa_count": botaderos.filterBounds(geom).size(),
        }
    ).getInfo()

    susc_stats = info.get("susc_stats") or {}
    mean_s = float(susc_stats.get("Susceptibilidad_mean") or 0.0)
    max_s = float(susc_stats.get("Susceptibilidad_max") or 0.0)
    high_frac = float((info.get("high_risk") or {}).get("high_risk_frac") or 0.0)
    cat = _classify_category(mean_s)

    return {
        "query_type": "province",
        "mode": mode,
        "active_asset": asset_id,
        "has_data": True,
        "province": target,
        "susceptibility": round(mean_s, 4),
        "susceptibility_pct": round(mean_s * 100.0, 1),
        "susceptibility_max_pct": round(max_s * 100.0, 1),
        "high_risk_area_pct": round(high_frac * 100.0, 1),
        "risk_level": cat["level"],
        "category_code": cat["code"],
        "category_range": cat["range"],
        "oefa_botaderos_count": int(info.get("oefa_count") or 0),
        "variables": _round_vars(info.get("vars_mean") or {}),
    }


def main():
    parser = argparse.ArgumentParser(description="GeoBot Áncash — CLI de Google Earth Engine")
    parser.add_argument("--check", action="store_true", help="Verifica conexión GEE y estado del Asset")
    parser.add_argument("--build-cache", action="store_true", help="Entrena 1 vez en GEE y guarda caché, 100 árboles, muestras y malla 25 km")
    parser.add_argument("--export-asset", action="store_true", help="Lanza exportación única Export.image.toAsset (ahorra ~95% EECU)")
    parser.add_argument("--blocks-only", action="store_true", help="Regenera solo blocks_25km.geojson localmente (0 EECU)")
    parser.add_argument("--bg-points", type=int, default=DEFAULT_BG_POINTS, help="0 = 1:1 balanceado (170 vs 170); >0 = fondo fijo")
    args = parser.parse_args()

    if args.blocks_only:
        fc = generate_spatial_blocks_geojson()
        print(f"Malla 25 km generada: {len(fc['features'])} bloques en {DEFAULT_BLOCKS_PATH}")
        return
    if args.check:
        print(json.dumps(get_ee_status(), ensure_ascii=False, indent=2))
        return
    if args.build_cache:
        print(f"Entrenando modelo en GEE (proyecto={GEE_PROJECT_ID}, prefix={ASSETS_PREFIX}, bg_points={args.bg_points})...")
        data = build_and_save_model_cache(DEFAULT_CACHE_PATH, DEFAULT_SAMPLES_PATH, DEFAULT_BLOCKS_PATH, background_points=args.bg_points)
        print(
            f"Caché guardado | OEFA={data['dataset']['oefa_botaderos']} | "
            f"Train={data['dataset']['train_samples']} | Test={data['dataset']['test_samples']} | "
            f"ROC-AUC={data['metrics']['roc_auc']} | Árboles={len(data['trees_raw'])}"
        )
        return
    if args.export_asset:
        res = start_asset_export(STACK_ASSET_ID, background_points=args.bg_points)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return
    parser.print_help()


if __name__ == "__main__":
    main()
