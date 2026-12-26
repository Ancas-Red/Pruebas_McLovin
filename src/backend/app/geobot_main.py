"""GeoBot Áncash — Backend FastAPI unificado (API + Frontend compilado en puerto 8000)."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parents[3]
DIST_DIR = ROOT / "src" / "frontend" / "dist"
load_dotenv(ROOT / ".env", override=False)

CORS_ORIGINS = [
    o.strip().rstrip("/")
    for o in os.getenv("MCHANAQ_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000,http://127.0.0.1:8000").split(",")
    if o.strip()
]
_RENDER_EXTERNAL_URL = os.getenv("RENDER_EXTERNAL_URL", "").strip().rstrip("/")
if _RENDER_EXTERNAL_URL and _RENDER_EXTERNAL_URL not in CORS_ORIGINS:
    CORS_ORIGINS.append(_RENDER_EXTERNAL_URL)

_IS_PUBLIC_READONLY = os.getenv("GEOBOT_PUBLIC_READONLY", "0").strip().lower() in {"1", "true", "yes"}

app = FastAPI(title="GeoBot Áncash API", version="2.1")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_origin_regex=(
        None
        if _IS_PUBLIC_READONLY
        else r"^https://[a-z0-9-]+\.(trycloudflare\.com|ngrok-free\.app|ngrok-free\.dev|ngrok\.app|up\.railway\.app|onrender\.com)$"
    ),
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def disable_api_cache(request: Request, call_next):
    response = await call_next(request)
    if request.method == "GET" and response.status_code == 200 and request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/api/v1/health")
def health():
    return {
        "status": "ok",
        "app": "GeoBot Áncash",
        "version": "2.1",
        "frontend_ready": (DIST_DIR / "index.html").exists(),
        "cache_ready": (ROOT / "data" / "processed" / "geobot" / "model_cache.json").exists(),
    }


from src.backend.app.routers.geobot import router as geobot_router  # noqa: E402

app.include_router(geobot_router)

# Servir el frontend compilado (src/frontend/dist) desde el mismo puerto 8000 (1 sola URL pública)
if (DIST_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(DIST_DIR / "assets")), name="geobot-assets")


@app.get("/{full_path:path}")
def serve_frontend(full_path: str):
    if full_path.startswith("api/") or full_path.startswith("assets/"):
        raise HTTPException(status_code=404, detail="Recurso no encontrado")
    dist_root = DIST_DIR.resolve()
    candidate = (dist_root / full_path).resolve()
    if not candidate.is_relative_to(dist_root):
        raise HTTPException(status_code=404, detail="Recurso no encontrado")
    if full_path and candidate.is_file():
        return FileResponse(str(candidate))
    index_file = DIST_DIR / "index.html"
    if index_file.exists():
        return FileResponse(
            str(index_file),
            headers={"Cache-Control": "no-store, no-cache, must-revalidate"},
        )
    return {"status": "ok", "app": "GeoBot Áncash", "message": "Compila el frontend con npm.cmd run build en src/frontend."}
