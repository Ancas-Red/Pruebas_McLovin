"""Router FastAPI para GeoBot Áncash (/api/v1/geobot/*)."""

from __future__ import annotations

import hmac
import json
import os
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from src.backend.app.services import geobot_chat, gis_export, rf_analytics
from src.gee import geobot_ancash_rf as gee_rf

router = APIRouter(prefix="/api/v1/geobot", tags=["GeoBot Áncash"])


def _is_public_readonly() -> bool:
    return os.getenv("GEOBOT_PUBLIC_READONLY", "0").strip().lower() in {"1", "true", "yes"}


def _require_admin_in_readonly(request: Request) -> None:
    if not _is_public_readonly():
        return
    expected = os.getenv("GEOBOT_ADMIN_TOKEN", "").strip()
    provided = (request.headers.get("X-Admin-Token") or "").strip()
    if not expected or not provided or not hmac.compare_digest(provided, expected):
        raise HTTPException(
            status_code=403,
            detail="Operación administrativa bloqueada en modo público.",
        )

ROOT = Path(__file__).resolve().parents[4]
GEOBOT_DIR = ROOT / "data" / "processed" / "geobot"
OPT16_DIR = GEOBOT_DIR / "opt16"
CACHE_PATH = GEOBOT_DIR / "model_cache.json"
PROVINCIAS_GEOJSON = GEOBOT_DIR / "provincias_ancash.geojson"
BOTADEROS_170_GEOJSON = GEOBOT_DIR / "botaderos_oefa_170.geojson"
BOTADEROS_167_GEOJSON = GEOBOT_DIR / "botaderos_oefa_167.geojson"
SAMPLES_GEOJSON = GEOBOT_DIR / "samples_partition.geojson"
BLOCKS_GEOJSON = GEOBOT_DIR / "blocks_25km.geojson"
SAMPLE_PREDS_JSON = GEOBOT_DIR / "sample_predictions.json"

_CACHE_MEM: dict[str, Any] | None = None
_CACHE_MTIME: float = 0.0
_GEO_MEM: dict[str, tuple[float, dict[str, Any]]] = {}


def _load_json_cached(path: Path) -> dict[str, Any]:
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"{path.name} no encontrado.")
    mtime = path.stat().st_mtime
    cache_key = str(path)
    hit = _GEO_MEM.get(cache_key)
    if hit and hit[0] == mtime:
        return hit[1]
    data = json.loads(path.read_text(encoding="utf-8"), parse_constant=lambda _: None)
    _GEO_MEM[cache_key] = (mtime, data)
    return data


def _load_model_cache() -> dict[str, Any]:
    global _CACHE_MEM, _CACHE_MTIME
    if not CACHE_PATH.exists():
        raise HTTPException(
            status_code=503,
            detail="No se encontró data/processed/geobot/model_cache.json. Ejecuta --build-cache.",
        )
    mtime = CACHE_PATH.stat().st_mtime
    if _CACHE_MEM is None or mtime != _CACHE_MTIME:
        _CACHE_MEM = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        _CACHE_MTIME = mtime
    return _CACHE_MEM


class EvaluateRequest(BaseModel):
    lat: float | None = Field(default=None, ge=-20.0, le=5.0)
    lon: float | None = Field(default=None, ge=-85.0, le=-65.0)
    utm_east: float | None = Field(default=None, ge=50000.0, le=900000.0)
    utm_north: float | None = Field(default=None, ge=7500000.0, le=10000000.0)
    radius_m: float | None = Field(default=None, ge=50.0, le=20000.0)
    polygon: list[list[float]] | None = None
    province: str | None = None


@router.get("/status")
def geobot_status():
    cache = _load_model_cache() if CACHE_PATH.exists() else {}
    ee_state = gee_rf.get_ee_status()
    return {
        **ee_state,
        "model_version": ee_state.get("model_version") or cache.get("model_version") or "OPT16",
        "n_variables": ee_state.get("n_variables") or cache.get("n_variables") or 16,
        "cache_loaded": bool(cache),
        "cache_source": cache.get("source"),
        "trees_synced": bool(cache.get("trees_synced")),
        "trees_available": len(cache.get("trees_raw") or []),
        "samples_ready": SAMPLES_GEOJSON.exists(),
        "blocks_ready": BLOCKS_GEOJSON.exists(),
        "public_readonly": _is_public_readonly(),
        "chat_enabled": geobot_chat.is_chat_configured(),
        "chat_model": geobot_chat.DEFAULT_CHAT_MODEL,
        "provinces": gee_rf.PROVINCIAS_ANCASH,
    }


@router.get("/metrics")
def geobot_metrics():
    cache = _load_model_cache()
    payload = {k: v for k, v in cache.items() if k != "trees_raw"}
    payload["model_version"] = (
        cache.get("model_version")
        or (cache.get("model_config") or {}).get("model_version")
        or "OPT16"
    )
    return payload


