# Auditoría Técnica y Arquitectónica EGM — GeoBot Áncash (`geobot-ancash-graphify`)

Fecha: 2026-12-26  
Rama base: `geobot-ancash` (`21b9ee6`)  
Subrama de trabajo: `geobot-ancash-graphify`  
Auditores ejecutados: `egm-codebase-details`, `egm-design` y mapeo local `graphify` (`1290+` nodos, `0` ciclos de importación).

---

## 1. Arquitectura y God Nodes (legado vs activo)

El grafo de código generado por `graphify` abarca tanto el servicio activo de **GeoBot Áncash** desplegado por `Dockerfile` como módulos heredados/paralelos del repositorio (`McHanaq` / incendios):

| Componente / God Node | Alcance | Nota |
|---|---|---|
| `GeoBotAncash()` | **Activo** | Componente React principal (31 aristas). |
| `src/gee/geobot_ancash_rf.py` | **Activo** | Núcleo GEE, RF `OPT16`, caché, evaluación y exportaciones (2 154 líneas). |
| `src/backend/app/routers/geobot.py` | **Activo** | Router FastAPI (26 endpoints bajo `/api/v1/geobot/*`). |
| `src/backend/app/geobot_main.py` | **Activo** | Entrypoint real del contenedor Docker (`uvicorn src.backend.app.geobot_main:app`). |
| `MapTool()`, `run_pipeline()`, `simulate_spread_48h()`, `ControlRail()`, `SpreadRail()`, `reqJson()`, `ApiError`, `TerritoryType` | **Legado / paralelo** | Subsistema previo no incluido en el runtime Docker de GeoBot Áncash. |

No se detectaron dependencias circulares (`No circular import dependencies detected.`).

---

## 2. Hallazgos corregidos en esta rama

| Severidad | Hallazgo | Archivo(s) corregidos | Mitigación aplicada |
|---|---|---|---|
| **CRÍTICO** | Bypass de `GEOBOT_PUBLIC_READONLY=1` en `sync-cache` y `export-asset` mediante booleano `confirm_quota: true` sin autenticación. | `src/backend/app/routers/geobot.py` | `_require_admin_in_readonly` exige cabecera `X-Admin-Token` validada con `hmac.compare_digest` frente a `GEOBOT_ADMIN_TOKEN`; responde `403` si falta o no coincide. |
| **CRÍTICO** | Fallo en `test_metrics_opt16`: faltaba `model_version` en la raíz de `model_cache.json` y de `/api/v1/geobot/metrics`. | `src/gee/geobot_ancash_rf.py`, `src/backend/app/routers/geobot.py`, `data/processed/geobot/model_cache.json` | Se añade `"model_version": "OPT16"` en la raíz del caché y en la respuesta de `/metrics`. |
| **ALTO** | `start_asset_export()` apuntaba al asset antiguo `STACK_ASSET_ID` (17V) y exportaba banda `Susceptibilidad` en vez de `Susceptibilidad_OPT16`. | `src/gee/geobot_ancash_rf.py` | Exportación por defecto a `STACK_ASSET_OPT16_ID` (`Asset_GeoBot_Ancash_OPT16_Stack_30m_v2`) y renombre `Susceptibilidad` → `Susceptibilidad_OPT16`. |
| **ALTO** | Fallback silencioso a `gee_live_on_the_fly` en fallos transitorios de GEE bajo modo público readonly, y dependencia rígida de `STACK_ASSET_ID` para capas informativas. | `src/gee/geobot_ancash_rf.py` | `info_bands` protegido con `try/except`; en `GEOBOT_PUBLIC_READONLY=1` se lanza `RuntimeError` controlado (`503`) en vez de entrenar en vivo. |
| **ALTO** | `/api/v1/geobot/tiles` en modo overlay local devolvía `STACK_ASSET_ID` (17V) como `active_asset`. | `src/backend/app/routers/geobot.py` | Cambiado a `gee_rf.STACK_ASSET_OPT16_ID`. |
| **ALTO** | Falta de confinamiento de ruta (*path traversal*) en `serve_frontend()`. | `src/backend/app/geobot_main.py` | Comprobación `resolve()` + `is_relative_to(dist_root)` devolviendo `404` si sale de `DIST_DIR`. |
| **ALTO** | Regex CORS abierto a cualquier subdominio en producción pública y `refresh=true` expuesto sin freno en readonly. | `src/backend/app/geobot_main.py`, `src/backend/app/routers/geobot.py` | En `GEOBOT_PUBLIC_READONLY=1`, solo `CORS_ORIGINS` exactos (+ `RENDER_EXTERNAL_URL` si existe) y `refresh` forzado a `False` en `/tiles` y `/contrast-cases`. |
| **ALTO** | `EvaluateRequest.polygon` sin tope de vértices y `_RATE_BUCKETS` sin purga ni lectura de `X-Forwarded-For` tras proxy. | `src/backend/app/routers/geobot.py`, `src/backend/app/services/geobot_chat.py` | Límite `len(polygon) > 100` (`400`), purga de claves expiradas en `_RATE_BUCKETS` e IP tomada del primer salto de `X-Forwarded-For`. |
| **ALTO** | Tabla de protocolos de `GeoBotAncash.tsx` mostraba `F1 / Kappa` de `Hist73` aunque se seleccionara `DevCV5`/`FullCV5`/`Nested5x4`. | `src/frontend/src/pages/GeoBotAncash.tsx` | `F1 / Kappa` solo se muestra en `Hist73` (`"— / —"` en los demás protocolos). |
| **ALTO** | `tests/test_geobot_opt16_audit.py` importaba `main.py` (McHanaq) en lugar de `geobot_main.py` (app real en Docker/Render). | `tests/test_geobot_opt16_audit.py` | Migrado a `src.backend.app.geobot_main` + añadido `test_readonly_blocks_admin_posts_and_tiles_asset`. |
| **MEDIO** | `GEOBOT_BACKGROUND_POINTS: "170"` en `render.yaml`, `/api/v1/health` sin `cache_ready`, y textos/conteos obsoletos (`17 variables`, `18 disponibles`, `0,9959`). | `render.yaml`, `src/backend/app/geobot_main.py`, `src/backend/app/routers/geobot.py`, `src/frontend/src/pages/GeoBotAncash.tsx`, `src/frontend/src/components/GeoBotChat.tsx` | `GEOBOT_BACKGROUND_POINTS: "0"`, `cache_ready` en `/health`, conteo `19 disponibles`, ROC-AUC dinámico desde `metrics`, y docstrings/chat alineados a `OPT16` (16 variables). |

