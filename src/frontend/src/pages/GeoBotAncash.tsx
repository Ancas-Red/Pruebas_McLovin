import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  evaluateGeobot,
  fetchGeobotBlocks,
  fetchGeobotBotaderos,
  fetchGeobotContrastCases,
  fetchGeobotMetrics,
  fetchGeobotProvinces,
  fetchGeobotSamples,
  fetchGeobotStatus,
  fetchGeobotTiles,
  fetchGeobotTree,
  syncGeobotCache,
  triggerGeobotExport,
  type GeobotEvalResult,
  type GeobotMetrics,
  type GeobotStatus,
  type GeobotTileLayer,
  type GeobotTreeResponse,
} from "../api/geobot";
import "../styles/geobot.css";

type PanelTab = "evaluacion" | "metricas" | "arboles" | "fuentes";
type BasemapId = "google_sat" | "google_hyb" | "osm" | "opentopo" | "esri_sat";
type GeeLayerKey =
  | "susceptibilidad"
  | "ndvi"
  | "ndbi"
  | "bsi"
  | "lst_c"
  | "anom_termica"
  | "pendiente"
  | "elevacion"
  | "dist_vias"
  | "dist_ccpp"
  | "dist_hidrica"
  | "densidad_pob"
  | "pob_influencia_1km"
  | "uso_suelo"
  | "delta_ndvi"
  | "delta_bsi"
  | "delta_lst"
  | "delta_pob";

const GEE_LAYER_GROUPS: { label: string; items: { key: GeeLayerKey; label: string }[] }[] = [
  {
    label: "Resultado del modelo",
    items: [{ key: "susceptibilidad", label: "Susceptibilidad RF (17 vars)" }],
  },
  {
    label: "Espectrales (Sentinel-2 2025)",
    items: [
      { key: "ndvi", label: "01 · NDVI (Vegetación)" },
      { key: "ndbi", label: "02 · NDBI (Área construida)" },
      { key: "bsi", label: "03 · BSI (Suelo desnudo)" },
    ],
  },
  {
    label: "Térmicas (Landsat 8/9 2025)",
    items: [
      { key: "lst_c", label: "04 · LST_C (Temp. superficial °C)" },
      { key: "anom_termica", label: "05 · Anomalía térmica (°C)" },
    ],
  },
  {
    label: "Topografía (SRTM 30 m)",
    items: [
      { key: "pendiente", label: "06 · Pendiente (°)" },
      { key: "elevacion", label: "07 · Elevación (m s. n. m.)" },
    ],
  },
  {
    label: "Proximidad espacial (m)",
    items: [
      { key: "dist_vias", label: "08 · Distancia a vías OSM (m)" },
      { key: "dist_ccpp", label: "09 · Distancia a CCPP INEI (m)" },
      { key: "dist_hidrica", label: "10 · Proximidad hídrica (m)" },
    ],
  },
  {
    label: "Demografía (GHSL 2025)",
    items: [
      { key: "densidad_pob", label: "11 · Densidad poblacional" },
      { key: "pob_influencia_1km", label: "12 · Influencia poblacional 1 km" },
    ],
  },
  {
    label: "Cobertura terrestre",
    items: [{ key: "uso_suelo", label: "13 · Uso de suelo (Dynamic World)" }],
  },
  {
    label: "Cambio multitemporal (2020→2025)",
    items: [
      { key: "delta_ndvi", label: "14 · Delta NDVI" },
      { key: "delta_bsi", label: "15 · Delta BSI" },
      { key: "delta_lst", label: "16 · Delta LST (°C)" },
      { key: "delta_pob", label: "17 · Delta población" },
    ],
  },
];

// Mapas base gratuitos usados en QGIS QuickMapServices con maxNativeZoom para permitir sobre-zoom hasta z22 sin errores
const BASEMAPS: Record<
  BasemapId,
  { label: string; url: string; attribution: string; maxNativeZoom: number }
> = {
  google_sat: {
    label: "Google Satellite (QGIS · Zoom 22)",
    url: "https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}",
    attribution: "Google Satellite",
    maxNativeZoom: 20,
  },
  google_hyb: {
    label: "Google Hybrid (Satélite + Etiquetas)",
    url: "https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}",
    attribution: "Google Hybrid",
    maxNativeZoom: 20,
  },
  osm: {
    label: "OpenStreetMap (Estándar)",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors",
    maxNativeZoom: 19,
  },
  opentopo: {
    label: "OpenTopoMap (Curvas de nivel)",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenTopoMap (CC-BY-SA)",
    maxNativeZoom: 17,
  },
  esri_sat: {
    label: "Esri World Imagery",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Esri World Imagery",
    maxNativeZoom: 17,
  },
};

