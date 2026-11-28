# Multi-stage Dockerfile para GeoBot Áncash (Railway / Render — Frontend + FastAPI + GEE)
FROM node:22-slim AS frontend-builder
WORKDIR /app/src/frontend
COPY src/frontend/package.json src/frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY src/frontend/ ./
RUN npm run build

FROM python:3.12-slim AS runtime
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY src/backend ./src/backend
COPY src/gee/geobot_ancash_rf.py ./src/gee/geobot_ancash_rf.py
RUN touch ./src/__init__.py ./src/gee/__init__.py
COPY data/processed/geobot ./data/processed/geobot
COPY --from=frontend-builder /app/src/frontend/dist ./src/frontend/dist

EXPOSE 8000
CMD ["sh", "-c", "uvicorn src.backend.app.geobot_main:app --host 0.0.0.0 --port ${PORT:-8000}"]
