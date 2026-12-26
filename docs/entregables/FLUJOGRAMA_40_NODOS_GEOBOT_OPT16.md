# Flujograma Maestro Integral — GeoBot Áncash (OPT16 + ABET + Web + QGIS)

**Alcance:** Flujo completo de extremo a extremo (**40 nodos entrelazados**: `N01` a `N40`) consolidado a partir del código real de `GeoBot_Ancash_Web`, los entregables `OPT16`, la documentación ABET (`Anexo1_abet-residuos.pdf`, `Anexo_02_ABET_GeoBot_Ancash.pdf`), los manuscritos y cartografía QGIS (`ENTREGA_GA144_2026`), auditado con `/swarm` y `@[plugin:egm]`.

---

## 1. Resumen Estructural por Fases

| Fase | Rango de Nodos | Propósito Principal | Nodos de Decisión / Bucles |
|---|---|---|---|
| **Fase A** | `N01` – `N06` | Problemática ambiental Áncash, inventario OEFA (170), criterios ABET y recopilación de fuentes | `N06` (completitud de fuentes oficiales y satelitales) |
| **Fase B** | `N07` – `N13` | Preprocesamiento SIG local (Colab / ArcMap 10.x), topología vial, carga de 7 capas base en GEE y proyección `EPSG:32718` | `N11` (integridad de los 5 componentes Shapefile y topología) |
| **Fase C** | `N14` – `N21` | Ingeniería de 33 + 2 variables en GEE, extracción en 340 puntos, análisis VIF (`∞` → `2.93`) y selección `OPT16` | `N18` + bucle `N19 -> N18` (poda iterativa si `VIF >= 3`) |
| **Fase D** | `N22` – `N28` | Muestreo 1:1 (340), 65 bloques espaciales 25×25 km (267 train / 73 test), 9 907 configs / 8 algoritmos, RF 100 árboles `OPT16` y validación | `N27` (validación Nested CV 5×4 `0.9497`, SHAP, Moran's I) |
| **Fase E** | `N29` – `N34` | Ráster 30 m (`GeoBot_Ancash_OPT16_Definitivo_Stack_30m_v2`), zonificación `CAT-1` a `CAT-5` (35 962,11 km²), 9 casos reales y cartografía QGIS | `N32` (coherencia espacial con evidencia OEFA/CGR) |
| **Fase F** | `N35` – `N40` | Backend FastAPI (26 endpoints `/api/v1/geobot/*` + `/api/v1/health`), caché `0 EECU` / GEE en vivo, Railway Docker, Leaflet + `gemini-3.8-flash`, auditoría ABET | `N39` (auditoría documental ABET y pruebas en producción) |

---

## 2. Diagrama de Flujo Entrelazado (`N01` – `N40`)

> **Archivo editable Draw.io:** `FLUJOGRAMA_40_NODOS_GEOBOT_OPT16.drawio` (generado en esta misma carpeta para abrir y editar en draw.io / VS Code / `app.diagrams.net`).

```mermaid
flowchart TD
    subgraph FASE_A["FASE A · Problemática, ABET y Fuentes"]
        N01(["N01 [Inicio] Problemática Áncash y marco D.L. 1278 / D.S. 014-2017"])
        N02["N02 [Proceso] Objetivos, criterios ABET GA144G, cronograma S3-S14 y presupuesto"]
        N03[("N03 [Datos] Inventario OEFA 170 áreas degradadas Res. 00039-2026")]
        N04[("N04 [Datos] Fuentes vectoriales/tabulares INEI, IGN, ANA, OSM, MINAM/SIGERSOL")]
        N05[("N05 [Datos] Colecciones satelitales S2, L8/L9, SRTM, Dynamic World, WorldPop/GHSL")]
        N06{"N06 [Decisión] ¿Insumos oficiales y satelitales 2020/2025 completos?"}
    end

    subgraph FASE_B["FASE B · Preprocesamiento SIG y Carga GEE"]
        N07["N07 [Proceso] Depuración de coordenadas X/Y y recorte WGS 84 en Colab/GeoPandas"]
        N08["N08 [Proceso] ArcMap: límites INEI, CCPP, hidrografía IGN/ANA y unión SIGERSOL"]
        N09["N09 [Proceso] ArcMap: integración OEFA 170 husos 17S (24) + 18S (146) con Merge"]
        N10["N10 [Proceso] ArcMap: Clip y filtro fclass 20 clases transitables red vial OSM"]
        N11{"N11 [Decisión] ¿5 componentes Shapefile y topología válidos?"}
        N12[("N12 [Datos] Carga de 7 capas base y 4 assets experimental_v33 en GEE")]
        N13["N13 [Proceso] Reproyección EPSG:32718, remuestreo 30 m y fastDistanceTransform(256)"]
    end

    subgraph FASE_C["FASE C · Ingeniería de Variables, VIF y OPT16"]
        N14["N14 [Proceso] Variables espectrales (NDVI/NDBI/BSI), térmicas (LST_C), DW y SRTM"]
        N15["N15 [Proceso] Variables proximidad, socioec., SIGERSOL, deltas 2020-2025 y 2 propuestas"]
        N16[("N16 [Datos] Extracción en 340 puntos: GeoBot_Dataset_33_Variables (0 nulos)")]
        N17["N17 [Proceso] Análisis de varianza, correlación Pearson/Spearman y VIF"]
        N18{"N18 [Decisión] ¿Max_VIF < 3 sin redundancia severa?"}
        N19["N19 [Proceso] Poda iterativa: descarte Anom_Termica (VIF=∞) y NDBI (VIF=29.40)"]
        N20[("N20 [Datos] Selección definitiva OPT16 (16 vars, Max_VIF=2.93, Max_r=0.7503)")]
        N21[("N21 [Datos] Asset stack definitivo GeoBot_Ancash_OPT16_Definitivo_Stack_30m_v2")]
    end

    subgraph FASE_D["FASE D · Bloques 25 km, Benchmark, RF y Validación"]
        N22["N22 [Proceso] Muestreo balanceado 1:1 (170 OEFA + 170 pseudoausencias buffer 1000 m)"]
        N23["N23 [Proceso] Partición en 65 bloques 25x25 km: 52 train (267) / 13 test (73)"]
        N24["N24 [Proceso] Benchmark 9 907 configs y 8 algoritmos sobre 10 finalistas (80 evals)"]
        N25["N25 [Proceso] Entrenamiento RF OPT16 (100 árboles): GEE smileRF y Python sklearn"]
        N26["N26 [Proceso] Validación Hist73, Nested CV 5x4 (0.9497), SHAP, permutación y Moran"]
        N27{"N27 [Decisión] ¿Cumple métricas espaciales, no autocorrelación y reproducibilidad?"}
        N28[("N28 [Datos] Registro OPT16, 100 árboles y model_cache.json (0 EECU)")]
    end

    subgraph FASE_E["FASE E · Ráster 30 m, Casos Reales y Cartografía QGIS"]
        N29["N29 [Proceso] Inferencia ráster susceptibilidad 30 m sobre stack OPT16 y COG/PNG"]
        N30["N30 [Proceso] Zonificación CAT-1 a CAT-5 (35 962,11 km2; CAT-4+CAT-5 = 8,23%)"]
        N31["N31 [Proceso] Validación 3 casos Áncash (Pongor, El Santa, Carbonera) + 6 nacionales"]
        N32{"N32 [Decisión] ¿Resultados espaciales coherentes con evidencia OEFA/CGR?"}
        N33["N33 [Proceso] Cartografía académica en QGIS Desktop (plantilla UNI-FIA 1:1 750 000)"]
        N34[("N34 [Datos] Exportación láminas 300 DPI + PDF y capas GeoJSON EPSG:32718")]
    end

    subgraph FASE_F["FASE F · FastAPI, Railway, GeoBot IA y Cierre ABET"]
        N35["N35 [Proceso] Backend FastAPI geobot_main.py v2.1 (26 endpoints + /health)"]
        N36["N36 [Proceso] Motor híbrido: caché 0 EECU + evaluación en vivo GEE y export SIG"]
        N37["N37 [Proceso] Dockerfile multi-stage (Node 22 + Python 3.12) y despliegue Railway 24/7"]
        N38["N38 [Proceso] Frontend React+Leaflet, panel OPT16 y chat GeoBot IA (gemini-3.8-flash)"]
        N39{"N39 [Decisión] ¿Auditoría ABET/GA144, informe y pruebas web aprobadas?"}
        N40(["N40 [Fin] Entrega consolidada ENTREGA_GA144_2026 y plataforma web operativa"])
    end

    N01 --> N02
    N02 --> N03
    N02 --> N04
    N02 --> N05
    N03 --> N06
    N04 --> N06
    N05 --> N06
    N06 -- "No (completar)" --> N03
    N06 -- "No (completar)" --> N04
    N06 -- "No (completar)" --> N05
    N06 -- "Sí" --> N07

    N07 --> N08
    N07 --> N09
    N07 --> N10
    N08 --> N11
    N09 --> N11
    N10 --> N11
    N11 -- "No (corregir SIG)" --> N08
    N11 -- "No (corregir OEFA)" --> N09
    N11 -- "No (corregir vial)" --> N10
    N11 -- "Sí" --> N12
    N12 --> N13

    N13 --> N14
    N13 --> N15
    N14 --> N16
    N15 --> N16
    N16 --> N17
    N17 --> N18
    N18 -- "No (VIF >= 3)" --> N19
    N19 --> N18
    N18 -- "Sí (VIF < 3)" --> N20
    N20 --> N21

    N21 --> N22
    N22 --> N23
    N23 --> N24
    N24 --> N25
    N25 --> N26
    N26 --> N27
    N27 -- "No (reajustar)" --> N24
    N27 -- "Sí" --> N28

    N21 --> N29
    N28 --> N29
    N29 --> N30
    N30 --> N31
    N31 --> N32
    N32 -- "No (revisar capas)" --> N29
    N32 -- "Sí" --> N33
    N33 --> N34

    N28 --> N35
    N34 --> N35
    N35 --> N36
    N36 --> N37
    N37 --> N38
    N38 --> N39
    N34 --> N39
    N39 -- "No (subsanar QGIS/ABET)" --> N33
    N39 -- "No (corregir web/API)" --> N35
    N39 -- "Sí" --> N40
```

---

## 3. Especificación Detallada de los 40 Nodos (`N01` – `N40`)

### Fase A: Problemática, Inventario OEFA, Criterios ABET y Fuentes (`N01` – `N06`)

| ID | Fase | Tipo | Nombre y Descripción Operativa | Herramienta Exacta | Entradas | Salidas | Conexiones |
|---|---|---|---|---|---|---|---|
| **N01** | Fase A | **Inicio** | **Problemática ambiental y ámbito de estudio en Áncash:** Disposición inadecuada de residuos sólidos municipales en botaderos informales (lixiviados, quema, exposición hídrica) en 20 provincias y 166 distritos (litoral a Cordillera Blanca hasta 6 768 m s. n. m.), bajo D.L. N.° 1278 y D.S. N.° 014-2017-MINAM (umbral >= 500 m a cuerpos de agua). | Marco normativo nacional (`D.L. N.° 1278`, `D.S. N.° 014-2017-MINAM`), revisión bibliográfica | Contexto territorial Áncash y déficit de rellenos sanitarios | Definición del problema, alcance espacial (Áncash) y criterio legal hídrico (500 m) | `N01 -> N02` |
| **N02** | Fase A | **Proceso** | **Objetivos, criterios ABET y planificación GA144G:** Formalización de `Anexo1_abet-residuos.pdf` (Concurso Investigación Formativa 2026-2 UNI-FIA, curso GA144G, Esp. S3, Cat. 2, asesor Ing. MSc. Marco Cerrón; equipo: Angelo Castillo, Enrique Marín, Giannella Benancio), cronograma S3–S14 (`Tabla 13`) y presupuesto (`S/ 440,97` operativo / `S/ 6 520,00` Cap. 12). | Formato UNI-FIA (`Anexo1_abet-residuos.pdf`), guía de curso `GA144G` | Problemática definida (`N01`) y rúbrica docente GA144 | Ficha de inscripción firmada (30/11/26), roles (Giannella SIG/GEE, Enrique Python/OPT16, Angelo Web) y plan S3–S14 | `N02 -> N03`, `N02 -> N04`, `N02 -> N05` |
| **N03** | Fase A | **Datos** | **Recopilación del inventario oficial OEFA (170 áreas degradadas):** Consolidación de 170 sitios municipales en Áncash según Res. N.° 00039-2026-OEFA/DSIS (59 con quema, 111 sin quema; 168 recuperación, 2 reconversión; integrando 167 previos + 3 de 2026: Huayllash, Sector Pagarin por Res. 00037-2026-OEFA/DSIS y Yanaco). | Portal OEFA / Anexo I Res. N.° 00039-2026-OEFA/DSIS, Excel | Registros administrativos OEFA (oct.–nov. 2026) | Tabla maestra de 170 botaderos municipales con coordenadas UTM (17S/18S) | `N03 -> N06` |
| **N04** | Fase A | **Datos** | **Recopilación de fuentes vectoriales y tabulares oficiales:** Límites INEI 2023 (20 provincias, 166 distritos), CCPP (`CCPP_IGN100K` 10 641 / INEI 7 411), hidrografía IGN (9 644 ríos) + ANA GEOANA (1 981 / 2 038 lagunas), red vial OSM-Geofabrik (nov. 2026), infraestructura OEFA/OSM (14 rellenos PIFA, 107 mercados, 250 zonas ind.) y MINAM/SIGERSOL 2023. | GeoGPS Perú (INEI 2023), IGN, ANA GEOANA, OpenStreetMap Geofabrik, MINAM/SIGERSOL, OEFA PIFA | Catálogos institucionales y descargas vectoriales/CSV | Capas crudas vectoriales y tabla distrital de gestión RRSS 2023 | `N04 -> N06` |
| **N05** | Fase A | **Datos** | **Recopilación de colecciones satelitales y ambientales en GEE:** Sentinel-2 `COPERNICUS/S2_SR_HARMONIZED` (533 escenas 2025 `<40%` nubes; 334 escenas 2020 `<30%`), Landsat 8/9 `C02/T1_L2` (`ST_B10`, 134 escenas 2025; 63 escenas 2020 `<50%`), SRTM `USGS/SRTMGL1_003` (30 m), `GOOGLE/DYNAMICWORLD/V1` (10 m), `WorldPop/GP/100m/pop` y `JRC/GHSL/P2023A/GHS_POP/2025` (100 m), más fuentes 33V (`GHS_BUILT_S`, VIIRS, CHIRPS, Malaria Atlas, JRC GSW). | Google Earth Engine Data Catalog | Parámetros de fecha (2020 y 2025), ROI Áncash y filtros de nubosidad | Colecciones satelitales filtradas y listas para composición en GEE | `N05 -> N06` |
| **N06** | Fase A | **Decisión** | **Verificación de completitud de fuentes oficiales y satelitales:** Comprobación de disponibilidad de los 170 puntos OEFA, límites INEI 2023, hidrografía IGN/ANA, red vial OSM, datos SIGERSOL y cobertura satelital 2020/2025 sin vacíos críticos. | Checklist de auditoría de datos y GEE Code Editor | Inventario OEFA (`N03`), fuentes vectoriales (`N04`), colecciones GEE (`N05`) | Dictamen de suficiencia de insumos de entrada | `N06 -> N07` (Sí); `N06 -> N03` / `N06 -> N04` / `N06 -> N05` (No, completar) |

---

### Fase B: Preprocesamiento SIG Local Previo y Carga en GEE (`N07` – `N13`)

| ID | Fase | Tipo | Nombre y Descripción Operativa | Herramienta Exacta | Entradas | Salidas | Conexiones |
|---|---|---|---|---|---|---|---|
| **N07** | Fase B | **Proceso** | **Depuración inicial y estandarización WGS 84 en Python/Colab:** Corrección de inversiones de coordenadas X/Y y recorte espacial preliminar al contorno departamental de Áncash en `EPSG:4326`. | Python / GeoPandas (Google Colab) | Capas crudas vectoriales (`N04`) y registros OEFA (`N03`) | Capas preliminares recortadas y con ejes X/Y corregidos en `EPSG:4326` | `N07 -> N08`, `N07 -> N09`, `N07 -> N10` |
| **N08** | Fase B | **Proceso** | **Procesamiento de límites, CCPP, hidrografía y SIGERSOL en ArcMap:** Extracción de 20 provincias y límite único (`Select By Attributes` + `Export Data`), `Clip` + `Find Identical` en CCPP (`10 641` IGN / `7 411` INEI), acondicionamiento de ríos (`9 644`) y lagunas ANA (`1 981`/`2 038`), y unión tabular SIGERSOL 2023 sobre 166 distritos (`Cob_Disp_Adec`). | ArcMap 10.x (`Select By Attributes`, `Clip`, `Find Identical`, `Join`, `Export Data`) | Capas estandarizadas (`N07`) y tabla SIGERSOL 2023 | Shapefiles depurados: `01_provincias`, `02_lim`, `03_centros_poblados`, `04_rios_quebradas`, `05_lagunas` y capa distrital RRSS | `N08 -> N11` |
| **N09** | Fase B | **Proceso** | **Integración espacial de los 170 botaderos OEFA por huso UTM:** Separación en Excel en dos CSV según huso UTM (**24** en Zona 17S y **146** en Zona 18S), importación vía `Display XY Data`, exportación a Shapefile e integración única mediante `Merge` en WGS 84. | Excel + ArcMap 10.x (`Display XY Data`, `Merge`, `Export Data`) | Tabla de 170 botaderos OEFA (`N03`/`N07`) | Shapefile único consolidado de 170 presencias OEFA en WGS 84 | `N09 -> N11` |
| **N10** | Fase B | **Proceso** | **Reparación y filtrado topológico de la red vial OSM:** `Clip` al límite departamental de Áncash y filtrado con `Select By Attributes` sobre `fclass` conservando **20 categorías transitables** (`motorway` hasta `track_grade5`). | ArcMap 10.x (`Clip`, `Select By Attributes`, `Export Data`) | Red vial OSM-Geofabrik (`N07`) y límite Áncash | Shapefile vial limpio (`27 742` polilíneas confirmadas en GEE / `27 757` tramos, `20 728,59 km`) | `N10 -> N11` |
| **N11** | Fase B | **Decisión** | **Control de calidad e integridad de Shapefiles (`LISTO_PARA_SUBIR_A_GEE\`):** Verificación de presencia de los 5 archivos obligatorios (`.shp`, `.shx`, `.dbf`, `.prj`, `.cpg`) y validez geométrica antes de la ingesta en la nube. | Explorador de archivos / ArcMap 10.x | Salidas vectoriales de `N08`, `N09`, `N10` | Paquetes `.zip` validados en `03_ARCHIVOS_NATIVOS_Y_FUENTES\LISTO_PARA_SUBIR_A_GEE\` | `N11 -> N12` (Sí); `N11 -> N08` / `N09` / `N10` (No, corregir SIG) |
| **N12** | Fase B | **Datos** | **Carga de 7 capas base y assets experimentales en Google Earth Engine:** Subida a `projects/geobot-ancash-2026/assets/` de las 7 capas base (`01_provincias_ancash_inei_2023` a `07_red_vial_osm_ancash`, con `06_botaderos_oefa_ancash_170`) y carpeta `experimental_v33/` (`08_rellenos_sanitarios_ancash_oefa`, `09_mercados_ancash_osm`, `10_zonas_industriales_ancash_osm`, `11_distritos_gestion_rrss_ancash_minam2023`). | Google Earth Engine Assets Manager | Paquetes Shapefile validados (`N11`) | FeatureCollections activos en `projects/geobot-ancash-2026/assets/` | `N12 -> N13` |
| **N13** | Fase B | **Proceso** | **Reproyección métrica `EPSG:32718` y armonización a 30 m en GEE:** Estandarización al sistema métrico operativo WGS 84 / UTM Zona 18 Sur (`EPSG:32718`), remuestreo a 30 m y optimización de distancia hídrica mediante `fastDistanceTransform(256)` sobre malla de 100 m para evitar desbordamiento de kernel. | Google Earth Engine (`ee.Image.reproject`, `fastDistanceTransform(256)`) | Assets vectoriales (`N12`) y colecciones satelitales (`N05`) | Stack base espacialmente alineado a 30 m en `EPSG:32718` | `N13 -> N14`, `N13 -> N15` |

---

### Fase C: Ingeniería de Variables en GEE, Extracción, VIF y Selección OPT16 (`N14` – `N21`)

| ID | Fase | Tipo | Nombre y Descripción Operativa | Herramienta Exacta | Entradas | Salidas | Conexiones |
|---|---|---|---|---|---|---|---|
| **N14** | Fase C | **Proceso** | **Generación de variables espectrales, térmicas, cobertura y topografía:** Cálculo en GEE de `NDVI`, `NDBI`, `BSI` (Sentinel-2); `LST_C` (`ST_B10 * 0.00341802 + 149.0 - 273.15`, máscara `QA_PIXEL` bits 3 y 4) y `Anom_Termica` (`LST_C - 28.26`); `Uso_Suelo` (Dynamic World moda anual); y `Elevacion`, `Pendiente`, `Prof_Quebrada`, `Curvatura`, `Rugosidad` (SRTM). | Google Earth Engine (`GeoBot_Ancash_Master_2026.js`, `geobot_ancash_rf.py`) | Stack alineado `EPSG:32718` (`N13`) | Capas ráster espectrales, térmicas, de cobertura y morfométricas | `N14 -> N16` |
| **N15** | Fase C | **Proceso** | **Generación de variables de proximidad, socioeconómicas, RRSS y multitemporales:** Cálculo de `Dist_Vias`, `Dist_CCPP`, `Dist_Hidrica`, `Densidad_Pob`, `Pob_Influencia_1km`, `Cob_Disp_Adec` (MINAM 2023), deltas 2020–2025 (`Delta_NDVI`, `Delta_BSI`, `Delta_LST`, `Delta_Pob`), candidatas 33V (`Gen_Residuos_Mun`, `Dist_Rellenos`, `Dist_Vias_Vecinales`, `Dist_Borde_Urbano`, `Densidad_Vias`, `Luz_Nocturna`, `Expansion_Urbana`, `Dist_Mercados`, `Disp_Inadecuada`, `Tiempo_Rellenos`, `Dist_Zonas_Ind`, `Precip_Anual`) y 2 propuestas (`Anom_Termica_Local` 150–1500 m, `Z_Termica_Local`). Total: 35 variables. | Google Earth Engine (`GeoBot_Ancash_Master_2026.js`, `experimental_v33`) | Capas vectoriales/rasters base en GEE (`N13`) | 33 variables iniciales + 2 propuestas térmicas locales (35 capas evaluadas) | `N15 -> N16` |
| **N16** | Fase C | **Datos** | **Extracción en puntos y consolidación del dataset de 33 variables:** Muestreo de valores sobre las 340 ubicaciones (170 OEFA + 170 pseudoausencias) y exportación tabular verificada. | GEE (`sampleRegions`) -> CSV (`GeoBot_Dataset_33_Variables.csv`) | Capas de variables (`N14`, `N15`) y puntos de muestreo | `GeoBot_Dataset_33_Variables` (340 muestras × 33 variables, `0` nulos, `100%` completitud) | `N16 -> N17` |
| **N17** | Fase C | **Proceso** | **Análisis de varianza, correlación y multicolinealidad (VIF):** Detección de varianza nula (`Expansion_Urbana = 0.0000`) y redundancias extremas en `E04` (18V): `LST_C` vs `Anom_Termica` (`r = 1.0000`, `Max_VIF = ∞`) y `NDBI` vs `BSI` (`r = 0.9778`, `VIF = 29.40` y `32.61`), además de `Rugosidad` vs `Pendiente` (`r = 0.9776`) y `Gen_Residuos_Mun` vs `Disp_Inadecuada` (`ρ = 0.9862`). | Python (`pandas`, `numpy`, `statsmodels` VIF, `correlation_vif.json`) | `GeoBot_Dataset_33_Variables.csv` (`N16`) | Matriz de correlaciones y reporte VIF por variante (`E04`, `ATL17`, `OPT16`) | `N17 -> N18` |
| **N18** | Fase C | **Decisión** | **Control de multicolinealidad (`Max_VIF < 3`):** Evaluación de si el subconjunto candidato cumple `Max_VIF < 3` y ausencia de redundancia lineal perfecta (`E04` falla con `VIF = ∞`; `ATL17` registra `Max_VIF = 4.77`; `OPT16` cumple con `Max_VIF = 2.93`). | Script Python de auditoría VIF (`correlation_vif.json`) | Reporte VIF y correlaciones (`N17` o `N19`) | Decisión de aceptación del subconjunto o retorno a poda | `N18 -> N20` (Sí, `VIF < 3`); `N18 -> N19` (No, `VIF >= 3`) |
| **N19** | Fase C | **Proceso** | **Poda iterativa de predictores redundantes (`E04` -> variantes 17V/16V):** Evaluación de 5 variantes (`E04_Sin_LST_C_17V`, `E04_Sin_AnomTermica_17V`, `E04_Sin_LST_y_NDBI_16V`, `E04_Sin_NDBI_17V`, `E04_Sin_AnomTerm_y_NDBI_16V` [`OPT16`]). Se eliminan `Anom_Termica` regional y `NDBI`, conservando `LST_C` (`VIF=2.81`) y `BSI` (`VIF=2.49`), y relegando `NDBI`, `Anom_Termica` y `Anom_Termica_Local` a capas informativas/complementarias (`used_in_rf=False`). | Python (experimentación de colinealidad) | Variables candidatas con `VIF >= 3` (`N18`) | Subconjunto depurado `E04_Sin_AnomTerm_y_NDBI_16V` para reevaluación VIF | `N19 -> N18` |
| **N20** | Fase C | **Datos** | **Consolidación del conjunto definitivo `OPT16` (16 variables):** `NDVI`, `BSI`, `LST_C`, `Pendiente`, `Elevacion`, `Dist_Vias`, `Dist_CCPP`, `Dist_Hidrica`, `Densidad_Pob`, `Pob_Influencia_1km`, `Uso_Suelo`, `Delta_NDVI`, `Delta_BSI`, `Delta_LST`, `Delta_Pob`, `Cob_Disp_Adec`, con **`Max_Pearson_Abs = 0.7503`** y **`Max_VIF = 2.93`** (`NDVI`, todos los predictores continuos con `VIF < 3`). | Python / `GeoBot_Dataset_OPT16_16Variables.csv`, `model_predictors.json` | Subconjunto aprobado en `N18` | Dataset definitivo `OPT16` (340 × 16) y lista `BANDAS_OPT16` | `N20 -> N21` |
| **N21** | Fase C | **Datos** | **Publicación del stack ráster definitivo `OPT16` a 30 m en GEE:** Exportación y registro de `projects/geobot-ancash-2026/assets/experimental_v33/GeoBot_Ancash_OPT16_Definitivo_Stack_30m_v2` (30 m, `EPSG:32718`), manteniendo `GeoBot_Ancash_17Vars_Stack_30m_v170` como respaldo/rollback. | Google Earth Engine (`Export.image.toAsset`) | `BANDAS_OPT16` (`N20`) y bandas calculadas (`N14`, `N15`) | Asset ráster precalculado `OPT16` (reduce consumo EECU ~95 %) | `N21 -> N22`, `N21 -> N29` |

---

### Fase D: Muestreo Balanceado, Bloques Espaciales, Benchmark, Random Forest y Validación (`N22` – `N28`)

| ID | Fase | Tipo | Nombre y Descripción Operativa | Herramienta Exacta | Entradas | Salidas | Conexiones |
|---|---|---|---|---|---|---|---|
| **N22** | Fase D | **Proceso** | **Muestreo espacial balanceado 1:1 (340 muestras):** Generación dinámica de 170 pseudoausencias (`clase = 0`) con buffer de exclusión de `1 000 m` alrededor de los 170 botaderos oficiales OEFA (`clase = 1`), con semilla `42`. | GEE / `src/gee/geobot_ancash_rf.py` | 170 presencias OEFA (`06_botaderos_oefa_ancash_170`) y stack `OPT16` (`N21`) | Conjunto balanceado de 340 muestras (170 positivas + 170 negativas) | `N22 -> N23` |
| **N23** | Fase D | **Proceso** | **Partición espacial en 65 bloques de 25 × 25 km (`EPSG:32718`):** Ejecución de `asignar_bloque` (`bx = floor(x/25000)`, `by = floor(y/25000)`, hash `abs(sin(bx*17.13 + by*53.87)*10000) mod 1 < 0.8`) sobre 65 bloques ocupados (de 98 totales en Áncash): **52 bloques `train` (267 muestras: 131+ / 136-)** y **13 bloques `test` (73 muestras: 39+ / 34-)**. | `src/gee/geobot_ancash_rf.py` (`asignar_bloque`) | 340 muestras balanceadas (`N22`) | Splits espacialmente independientes `train` (`n=267`) y `test` (`n=73`) | `N23 -> N24` |
| **N24** | Fase D | **Proceso** | **Benchmark multi-configuración y comparación de algoritmos:** Exploración en 6 fases de **9 907 configuraciones únicas** verificadas al 01/12/2026 (50 iniciales `E01–E50`, 1 000 `Advanced` `A0001–A1000`, 5 variantes `E04`, corridas `ATL/EX/GR`) y evaluación de **8 algoritmos sobre 10 finalistas** (`80` evaluaciones: `Ensemble_SoftVote`, `CatBoost`, `XGBoost`, `RandomForest`, etc.), seleccionando `OPT16` + Random Forest por parsimonia (`VIF=2.93`) y compatibilidad nativa GEE. | Python (`scikit-learn`, `XGBoost`, `CatBoost`), `experiments_summary.json`, `algorithm_comparison.json` | Splits `train`/`test` (`N23`) y dataset `OPT16` (`N20`) | Ranking de 9 907 configuraciones y matriz comparativa de 8 algoritmos | `N24 -> N25` |
| **N25** | Fase D | **Proceso** | **Entrenamiento del modelo definitivo Random Forest `OPT16` (100 árboles):** Entrenamiento paralelo en GEE (`ee.Classifier.smileRandomForest`: `numberOfTrees=100`, `variablesPerSplit=4`, `minLeafPopulation=2`, `bagFraction=0.5`, `seed=42`, `MULTIPROBABILITY` `.arrayGet([1])`) y espejo Python (`scikit-learn 1.9.1 RandomForestClassifier`: `n_estimators=100`, `max_features='sqrt'`, `min_samples_leaf=2`, `random_state=42`). | GEE `smileRandomForest` + Python `scikit-learn 1.9.1` | Splits `train`/`test` (`N23`) y parámetros `OPT16` (`N24`) | Modelo RF `OPT16` entrenado en GEE y espejo local documentado por separado | `N25 -> N26` |
| **N26** | Fase D | **Proceso** | **Validación espacial multi-protocolo, explicabilidad y pruebas de robustez:** Evaluación `Hist73` (GEE `ROC-AUC=0.995475`, `Acc=95.89%`, `F1=0.96`, `Kappa=0.9179`, `CM=[[34,0],[3,36]]`; Python `ROC-AUC=0.9970`, `Acc=97.26%`), `Dev CV5` (`0.9411`), `Full CV5` (`0.9527`), **`Nested Spatial CV 5×4` (`ROC-AUC=0.9497`, `IC95%=[0.9259, 0.9704]`)**, SHAP OOF Global (`Dist_Vias=0.22001`), Permutación (`ρ=0.7029`, *p*=0.0024), Bootstrap (`B=2 000`), sensibilidad de bloque (15–40 km) y Moran's I (`I=0.0249`, `p=0.318`). | GEE + Python (`SHAP`, `permutation_importance`, bootstrap espacial, Moran's I) | Modelo RF `OPT16` (`N25`) y partición `train`/`test` (`N23`) | Métricas completas de desempeño, explicabilidad e independencia espacial | `N26 -> N27` |
| **N27** | Fase D | **Decisión** | **Validación de umbrales de generalización y reproducibilidad:** Verificación de `Nested CV 5×4` robusto, ausencia de autocorrelación residual (`p > 0.28`, `Moran_p = 0.318`), ablación/sesgo vial auditados y paridad GEE vs Python documentada. | Protocolo de control `Tabla_Control_Reproducibilidad_GEE_vs_Python.csv` | Métricas de validación (`N26`) | Dictamen de aprobación del modelo `OPT16` para producción | `N27 -> N28` (Sí); `N27 -> N24` (No, reajustar) |
| **N28** | Fase D | **Datos** | **Generación del registro definitivo, 100 árboles y caché operativo (`0 EECU`):** Construcción de `validacion_gee_smileRF_OPT16.json`, `model_registry_definitivo_OPT16.json`, `sample_predictions.json`, `model_cache.json` (con 100 árboles parseados) y `geobot_ai_context.json`. | `geobot_ancash_rf.py`, `rf_analytics.py` -> JSON en `data/processed/geobot/` | Modelo validado (`N27`) y métricas (`N26`) | Artefactos JSON listos para inferencia web `0 EECU` y auditoría | `N28 -> N29`, `N28 -> N35` |

---

### Fase E: Ráster 30 m, Zonificación CAT-1 a CAT-5, 9 Casos Reales y Cartografía QGIS (`N29` – `N34`)

| ID | Fase | Tipo | Nombre y Descripción Operativa | Herramienta Exacta | Entradas | Salidas | Conexiones |
|---|---|---|---|---|---|---|---|
| **N29** | Fase E | **Proceso** | **Generación del ráster de susceptibilidad a 30 m en GEE:** Clasificación probabilística continua (0–100 %) sobre todo Áncash usando el asset `GeoBot_Ancash_OPT16_Definitivo_Stack_30m_v2` (`EPSG:32718`), exportando Cloud Optimized GeoTIFF y overlays PNG pre-renderizados (`susceptibilidad-overlay.png` y `overlays/{layer_key}.png`). | Google Earth Engine (`classify`, `Export.image.toDrive`) | Asset stack `OPT16` (`N21`) y modelo RF (`N28`) | Ráster continuo de susceptibilidad 30 m (`EPSG:32718`) y overlays PNG | `N29 -> N30` |
| **N30** | Fase E | **Proceso** | **Clasificación territorial en 5 categorías uniformes (`CAT-1` a `CAT-5`):** Zonificación de **35 962,11 km²** válidos (`Tabla 11` de `Anexo_02`): `CAT-1` Muy baja (0–19,9 %: `25 254,55 km²` / `70,23 %`), `CAT-2` Baja (20–39,9 %: `5 493,05 km²` / `15,27 %`), `CAT-3` Media (40–59,9 %: `2 254,45 km²` / `6,27 %`), `CAT-4` Alta (60–79,9 %: `1 920,94 km²` / `5,34 %`), `CAT-5` Muy alta (80–100 %: `1 039,12 km²` / `2,89 %`); **prioritario `CAT-4 + CAT-5` = `2 960,06 km²` (`8,23 %`)**. | GEE / Python cálculo zonal (`EPSG:32718`) | Ráster continuo de susceptibilidad 30 m (`N29`) | Mapa categorizado `CAT-1` a `CAT-5` y estadística de superficie por categoría | `N30 -> N31` |
| **N31** | Fase E | **Proceso** | **Validación en 9 casos reales (3 en Áncash + 6 nacionales 2024–2026):** Contraste espacial en Áncash: Relleno Sanitario de Pongor (**89,0 % `CAT-5`**), Celda Transitoria El Santa (**35,6 %–48,2 % `CAT-2`/`CAT-3`**) y Pampa La Carbonera (**73,1 % `CAT-4`**); más contraste documental en 6 casos CGR/OEFA (Ica, Puno, Pasco, Junín, Arequipa, Apurímac). | GeoBot Áncash (`/api/v1/geobot/contrast-cases`) + informes OEFA/CGR | Mapa `CAT-1` a `CAT-5` (`N30`) y coordenadas/expedientes de 9 casos | Tabla comparativa de susceptibilidad predicha vs fallas reales documentadas | `N31 -> N32` |
| **N32** | Fase E | **Decisión** | **Verificación de coherencia espacial en casos de contraste:** Comprobación de que las zonas críticas (`CAT-4`/`CAT-5`) coinciden con sitios de alta presión antrópica/vial/hídrica (Pongor, Pampa La Carbonera) y responden físicamente al terreno. | Auditoría técnico-ambiental (`Tabla 35` / `Anexo_02`) | Resultados de los 9 casos (`N31`) | Validación de utilidad como filtro regional previo (sin sustituir geofísica puntual) | `N32 -> N33` (Sí); `N32 -> N29` (No, revisar capas) |
| **N33** | Fase E | **Proceso** | **Cartografía académica final en QGIS Desktop (plantilla UNI-FIA):** Diseño de `Fig12_Mapa_Susceptibilidad_Ancash_QGIS.png` (Lámina 01, Escala `1:1 750 000`, grilla UTM 18S `EPSG:32718`, barra 0–100 km, norte, leyenda `CAT-1` a `CAT-5`, 20 provincias, 170 OEFA), `Fig_01_Ubicacion_Ancash_QGIS.png`, `Fig_45`, `Fig_46` y mapas `EV13`/`EV20`–`EV25`. | QGIS Desktop (Print Layout UNI-FIA) | Ráster `CAT-1` a `CAT-5` (`N30`), capas base `EPSG:32718` y validación (`N32`) | Composiciones cartográficas académicas listas para exportación | `N33 -> N34` |
| **N34** | Fase E | **Datos** | **Exportación cartográfica (`300 DPI` + PDF) y paquetes GeoJSON/SIG:** Generación de láminas finales en `300 DPI` y PDF (`Faltantes_Listas_Para_Pegar\`, `PDF_Plantilla_UNI\`), más `provincias_ancash.geojson`, `botaderos_oefa_170.geojson`, `blocks_25km.geojson` y `samples_partition.geojson`. | QGIS Desktop + `src/backend/app/services/gis_export.py` | Composiciones QGIS (`N33`) y capas vectoriales | Archivos PNG (`300 DPI`), PDF y GeoJSON en `EPSG:32718` | `N34 -> N35`, `N34 -> N39` |

---

### Fase F: Backend FastAPI, Railway, Frontend + GeoBot IA, Auditoría ABET y Cierre (`N35` – `N40`)

| ID | Fase | Tipo | Nombre y Descripción Operativa | Herramienta Exacta | Entradas | Salidas | Conexiones |
|---|---|---|---|---|---|---|---|
| **N35** | Fase F | **Proceso** | **Implementación de la API REST en FastAPI (`geobot_main.py`, v2.1):** Construcción del entrypoint unificado (`FastAPI(title="GeoBot Áncash API", version="2.1")`) con `GET /api/v1/health` y **26 endpoints** en `src/backend/app/routers/geobot.py` (`/api/v1/geobot/*`: `status`, `metrics`, `models/registry`, `experiments/summary`, `experiments/algorithms`, `variables/catalog`, `collinearity`, `metrics/protocols`, `variability`, `tree-order`, `trees/{tree_number}`, `sync-cache`, `export-asset`, `geo/provincias`, `geo/botaderos`, `geo/blocks`, `geo/samples`, `susceptibilidad-overlay.png`, `overlay/{layer_key}.png`, `tiles`, `contrast-cases`, `download/catalog`, `download/vector`, `download/raster`, `evaluate`, `chat`). | Python 3.12, FastAPI, Uvicorn, `src/backend/app/routers/geobot.py` | Artefactos JSON (`N28`) y capas GeoJSON/overlays (`N34`) | API backend unificada sirviendo datos, analítica, descargas y SPA | `N35 -> N36` |
| **N36** | Fase F | **Proceso** | **Integración híbrida caché `0 EECU` + motor GEE en vivo + exportación SIG:** Servicio instantáneo desde `model_cache.json`, `rf_analytics.py` (variabilidad, *d* de Cohen, orden de 100 árboles) y PNG locales (`0 EECU`); evaluación dinámica en GEE vía `POST /evaluate` (provincia, polígono >=3 vértices, `lat/lon`, `utm_east/utm_north` + `radius_m`) garantizando `OPT16`; y reproyección `EPSG:32718` en `.gpkg`/`.zip`/`.geojson` vía `gis_export.py`. | `geobot_ancash_rf.py`, `rf_analytics.py`, `gis_export.py` (`pyproj`, `pyshp`) | Endpoints FastAPI (`N35`) y credenciales GEE | Respuestas espaciales en vivo, tiles dinámicos y descargas SIG `EPSG:32718` | `N36 -> N37` |
| **N37** | Fase F | **Proceso** | **Contenerización multi-stage y despliegue 24/7 en Railway:** Build en `Dockerfile`: Etapa 1 `frontend-builder` (`node:22-slim`, `npm ci`, `npm run build` -> `dist/`), Etapa 2 `runtime` (`python:3.12-slim`, `uvicorn src.backend.app.geobot_main:app --host 0.0.0.0 --port ${PORT:-8000}`), CORS para `*.up.railway.app` y modo lectura pública (`GEOBOT_PUBLIC_READONLY=1`, `confirm_quota: true`). | Docker multi-stage (`node:22-slim` + `python:3.12-slim`), Railway | Backend (`N35`, `N36`) y código fuente frontend | Servicio web unificado 24/7 en producción (`https://geobot-web-production.up.railway.app`) | `N37 -> N38` |
| **N38** | Fase F | **Proceso** | **Frontend React + Leaflet (`GeoBotAncash.tsx`) y Asistente GeoBot IA (`gemini-3.8-flash`):** Interfaz con 5 secciones (`exploracion`, `validacion`, `modelo`, `metodologia`, `experimentos`), 5 mapas base, **16 capas `OPT16` + 2 informativas + susceptibilidad**, gráficas Recharts, inspector de 100 árboles, y chat con `google-genai` (`gemini-3.8-flash`, `thinking_level="low"`, `max_output_tokens=550`, `20 req/min/IP`, `1 500` chars, inyección de `geobot_ai_context.json` + `eval_context` en vivo). | React, TypeScript, Leaflet, Recharts, `geobot_chat.py` (`google-genai`, `GEMINI_API_KEY`) | Servicio desplegado (`N37`) y contexto `OPT16` (`N28`) | Aplicación web interactiva operativa con asistente IA contextualizado | `N38 -> N39` |
| **N39** | Fase F | **Decisión** | **Auditoría documental/ABET final y verificación integral de entregables:** Revisión cruzada de `Anexo_02_ABET_GeoBot_Ancash.pdf` (9 págs. IEEE), `Informe_Final_GEOBOT_ANCASH_2026_Actualizado.docx` (15 caps., 138 tablas), `Seccion_Despliegue_Web_GEOBOT_2026.docx`, `Presentacion_GEOBOT_ANCASH_2026.pptx`, `Evidencias_OPT16_Web/`, matriz `Tabla 34` (12 cumplidos, 7 parciales, 1 externo pendiente) y pruebas en vivo. | Matriz de cumplimiento GA144 (`Tabla 34`), checklist `Evidencias_OPT16_Web` | Aplicación web (`N38`), cartografía (`N34`) y manuscritos | Dictamen de conformidad técnica, científica y académica ABET | `N39 -> N40` (Sí); `N39 -> N33` / `N39 -> N35` (No, subsanar) |
| **N40** | Fase F | **Fin** | **Cierre y entrega integral GeoBot Áncash (GA144-2026-2):** Paquete definitivo `ENTREGA_GA144_2026\` consolidado con evidencia científica `OPT16`, cartografía `EPSG:32718` en QGIS, documentación ABET/IEEE y plataforma web 24/7 operativa para sustentación UNI-FIA. | Repositorio `GeoBot_Ancash_Web` + carpeta `ENTREGA_GA144_2026\` | Auditoría aprobada (`N39`) | Sistema GeoBot Áncash entregado y listo para sustentación | `Fin` |

---

## 4. Resumen de Bifurcaciones y Bucles de Control

1. **Bucle de Insumos (`N06 -> N03 / N04 / N05`):** Retorno si falta algún registro OEFA, capa oficial INEI/IGN/ANA/OSM o escena satelital 2020/2025.
2. **Bucle de Integridad SIG (`N11 -> N08 / N09 / N10`):** Retorno si falta alguno de los 5 componentes de Shapefile (`.shp`, `.shx`, `.dbf`, `.prj`, `.cpg`) o existen errores topológicos/de proyección antes de subir a GEE.
3. **Bucle de Multicolinealidad VIF (`N18 -> N19 -> N18`):** Poda iterativa cuando `Max_VIF >= 3` (`E04` con `VIF = ∞` -> descarte de `Anom_Termica` y `NDBI` -> convergencia en `OPT16` con `Max_VIF = 2.93`).
4. **Bucle de Validación del Modelo (`N27 -> N24`):** Reajuste de configuración/hiperparámetros si falla el desempeño espacial (`Nested CV 5×4`), persiste autocorrelación residual (`Moran_p`) o se rompe la trazabilidad GEE vs Python.
5. **Bucle de Coherencia Territorial (`N32 -> N29`):** Ajuste de umbrales o revisión de capas si las categorías `CAT-4`/`CAT-5` no guardan coherencia física con los 9 casos de contraste OEFA/CGR.
6. **Bucle de Auditoría Final ABET/Web (`N39 -> N33 / N35`):** Subsanación cartográfica (`QGIS`) o técnica (`FastAPI`/UI) ante cualquier discrepancia en la auditoría final antes del cierre (`N40`).
