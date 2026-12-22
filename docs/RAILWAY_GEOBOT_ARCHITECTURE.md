# Arquitectura Rescatada de `geobot-web` en Railway

**Propósito:** Documentar la estructura completa del repositorio y la configuración operativa exacta del servicio `geobot-web` antes de su retiro de Railway (`Puente_Agents` / antes `geobot-ancash`), para permitir su redespliegue futuro o la migración de su arquitectura a un nuevo frontend sin pérdida de contexto ni historial.

**Fecha de rescate:** 21 de diciembre de 2026  
**Rama creada en GitHub:** `backup/geobot-railway-architecture` (derivada de `geobot-ancash`, sin modificar `main`)  
**Seguridad:** Este documento **no** contiene valores de secretos, claves API ni credenciales; solo registra los nombres exactos de variables requeridas.

---

## 1. Configuración operativa rescatada de Railway

| Parámetro | Valor rescatado (verificado en `describe-service`) |
|---|---|
| **Repositorio origen** | `Ancas-Red/Pruebas_McLovin` |
| **Dominio previo** | `https://geobot-web-production.up.railway.app` |
| **Último estado de despliegue** | `FAILED` (`2026-12-12T16:48:55.289Z`) |
| **Builder / Entorno de build** | `RAILPACK` / `V3` |
| **Runtime de despliegue** | `V2` (`useLegacyStacker: false`) |
| **Región y réplicas** | `sfo` (`numReplicas: 1`) |
| **Recursos asignados** | `cpu: 1`, `memoryBytes: 500000000` (500 MB RAM) |
| **App Sleeping (serverless)** | `sleepApplication: true` |
| **Red / Proxies / Tracing** | `ipv6EgressEnabled: false`, sin TCP proxies, tracing desactivado |
| **Draining / Overlap** | `drainingSeconds: 0`, `overlapSeconds: 0` |

### Variables de entorno requeridas (solo nombres — sin valores)

Configurar estas **7 variables** en Railway (o en `.env` local tomando `.env.example` como plantilla) antes de volver a desplegar:

1. `GEE_PROJECT_ID` — ID del proyecto en Google Earth Engine.
2. `GEE_SERVICE_ACCOUNT_JSON` — Credencial JSON de la cuenta de servicio GEE (cargar solo como secreto de plataforma, nunca en git).
3. `GEMINI_API_KEY` — Clave de API de Gemini para el módulo conversacional (`geobot_chat.py`).
4. `GEOBOT_ASSETS_PREFIX` — Prefijo de rutas de assets geoespaciales en GEE.
5. `GEOBOT_BACKGROUND_POINTS` — Configuración de puntos de fondo para el modelado geoespacial.
6. `GEOBOT_PUBLIC_READONLY` — Bandera de modo público de solo lectura para despliegue abierto.
7. `GEOBOT_STACK_ASSET_ID` — ID del stack raster/geoespacial principal en GEE.

---

## 2. Mapa estructural completo de la página (`geobot-ancash`)

```text
Pruebas_McLovin (rama: geobot-ancash)
├── Dockerfile                       # Empaquetado containerizado para despliegue cloud
├── render.yaml                      # Especificación alternativa de despliegue (Render)
├── pyproject.toml / requirements.txt# Dependencias Python del backend y analítica
├── .env.example                     # Plantilla local de variables de entorno
├── ARRANCAR_PUBLICO_CLOUDFLARE.bat  # Script Windows para túnel público local
├── compartir_publico.ps1            # Script PowerShell para exposición pública
├── contracts/
│   ├── api-contract.md              # Contrato formal de endpoints REST
│   ├── data-dictionary.md           # Diccionario de variables y capas
│   └── schemas/                     # Esquemas de validación de payloads
├── src/
│   ├── backend/
│   │   ├── requirements.txt         # Dependencias específicas del servicio web
│   │   └── app/
│   │       ├── geobot_main.py       # Entrypoint específico de GeoBot Web
│   │       ├── main.py              # Entrypoint general FastAPI/ASGI
│   │       ├── routers/
│   │       │   └── geobot.py        # Rutas HTTP de GeoBot (chat, mapa, analítica, export)
│   │       ├── schemas/             # Modelos Pydantic de entrada/salida
│   │       └── services/
│   │           ├── geobot_chat.py   # Integración con Gemini API (`GEMINI_API_KEY`)
│   │           ├── rf_analytics.py  # Analítica y modelo Random Forest geoespacial
│   │           └── gis_export.py    # Exportación de productos GIS
│   ├── frontend/                    # SPA React + TypeScript + Vite
│   │   ├── index.html / vite.config.ts / tsconfig.json / package.json
│   │   └── src/
│   │       ├── main.tsx / App.tsx   # Enrutador y shell principal
│   │       ├── api/                 # Cliente HTTP hacia `src/backend/app/routers/geobot.py`
│   │       ├── components/          # Componentes UI reutilizables y visor de mapas
│   │       ├── data/ / lib/ / styles/
│   │       └── pages/
│   │           ├── Landing.tsx      # Portada del proyecto
│   │           ├── GeoBotAncash.tsx # Vista principal de GeoBot Áncash (chat + mapa)
│   │           ├── MapTool.tsx      # Herramienta interactiva de capas/mapa
│   │           ├── Conventions.tsx  # Convenciones y leyenda metodológica
│   │           └── TechStack.tsx    # Documentación visual de arquitectura técnica
│   ├── gee/                         # Scripts Google Earth Engine (JS y Python)
│   │   ├── geobot_ancash_rf.py      # Entrenamiento/inferencia Random Forest en GEE
│   │   ├── prepare_peru_layers.py   # Preparación de capas base Perú
│   │   ├── prepare_ucayali_layers.py# Preparación de capas piloto Ucayali
│   │   └── *.js / gee_verified_dates.json
│   └── analytics/                   # Módulos analíticos auxiliares
├── data/                            # Datos locales de soporte
├── docs/                            # Documentación técnica y capturas web
├── presentation/                    # Material de presentación
└── tests/                           # Pruebas automatizadas
```

---

## 3. Flujo de funcionamiento extremo a extremo

1. **Capa Frontend (`src/frontend`):** SPA en React, TypeScript y Vite (`src/frontend/src/App.tsx`) con 5 páginas (`Landing`, `GeoBotAncash`, `MapTool`, `Conventions`, `TechStack`) que consume `contracts/api-contract.md` a través de `src/frontend/src/api/`.
2. **Capa Backend (`src/backend/app`):** Expone las rutas en `routers/geobot.py` (servidas vía `geobot_main.py` o `main.py`) y orquesta `geobot_chat.py`, `rf_analytics.py` y `gis_export.py`.
3. **Capa Geoespacial (`src/gee`):** Scripts de preparación de capas y modelado (`geobot_ancash_rf.py`) autenticados mediante `GEE_SERVICE_ACCOUNT_JSON`.

---

## 4. Guía rápida para redesplegar o migrar a un nuevo frontend

1. **Si redespliegas en Railway Free (0.5 GB RAM):** conectar el servicio a `Ancas-Red/Pruebas_McLovin` (rama `geobot-ancash` o derivada), cargar las **7 variables de entorno** antes del primer build, verificar que el puerto de `geobot_main.py` coincida con `targetPort` en Railway, y usar `Dockerfile` multi-stage si el build de Vite excede los `500 MB RAM` bajo `RAILPACK`.
2. **Si construyes un frontend nuevo manteniendo este backend:** respetar `contracts/api-contract.md` y `contracts/data-dictionary.md`, y reemplazar únicamente `src/frontend/` apuntando a `src/backend/app/routers/geobot.py`.