@router.get("/models/registry")
def geobot_models_registry():
    return _load_json_cached(OPT16_DIR / "model_registry.json")


@router.get("/experiments/summary")
def geobot_experiments_summary():
    return _load_json_cached(OPT16_DIR / "experiments_summary.json")


@router.get("/experiments/algorithms")
def geobot_experiments_algorithms():
    return _load_json_cached(OPT16_DIR / "algorithm_comparison.json")


@router.get("/variables/catalog")
def geobot_variables_catalog():
    return _load_json_cached(OPT16_DIR / "variable_catalog.json")


@router.get("/collinearity")
def geobot_collinearity():
    return _load_json_cached(OPT16_DIR / "correlation_vif.json")


@router.get("/metrics/protocols")
def geobot_metrics_protocols():
    return _load_json_cached(OPT16_DIR / "model_metrics.json")


@router.get("/variability")
def geobot_variability(split: str = "all"):
    """Campana de variabilidad y métricas de dispersión sobre las 340 muestras reales (0 EECU)."""
    preds = _load_json_cached(SAMPLE_PREDS_JSON)
    try:
        return rf_analytics.compute_variability_stats(preds, split=split)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/tree-order")
def geobot_tree_order():
    """Orden real de decisión de las 16 variables (OPT16) en los 100 árboles del Random Forest (0 EECU)."""
    cache = _load_model_cache()
    return rf_analytics.compute_tree_decision_order(cache)


@router.get("/trees/{tree_number}")
def geobot_tree(tree_number: int):
    if tree_number < 1 or tree_number > 100:
        raise HTTPException(status_code=400, detail="tree_number debe estar entre 1 y 100.")
    cache = _load_model_cache()
    trees = cache.get("trees_raw") or []
    if not trees:
        return {
            "tree_number": tree_number,
            "trees_synced": False,
            "total_trees": 0,
            "limitations_note": cache.get("tree_limitations_note"),
            "message": "Sincroniza el caché con --build-cache para inspeccionar los 100 árboles.",
            "nodes": [],
            "raw_text": "",
        }
    idx = tree_number - 1
    if idx >= len(trees):
        raise HTTPException(status_code=404, detail=f"Árbol #{tree_number} no encontrado en caché.")
    parsed = gee_rf.parse_smile_tree(trees[idx], tree_number)
    return {
        "trees_synced": True,
        "total_trees": len(trees),
        "limitations_note": cache.get("tree_limitations_note"),
        **parsed,
    }


class QuotaConfirmRequest(BaseModel):
    confirm_quota: bool = False


@router.post("/sync-cache")
def geobot_sync_cache(request: Request, body: QuotaConfirmRequest | None = None):
    _require_admin_in_readonly(request)
    try:
        data = gee_rf.build_and_save_model_cache(CACHE_PATH, SAMPLES_GEOJSON, BLOCKS_GEOJSON)
        return {
            "status": "ok",
            "trees_available": len(data.get("trees_raw") or []),
            "roc_auc": data["metrics"]["roc_auc"],
            "generated_at": data["generated_at"],
        }
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@router.post("/export-asset")
def geobot_export_asset(request: Request, body: QuotaConfirmRequest | None = None):
    _require_admin_in_readonly(request)
    try:
        return gee_rf.start_asset_export()
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@router.get("/geo/provinces")
def geobot_provinces_geojson():
    return _load_json_cached(PROVINCIAS_GEOJSON)


@router.get("/geo/botaderos")
def geobot_botaderos_geojson():
    path = BOTADEROS_170_GEOJSON if BOTADEROS_170_GEOJSON.exists() else BOTADEROS_167_GEOJSON
    return _load_json_cached(path)


@router.get("/geo/blocks")
def geobot_blocks_geojson():
    if not BLOCKS_GEOJSON.exists() and PROVINCIAS_GEOJSON.exists():
        gee_rf.generate_spatial_blocks_geojson(PROVINCIAS_GEOJSON, BLOCKS_GEOJSON, block_size_m=25000)
    return _load_json_cached(BLOCKS_GEOJSON)


@router.get("/geo/samples")
def geobot_samples_geojson():
    return _load_json_cached(SAMPLES_GEOJSON)


@router.get("/susceptibilidad-overlay.png")
def geobot_susceptibilidad_overlay():
    """Sirve el mosaico raster pre-renderizado de susceptibilidad (16 variables (OPT16)) sin consumir cuota GEE."""
    png_path = GEOBOT_DIR / "susceptibilidad_overlay.png"
    if not png_path.exists():
        raise HTTPException(status_code=404, detail="Overlay local no encontrado")
    return FileResponse(png_path, media_type="image/png", headers={"Cache-Control": "public, max-age=86400"})