---

## 3. Verificación ejecutada

- **Pruebas unitarias (`unittest`):** `tests.test_geobot_opt16_audit` → **6/6 tests OK** (`5.895s`). *(Nota: `pytest` no está instalado en `.venv`; las pruebas son `unittest.TestCase`).*
- **Smoke checks de seguridad:** `health.cache_ready`, path traversal `/..%2F..%2Frender.yaml` → `404`, polígono de 101 vértices → `400`, `X-Admin-Token` inválido → `403`, `tiles?refresh=true` en readonly → `local_raster_overlay`, y poda de `_RATE_BUCKETS` → `ALL_SMOKE_CHECKS_OK`.
- **Build del frontend:** `npm.cmd run build` (`tsc --noEmit && vite build`) → **638 módulos compilados** sin errores (`2.52s`).

---

## 4. Pendientes / deuda técnica documentada (no modificada aquí)

1. **Alineación de snapshots históricos con `OPT16`:** `data/processed/geobot/sample_predictions.json` (`2026-11-28`, asset 17V) y los JSON bajo `data/processed/geobot/opt16/` (`model_registry.json`, `model_metrics.json`, `geobot_ai_context.json`) conservan referencias heredadas de `REF17` / `GEE_smileRandomForest.OPT16: null`. Conviene regenerarlos en una única corrida autenticada de GEE (`sync-cache` protegido) para alinear al 100 % la campana de variabilidad y el contexto del chatbot.
2. **Mejoras de escala opcionales para Render Free (512 MB RAM):** añadir cota LRU en `_GEO_MEM` / `_LAYER_TILES_CACHE` / `_RASTER_DL_CACHE`, usar `FileResponse` con limpieza temporal para `.gpkg`, añadir `--proxy-headers` y `--workers 1` en `Dockerfile`, validar `eval_context` con un esquema Pydantic estricto y reutilizar singleton `genai.Client` en `geobot_chat.py`.
3. **Activación manual de producción:** crear el Blueprint en Render Dashboard desde `geobot-ancash` (cuando se fusionen estas correcciones desde `geobot-ancash-graphify` hacia `geobot-ancash`), configurando `GEE_SERVICE_ACCOUNT_JSON`, `GEMINI_API_KEY` y opcionalmente `GEOBOT_ADMIN_TOKEN`.
