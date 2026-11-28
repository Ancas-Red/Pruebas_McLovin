"""GeoBot Áncash — Backend FastAPI independiente (sin datos de incendios McHanaq)."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

ROOT = Path(__file__).resolve().parents[3]
load_dotenv(ROOT / ".env", override=False)

CORS_ORIGINS = [
    o.strip().rstrip("/")
    for o in os.getenv("MCHANAQ_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if o.strip()
]

app = FastAPI(title="GeoBot Áncash API", version="2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def disable_cache(request: Request, call_next):
    response = await call_next(request)
    if request.method == "GET" and response.status_code == 200:
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/")
@app.get("/api/v1/health")
def health():
    return {"status": "ok", "app": "GeoBot Áncash", "version": "2.0"}


from src.backend.app.routers.geobot import router as geobot_router  # noqa: E402

app.include_router(geobot_router)