@router.get("/overlay/{layer_key}.png")
def geobot_layer_overlay(layer_key: str):
    """Sirve cualquier capa temática pre-renderizada (susceptibilidad o 16 variables (OPT16)) sin consumir cuota GEE."""
    if layer_key not in gee_rf.LAYER_CONFIGS:
        raise HTTPException(status_code=404, detail="Capa no encontrada")
    png_path = (
        GEOBOT_DIR / "susceptibilidad_overlay.png"
        if layer_key == "susceptibilidad"
        else GEOBOT_DIR / "overlays" / f"{layer_key}.png"
    )
    if not png_path.exists():
        raise HTTPException(status_code=404, detail="Overlay local no encontrado")
    return FileResponse(png_path, media_type="image/png", headers={"Cache-Control": "public, max-age=86400"})


def _build_local_overlay_payload(layer_key: str) -> dict | None:
    if layer_key not in gee_rf.LAYER_CONFIGS:
        return None
    if layer_key == "susceptibilidad":
        png_path = GEOBOT_DIR / "susceptibilidad_overlay.png"
        meta_path = GEOBOT_DIR / "susceptibilidad_overlay.json"
        if not (png_path.exists() and meta_path.exists()):
            return None
        bounds = json.loads(meta_path.read_text(encoding="utf-8"))["bounds"]
    else:
        png_path = GEOBOT_DIR / "overlays" / f"{layer_key}.png"
        meta_path = GEOBOT_DIR / "overlays" / "overlays_meta.json"
        if not (png_path.exists() and meta_path.exists()):
            return None
        meta_all = json.loads(meta_path.read_text(encoding="utf-8"))
        if layer_key not in meta_all:
            return None
        bounds = meta_all[layer_key]["bounds"]

    cfg = gee_rf.LAYER_CONFIGS[layer_key]
    used_in_rf = bool(cfg.get("used_in_rf", layer_key not in {"ndbi", "anom_termica"}))
    layer_obj = {
        "key": layer_key,
        "band": cfg["band"],
        "name": cfg["name"],
        "group": cfg["group"],
        "used_in_rf": used_in_rf,
        "url": "",
        "overlay_url": f"/api/v1/geobot/overlay/{layer_key}.png",
        "overlay_bounds": bounds,
        "palette": [f"#{c}" if not c.startswith("#") else c for c in cfg["palette"]],
        "min": cfg["min"],
        "max": cfg["max"],
        "min_label": cfg["min_label"],
        "mid_label": cfg["mid_label"],
        "max_label": cfg["max_label"],
    }
    return {
        "mode": "local_raster_overlay",
        "active_asset": gee_rf.STACK_ASSET_OPT16_ID,
        "cached_at": "",
        "ttl_seconds": 86400,
        "layer_key": layer_key,
        "layer": layer_obj,
        "layers": {layer_key: layer_obj},
        "available_layers": [
            {
                "key": k,
                "name": v["name"],
                "group": v["group"],
                "used_in_rf": bool(v.get("used_in_rf", k not in {"ndbi", "anom_termica"})),
            }
            for k, v in gee_rf.LAYER_CONFIGS.items()
        ],
    }


def _ensure_tiles_used_in_rf(payload: dict[str, Any]) -> dict[str, Any]:
    layer = payload.get("layer")
    if isinstance(layer, dict) and "used_in_rf" not in layer:
        k = layer.get("key", "")
        cfg = gee_rf.LAYER_CONFIGS.get(k, {})
        layer["used_in_rf"] = bool(cfg.get("used_in_rf", k not in {"ndbi", "anom_termica"}))
    for k, v in (payload.get("layers") or {}).items():
        if isinstance(v, dict) and "used_in_rf" not in v:
            cfg = gee_rf.LAYER_CONFIGS.get(k, {})
            v["used_in_rf"] = bool(cfg.get("used_in_rf", k not in {"ndbi", "anom_termica"}))
    for item in payload.get("available_layers") or []:
        if isinstance(item, dict) and "used_in_rf" not in item:
            k = item.get("key", "")
            cfg = gee_rf.LAYER_CONFIGS.get(k, {})
            item["used_in_rf"] = bool(cfg.get("used_in_rf", k not in {"ndbi", "anom_termica"}))
    return payload


@router.get("/tiles")
def geobot_tiles(layer: str = "susceptibilidad", refresh: bool = False):
    if _is_public_readonly() and refresh:
        refresh = False
    if not refresh:
        local_payload = _build_local_overlay_payload(layer)
        if local_payload is not None:
            return local_payload
    try:
        return _ensure_tiles_used_in_rf(gee_rf.get_tile_layers(layer_key=layer, force_refresh=refresh))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        local_payload = _build_local_overlay_payload(layer)
        if local_payload is not None:
            return local_payload
        raise HTTPException(status_code=503, detail=str(exc))