export function GeoBotAncash() {
  const [status, setStatus] = useState<GeobotStatus | null>(null);
  const [metrics, setMetrics] = useState<GeobotMetrics | null>(null);
  const [contrastCases, setContrastCases] = useState<
    { name: string; lat: number; lon: number; susceptibility_pct?: number; level?: string }[]
  >([
    { name: "Relleno Sanitario de Pongor (Independencia)", lat: -9.46, lon: -77.54 },
    { name: "Celda Transitoria El Santa (Km 413)", lat: -9.12, lon: -78.48 },
    { name: "Pampa La Carbonera (Nuevo Chimbote)", lat: -9.13, lon: -78.49 },
  ]);
  const [layerTiles, setLayerTiles] = useState<Partial<Record<GeeLayerKey, GeobotTileLayer>>>({});
  const layerTilesRef = useRef<Partial<Record<GeeLayerKey, GeobotTileLayer>>>({});
  const [tilesLoading, setTilesLoading] = useState(false);
  const [tilesError, setTilesError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<PanelTab>("evaluacion");
  const [basemap, setBasemap] = useState<BasemapId>("google_sat");
  const [geeLayer, setGeeLayer] = useState<GeeLayerKey>("susceptibilidad");
  const [opacity, setOpacity] = useState(0.7);
  const [showProvinces, setShowProvinces] = useState(true);
  const [showBlocks, setShowBlocks] = useState(true);
  const [showSamples, setShowSamples] = useState(true);
  const [showOefaAll, setShowOefaAll] = useState(false);

  const [selectedProvince, setSelectedProvince] = useState<string>("Todo Áncash");
  const [evalResult, setEvalResult] = useState<GeobotEvalResult | null>(null);
  const [evalLoading, setEvalLoading] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  const [treeNum, setTreeNum] = useState<number>(1);
  const [treeData, setTreeData] = useState<GeobotTreeResponse | null>(null);
  const [treeLoading, setTreeLoading] = useState(false);
  const [showRawTree, setShowRawTree] = useState(false);

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [pendingQuotaAction, setPendingQuotaAction] = useState<null | "sync" | "export">(null);

  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const geeTileRef = useRef<L.TileLayer | null>(null);
  const provincesLayerRef = useRef<L.GeoJSON | null>(null);
  const blocksLayerRef = useRef<L.GeoJSON | null>(null);
  const samplesLayerRef = useRef<L.LayerGroup | null>(null);
  const oefaLayerRef = useRef<L.LayerGroup | null>(null);
  const clickMarkerRef = useRef<L.CircleMarker | null>(null);
  const provinceBoundsRef = useRef<Record<string, L.LatLngBounds>>({});
  const showBlocksRef = useRef(showBlocks);
  const showProvincesRef = useRef(showProvinces);
  const showSamplesRef = useRef(showSamples);
  const showOefaAllRef = useRef(showOefaAll);
  showBlocksRef.current = showBlocks;
  showProvincesRef.current = showProvinces;
  showSamplesRef.current = showSamples;
  showOefaAllRef.current = showOefaAll;

  const handleEvaluatePoint = useCallback(async (lat: number, lon: number) => {
    setActiveTab("evaluacion");
    setEvalLoading(true);
    setEvalError(null);
    if (mapRef.current) {
      if (clickMarkerRef.current) {
        clickMarkerRef.current.setLatLng([lat, lon]);
      } else {
        clickMarkerRef.current = L.circleMarker([lat, lon], {
          radius: 7,
          color: "#040806",
          weight: 2,
          fillColor: "#00ffff",
          fillOpacity: 0.95,
        }).addTo(mapRef.current);
      }
      clickMarkerRef.current.bringToFront();
    }
    try {
      const res = await evaluateGeobot({ lat, lon });
      setEvalResult(res);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : String(err));
    } finally {
      setEvalLoading(false);
    }
  }, []);

  const handleEvaluateProvince = useCallback(async (prov: string) => {
    setSelectedProvince(prov);
    if (prov === "Todo Áncash") {
      mapRef.current?.setView([-9.45, -77.65], 8);
      return;
    }
    const bounds = provinceBoundsRef.current[prov];
    if (bounds && mapRef.current) {
      mapRef.current.fitBounds(bounds, { padding: [24, 24], maxZoom: 12 });
    }
    setActiveTab("evaluacion");
    setEvalLoading(true);
    setEvalError(null);
    try {
      const res = await evaluateGeobot({ province: prov });
      setEvalResult(res);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : String(err));
    } finally {
      setEvalLoading(false);
    }
  }, []);

  const loadLayerTiles = useCallback(async (layer: GeeLayerKey, refresh = false) => {
    if (!refresh && layerTilesRef.current[layer]) {
      return;
    }
    setTilesLoading(true);
    setTilesError(null);
    try {
      const t = await fetchGeobotTiles(layer, refresh);
      const next = { ...layerTilesRef.current, [layer]: t.layer };
      layerTilesRef.current = next;
      setLayerTiles(next);
    } catch (err) {
      setTilesError(err instanceof Error ? err.message : String(err));
    } finally {
      setTilesLoading(false);
    }
  }, []);

  // Carga inicial de estado y métricas locales (0 EECU)
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [st, mt] = await Promise.all([fetchGeobotStatus(), fetchGeobotMetrics()]);
        if (!alive) return;
        setStatus(st);
        setMetrics(mt);
        if (st.ee_initialized) {
          fetchGeobotContrastCases()
            .then((res) => {
              if (alive && res.cases?.length) setContrastCases(res.cases);
            })
            .catch(() => undefined);
        }
      } catch (err) {
        if (!alive) return;
        setTilesError(
          `Backend FastAPI no disponible (${err instanceof Error ? err.message : String(err)}). Arranca uvicorn en el puerto 8000.`
        );
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Cargar bajo demanda la capa GEE seleccionada (y cachearla en memoria del navegador)
  useEffect(() => {
    if (status?.ee_initialized) {
      loadLayerTiles(geeLayer, false);
    }
  }, [status?.ee_initialized, geeLayer, loadLayerTiles]);

  // Carga del árbol seleccionado (1..100) desde caché local
  useEffect(() => {
    let alive = true;
    setTreeLoading(true);
    fetchGeobotTree(treeNum)
      .then((d) => {
        if (alive) setTreeData(d);
      })
      .catch(() => {
        if (alive) setTreeData(null);
      })
      .finally(() => {
        if (alive) setTreeLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [treeNum, status?.trees_synced]);

  // Inicializar mapa Leaflet con maxZoom 22 (estilo QGIS) — protegido contra doble montaje React StrictMode
  useEffect(() => {
    if (!mapDivRef.current || mapRef.current) return;
    let cancelled = false;
    const map = L.map(mapDivRef.current, {
      center: [-9.45, -77.65],
      zoom: 8,
      maxZoom: 22,
      zoomControl: true,
    });
    mapRef.current = map;

    const initBm = BASEMAPS.google_sat;
    baseLayerRef.current = L.tileLayer(initBm.url, {
      attribution: initBm.attribution,
      maxNativeZoom: initBm.maxNativeZoom,
      maxZoom: 22,
    }).addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      handleEvaluatePoint(e.latlng.lat, e.latlng.lng);
    });

    // 1. Malla de bloques espaciales 25 km × 25 km (Train verde vs Test naranja)
    fetchGeobotBlocks()
      .then((geo) => {
        if (cancelled || mapRef.current !== map) return;
        if (blocksLayerRef.current) map.removeLayer(blocksLayerRef.current);
        const layer = L.geoJSON(geo, {
          style: (feat) => {
            const isTest = feat?.properties?.particion === "test";
            return {
              color: isTest ? "#ff9f1c" : "#39e08a",
              weight: isTest ? 1.8 : 1.0,
              dashArray: isTest ? "5 3" : "2 4",
              fillColor: isTest ? "#ff9f1c" : "#39e08a",
              fillOpacity: isTest ? 0.12 : 0.02,
            };
          },
          onEachFeature: (feat, lyr) => {
            const p = feat.properties || {};
            const partLabel = p.particion === "test" ? "VALIDACIÓN (Test ~20%)" : "ENTRENAMIENTO (Train ~80%)";
            lyr.bindTooltip(`Bloque ${p.bloque_id} (25×25 km) · ${partLabel}`, { sticky: true });
          },
        });
        blocksLayerRef.current = layer;
        if (showBlocksRef.current) layer.addTo(map);
      })
      .catch(() => undefined);

    // 2. Provincias de Áncash (20)
    fetchGeobotProvinces()
      .then((geo) => {
        if (cancelled || mapRef.current !== map) return;
        if (provincesLayerRef.current) map.removeLayer(provincesLayerRef.current);
        const layer = L.geoJSON(geo, {
          style: {
            color: "#FFFF00",
            weight: 1.5,
            fillColor: "#FFFF00",
            fillOpacity: 0.02,
          },
          onEachFeature: (feat, lyr) => {
            const name = String(feat.properties?.PROVINCIA || "");
            if (name && "getBounds" in lyr && typeof lyr.getBounds === "function") {
              provinceBoundsRef.current[name] = lyr.getBounds();
            }
            lyr.bindTooltip(name, { sticky: true, direction: "center" });
          },
        });
        provincesLayerRef.current = layer;
        if (showProvincesRef.current) layer.addTo(map);
      })
      .catch(() => undefined);

    // 3. Muestras diferenciadas: Botadero OEFA (Clase 1) vs No-Botadero (Clase 0) × Train vs Test
    fetchGeobotSamples()
      .then((geo) => {
        if (cancelled || mapRef.current !== map) return;
        if (samplesLayerRef.current) map.removeLayer(samplesLayerRef.current);
        const group = L.layerGroup();
        for (const feat of geo.features) {
          if (feat.geometry.type !== "Point") continue;
          const [lon, lat] = feat.geometry.coordinates;
          const p = (feat.properties || {}) as Record<string, unknown>;
          const isBotadero = Number(p.clase) === 1;
          const isTest = p.particion === "test";

          const fillColor = isBotadero
            ? isTest
              ? "#ff1e56"
              : "#ff00cc"
            : isTest
              ? "#a855f7"
              : "#00b4d8";
          const strokeColor = isTest ? "#ffb224" : "#39e08a";

          const marker = L.circleMarker([lat, lon], {
            radius: isBotadero ? (isTest ? 6.2 : 5.0) : isTest ? 5.2 : 4.2,
            color: strokeColor,
            weight: isTest ? 2.4 : 1.6,
            fillColor,
            fillOpacity: 0.92,
          });
          marker.bindPopup(
            `<div style="font-family:monospace;font-size:11px;color:#111">` +
              `<strong>${p.nombre || (isBotadero ? "Botadero OEFA" : "Pseudoausencia (No-Botadero)")}</strong><br/>` +
              `Clase: <b>${isBotadero ? "1 — Botadero OEFA" : "0 — No Botadero (Aleatorio)"}</b><br/>` +
              `Partición: <b>${isTest ? "TEST (Matriz de confusión)" : "TRAIN (Entrenamiento RF)"}</b><br/>` +
              `Bloque 25 km: ${p.bloque_id || "-"}` +
              (p.provincia ? `<br/>Prov/Dist: ${p.provincia} / ${p.distrito || "-"}` : "") +
              (p.anio ? ` · Año: ${p.anio}` : "") +
              `</div>`
          );
          marker.addTo(group);
        }
        samplesLayerRef.current = group;
        if (showSamplesRef.current) group.addTo(map);
      })
      .catch(() => undefined);

    // 4. Capa completa de 170 botaderos OEFA (opcional si se quiere ver sin pseudoausencias)
    fetchGeobotBotaderos()
      .then((geo) => {
        if (cancelled || mapRef.current !== map) return;
        if (oefaLayerRef.current) map.removeLayer(oefaLayerRef.current);
        const group = L.layerGroup();
        for (const feat of geo.features) {
          const p = (feat.properties || {}) as Record<string, unknown>;
          let lat: number | null = typeof p.LAT === "number" ? p.LAT : null;
          let lon: number | null = typeof p.LON === "number" ? p.LON : null;
          if (lat === null || lon === null) {
            if (feat.geometry.type === "Point") {
              [lon, lat] = feat.geometry.coordinates;
            } else {
              const center = L.geoJSON(feat).getBounds().getCenter();
              lat = center.lat;
              lon = center.lng;
            }
          }
          const marker = L.circleMarker([lat, lon], {
            radius: 4.8,
            color: "#000000",
            weight: 1.5,
            fillColor: "#ff00cc",
            fillOpacity: 0.92,
          });
          marker.bindPopup(
            `<div style="font-family:monospace;font-size:11px;color:#111">` +
              `<strong>${p.NOMBRE || "Botadero OEFA"}</strong><br/>` +
              `Prov/Dist: ${p.PROVINCIA || "-"} / ${p.DISTRITO || "-"}<br/>` +
              `COD_UF: ${p.COD_UF || "-"} · Año: ${p.ANIO || "-"}<br/>` +
              `Categoría: ${p.CATEGORIA || "-"} · Quema: <b>${p.QUEMA || "-"}</b><br/>` +
              `Área: ${p.AREA_HA || "-"} ha · ${p.TON_DIA || "-"} t/día` +
              `</div>`
          );
          marker.addTo(group);
        }
        oefaLayerRef.current = group;
        if (showOefaAllRef.current) group.addTo(map);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      blocksLayerRef.current = null;
      provincesLayerRef.current = null;
      samplesLayerRef.current = null;
      oefaLayerRef.current = null;
      clickMarkerRef.current = null;
      geeTileRef.current = null;
      baseLayerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [handleEvaluatePoint]);

  // Actualizar mapa base (QGIS-style high zoom)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (baseLayerRef.current) map.removeLayer(baseLayerRef.current);
    const cfg = BASEMAPS[basemap];
    baseLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxNativeZoom: cfg.maxNativeZoom,
      maxZoom: 22,
    }).addTo(map);
    baseLayerRef.current.bringToBack();
  }, [basemap]);

  // Actualizar capa de mosaicos XYZ de GEE (con maxNativeZoom: 16, maxZoom: 22 para que nunca desaparezca al hacer zoom)
  const activeTileLayer = layerTiles[geeLayer];

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (geeTileRef.current) {
      map.removeLayer(geeTileRef.current);
      geeTileRef.current = null;
    }
    if (!activeTileLayer?.url) return;
    geeTileRef.current = L.tileLayer(activeTileLayer.url, {
      opacity,
      maxNativeZoom: 16,
      maxZoom: 22,
      attribution: "Google Earth Engine · GeoBot Áncash",
    }).addTo(map);
    if (blocksLayerRef.current && map.hasLayer(blocksLayerRef.current)) blocksLayerRef.current.bringToFront();
    if (provincesLayerRef.current && map.hasLayer(provincesLayerRef.current)) provincesLayerRef.current.bringToFront();
  }, [activeTileLayer, opacity]);

  // Toggles de capas vectoriales
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !blocksLayerRef.current) return;
    if (showBlocks) blocksLayerRef.current.addTo(map);
    else map.removeLayer(blocksLayerRef.current);
  }, [showBlocks]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !provincesLayerRef.current) return;
    if (showProvinces) provincesLayerRef.current.addTo(map);
    else map.removeLayer(provincesLayerRef.current);
  }, [showProvinces]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !samplesLayerRef.current) return;
    if (showSamples) samplesLayerRef.current.addTo(map);
    else map.removeLayer(samplesLayerRef.current);
  }, [showSamples]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !oefaLayerRef.current) return;
    if (showOefaAll) oefaLayerRef.current.addTo(map);
    else map.removeLayer(oefaLayerRef.current);
  }, [showOefaAll]);

  const handleSyncCache = async () => {
    setPendingQuotaAction(null);
    setActionBusy("sync");
    setActionMessage("Entrenando RF (100 árboles · 170 OEFA) una sola vez en GEE para actualizar caché y muestras...");
    try {
      const res = await syncGeobotCache();
      setActionMessage(`Caché actualizado: ${res.trees_available} árboles (ROC-AUC = ${res.roc_auc}). Recargando...`);
      const [st, mt] = await Promise.all([fetchGeobotStatus(), fetchGeobotMetrics()]);
      setStatus(st);
      setMetrics(mt);
    } catch (err) {
      setActionMessage(`Error al sincronizar: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setActionBusy(null);
    }
  };

  const handleExportAsset = async () => {
    setPendingQuotaAction(null);
    setActionBusy("export");
    setActionMessage("Lanzando tarea Export.image.toAsset (170 OEFA) en GEE...");
    try {
      const res = await triggerGeobotExport();
      setActionMessage(`Tarea lanzada (${res.task_id}) → ${res.asset_id}. ${res.message}`);
    } catch (err) {
      setActionMessage(`Error al exportar Asset: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setActionBusy(null);
    }
  };

  const toneSuffix = useMemo(() => {
    const s = evalResult?.susceptibility ?? 0;
    if (s >= 0.6) return "high";
    if (s >= 0.4) return "mid";
    return "low";
  }, [evalResult]);

  return (
    <main className="geobot">
      {/* Barra superior de estado GEE */}
      <section className="geobot__topbar">
        <div className="geobot__title-block">
          <h1 className="geobot__title">Modelo Predictivo · 170 Botaderos OEFA (Balanceo 1:1)</h1>
          <span className="geobot__subtitle">
            Proyecto Cloud: <strong>{status?.project_id || "geobot-ancash-2026"}</strong>
          </span>
        </div>

        <span
          className={`geobot__pill ${
            status?.precomputed_asset_ready
              ? "geobot__pill--ok"
              : status?.ee_initialized
                ? "geobot__pill--warn"
                : "geobot__pill--err"
          }`}
          title={status?.active_stack_asset || status?.ee_error || ""}
        >
          {status?.precomputed_asset_ready
            ? "● GEE Asset 30 m activo (~95% menos EECU)"
            : status?.ee_initialized
              ? "● GEE en vivo (Asset exportándose)"
              : "● Solo caché local (autenticar GEE)"}
        </span>

        <button
          type="button"
          className="geobot__btn geobot__btn--accent"
          onClick={() => loadLayerTiles(geeLayer, true)}
          disabled={tilesLoading || !status?.ee_initialized}
        >
          {tilesLoading ? "Cargando capa..." : "Refrescar mapa GEE"}
        </button>

        <button
          type="button"
          className="geobot__btn geobot__btn--warn"
          onClick={() => setPendingQuotaAction("sync")}
          disabled={actionBusy !== null || !status?.ee_initialized}
          title="⚠ Atención: re-entrena el Random Forest en Google Earth Engine y consume cuota EECU del grupo"
        >
          {actionBusy === "sync" ? "Sincronizando..." : "⚠ Re-sincronizar caché (GEE)"}
        </button>

        <button
          type="button"
          className="geobot__btn geobot__btn--warn"
          onClick={() => setPendingQuotaAction("export")}
          disabled={actionBusy !== null || !status?.ee_initialized}
          title="⚠ Atención: exporta el mapa completo de 30 m en Google Earth Engine y consume cuota EECU del grupo"
        >
          {actionBusy === "export" ? "Exportando..." : "⚠ Exportar Asset 30 m (GEE)"}
        </button>
      </section>

      {pendingQuotaAction && (
        <div className="geobot__modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="quota-warn-title">
          <div className="geobot__modal">
            <h2 id="quota-warn-title" className="geobot__modal-title">
              ⚠ Aviso: esta acción consumirá cuota EECU del grupo
            </h2>
            <p className="geobot__modal-text">
              {pendingQuotaAction === "sync"
                ? "Vas a ejecutar «Re-sincronizar caché» directamente en Google Earth Engine (proyecto geobot-ancash-2026), lo cual re-entrena los 100 árboles del Random Forest y consume cuota EECU de la cuenta compartida del grupo."
                : "Vas a ejecutar «Exportar Asset 30 m» directamente en Google Earth Engine (proyecto geobot-ancash-2026), lo cual recalcula el mapa de 17 variables de todo Áncash y consume cuota EECU de la cuenta compartida del grupo."}
            </p>
            <p className="geobot__modal-note">
              Para explorar el mapa, cambiar provincias, evaluar puntos o ver métricas/árboles{" "}
              <strong>NO necesitas ejecutar esto</strong> (la web ya usa el caché local y el Asset de 30 m).
            </p>
            <div className="geobot__modal-actions">
              <button
                type="button"
                className="geobot__btn"
                onClick={() => setPendingQuotaAction(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="geobot__btn geobot__btn--danger"
                onClick={pendingQuotaAction === "sync" ? handleSyncCache : handleExportAsset}
              >
                Sí, continuar y consumir cuota del grupo
              </button>
            </div>
          </div>
        </div>
      )}

      <section className="geobot__workspace">
        {/* Panel izquierdo: Mapa interactivo Leaflet (Zoom hasta 22 estilo QGIS) */}
        <div className="geobot__map-wrap">
          <div ref={mapDivRef} className="geobot__map" />

          <div className="geobot__map-controls">
            <div className="geobot__control-box">
              <label htmlFor="gb-prov">Provincia:</label>
              <select
                id="gb-prov"
                className="geobot__select"
                value={selectedProvince}
                onChange={(e) => handleEvaluateProvince(e.target.value)}
              >
                <option value="Todo Áncash">Todo Áncash (20 prov.)</option>
                {(status?.provinces || []).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="geobot__control-box">
              <label htmlFor="gb-layer">Capa GEE (18):</label>
              <select
                id="gb-layer"
                className="geobot__select"
                value={geeLayer}
                onChange={(e) => setGeeLayer(e.target.value as GeeLayerKey)}
              >
                {GEE_LAYER_GROUPS.map((grp) => (
                  <optgroup key={grp.label} label={grp.label}>
                    {grp.items.map((it) => (
                      <option key={it.key} value={it.key}>
                        {it.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                title={`Opacidad: ${Math.round(opacity * 100)}%`}
                style={{ width: 58 }}
              />
            </div>

            <div className="geobot__control-box">
              <select
                className="geobot__select"
                value={basemap}
                onChange={(e) => setBasemap(e.target.value as BasemapId)}
                aria-label="Mapa base estilo QGIS"
              >
                {Object.entries(BASEMAPS).map(([id, b]) => (
                  <option key={id} value={id}>
                    {b.label}
                  </option>
                ))}
              </select>
              <label style={{ display: "inline-flex", gap: 4, alignItems: "center", cursor: "pointer" }}>
                <input type="checkbox" checked={showBlocks} onChange={(e) => setShowBlocks(e.target.checked)} />
                Malla 25 km
              </label>
              <label style={{ display: "inline-flex", gap: 4, alignItems: "center", cursor: "pointer" }}>
                <input type="checkbox" checked={showSamples} onChange={(e) => setShowSamples(e.target.checked)} />
                Train / Test
              </label>
              <label style={{ display: "inline-flex", gap: 4, alignItems: "center", cursor: "pointer" }}>
                <input type="checkbox" checked={showOefaAll} onChange={(e) => setShowOefaAll(e.target.checked)} />
                Solo OEFA (170)
              </label>
              <label style={{ display: "inline-flex", gap: 4, alignItems: "center", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={showProvinces}
                  onChange={(e) => setShowProvinces(e.target.checked)}
                />
                Provincias
              </label>
            </div>
          </div>

          <div className="geobot__legend">
            {geeLayer === "uso_suelo" ? (
              <>
                <strong>13 · Uso de suelo (Dynamic World 2025)</strong>
                <div className="geobot__legend-grid" style={{ marginTop: 5, paddingTop: 4, borderTop: "none" }}>
                  {[
                    ["#419bdf", "0 Agua"],
                    ["#397d49", "1 Árboles"],
                    ["#88b053", "2 Pasto"],
                    ["#7a87c6", "3 Veg. inund."],
                    ["#e49635", "4 Cultivos"],
                    ["#dfc35a", "5 Matorral"],
                    ["#c4281b", "6 Urbano"],
                    ["#a59b8f", "7 Suelo desn."],
                    ["#b39fe1", "8 Nieve/Hielo"],
                  ].map(([col, lbl]) => (
                    <span key={lbl} className="geobot__legend-item">
                      <i className="geobot__swatch" style={{ background: col }} />
                      {lbl}
                    </span>
                  ))}
                </div>
              </>
            ) : activeTileLayer ? (
              <>
                <strong>{activeTileLayer.name}</strong>
                <div
                  className="geobot__legend-bar"
                  style={{ background: `linear-gradient(90deg, ${activeTileLayer.palette.join(", ")})` }}
                />
                <div className="geobot__legend-labels">
                  <span>{activeTileLayer.min_label}</span>
                  <span>{activeTileLayer.mid_label}</span>
                  <span>{activeTileLayer.max_label}</span>
                </div>
              </>
            ) : (
              <>
                <strong>Susceptibilidad a botaderos (RF 100 árboles)</strong>
                <div className="geobot__legend-bar" />
                <div className="geobot__legend-labels">
                  <span>0% Muy baja</span>
                  <span>50% Umbral</span>
                  <span>100% Muy alta</span>
                </div>
              </>
            )}

            <div className="geobot__legend-grid">
              <span className="geobot__legend-item">
                <i className="geobot__dot" style={{ background: "#ff00cc", border: "2px solid #39e08a" }} />
                OEFA · Train (C1)
              </span>
              <span className="geobot__legend-item">
                <i className="geobot__dot" style={{ background: "#ff1e56", border: "2px solid #ffb224" }} />
                OEFA · Test (C1)
              </span>
              <span className="geobot__legend-item">
                <i className="geobot__dot" style={{ background: "#00b4d8", border: "2px solid #39e08a" }} />
                No-Botadero · Train (C0)
              </span>
              <span className="geobot__legend-item">
                <i className="geobot__dot" style={{ background: "#a855f7", border: "2px solid #ffb224" }} />
                No-Botadero · Test (C0)
              </span>
              <span className="geobot__legend-item">
                <i className="geobot__swatch" style={{ border: "1.5px dashed #39e08a", background: "rgba(57,224,138,0.12)" }} />
                Bloque 25 km Train
              </span>
              <span className="geobot__legend-item">
                <i className="geobot__swatch" style={{ border: "1.5px dashed #ff9f1c", background: "rgba(255,159,28,0.22)" }} />
                Bloque 25 km Test
              </span>
            </div>
          </div>
        </div>

        {/* Panel derecho: 4 pestañas */}
        <aside className="geobot__panel">
          <div className="geobot__tabs" role="tablist">
            <button
              type="button"
              role="tab"
              className={`geobot__tab ${activeTab === "evaluacion" ? "geobot__tab--active" : ""}`}
              onClick={() => setActiveTab("evaluacion")}
            >
              Evaluación
            </button>
            <button
              type="button"
              role="tab"
              className={`geobot__tab ${activeTab === "metricas" ? "geobot__tab--active" : ""}`}
              onClick={() => setActiveTab("metricas")}
            >
              Métricas/ROC
            </button>
            <button
              type="button"
              role="tab"
              className={`geobot__tab ${activeTab === "arboles" ? "geobot__tab--active" : ""}`}
              onClick={() => setActiveTab("arboles")}
            >
              Árboles ({status?.trees_available || 0})
            </button>
            <button
              type="button"
              role="tab"
              className={`geobot__tab ${activeTab === "fuentes" ? "geobot__tab--active" : ""}`}
              onClick={() => setActiveTab("fuentes")}
            >
              Fechas/Deltas
            </button>
          </div>

          <div className="geobot__panel-body">
            {actionMessage && <div className="geobot__banner">{actionMessage}</div>}
            {tilesError && <div className="geobot__banner geobot__banner--err">{tilesError}</div>}

            {/* TAB 1: EVALUACIÓN ESPACIAL */}
            {activeTab === "evaluacion" && (
              <>
                <div className="geobot__card">
                  <h3>Consulta interactiva (clic en mapa o provincia)</h3>
                  {evalLoading && <p style={{ color: "var(--acid)", margin: 0 }}>Consultando en Google Earth Engine…</p>}
                  {evalError && <div className="geobot__banner geobot__banner--err">{evalError}</div>}

                  {!evalLoading && !evalResult && !evalError && (
                    <p style={{ color: "var(--fg-dim)", margin: 0 }}>
                      Haz clic en cualquier punto de Áncash (puedes acercar hasta zoom 22 con Google Satellite) o elige
                      una de las 20 provincias para ver el porcentaje, la categoría asignada y las 17 variables.
                    </p>
                  )}

                  {!evalLoading && evalResult && (
                    <>
                      {evalResult.has_data ? (
                        <>
                          <div className="geobot__score-hero">
                            <div>
                              <div style={{ fontSize: 11, color: "var(--fg-dim)" }}>
                                {evalResult.query_type === "province" ? "PROVINCIA EVALUADA" : "PUNTO EVALUADO"} ·{" "}
                                <strong style={{ color: "var(--fg)" }}>{evalResult.province}</strong>
                              </div>
                              <div style={{ fontSize: 12, marginTop: 4, fontWeight: 700 }}>
                                {evalResult.prediction_label || `Categoría media: ${evalResult.risk_level}`}
                              </div>
                              <div>
                                <span className={`geobot__cat-badge geobot__cat-badge--${toneSuffix}`}>
                                  Categoría: {evalResult.risk_level} ({evalResult.category_code || "RF"}{" "}
                                  {evalResult.category_range ? `· ${evalResult.category_range}` : ""})
                                </span>
                              </div>
                              {evalResult.query_type === "point" && evalResult.utm_18s && (
                                <div style={{ fontSize: 10, color: "var(--fg-dim)", marginTop: 6 }}>
                                  WGS84: {evalResult.lat}, {evalResult.lon} · UTM 18S: E {evalResult.utm_18s.east_m} m,
                                  N {evalResult.utm_18s.north_m} m
                                </div>
                              )}
                              {evalResult.query_type === "province" && (
                                <div style={{ fontSize: 10, color: "var(--fg-dim)", marginTop: 6 }}>
                                  Máx. provincial: {evalResult.susceptibility_max_pct}% · Área riesgo alto (&ge;60%):{" "}
                                  {evalResult.high_risk_area_pct}% · Botaderos OEFA: {evalResult.oefa_botaderos_count}
                                </div>
                              )}
                            </div>
                            <div style={{ textAlign: "right" }}>
                              <div className={`geobot__score-pct geobot__score-pct--${toneSuffix}`}>
                                {evalResult.susceptibility_pct}%
                              </div>
                              <div style={{ fontSize: 10, color: "var(--fg-dim)", marginTop: 2 }}>Susceptibilidad</div>
                            </div>
                          </div>

                          {evalResult.query_type === "point" && (
                            <div style={{ fontSize: 11, color: "var(--fg-dim)", marginBottom: 10 }}>
                              <strong>OEFA:</strong> {evalResult.oefa_status} · <strong>Uso suelo 2025:</strong>{" "}
                              {evalResult.uso_suelo_label} ({evalResult.uso_suelo_code})
                            </div>
                          )}

                          {evalResult.variables && (
                            <div className="geobot__vars-grid">
                              {Object.entries(evalResult.variables).map(([k, v]) => (
                                <div key={k} className="geobot__var-item">
                                  <span className="geobot__var-name">{k}</span>
                                  <span className="geobot__var-val">{v === null ? "—" : v}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      ) : (
                        <p style={{ color: "var(--warn)", margin: 0 }}>{evalResult.message}</p>
                      )}
                    </>
                  )}
                </div>

                <div className="geobot__card">
                  <h3>Casos de contraste en Áncash (evaluación en vivo GEE)</h3>
                  <div className="geobot__case-list">
                    {contrastCases.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        className="geobot__case-btn"
                        onClick={() => {
                          mapRef.current?.setView([c.lat, c.lon], 15);
                          handleEvaluatePoint(c.lat, c.lon);
                        }}
                      >
                        <span>{c.name}</span>
                        <strong style={{ color: "var(--acid)" }}>
                          {c.susceptibility_pct !== undefined
                            ? `${c.susceptibility_pct}% · ${c.level}`
                            : "Evaluar en vivo →"}
                        </strong>
                      </button>
                    ))}
                  </div>
                </div>

                {metrics?.oefa_audit_note && (
                  <div className="geobot__banner geobot__banner--info">
                    <strong>Auditoría de botaderos OEFA ({metrics.dataset.oefa_botaderos}):</strong>{" "}
                    {metrics.oefa_audit_note}
                  </div>
                )}
              </>
            )}

            {/* TAB 2: MÉTRICAS, CURVA ROC E IMPORTANCIA */}
            {activeTab === "metricas" && metrics && (
              <>
                <div className="geobot__card">
                  <h3>
                    Validación espacial (bloques 25×25 km · Test n = {metrics.dataset.test_samples} de{" "}
                    {metrics.dataset.train_samples + metrics.dataset.test_samples})
                  </h3>
                  <div style={{ fontSize: 10.5, color: "var(--fg-dim)", marginBottom: 8 }}>
                    Entrenamiento: <strong>{metrics.dataset.train_samples}</strong> ({metrics.dataset.train_class_1}{" "}
                    OEFA + {metrics.dataset.train_class_0} No-Botadero) · Validación (Matriz):{" "}
                    <strong>{metrics.dataset.test_samples}</strong> ({metrics.dataset.test_class_1} OEFA +{" "}
                    {metrics.dataset.test_class_0} No-Botadero).
                  </div>
                  <div className="geobot__kpi-grid">
                    <div className="geobot__kpi">
                      <span className="geobot__kpi-label">ROC-AUC</span>
                      <span className="geobot__kpi-val">{metrics.metrics.roc_auc.toFixed(4)}</span>
                    </div>
                    <div className="geobot__kpi">
                      <span className="geobot__kpi-label">Accuracy</span>
                      <span className="geobot__kpi-val">{metrics.metrics.accuracy_pct}%</span>
                    </div>
                    <div className="geobot__kpi">
                      <span className="geobot__kpi-label">Kappa</span>
                      <span className="geobot__kpi-val">{metrics.metrics.kappa.toFixed(4)}</span>
                    </div>
                    <div className="geobot__kpi">
                      <span className="geobot__kpi-label">Recall</span>
                      <span className="geobot__kpi-val">{metrics.metrics.recall_pct}%</span>
                    </div>
                    <div className="geobot__kpi">
                      <span className="geobot__kpi-label">Precision</span>
                      <span className="geobot__kpi-val">{metrics.metrics.precision_pct}%</span>
                    </div>
                    <div className="geobot__kpi">
                      <span className="geobot__kpi-label">F1-Score</span>
                      <span className="geobot__kpi-val">{metrics.metrics.f1_pct}%</span>
                    </div>
                  </div>

                  <table className="geobot__cm-table">
                    <thead>
                      <tr>
                        <th>Real \ Predicho (Test)</th>
                        <th>No Botadero (0)</th>
                        <th>Botadero (1)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th>No Botadero (0)</th>
                        <td className="geobot__cm-diag">{metrics.metrics.confusion_matrix.tn} (TN)</td>
                        <td className="geobot__cm-off">{metrics.metrics.confusion_matrix.fp} (FP)</td>
                      </tr>
                      <tr>
                        <th>Botadero (1)</th>
                        <td className="geobot__cm-off">{metrics.metrics.confusion_matrix.fn} (FN)</td>
                        <td className="geobot__cm-diag">{metrics.metrics.confusion_matrix.tp} (TP)</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="geobot__card">
                  <h3>Curva ROC (AUC = {metrics.metrics.roc_auc.toFixed(4)})</h3>
                  <div style={{ width: "100%", height: 200 }}>
                    <ResponsiveContainer>
                      <LineChart data={metrics.roc_curve} margin={{ top: 8, right: 16, left: -12, bottom: 8 }}>
                        <CartesianGrid stroke="#27402e" strokeDasharray="3 3" />
                        <XAxis dataKey="fpr" type="number" domain={[0, 1]} stroke="#a2b3a6" fontSize={10} />
                        <YAxis dataKey="tpr" type="number" domain={[0, 1]} stroke="#a2b3a6" fontSize={10} />
                        <Tooltip contentStyle={{ background: "#07100b", border: "1px solid #3e6249", fontSize: 11 }} />
                        <ReferenceLine
                          segment={[
                            { x: 0, y: 0 },
                            { x: 1, y: 1 },
                          ]}
                          stroke="#6c7d71"
                          strokeDasharray="4 4"
                        />
                        <Line type="monotone" dataKey="tpr" stroke="#d8ff33" strokeWidth={2.2} dot={false} name="TPR" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="geobot__card">
                  <h3>Importancia relativa (%) de las 17 variables (RF)</h3>
                  <div style={{ width: "100%", height: 390 }}>
                    <ResponsiveContainer>
                      <BarChart
                        data={metrics.feature_importance}
                        layout="vertical"
                        margin={{ top: 4, right: 18, left: 26, bottom: 4 }}
                      >
                        <CartesianGrid stroke="#27402e" strokeDasharray="3 3" />
                        <XAxis type="number" stroke="#a2b3a6" fontSize={10} unit="%" />
                        <YAxis dataKey="variable" type="category" stroke="#eef3ec" fontSize={10} width={115} />
                        <Tooltip
                          contentStyle={{ background: "#07100b", border: "1px solid #3e6249", fontSize: 11 }}
                          formatter={(val: number) => [`${val}%`, "Peso RF"]}
                        />
                        <Bar dataKey="weight_pct" fill="#39e08a" radius={[0, 2, 2, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="geobot__card">
                  <h3>Resumen térmico e hídrico ({metrics.dataset.oefa_botaderos} botaderos OEFA)</h3>
                  <div className="geobot__vars-grid">
                    <div className="geobot__var-item">
                      <span className="geobot__var-name">Mediana LST Áncash</span>
                      <span className="geobot__var-val">{metrics.environmental_summary.lst_median_ancash_c} °C</span>
                    </div>
                    <div className="geobot__var-item">
                      <span className="geobot__var-name">LST media OEFA</span>
                      <span className="geobot__var-val">
                        {metrics.environmental_summary.lst_oefa_mean_c ?? "—"} °C (+
                        {metrics.environmental_summary.lst_oefa_anomaly_c ?? "—"} °C)
                      </span>
                    </div>
                    <div className="geobot__var-item">
                      <span className="geobot__var-name">Botaderos &lt; 500 m agua</span>
                      <span className="geobot__var-val">
                        {metrics.environmental_summary.oefa_lt_500m_water} (
                        {metrics.environmental_summary.oefa_lt_500m_water_pct}%)
                      </span>
                    </div>
                    <div className="geobot__var-item">
                      <span className="geobot__var-name">Red vial OSM 2026</span>
                      <span className="geobot__var-val">
                        {metrics.dataset.osm_road_segments.toLocaleString("es-PE")} tramos
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* TAB 3: INSPECCIÓN DE ÁRBOLES RF (1..100) */}
            {activeTab === "arboles" && (
              <div className="geobot__card">
                <h3>Inspección de árboles internos (Random Forest · 100 árboles)</h3>
                <div className="geobot__tree-controls">
                  {[1, 10, 50, 100].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`geobot__btn ${treeNum === n ? "geobot__btn--active" : ""}`}
                      onClick={() => setTreeNum(n)}
                    >
                      Árbol #{n}
                    </button>
                  ))}
                  <label style={{ fontSize: 11, color: "var(--fg-dim)", marginLeft: "auto" }}>
                    N.º (1–100):{" "}
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={treeNum}
                      onChange={(e) => setTreeNum(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                      className="geobot__select"
                      style={{ width: 64 }}
                    />
                  </label>
                </div>

                {treeLoading && <p style={{ color: "var(--acid)" }}>Cargando árbol #{treeNum}…</p>}

                {!treeLoading && treeData && treeData.trees_synced && (
                  <>
                    <div className="geobot__kpi-grid" style={{ marginBottom: 10 }}>
                      <div className="geobot__kpi">
                        <span className="geobot__kpi-label">Nodos totales</span>
                        <span className="geobot__kpi-val">{treeData.total_nodes ?? 0}</span>
                      </div>
                      <div className="geobot__kpi">
                        <span className="geobot__kpi-label">Hojas finales</span>
                        <span className="geobot__kpi-val">{treeData.leaf_nodes ?? 0}</span>
                      </div>
                      <div className="geobot__kpi">
                        <span className="geobot__kpi-label">Profundidad máx.</span>
                        <span className="geobot__kpi-val">{treeData.max_depth ?? 0}</span>
                      </div>
                    </div>

                    {treeData.top_split_features && treeData.top_split_features.length > 0 && (
                      <div style={{ fontSize: 11, color: "var(--fg-dim)", marginBottom: 8 }}>
                        <strong>Variables más usadas en este árbol:</strong>{" "}
                        {treeData.top_split_features.map((f) => `${f.feature} (${f.splits})`).join(" · ")}
                      </div>
                    )}

                    <div style={{ marginBottom: 8 }}>
                      <button type="button" className="geobot__btn" onClick={() => setShowRawTree((s) => !s)}>
                        {showRawTree ? "Ver nodos estructurados" : "Ver texto crudo de GEE (explain())"}
                      </button>
                    </div>

                    {showRawTree || treeData.nodes.length === 0 ? (
                      <pre className="geobot__raw-pre">{treeData.raw_text}</pre>
                    ) : (
                      <div className="geobot__tree-nodes">
                        {treeData.nodes.map((nd) => (
                          <div
                            key={nd.node_id}
                            className={`geobot__tree-node ${nd.is_leaf ? "geobot__tree-node--leaf" : ""}`}
                            style={{ paddingLeft: 8 + nd.depth * 14 }}
                          >
                            <span>
                              <strong style={{ color: "var(--fg-dim)" }}>{nd.node_id})</strong> {nd.rule}
                            </span>
                            <span style={{ color: nd.is_leaf ? "var(--acid)" : "var(--fg-dim)", whiteSpace: "nowrap" }}>
                              {nd.is_leaf
                                ? `Hoja → Clase ${nd.predicted_class ?? "?"}`
                                : nd.samples != null
                                  ? `n=${nd.samples}`
                                  : ""}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {treeData?.limitations_note && (
                  <p style={{ fontSize: 10, color: "var(--fg-dim)", marginTop: 10, lineHeight: 1.5 }}>
                    <strong>Nota metodológica:</strong> {treeData.limitations_note}
                  </p>
                )}
              </div>
            )}

            {/* TAB 4: FECHAS EXACTAS, FUENTES Y CÁLCULO DE DELTAS (2020 -> 2025) */}
            {activeTab === "fuentes" && metrics && (
              <>
                <div className="geobot__card">
                  <h3>Ventanas satelitales y cómo se calculan los Deltas (2020 → 2025)</h3>
                  <div className="geobot__kpi-grid" style={{ marginBottom: 10 }}>
                    <div className="geobot__kpi">
                      <span className="geobot__kpi-label">Sentinel-2 (2025)</span>
                      <span className="geobot__kpi-val">{metrics.dataset.s2_2025_scenes}</span>
                    </div>
                    <div className="geobot__kpi">
                      <span className="geobot__kpi-label">Sentinel-2 (2020)</span>
                      <span className="geobot__kpi-val">{metrics.dataset.s2_2020_scenes ?? "—"}</span>
                    </div>
                    <div className="geobot__kpi">
                      <span className="geobot__kpi-label">Landsat 8/9 (2025)</span>
                      <span className="geobot__kpi-val">{metrics.dataset.landsat_2025_scenes}</span>
                    </div>
                  </div>
                  <p style={{ fontSize: 11, color: "var(--fg-dim)", margin: 0, lineHeight: 1.5 }}>
                    Todos los <strong>Deltas</strong> miden el cambio entre el año base{" "}
                    <strong>2020 (01-ene-2020 a 31-dic-2020)</strong> y el año objetivo{" "}
                    <strong>2025 (01-ene-2025 a 31-dic-2025)</strong> restando directamente{" "}
                    <code>Valor(2025) − Valor(2020)</code> píxel a píxel en <code>EPSG:32718</code>.
                  </p>
                </div>

                <div className="geobot__card">
                  <h3>Trazabilidad de las 17 variables predictoras</h3>
                  <table className="geobot__prov-table">
                    <thead>
                      <tr>
                        <th>Variable</th>
                        <th>Periodo / Fechas</th>
                        <th>Fuente y Fórmula / Delta</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(metrics.variables_provenance || []).map((v) => (
                        <tr key={v.variable}>
                          <td>
                            <strong style={{ color: "var(--acid)" }}>{v.variable}</strong>
                            <div style={{ fontSize: 9.5, color: "var(--fg-dim)" }}>{v.grupo}</div>
                          </td>
                          <td>
                            {v.periodo}
                            <div style={{ fontSize: 9.5, color: "var(--fg-dim)" }}>Res: {v.resolucion}</div>
                          </td>
                          <td>
                            <div>{v.fuente}</div>
                            <div style={{ color: "var(--term)", marginTop: 2 }}>{v.formula_o_delta}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </aside>
      </section>
    </main>
  );
}