@router.get("/contrast-cases")
def geobot_contrast_cases(refresh: bool = False):
    """Evalúa los 3 casos de contraste en Áncash en vivo desde el Asset activo."""
    if _is_public_readonly() and refresh:
        refresh = False
    try:
        return {"cases": gee_rf.get_contrast_cases(force_refresh=refresh)}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@router.get("/download/catalog")
def geobot_download_catalog():
    """Catálogo de capas vectoriales y raster descargables en EPSG:32718."""
    vectors = [
        {"key": k, "title": v["title"], "description": v["description"], "crs": "EPSG:32718"}
        for k, v in gis_export.VECTOR_LAYER_META.items()
    ]
    rasters = [
        {"key": k, "band": v["band"], "name": v["name"], "group": v["group"], "crs": "EPSG:32718"}
        for k, v in gee_rf.LAYER_CONFIGS.items()
    ]
    return {"crs": "EPSG:32718", "vectors": vectors, "rasters": rasters}


@router.get("/download/vector")
def geobot_download_vector(layer: str = "botaderos_oefa_170", fmt: str = "gpkg"):
    """Descarga una capa vectorial oficial proyectada a EPSG:32718 (GeoPackage, Shapefile .zip o GeoJSON)."""
    try:
        content, media_type, filename = gis_export.export_vector_utm18s(GEOBOT_DIR, layer, fmt)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error al exportar capa SIG: {exc}")

    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-GeoBot-CRS": "EPSG:32718",
            "Cache-Control": "no-store",
        },
    )


@router.get("/download/raster")
def geobot_download_raster(layer: str = "susceptibilidad", scale: int = 100):
    """Genera URL temporal de descarga GeoTIFF (.tif) proyectada en EPSG:32718 directamente desde GEE."""
    try:
        return gee_rf.get_raster_download_url(layer_key=layer, scale=scale)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc))


def _ensure_opt16_eval_payload(payload: dict[str, Any]) -> dict[str, Any]:
    if "model_version" not in payload or not payload["model_version"]:
        payload["model_version"] = "OPT16"
    if "n_variables" not in payload or not payload["n_variables"]:
        payload["n_variables"] = 16
    return payload


@router.post("/evaluate")
def geobot_evaluate(req: EvaluateRequest):
    if req.province:
        try:
            return _ensure_opt16_eval_payload(gee_rf.evaluate_province(req.province))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        except Exception as exc:
            raise HTTPException(status_code=503, detail=str(exc))

    lat = req.lat
    lon = req.lon
    if (lat is None or lon is None) and req.utm_east is not None and req.utm_north is not None:
        lat, lon = gee_rf.utm18s_to_wgs84(req.utm_east, req.utm_north)

    if req.polygon and len(req.polygon) > 100:
        raise HTTPException(
            status_code=400,
            detail="El polígono excede el máximo permitido de 100 vértices.",
        )

    if req.polygon and len(req.polygon) >= 3:
        try:
            return _ensure_opt16_eval_payload(gee_rf.evaluate_area(polygon=req.polygon))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        except Exception as exc:
            raise HTTPException(status_code=503, detail=str(exc))

    if lat is not None and lon is not None and req.radius_m is not None:
        try:
            return _ensure_opt16_eval_payload(gee_rf.evaluate_area(lat=lat, lon=lon, radius_m=req.radius_m))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        except Exception as exc:
            raise HTTPException(status_code=503, detail=str(exc))

    if lat is not None and lon is not None:
        try:
            return _ensure_opt16_eval_payload(gee_rf.evaluate_point(lat, lon))
        except Exception as exc:
            raise HTTPException(status_code=503, detail=str(exc))

    raise HTTPException(
        status_code=400,
        detail="Indica 'province', ('lat','lon'), ('utm_east','utm_north') o un 'polygon' de >= 3 vértices.",
    )


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1500)
    previous_interaction_id: str | None = None
    eval_context: dict[str, Any] | None = None


@router.post("/chat")
def geobot_chat_endpoint(req: ChatRequest, request: Request):
    """Asistente conversacional en tiempo real con Gemini (gemini-3.8-flash)."""
    forwarded_for = (request.headers.get("X-Forwarded-For") or "").strip()
    if forwarded_for:
        client_ip = forwarded_for.split(",", 1)[0].strip() or (request.client.host if request.client else "anon")
    else:
        client_ip = request.client.host if request.client else "anon"
    try:
        geobot_chat.check_rate_limit(client_ip)
        cache = _load_model_cache()
        return geobot_chat.ask_geobot_chat(
            message=req.message,
            model_cache=cache,
            previous_interaction_id=req.previous_interaction_id,
            eval_context=req.eval_context,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=429, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Asistente temporalmente no disponible: {exc}")
