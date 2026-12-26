import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Logo } from "../components/Logo";
import { GeoBotChat } from "../components/GeoBotChat";
import {
  evaluateGeobot,
  fetchGeobotAlgorithms,
  fetchGeobotBlocks,
  fetchGeobotBotaderos,
  fetchGeobotCollinearity,
  fetchGeobotContrastCases,
  fetchGeobotExperimentsSummary,
  fetchGeobotMetrics,
  fetchGeobotMetricsProtocols,
  fetchGeobotModelRegistry,
  fetchGeobotProvinces,
  fetchGeobotSamples,
  fetchGeobotStatus,
  fetchGeobotTiles,
  fetchGeobotTree,
  fetchGeobotTreeOrder,
  fetchGeobotVariableCatalog,
  fetchGeobotVariability,
  getVectorDownloadUrl,
  requestRasterDownload,
  syncGeobotCache,
  triggerGeobotExport,
  type AlgorithmComparisonResponse,
  type CollinearityResponse,
  type ExperimentsSummaryResponse,
  type GeobotEvalResult,
  type GeobotMetrics,
  type GeobotStatus,
  type GeobotTileLayer,
  type GeobotTreeResponse,
  type ModelMetricsProtocolsResponse,
  type ModelRegistryResponse,
  type TreeOrderResponse,
  type VariableCatalogResponse,
  type VariabilityResponse,
} from "../api/geobot";
import "../styles/geobot.css";

type NavSection = "exploracion" | "validacion" | "modelo" | "metodologia" | "experimentos";
type AccordionKey = "coordenadas" | "provincias" | "capas" | "basemap" | "malla" | "filtros";
type SelectionMode = "point" | "radius" | "polygon";
type CoordInputCrs = "wgs84" | "utm18s";
type BasemapId = "google_sat" | "google_hyb" | "osm" | "opentopo" | "esri_sat";
type VectorLayerKey = "botaderos_oefa_170" | "provincias_ancash" | "bloques_25km" | "muestras_train_test";
type GeeLayerKey =
  | "susceptibilidad"
  | "ndvi"
  | "bsi"
  | "lst_c"
  | "pendiente"
  | "elevacion"
  | "dist_vias"
  | "dist_ccpp"
  | "dist_hidrica"
  | "densidad_pob"
  | "pob_influencia_1km"
  | "uso_suelo"
  | "cob_disp_adec"
  | "delta_ndvi"
  | "delta_bsi"
  | "delta_lst"
  | "delta_pob"
  | "ndbi"
  | "anom_termica";

const INFORMATIVE_ONLY_VARS = new Set(["NDBI", "Anom_Termica"]);

const OPT16_PERMUTATION_DEV_CV5: { variable: string; perm_imp: number }[] = [
  { variable: "Dist_Vias", perm_imp: 0.19417 },
  { variable: "Pob_Influencia_1km", perm_imp: 0.01589 },
  { variable: "Elevacion", perm_imp: 0.01416 },
  { variable: "Pendiente", perm_imp: 0.00765 },
  { variable: "NDVI", perm_imp: 0.00735 },
  { variable: "Cob_Disp_Adec", perm_imp: 0.00643 },
  { variable: "Dist_CCPP", perm_imp: 0.00606 },
  { variable: "Dist_Hidrica", perm_imp: 0.00407 },
  { variable: "BSI", perm_imp: 0.00122 },
  { variable: "Uso_Suelo", perm_imp: 0.00091 },
  { variable: "Delta_LST", perm_imp: 0.00087 },
  { variable: "Delta_Pob", perm_imp: 0.00077 },
  { variable: "Delta_NDVI", perm_imp: 0.0007 },
  { variable: "Densidad_Pob", perm_imp: 0.00066 },
  { variable: "Delta_BSI", perm_imp: -0.00055 },
  { variable: "LST_C", perm_imp: -0.00077 },
];

const SUSCEPTIBILITY_CATEGORIES = [
  { code: "CAT-1", level: "Muy baja", range: "0 – 19,9%", color: "#1a9850" },
  { code: "CAT-2", level: "Baja", range: "20 – 39,9%", color: "#91cf60" },
  { code: "CAT-3", level: "Media", range: "40 – 59,9%", color: "#d9ef8b" },
  { code: "CAT-4", level: "Alta", range: "60 – 79,9%", color: "#fc8d59" },
  { code: "CAT-5", level: "Muy alta", range: "80 – 100%", color: "#d73027" },
];

const VECTOR_DOWNLOAD_OPTIONS: { key: VectorLayerKey; label: string; desc: string }[] = [
  {
    key: "botaderos_oefa_170",
    label: "Botaderos OEFA Áncash (170 puntos)",
    desc: "Inventario oficial auditado (167 + 3 registros 2026) con atributos OEFA.",
  },
  {
    key: "provincias_ancash",
    label: "Provincias de Áncash (20 polígonos INEI)",
    desc: "Límites provinciales oficiales INEI 2023 en UTM Zona 18S.",
  },
  {
    key: "bloques_25km",
    label: "Malla de validación espacial (98 bloques 25×25 km)",
    desc: "Partición espacial Train (~80%) y Test (~20%) para evitar autocorrelación.",
  },
  {
    key: "muestras_train_test",
    label: "Muestras balanceadas Train / Test (340 puntos)",
    desc: "170 botaderos OEFA (Clase 1) + 170 pseudoausencias (Clase 0).",
  },
];

const GEE_LAYER_GROUPS: { label: string; items: { key: GeeLayerKey; label: string }[] }[] = [
  {
    label: "Resultado del modelo activo",
    items: [{ key: "susceptibilidad", label: "Susceptibilidad RF OPT16 (16 vars)" }],
  },
  {
    label: "Espectrales activas en RF (Sentinel-2 2025)",
    items: [
      { key: "ndvi", label: "01 · NDVI (Vegetación)" },
      { key: "bsi", label: "02 · BSI (Suelo desnudo)" },
    ],
  },
  {
    label: "Térmicas activas en RF (Landsat 8/9 2025)",
    items: [{ key: "lst_c", label: "03 · LST_C (Temp. superficial °C)" }],
  },
  {
    label: "Topografía activa en RF (SRTM 30 m)",
    items: [
      { key: "pendiente", label: "04 · Pendiente (°)" },
      { key: "elevacion", label: "05 · Elevación (m s. n. m.)" },
    ],
  },
  {
    label: "Proximidad espacial activa en RF (m)",
    items: [
      { key: "dist_vias", label: "06 · Distancia a vías OSM (m)" },
      { key: "dist_ccpp", label: "07 · Distancia a CCPP INEI (m)" },
      { key: "dist_hidrica", label: "08 · Proximidad hídrica (m)" },
    ],
  },
  {
    label: "Demografía activa en RF (GHSL 2025)",
    items: [
      { key: "densidad_pob", label: "09 · Densidad poblacional" },
      { key: "pob_influencia_1km", label: "10 · Influencia poblacional 1 km" },
    ],
  },
  {
    label: "Cobertura y gestión activa en RF",
    items: [
      { key: "uso_suelo", label: "11 · Uso de suelo (Dynamic World)" },
      { key: "cob_disp_adec", label: "12 · Cob_Disp_Adec (% disp. adecuada)" },
    ],
  },
  {
    label: "Cambio multitemporal activo en RF (2020→2025)",
    items: [
      { key: "delta_ndvi", label: "13 · Delta NDVI" },
      { key: "delta_bsi", label: "14 · Delta BSI" },
      { key: "delta_lst", label: "15 · Delta LST (°C)" },
      { key: "delta_pob", label: "16 · Delta población" },
    ],
  },
  {
    label: "Informativa (fuera del RF por colinealidad)",
    items: [
      { key: "ndbi", label: "Informativa · NDBI (fuera del RF por colinealidad)" },
      { key: "anom_termica", label: "Informativa · Anom_Termica (fuera del RF por colinealidad)" },
    ],
  },
];

const BASEMAPS: Record<
  BasemapId,
  { label: string; url: string; attribution: string; maxNativeZoom: number }
> = {
  google_sat: {
    label: "Google Satellite (Zoom 22)",
    url: "https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}",
    attribution: "Google Satellite",
    maxNativeZoom: 20,
  },
  google_hyb: {
    label: "Google Hybrid (Satélite + Calles)",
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

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(4, Math.min(100, Math.round(value)));
}

function SusceptibilityGauge({
  pct,
  level,
  loading,
}: {
  pct: number | null;
  level: string;
  loading: boolean;
}) {
  const safePct = pct === null ? 0 : Math.max(0, Math.min(100, pct));
  // Arco semicircular: radio 84, longitud PI * 84 ≈ 263.89
  const arcLen = Math.PI * 84;
  const dashOffset = arcLen * (1 - safePct / 100);

  const strokeColor =
    pct === null
      ? "#3e6249"
      : safePct >= 80
        ? "#ff4a24"
        : safePct >= 60
          ? "#f59e0b"
          : safePct >= 40
            ? "#d8ff33"
            : "#39e08a";

  return (
    <div className="gb-gauge-wrap">
      <svg viewBox="0 0 220 126" className="gb-gauge-svg" role="img" aria-label="Indicador de susceptibilidad">
        {/* Pista de fondo */}
        <path
          d="M 26 106 A 84 84 0 0 1 194 106"
          fill="none"
          stroke="#1a2c20"
          strokeWidth="15"
          strokeLinecap="round"
        />
        {/* Arco activo */}
        <path
          d="M 26 106 A 84 84 0 0 1 194 106"
          fill="none"
          stroke={strokeColor}
          strokeWidth="15"
          strokeLinecap="round"
          strokeDasharray={arcLen}
          strokeDashoffset={loading ? arcLen * 0.5 : dashOffset}
          style={{ transition: "stroke-dashoffset 0.55s ease, stroke 0.3s ease" }}
        />
        <text x="110" y="84" textAnchor="middle" className="gb-gauge-pct">
          {loading ? "..." : pct !== null ? `${pct.toFixed(1)}%` : "—"}
        </text>
        <text x="110" y="106" textAnchor="middle" className="gb-gauge-level" fill={strokeColor}>
          {loading ? "CONSULTANDO GEE" : (level || "SELECCIONA UN PUNTO").toUpperCase()}
        </text>
      </svg>
    </div>
  );
}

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

  const [activeNav, setActiveNav] = useState<NavSection>("exploracion");
  const [openAcc, setOpenAcc] = useState<AccordionKey | null>("coordenadas");

  const [basemap, setBasemap] = useState<BasemapId>("google_sat");
  const [geeLayer, setGeeLayer] = useState<GeeLayerKey>("susceptibilidad");
  const [opacity, setOpacity] = useState(0.72);
  const [showProvinces, setShowProvinces] = useState(true);
  const [showBlocks, setShowBlocks] = useState(true);
  const [showSamples, setShowSamples] = useState(true);
  const [showOefaAll, setShowOefaAll] = useState(false);
  const [showDistances, setShowDistances] = useState(true);

  const [selectionMode, setSelectionMode] = useState<SelectionMode>("point");
  const [coordCrs, setCoordCrs] = useState<CoordInputCrs>("wgs84");
  const [radiusM, setRadiusM] = useState<number>(500);
  const [polygonPts, setPolygonPts] = useState<[number, number][]>([]);

  const [selectedProvince, setSelectedProvince] = useState<string>("Todo Áncash");
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [manualLat, setManualLat] = useState<string>("-9.13");
  const [manualLon, setManualLon] = useState<string>("-78.49");
  const [manualUtmE, setManualUtmE] = useState<string>("116311");
  const [manualUtmN, setManualUtmN] = useState<string>("8988919");

  const [evalResult, setEvalResult] = useState<GeobotEvalResult | null>(null);
  const [evalLoading, setEvalLoading] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [showVarsModal, setShowVarsModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);

  // Menús de cabecera (Descargas SIG y Ajustes GEE)
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [gearMenuOpen, setGearMenuOpen] = useState(false);
  const [downloadTab, setDownloadTab] = useState<"vector" | "raster">("vector");
  const [dlVectorLayer, setDlVectorLayer] = useState<VectorLayerKey>("botaderos_oefa_170");
  const [dlRasterLayer, setDlRasterLayer] = useState<GeeLayerKey>("susceptibilidad");
  const [dlRasterScale, setDlRasterScale] = useState<number>(100);
  const [dlRasterBusy, setDlRasterBusy] = useState(false);
  const [dlRasterResult, setDlRasterResult] = useState<{ url: string; filename: string; scale_m: number } | null>(null);
  const [dlRasterError, setDlRasterError] = useState<string | null>(null);

  const [treeNum, setTreeNum] = useState<number>(1);
  const [treeData, setTreeData] = useState<GeobotTreeResponse | null>(null);
  const [treeLoading, setTreeLoading] = useState(false);
  const [showRawTree, setShowRawTree] = useState(false);
  const [treeOrder, setTreeOrder] = useState<TreeOrderResponse | null>(null);
  const [variabilitySplit, setVariabilitySplit] = useState<"all" | "test" | "train">("all");
  const [variability, setVariability] = useState<VariabilityResponse | null>(null);

  // Nuevos estados OPT16 / Protocolos / Colinealidad / Catálogo / Experimentos
  const [modelRegistry, setModelRegistry] = useState<ModelRegistryResponse | null>(null);
  const [metricsProtocols, setMetricsProtocols] = useState<ModelMetricsProtocolsResponse | null>(null);
  const [collinearityData, setCollinearityData] = useState<CollinearityResponse | null>(null);
  const [variableCatalog, setVariableCatalog] = useState<VariableCatalogResponse | null>(null);
  const [experimentsSummary, setExperimentsSummary] = useState<ExperimentsSummaryResponse | null>(null);
  const [algorithmsData, setAlgorithmsData] = useState<AlgorithmComparisonResponse | null>(null);

  const [selectedProtocol, setSelectedProtocol] = useState<"Hist73" | "DevCV5" | "FullCV5" | "Nested5x4">("Hist73");
  const [importanceTab, setImportanceTab] = useState<"permutacion" | "gini">("permutacion");
  const [catalogFilter, setCatalogFilter] = useState<"all" | "opt16" | "descartadas" | "evaluadas" | "pendientes">("all");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [expSubTab, setExpSubTab] = useState<"resumen" | "ranking" | "algoritmos" | "evolucion">("resumen");
  const [expSearch, setExpSearch] = useState("");
  const [expNVarsFilter, setExpNVarsFilter] = useState<string>("all");
  const [expParetoOnly, setExpParetoOnly] = useState(false);
  const [algoFilter, setAlgoFilter] = useState<string>("all");
  const [finalistFilter, setFinalistFilter] = useState<string>("all");

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [pendingQuotaAction, setPendingQuotaAction] = useState<null | "sync" | "export">(null);

  const headerMenusRef = useRef<HTMLDivElement | null>(null);
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const geeTileRef = useRef<L.Layer | null>(null);
  const provincesLayerRef = useRef<L.GeoJSON | null>(null);
  const blocksLayerRef = useRef<L.GeoJSON | null>(null);
  const samplesLayerRef = useRef<L.LayerGroup | null>(null);
  const oefaLayerRef = useRef<L.LayerGroup | null>(null);
  const distanceLayerRef = useRef<L.LayerGroup | null>(null);
  const areaLayerRef = useRef<L.LayerGroup | null>(null);
  const clickMarkerRef = useRef<L.CircleMarker | null>(null);
  const provinceBoundsRef = useRef<Record<string, L.LatLngBounds>>({});
  const initialEvalDoneRef = useRef(false);

  const showBlocksRef = useRef(showBlocks);
  const showProvincesRef = useRef(showProvinces);
  const showSamplesRef = useRef(showSamples);
  const showOefaAllRef = useRef(showOefaAll);
  const selectionModeRef = useRef(selectionMode);
  const radiusMRef = useRef(radiusM);
  showBlocksRef.current = showBlocks;
  showProvincesRef.current = showProvinces;
  showSamplesRef.current = showSamples;
  showOefaAllRef.current = showOefaAll;
  selectionModeRef.current = selectionMode;
  radiusMRef.current = radiusM;

  // Cerrar menús desplegables de cabecera al hacer clic fuera
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (headerMenusRef.current && !headerMenusRef.current.contains(e.target as Node)) {
        setDownloadMenuOpen(false);
        setGearMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  // Reajustar tamaño del mapa Leaflet al volver a Exploración
  useEffect(() => {
    if (activeNav === "exploracion" && mapRef.current) {
      const id = window.setTimeout(() => {
        mapRef.current?.invalidateSize();
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [activeNav]);

  const clearAreaOverlay = useCallback(() => {
    if (areaLayerRef.current && mapRef.current) {
      mapRef.current.removeLayer(areaLayerRef.current);
      areaLayerRef.current = null;
    }
  }, []);

  const placeCenterMarker = useCallback((lat: number, lon: number) => {
    if (!mapRef.current) return;
    if (clickMarkerRef.current) {
      clickMarkerRef.current.setLatLng([lat, lon]);
    } else {
      clickMarkerRef.current = L.circleMarker([lat, lon], {
        radius: 7,
        color: "#040806",
        weight: 2.5,
        fillColor: "#d8ff33",
        fillOpacity: 0.96,
      }).addTo(mapRef.current);
    }
    clickMarkerRef.current.bringToFront();
  }, []);

  const handleEvaluatePoint = useCallback(
    async (lat: number, lon: number, customLabel?: string) => {
      setActiveNav("exploracion");
      setEvalLoading(true);
      setEvalError(null);
      setSelectedLabel(customLabel || null);
      setManualLat(lat.toFixed(4));
      setManualLon(lon.toFixed(4));
      clearAreaOverlay();
      placeCenterMarker(lat, lon);

      try {
        const res = await evaluateGeobot({ lat, lon });
        setEvalResult(res);
        if (res.utm_18s) {
          setManualUtmE(String(res.utm_18s.east_m));
          setManualUtmN(String(res.utm_18s.north_m));
        }
      } catch (err) {
        setEvalError(err instanceof Error ? err.message : String(err));
      } finally {
        setEvalLoading(false);
      }
    },
    [clearAreaOverlay, placeCenterMarker]
  );

  const handleEvaluateRadius = useCallback(
    async (lat: number, lon: number, radius: number, customLabel?: string) => {
      setActiveNav("exploracion");
      setEvalLoading(true);
      setEvalError(null);
      setSelectedLabel(customLabel || `Área circular (r = ${radius} m)`);
      setManualLat(lat.toFixed(4));
      setManualLon(lon.toFixed(4));
      clearAreaOverlay();
      placeCenterMarker(lat, lon);

      if (mapRef.current) {
        const grp = L.layerGroup();
        L.circle([lat, lon], {
          radius,
          color: "#d8ff33",
          weight: 2.2,
          dashArray: "6 4",
          fillColor: "#d8ff33",
          fillOpacity: 0.14,
        }).addTo(grp);
        grp.addTo(mapRef.current);
        areaLayerRef.current = grp;
      }

      try {
        const res = await evaluateGeobot({ lat, lon, radius_m: radius });
        setEvalResult(res);
        if (res.utm_18s) {
          setManualUtmE(String(res.utm_18s.east_m));
          setManualUtmN(String(res.utm_18s.north_m));
        }
      } catch (err) {
        setEvalError(err instanceof Error ? err.message : String(err));
      } finally {
        setEvalLoading(false);
      }
    },
    [clearAreaOverlay, placeCenterMarker]
  );

  const handleEvaluatePolygon = useCallback(
    async (pts: [number, number][]) => {
      if (pts.length < 3) return;
      setActiveNav("exploracion");
      setEvalLoading(true);
      setEvalError(null);
      setSelectedLabel(`Polígono seleccionado (${pts.length} vértices)`);

      try {
        const geoPoly: [number, number][] = pts.map(([la, lo]) => [lo, la]);
        const res = await evaluateGeobot({ polygon: geoPoly });
        setEvalResult(res);
        if (res.lat !== undefined && res.lon !== undefined) {
          placeCenterMarker(res.lat, res.lon);
          setManualLat(res.lat.toFixed(4));
          setManualLon(res.lon.toFixed(4));
        }
        if (res.utm_18s) {
          setManualUtmE(String(res.utm_18s.east_m));
          setManualUtmN(String(res.utm_18s.north_m));
        }
      } catch (err) {
        setEvalError(err instanceof Error ? err.message : String(err));
      } finally {
        setEvalLoading(false);
      }
    },
    [placeCenterMarker]
  );

  const handleEvaluateByCoordForm = useCallback(async () => {
    if (coordCrs === "wgs84") {
      const la = Number(manualLat);
      const lo = Number(manualLon);
      if (!Number.isFinite(la) || !Number.isFinite(lo)) return;
      mapRef.current?.setView([la, lo], 14);
      if (selectionMode === "radius") {
        await handleEvaluateRadius(la, lo, radiusM);
      } else {
        await handleEvaluatePoint(la, lo);
      }
      return;
    }

    const east = Number(manualUtmE);
    const north = Number(manualUtmN);
    if (!Number.isFinite(east) || !Number.isFinite(north)) return;
    setActiveNav("exploracion");
    setEvalLoading(true);
    setEvalError(null);
    setSelectedLabel(
      selectionMode === "radius"
        ? `Área UTM 18S (r = ${radiusM} m)`
        : `Punto UTM 18S (E ${Math.round(east)}, N ${Math.round(north)})`
    );
    clearAreaOverlay();
    try {
      const res = await evaluateGeobot({
        utm_east: east,
        utm_north: north,
        ...(selectionMode === "radius" ? { radius_m: radiusM } : {}),
      });
      setEvalResult(res);
      if (res.lat !== undefined && res.lon !== undefined) {
        setManualLat(res.lat.toFixed(4));
        setManualLon(res.lon.toFixed(4));
        mapRef.current?.setView([res.lat, res.lon], 14);
        placeCenterMarker(res.lat, res.lon);
        if (selectionMode === "radius" && mapRef.current) {
          const grp = L.layerGroup();
          L.circle([res.lat, res.lon], {
            radius: radiusM,
            color: "#d8ff33",
            weight: 2.2,
            dashArray: "6 4",
            fillColor: "#d8ff33",
            fillOpacity: 0.14,
          }).addTo(grp);
          grp.addTo(mapRef.current);
          areaLayerRef.current = grp;
        }
      }
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : String(err));
    } finally {
      setEvalLoading(false);
    }
  }, [
    clearAreaOverlay,
    coordCrs,
    handleEvaluatePoint,
    handleEvaluateRadius,
    manualLat,
    manualLon,
    manualUtmE,
    manualUtmN,
    placeCenterMarker,
    radiusM,
    selectionMode,
  ]);

  const handleEvaluateProvince = useCallback(async (prov: string) => {
    setSelectedProvince(prov);
    setSelectedLabel(null);
    if (prov === "Todo Áncash") {
      mapRef.current?.setView([-9.45, -77.65], 8);
      return;
    }
    const bounds = provinceBoundsRef.current[prov];
    if (bounds && mapRef.current) {
      mapRef.current.fitBounds(bounds, { padding: [24, 24], maxZoom: 12 });
    }
    setActiveNav("exploracion");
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

  // Carga inicial de estado, métricas y casos de contraste en vivo
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [st, mt, to, reg, proto, col, cat, expSum, algos] = await Promise.all([
          fetchGeobotStatus(),
          fetchGeobotMetrics(),
          fetchGeobotTreeOrder().catch(() => null),
          fetchGeobotModelRegistry().catch(() => null),
          fetchGeobotMetricsProtocols().catch(() => null),
          fetchGeobotCollinearity().catch(() => null),
          fetchGeobotVariableCatalog().catch(() => null),
          fetchGeobotExperimentsSummary().catch(() => null),
          fetchGeobotAlgorithms().catch(() => null),
        ]);
        if (!alive) return;
        setStatus(st);
        setMetrics(mt);
        if (to) setTreeOrder(to);
        if (reg) setModelRegistry(reg);
        if (proto) setMetricsProtocols(proto);
        if (col) setCollinearityData(col);
        if (cat) setVariableCatalog(cat);
        if (expSum) setExperimentsSummary(expSum);
        if (algos) setAlgorithmsData(algos);
        if (st.ee_initialized) {
          fetchGeobotContrastCases()
            .then((res) => {
              if (alive && res.cases?.length) setContrastCases(res.cases);
            })
            .catch(() => undefined);
          // Evaluación inicial real en vivo sobre Pampa La Carbonera (sin datos fijos)
          if (!initialEvalDoneRef.current) {
            initialEvalDoneRef.current = true;
            handleEvaluatePoint(-9.13, -78.49, "Pampa La Carbonera (Nuevo Chimbote)");
          }
        }
      } catch (err) {
        if (!alive) return;
        setTilesError(
          `Backend FastAPI no disponible (${err instanceof Error ? err.message : String(err)}).`
        );
      }
    })();
    return () => {
      alive = false;
    };
  }, [handleEvaluatePoint]);

  // Cargar la capa seleccionada (todas las 18 capas tienen overlay local instantáneo sin gastar cuota GEE)
  useEffect(() => {
    loadLayerTiles(geeLayer, false);
  }, [geeLayer, loadLayerTiles]);

  // Cargar campana de variabilidad y dispersión real de muestras (0 EECU)
  useEffect(() => {
    let alive = true;
    fetchGeobotVariability(variabilitySplit)
      .then((res) => {
        if (alive) setVariability(res);
      })
      .catch(() => {
        if (alive) setVariability(null);
      });
    return () => {
      alive = false;
    };
  }, [variabilitySplit]);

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
      const modeNow = selectionModeRef.current;
      if (modeNow === "polygon") {
        setPolygonPts((prev) => [...prev, [e.latlng.lat, e.latlng.lng]]);
      } else if (modeNow === "radius") {
        handleEvaluateRadius(e.latlng.lat, e.latlng.lng, radiusMRef.current);
      } else {
        handleEvaluatePoint(e.latlng.lat, e.latlng.lng);
      }
    });

    // 1. Malla de bloques espaciales 25 km × 25 km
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
            color: "#d8ff33",
            weight: 1.4,
            fillColor: "#d8ff33",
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

    // 3. Muestras Train / Test × C1 / C0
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
            radius: isBotadero ? (isTest ? 6.0 : 4.8) : isTest ? 5.0 : 4.0,
            color: strokeColor,
            weight: isTest ? 2.2 : 1.5,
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

    // 4. Solo botaderos OEFA (170)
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
      distanceLayerRef.current = null;
      areaLayerRef.current = null;
      clickMarkerRef.current = null;
      geeTileRef.current = null;
      baseLayerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [handleEvaluatePoint, handleEvaluateRadius]);

  // Dibujar polígono interactivo cuando el usuario añade vértices en modo Polígono
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (selectionMode !== "polygon") return;
    if (areaLayerRef.current) {
      map.removeLayer(areaLayerRef.current);
      areaLayerRef.current = null;
    }
    if (polygonPts.length === 0) return;
    const grp = L.layerGroup();
    if (polygonPts.length >= 3) {
      L.polygon(polygonPts, {
        color: "#d8ff33",
        weight: 2.2,
        dashArray: "6 4",
        fillColor: "#d8ff33",
        fillOpacity: 0.16,
      }).addTo(grp);
    } else if (polygonPts.length === 2) {
      L.polyline(polygonPts, { color: "#d8ff33", weight: 2, dashArray: "5 4" }).addTo(grp);
    }
    polygonPts.forEach((pt, idx) => {
      L.circleMarker(pt, {
        radius: 5,
        color: "#040806",
        weight: 1.5,
        fillColor: idx === 0 ? "#39e08a" : "#d8ff33",
        fillOpacity: 1,
      }).addTo(grp);
    });
    grp.addTo(map);
    areaLayerRef.current = grp;
  }, [polygonPts, selectionMode]);

  // Dibujar líneas punteadas exactas hacia ruta vial, cuerpo de agua, CCPP y OEFA más cercanos
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (distanceLayerRef.current) {
      map.removeLayer(distanceLayerRef.current);
      distanceLayerRef.current = null;
    }
    const links = evalResult?.nearest_links;
    if (!showDistances || !links || links.length === 0) return;

    const grp = L.layerGroup();
    for (const lk of links) {
      const distText =
        lk.distance_m >= 1000
          ? `${(lk.distance_m / 1000).toFixed(2)} km`
          : `${Math.round(lk.distance_m)} m`;
      const shortPrefix =
        lk.type === "vias"
          ? "Vía"
          : lk.type === "agua"
            ? "Agua"
            : lk.type === "ccpp"
              ? "CCPP"
              : "OEFA";

      const line = L.polyline([lk.from, lk.to], {
        color: lk.color,
        weight: 2.6,
        dashArray: "7 6",
        opacity: 0.95,
      });
      line.bindTooltip(
        `<strong>${shortPrefix}: ${distText}</strong> · ${lk.feature_name}${lk.alert ? ` (${lk.alert})` : ""}`,
        { sticky: true, className: "gb-dist-tooltip" }
      );
      line.addTo(grp);

      const dot = L.circleMarker(lk.to, {
        radius: 5,
        color: "#040806",
        weight: 1.8,
        fillColor: lk.color,
        fillOpacity: 1,
      });
      dot.bindTooltip(`${shortPrefix}: ${distText}`, {
        permanent: false,
        direction: "top",
        className: "gb-dist-tooltip",
      });
      dot.addTo(grp);
    }
    grp.addTo(map);
    distanceLayerRef.current = grp;
    if (clickMarkerRef.current) clickMarkerRef.current.bringToFront();
  }, [evalResult, showDistances]);

  // Actualizar mapa base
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

  // Actualizar capa XYZ de GEE
  const activeTileLayer = layerTiles[geeLayer];

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (geeTileRef.current) {
      map.removeLayer(geeTileRef.current);
      geeTileRef.current = null;
    }
    if (!activeTileLayer?.url && !activeTileLayer?.overlay_url) return;
    if (activeTileLayer.overlay_url && activeTileLayer.overlay_bounds) {
      geeTileRef.current = L.imageOverlay(
        activeTileLayer.overlay_url,
        activeTileLayer.overlay_bounds,
        {
          opacity,
          interactive: false,
          attribution: "Google Earth Engine · GeoBot Áncash",
        }
      ).addTo(map);
    } else {
      geeTileRef.current = L.tileLayer(activeTileLayer.url, {
        opacity,
        maxNativeZoom: 16,
        maxZoom: 22,
        attribution: "Google Earth Engine · GeoBot Áncash",
      }).addTo(map);
    }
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
      setActionMessage(`Caché actualizado: ${res.trees_available} árboles (ROC-AUC = ${res.roc_auc}).`);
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

  const handleRasterDownload = async () => {
    setDlRasterBusy(true);
    setDlRasterError(null);
    setDlRasterResult(null);
    try {
      const res = await requestRasterDownload(dlRasterLayer, dlRasterScale);
      setDlRasterResult({ url: res.url, filename: res.filename, scale_m: res.scale_m });
      // Disparar descarga directa en el navegador desde GEE CDN
      const a = document.createElement("a");
      a.href = res.url;
      a.download = res.filename;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setDlRasterError(err instanceof Error ? err.message : String(err));
    } finally {
      setDlRasterBusy(false);
    }
  };

  // Perfil ambiental (4 barras en vivo derivadas de las variables reales devueltas por GEE)
  const envProfile = useMemo(() => {
    const vars = evalResult?.variables;
    if (!vars) {
      return [
        { name: "Vegetación", pct: 0, detail: "Sin punto", tone: "ok" as const },
        { name: "Topografía", pct: 0, detail: "Sin punto", tone: "ok" as const },
        { name: "Accesibilidad", pct: 0, detail: "Sin punto", tone: "ok" as const },
        { name: "Temperatura", pct: 0, detail: "Sin punto", tone: "ok" as const },
      ];
    }
    const ndvi = vars.NDVI ?? 0;
    const pend = vars.Pendiente ?? 0;
    const elev = vars.Elevacion ?? 0;
    const distVias = vars.Dist_Vias ?? 5000;
    const lst = vars.LST_C ?? 20;

    // 1. Vegetación (NDVI de -0.2 a 0.8)
    const vegPct = clampPct(((ndvi + 0.2) / 1.0) * 100);
    // 2. Topografía (terreno llano = más favorable a vertido; mostramos pendiente normalizada 0..45°)
    const topoPct = clampPct((pend / 45) * 100);
    // 3. Accesibilidad (cerca de vía = alta accesibilidad: 0 m -> 100%, >= 4000 m -> 4%)
    const accPct = clampPct((1 - Math.min(distVias, 4000) / 4000) * 100);
    // 4. Temperatura superficial (LST_C de 0 a 45 °C)
    const tempPct = clampPct((lst / 45) * 100);

    return [
      {
        name: "Vegetación",
        pct: vegPct,
        detail: `NDVI ${ndvi.toFixed(2)}`,
        tone: "ok" as const,
      },
      {
        name: "Topografía",
        pct: topoPct,
        detail: `${pend.toFixed(1)}° · ${Math.round(elev)} m`,
        tone: "ok" as const,
      },
      {
        name: "Accesibilidad",
        pct: accPct,
        detail: `${Math.round(distVias).toLocaleString("es-PE")} m a vía`,
        tone: accPct >= 75 ? ("high" as const) : accPct >= 45 ? ("warn" as const) : ("ok" as const),
      },
      {
        name: "Temperatura",
        pct: tempPct,
        detail: `${lst.toFixed(1)} °C`,
        tone: tempPct >= 72 ? ("high" as const) : tempPct >= 52 ? ("warn" as const) : ("ok" as const),
      },
    ];
  }, [evalResult]);

  // Mapa rápido de peso global (%) por nombre de variable para conectar importancia <-> árboles
  const globalWeightByVar = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of metrics?.feature_importance || []) {
      map[item.variable] = item.weight_pct;
    }
    return map;
  }, [metrics]);

  const top3Vars = useMemo(() => (metrics?.feature_importance || []).slice(0, 3), [metrics]);

  const toggleAccordion = (key: AccordionKey) => {
    setOpenAcc((prev) => (prev === key ? null : key));
  };

  const applyFilterPreset = (preset: "riesgo" | "validacion" | "satelite") => {
    if (preset === "riesgo") {
      setGeeLayer("susceptibilidad");
      setOpacity(0.76);
      setShowBlocks(false);
      setShowSamples(false);
      setShowOefaAll(true);
      setShowProvinces(true);
    } else if (preset === "validacion") {
      setGeeLayer("susceptibilidad");
      setOpacity(0.65);
      setShowBlocks(true);
      setShowSamples(true);
      setShowOefaAll(false);
      setShowProvinces(true);
    } else {
      setOpacity(0.18);
      setShowBlocks(false);
      setShowSamples(false);
      setShowOefaAll(true);
      setShowProvinces(false);
    }
  };

  const selectedVectorMeta = VECTOR_DOWNLOAD_OPTIONS.find((v) => v.key === dlVectorLayer) || VECTOR_DOWNLOAD_OPTIONS[0];

  return (
    <div className="gb-shell">
      {/* ==================== CABECERA ==================== */}
      <header className="gb-header">
        <div className="gb-brand">
          <Logo size={36} tone="light" compact={false} animate />
          <div className="gb-brand__text">
            <span className="gb-brand__title">GeoBot Áncash</span>
            <span className="gb-brand__sub">Inteligencia geoespacial ambiental · EPSG:32718 · FIA-UNI</span>
          </div>
        </div>

        <div className="gb-header__right" ref={headerMenusRef}>
          <span
            className={`gb-status-pill ${
              status?.precomputed_asset_ready
                ? "gb-status-pill--ok"
                : status?.ee_initialized
                  ? "gb-status-pill--warn"
                  : "gb-status-pill--err"
            }`}
            title={status?.active_stack_asset || status?.ee_error || ""}
          >
            {status?.precomputed_asset_ready
              ? "● GEE 30 m activo"
              : status?.ee_initialized
                ? "● GEE en vivo"
                : "● Solo caché local"}
          </span>

          {/* Desplegable de descargas SIG en EPSG:32718 */}
          <div className="gb-dropdown-wrap">
            <button
              type="button"
              className="gb-btn gb-btn--primary"
              onClick={() => {
                setDownloadMenuOpen((o) => !o);
                setGearMenuOpen(false);
              }}
              aria-expanded={downloadMenuOpen}
            >
              <span>⬇ Descargar capas SIG</span>
              <span style={{ fontSize: 10 }}>▾</span>
            </button>

            {downloadMenuOpen && (
              <div className="gb-popover" role="dialog" aria-label="Descargar capas SIG en EPSG:32718">
                <div className="gb-popover__head">
                  <span className="gb-popover__title">Exportación SIG georreferenciada</span>
                  <span className="gb-crs-badge">EPSG:32718</span>
                </div>

                <div className="gb-seg">
                  <button
                    type="button"
                    className={`gb-seg__btn ${downloadTab === "vector" ? "gb-seg__btn--active" : ""}`}
                    onClick={() => setDownloadTab("vector")}
                  >
                    Vectorial (SHP / GPKG)
                  </button>
                  <button
                    type="button"
                    className={`gb-seg__btn ${downloadTab === "raster" ? "gb-seg__btn--active" : ""}`}
                    onClick={() => setDownloadTab("raster")}
                  >
                    Raster GEE (GeoTIFF)
                  </button>
                </div>

                {downloadTab === "vector" ? (
                  <>
                    <div className="gb-dl-field">
                      <label htmlFor="dl-vec-select">Capa vectorial oficial</label>
                      <select
                        id="dl-vec-select"
                        className="gb-select"
                        value={dlVectorLayer}
                        onChange={(e) => setDlVectorLayer(e.target.value as VectorLayerKey)}
                      >
                        {VECTOR_DOWNLOAD_OPTIONS.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="gb-dl-actions">
                      <a
                        className="gb-dl-link"
                        href={getVectorDownloadUrl(dlVectorLayer, "gpkg")}
                        download
                      >
                        GeoPackage (.gpkg)
                      </a>
                      <a
                        className="gb-dl-link"
                        href={getVectorDownloadUrl(dlVectorLayer, "shp")}
                        download
                      >
                        Shapefile (.zip)
                      </a>
                      <a
                        className="gb-dl-link"
                        href={getVectorDownloadUrl(dlVectorLayer, "geojson")}
                        download
                      >
                        GeoJSON
                      </a>
                    </div>

                    <div className="gb-dl-note">
                      <strong>{selectedVectorMeta.label}:</strong> {selectedVectorMeta.desc} Exportada con sistema de
                      coordenadas proyectado <strong>WGS 84 / UTM Zona 18S (EPSG:32718)</strong> lista para QGIS y
                      ArcGIS Pro.
                    </div>
                  </>
                ) : (
                  <>
                    <div className="gb-dl-field">
                      <label htmlFor="dl-ras-select">Capa raster de GEE (19 disponibles)</label>
                      <select
                        id="dl-ras-select"
                        className="gb-select"
                        value={dlRasterLayer}
                        onChange={(e) => {
                          setDlRasterLayer(e.target.value as GeeLayerKey);
                          setDlRasterResult(null);
                          setDlRasterError(null);
                        }}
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
                    </div>

                    <div className="gb-dl-field">
                      <label htmlFor="dl-ras-scale">Resolución de exportación GeoTIFF</label>
                      <select
                        id="dl-ras-scale"
                        className="gb-select"
                        value={dlRasterScale}
                        onChange={(e) => setDlRasterScale(Number(e.target.value))}
                      >
                        <option value={100}>100 m · Departamental Áncash (Recomendado)</option>
                        <option value={150}>150 m · Más ligero (~6 MB)</option>
                        <option value={250}>250 m · Descarga rápida (~2 MB)</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      className="gb-btn gb-btn--solid"
                      onClick={handleRasterDownload}
                      disabled={dlRasterBusy || !status?.ee_initialized}
                    >
                      {dlRasterBusy ? "Generando GeoTIFF en GEE..." : "⬇ Generar y descargar GeoTIFF (.tif)"}
                    </button>

                    {dlRasterError && (
                      <div className="gb-dl-note" style={{ borderColor: "var(--ember)", color: "var(--ember)" }}>
                        {dlRasterError}
                      </div>
                    )}

                    {dlRasterResult && (
                      <div className="gb-dl-note" style={{ borderColor: "var(--term)" }}>
                        Enlace listo ({dlRasterResult.scale_m} m · EPSG:32718):{" "}
                        <a
                          href={dlRasterResult.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: "var(--acid)", fontWeight: 700 }}
                        >
                          Descargar {dlRasterResult.filename}
                        </a>
                      </div>
                    )}

                    <div className="gb-dl-note">
                      Se exporta directamente desde el Asset de Google Earth Engine en{" "}
                      <strong>GeoTIFF (.tif) proyectado a EPSG:32718</strong> (recortado a Áncash).
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Botón de ayuda rápida (?) */}
          <button
            type="button"
            className="gb-btn gb-btn--icon"
            onClick={() => setShowHelpModal(true)}
            title="Guía rápida de uso"
            aria-label="Guía rápida de uso"
          >
            ?
          </button>

          {/* Menú de administración GEE (⚙) */}
          <div className="gb-dropdown-wrap">
            <button
              type="button"
              className="gb-btn gb-btn--icon"
              onClick={() => {
                setGearMenuOpen((o) => !o);
                setDownloadMenuOpen(false);
              }}
              title="Acciones de Google Earth Engine"
              aria-label="Acciones de Google Earth Engine"
              aria-expanded={gearMenuOpen}
            >
              ⚙
            </button>

            {gearMenuOpen && (
              <div className="gb-popover gb-popover--compact" role="menu">
                <div className="gb-popover__head">
                  <span className="gb-popover__title">Control Google Earth Engine</span>
                </div>
                <div className="gb-gear-list">
                  <div style={{ fontSize: 10.5, color: "var(--fg-dim)", marginBottom: 4 }}>
                    Proyecto Cloud: <strong style={{ color: "var(--fg)" }}>{status?.project_id || "geobot-ancash-2026"}</strong>
                  </div>
                  <button
                    type="button"
                    className="gb-btn gb-btn--primary"
                    onClick={() => {
                      setGearMenuOpen(false);
                      loadLayerTiles(geeLayer, true);
                    }}
                    disabled={tilesLoading || !status?.ee_initialized}
                  >
                    {tilesLoading ? "Actualizando capa..." : "↻ Refrescar mapa GEE"}
                  </button>
                  <button
                    type="button"
                    className="gb-btn gb-btn--warn"
                    onClick={() => {
                      setGearMenuOpen(false);
                      setPendingQuotaAction("sync");
                    }}
                    disabled={actionBusy !== null || !status?.ee_initialized}
                  >
                    {actionBusy === "sync" ? "Sincronizando..." : "⚠ Re-sincronizar caché (GEE)"}
                  </button>
                  <button
                    type="button"
                    className="gb-btn gb-btn--warn"
                    onClick={() => {
                      setGearMenuOpen(false);
                      setPendingQuotaAction("export");
                    }}
                    disabled={actionBusy !== null || !status?.ee_initialized}
                  >
                    {actionBusy === "export" ? "Exportando..." : "⚠ Exportar Asset 30 m (GEE)"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ==================== 4 TARJETAS KPI SUPERIORES ==================== */}
      <section className="gb-kpis" aria-label="Resumen del modelo">
        <button
          type="button"
          className="gb-kpi-card gb-kpi-card--clickable"
          onClick={() => setActiveNav("validacion")}
          title="Ver validación, ROC y campana de variabilidad"
        >
          <span className="gb-kpi-card__val">{metrics?.dataset.oefa_botaderos ?? 170}</span>
          <span className="gb-kpi-card__lbl">Botaderos OEFA · Ver validación</span>
        </button>
        <button
          type="button"
          className="gb-kpi-card gb-kpi-card--clickable"
          onClick={() => setActiveNav("metodologia")}
          title="Ver trazabilidad de las 16 variables activas (OPT16)"
        >
          <span className="gb-kpi-card__val">{status?.n_variables ?? metrics?.model_config.n_variables ?? 16}</span>
          <span className="gb-kpi-card__lbl">
            Variables · RF {status?.model_version || "OPT16"}
          </span>
        </button>
        <button
          type="button"
          className="gb-kpi-card gb-kpi-card--clickable"
          onClick={() => setActiveNav("modelo")}
          title="Ver Gini, orden de decisión y los 100 árboles RF"
        >
          <span className="gb-kpi-card__val gb-kpi-card__val--acid">
            {metrics?.model_config.number_of_trees ?? 100}
          </span>
          <span className="gb-kpi-card__lbl">Árboles RF · Ver Gini y orden</span>
        </button>
        <button
          type="button"
          className="gb-kpi-card gb-kpi-card--clickable"
          onClick={() => setActiveNav("exploracion")}
          title="Volver al mapa interactivo de 30 m"
        >
          <span className="gb-kpi-card__val">{metrics?.model_config.scale_m ?? 30} m</span>
          <span className="gb-kpi-card__lbl">Resolución · Explorar mapa</span>
        </button>
      </section>

      {/* ==================== ÁREA PRINCIPAL ==================== */}
      <main className="gb-body">
        {actionMessage && (
          <div className="gb-alert-strip">
            <span>{actionMessage}</span>
            <button type="button" className="gb-btn" onClick={() => setActionMessage(null)}>
              Cerrar
            </button>
          </div>
        )}
        {tilesError && (
          <div className="gb-alert-strip gb-alert-strip--err">
            <span>{tilesError}</span>
            <button type="button" className="gb-btn" onClick={() => setTilesError(null)}>
              Cerrar
            </button>
          </div>
        )}

        {/* ---------- VISTA 1: EXPLORACIÓN (3 COLUMNAS — SIEMPRE MONTADA PARA CONSERVAR EL MAPA) ---------- */}
        <section className={`gb-explore ${activeNav !== "exploracion" ? "gb-explore--hidden" : ""}`}>
          {/* COLUMNA IZQUIERDA: Categorías + Punto/Área + Acordeones + Cartel de aviso */}
          <aside className="gb-rail" aria-label="Controles de exploración">
            <div className="gb-rail__head">Exploración</div>

            {/* Clasificación de susceptibilidad (5 niveles CAT-1..CAT-5) al inicio del panel izquierdo */}
            <div className="gb-cats-card" aria-label="Categorías de susceptibilidad">
              <div className="gb-cats-card__title">
                <span>Categorías de susceptibilidad</span>
                <span style={{ fontSize: 9.5, color: "var(--fg-dim)", fontWeight: 400 }}>5 niveles</span>
              </div>
              <div className="gb-cats-list">
                {SUSCEPTIBILITY_CATEGORIES.map((cat) => {
                  const isActive = evalResult?.has_data && evalResult.category_code === cat.code;
                  return (
                    <div key={cat.code} className={`gb-cat-row ${isActive ? "gb-cat-row--active" : ""}`}>
                      <span className="gb-cat-row__left">
                        <i className="gb-swatch" style={{ background: cat.color }} />
                        <span>
                          <strong>{cat.code}</strong> · {cat.level}
                        </span>
                      </span>
                      <span className="gb-cat-row__range">{cat.range}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 1. Punto / Área y Coordenadas (WGS84 o UTM 18S) */}
            <div className={`gb-acc ${openAcc === "coordenadas" ? "gb-acc--open" : ""}`}>
              <button type="button" className="gb-acc__trigger" onClick={() => toggleAccordion("coordenadas")}>
                <span className="gb-acc__left">
                  <span className="gb-acc__icon">⌖</span>
                  <span>Punto / Área</span>
                </span>
                <span className="gb-acc__chev">▾</span>
              </button>
              {openAcc === "coordenadas" && (
                <div className="gb-acc__body">
                  <div className="gb-seg-3" role="group" aria-label="Modo de selección en el mapa">
                    {(
                      [
                        ["point", "Punto"],
                        ["radius", "Radio"],
                        ["polygon", "Polígono"],
                      ] as [SelectionMode, string][]
                    ).map(([m, lbl]) => (
                      <button
                        key={m}
                        type="button"
                        className={`gb-seg__btn ${selectionMode === m ? "gb-seg__btn--active" : ""}`}
                        onClick={() => {
                          setSelectionMode(m);
                          if (m !== "polygon") setPolygonPts([]);
                          if (m === "point") clearAreaOverlay();
                        }}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  {selectionMode === "polygon" ? (
                    <>
                      <div style={{ fontSize: 10, color: "var(--fg-dim)", lineHeight: 1.45 }}>
                        Haz clic en el mapa para marcar vértices del área (mín. 3). Vértices:{" "}
                        <strong style={{ color: "var(--acid)" }}>{polygonPts.length}</strong>
                      </div>
                      <button
                        type="button"
                        className="gb-btn gb-btn--primary"
                        disabled={polygonPts.length < 3 || evalLoading}
                        onClick={() => handleEvaluatePolygon(polygonPts)}
                      >
                        Evaluar área ({polygonPts.length} vért.)
                      </button>
                      <div className="gb-poly-actions">
                        <button
                          type="button"
                          className="gb-btn"
                          disabled={polygonPts.length === 0}
                          onClick={() => setPolygonPts((p) => p.slice(0, -1))}
                        >
                          Deshacer
                        </button>
                        <button
                          type="button"
                          className="gb-btn"
                          disabled={polygonPts.length === 0}
                          onClick={() => {
                            setPolygonPts([]);
                            clearAreaOverlay();
                          }}
                        >
                          Limpiar
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="gb-seg" style={{ marginBottom: 0 }}>
                        <button
                          type="button"
                          className={`gb-seg__btn ${coordCrs === "wgs84" ? "gb-seg__btn--active" : ""}`}
                          onClick={() => setCoordCrs("wgs84")}
                        >
                          WGS84 (Lat/Lon)
                        </button>
                        <button
                          type="button"
                          className={`gb-seg__btn ${coordCrs === "utm18s" ? "gb-seg__btn--active" : ""}`}
                          onClick={() => setCoordCrs("utm18s")}
                        >
                          UTM 18S (m)
                        </button>
                      </div>

                      {coordCrs === "wgs84" ? (
                        <div className="gb-coord-grid">
                          <input
                            type="number"
                            step="0.0001"
                            className="gb-input"
                            value={manualLat}
                            onChange={(e) => setManualLat(e.target.value)}
                            placeholder="Lat (-9.46)"
                            aria-label="Latitud WGS84"
                          />
                          <input
                            type="number"
                            step="0.0001"
                            className="gb-input"
                            value={manualLon}
                            onChange={(e) => setManualLon(e.target.value)}
                            placeholder="Lon (-77.54)"
                            aria-label="Longitud WGS84"
                          />
                        </div>
                      ) : (
                        <div className="gb-coord-grid">
                          <input
                            type="number"
                            step="1"
                            className="gb-input"
                            value={manualUtmE}
                            onChange={(e) => setManualUtmE(e.target.value)}
                            placeholder="Este (m)"
                            aria-label="Este UTM 18S"
                          />
                          <input
                            type="number"
                            step="1"
                            className="gb-input"
                            value={manualUtmN}
                            onChange={(e) => setManualUtmN(e.target.value)}
                            placeholder="Norte (m)"
                            aria-label="Norte UTM 18S"
                          />
                        </div>
                      )}

                      {selectionMode === "radius" && (
                        <select
                          aria-label="Radio del área a evaluar"
                          className="gb-select"
                          value={radiusM}
                          onChange={(e) => setRadiusM(Number(e.target.value))}
                        >
                          <option value={250}>Radio: 250 m (~19,6 ha)</option>
                          <option value={500}>Radio: 500 m (~78,5 ha)</option>
                          <option value={1000}>Radio: 1 000 m (~314 ha)</option>
                          <option value={2000}>Radio: 2 000 m (~1 257 ha)</option>
                        </select>
                      )}

                      <button
                        type="button"
                        className="gb-btn gb-btn--primary"
                        disabled={evalLoading}
                        onClick={handleEvaluateByCoordForm}
                      >
                        {selectionMode === "radius" ? `Evaluar área (r = ${radiusM} m)` : "Evaluar coordenada"}
                      </button>
                    </>
                  )}

                  <div style={{ fontSize: 10, color: "var(--fg-dim)", marginTop: 2 }}>
                    Casos de contraste en vivo (GEE):
                  </div>
                  <div className="gb-case-mini-list">
                    {contrastCases.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        className="gb-case-mini"
                        onClick={() => {
                          setSelectionMode("point");
                          setPolygonPts([]);
                          mapRef.current?.setView([c.lat, c.lon], 14);
                          handleEvaluatePoint(c.lat, c.lon, c.name);
                        }}
                      >
                        <span>{c.name}</span>
                        <span className="gb-case-mini__meta">
                          {c.susceptibility_pct !== undefined
                            ? `${c.susceptibility_pct}% · ${c.level}`
                            : "Evaluar en vivo →"}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 2. Provincias */}
            <div className={`gb-acc ${openAcc === "provincias" ? "gb-acc--open" : ""}`}>
              <button type="button" className="gb-acc__trigger" onClick={() => toggleAccordion("provincias")}>
                <span className="gb-acc__left">
                  <span className="gb-acc__icon">◎</span>
                  <span>Provincias</span>
                </span>
                <span className="gb-acc__chev">▾</span>
              </button>
              {openAcc === "provincias" && (
                <div className="gb-acc__body">
                  <select
                    aria-label="Seleccionar provincia de Áncash"
                    className="gb-select"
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
                  <div style={{ fontSize: 10, color: "var(--fg-dim)" }}>
                    Al elegir una provincia se ajusta el encuadre y se calcula su perfil promedio en GEE.
                  </div>
                </div>
              )}
            </div>

            {/* 3. Capas temáticas (18 capas GEE) */}
            <div className={`gb-acc ${openAcc === "capas" ? "gb-acc--open" : ""}`}>
              <button type="button" className="gb-acc__trigger" onClick={() => toggleAccordion("capas")}>
                <span className="gb-acc__left">
                  <span className="gb-acc__icon">▤</span>
                  <span>Capas temáticas</span>
                </span>
                <span className="gb-acc__chev">▾</span>
              </button>
              {openAcc === "capas" && (
                <div className="gb-acc__body">
                  <select
                    aria-label="Seleccionar capa temática de GEE"
                    className="gb-select"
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
                  <div className="gb-range-row">
                    <span>Opacidad</span>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={opacity}
                      onChange={(e) => setOpacity(Number(e.target.value))}
                    />
                    <span>{Math.round(opacity * 100)}%</span>
                  </div>
                </div>
              )}
            </div>

            {/* 4. Mapa base */}
            <div className={`gb-acc ${openAcc === "basemap" ? "gb-acc--open" : ""}`}>
              <button type="button" className="gb-acc__trigger" onClick={() => toggleAccordion("basemap")}>
                <span className="gb-acc__left">
                  <span className="gb-acc__icon">◫</span>
                  <span>Mapa base</span>
                </span>
                <span className="gb-acc__chev">▾</span>
              </button>
              {openAcc === "basemap" && (
                <div className="gb-acc__body">
                  <select
                    aria-label="Seleccionar mapa base"
                    className="gb-select"
                    value={basemap}
                    onChange={(e) => setBasemap(e.target.value as BasemapId)}
                  >
                    {Object.entries(BASEMAPS).map(([id, b]) => (
                      <option key={id} value={id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* 5. Malla espacial y líneas punteadas */}
            <div className={`gb-acc ${openAcc === "malla" ? "gb-acc--open" : ""}`}>
              <button type="button" className="gb-acc__trigger" onClick={() => toggleAccordion("malla")}>
                <span className="gb-acc__left">
                  <span className="gb-acc__icon">▦</span>
                  <span>Malla espacial</span>
                </span>
                <span className="gb-acc__chev">▾</span>
              </button>
              {openAcc === "malla" && (
                <div className="gb-acc__body">
                  <label className="gb-check">
                    <input
                      type="checkbox"
                      checked={showDistances}
                      onChange={(e) => setShowDistances(e.target.checked)}
                    />
                    <span>Líneas punteadas (vía/agua/CCPP)</span>
                  </label>
                  <label className="gb-check">
                    <input type="checkbox" checked={showBlocks} onChange={(e) => setShowBlocks(e.target.checked)} />
                    <span>Malla 25 km (98 bloques)</span>
                  </label>
                  <label className="gb-check">
                    <input type="checkbox" checked={showSamples} onChange={(e) => setShowSamples(e.target.checked)} />
                    <span>Muestras Train / Test (340)</span>
                  </label>
                  <label className="gb-check">
                    <input type="checkbox" checked={showOefaAll} onChange={(e) => setShowOefaAll(e.target.checked)} />
                    <span>Solo OEFA (170)</span>
                  </label>
                  <label className="gb-check">
                    <input
                      type="checkbox"
                      checked={showProvinces}
                      onChange={(e) => setShowProvinces(e.target.checked)}
                    />
                    <span>Límites provinciales (20)</span>
                  </label>
                </div>
              )}
            </div>

            {/* 6. Filtros rápidos de visualización */}
            <div className={`gb-acc ${openAcc === "filtros" ? "gb-acc--open" : ""}`}>
              <button type="button" className="gb-acc__trigger" onClick={() => toggleAccordion("filtros")}>
                <span className="gb-acc__left">
                  <span className="gb-acc__icon">⧩</span>
                  <span>Filtros</span>
                </span>
                <span className="gb-acc__chev">▾</span>
              </button>
              {openAcc === "filtros" && (
                <div className="gb-acc__body">
                  <button type="button" className="gb-btn" onClick={() => applyFilterPreset("riesgo")}>
                    Mapa de riesgo + 170 OEFA
                  </button>
                  <button type="button" className="gb-btn" onClick={() => applyFilterPreset("validacion")}>
                    Validación (Malla 25 km + Train/Test)
                  </button>
                  <button type="button" className="gb-btn" onClick={() => applyFilterPreset("satelite")}>
                    Vista satelital limpia
                  </button>
                </div>
              )}
            </div>

            {/* Cartel de aviso científico abajo a la izquierda */}
            <div className="gb-disclaimer" role="note" aria-label="Aviso de interpretación del modelo">
              <strong>Aviso de interpretación:</strong> Estos valores son{" "}
              <span style={{ color: "var(--fg)" }}>estimaciones de condiciones ambientales</span> para categorizar la
              susceptibilidad a un botadero.{" "}
              <span style={{ color: "var(--fg)" }}>No constituyen una prueba decisiva</span> ni verificación oficial,
              ya que existe un margen de error estadístico (~
              {metrics ? (100 - metrics.metrics.accuracy_pct).toFixed(1) : "4.1"}% en validación espacial; exactitud{" "}
              {metrics ? metrics.metrics.accuracy_pct : 95.89}%) que requiere comprobación en campo.
            </div>
          </aside>

          {/* COLUMNA CENTRAL: Mapa Leaflet limpio */}
          <div className="gb-map-frame">
            <div ref={mapDivRef} className="gb-map" />

            {tilesLoading && <div className="gb-map-badge">Cargando mosaico GEE…</div>}

            <div className="gb-legend">
              {geeLayer === "uso_suelo" ? (
                <>
                  <strong className="gb-legend__title">Uso de suelo (Dynamic World 2025)</strong>
                  <div className="gb-legend__dots" style={{ marginTop: 0, paddingTop: 0, borderTop: "none" }}>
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
                      <span key={lbl} className="gb-legend__item">
                        <i className="gb-swatch" style={{ background: col }} />
                        {lbl}
                      </span>
                    ))}
                  </div>
                </>
              ) : activeTileLayer ? (
                <>
                  <strong className="gb-legend__title">{activeTileLayer.name}</strong>
                  <div
                    className="gb-legend__bar"
                    style={{ background: `linear-gradient(90deg, ${activeTileLayer.palette.join(", ")})` }}
                  />
                  <div className="gb-legend__labels">
                    <span>{activeTileLayer.min_label}</span>
                    <span>{activeTileLayer.mid_label}</span>
                    <span>{activeTileLayer.max_label}</span>
                  </div>
                  {geeLayer === "susceptibilidad" && (
                    <div className="gb-legend__cats">
                      {SUSCEPTIBILITY_CATEGORIES.map((cat) => (
                        <span key={cat.code} className="gb-legend__item">
                          <i className="gb-swatch" style={{ background: cat.color }} />
                          {cat.level} ({cat.range})
                        </span>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <strong className="gb-legend__title">Susceptibilidad</strong>
                  <div
                    className="gb-legend__bar"
                    style={{
                      background: "linear-gradient(90deg, #1a9850, #91cf60, #d9ef8b, #fee08b, #fc8d59, #d73027)",
                    }}
                  />
                  <div className="gb-legend__labels">
                    <span>Baja</span>
                    <span>Umbral 50%</span>
                    <span>Alta</span>
                  </div>
                </>
              )}

              {(showSamples || showBlocks || showOefaAll) && (
                <div className="gb-legend__dots">
                  {showSamples && (
                    <>
                      <span className="gb-legend__item">
                        <i className="gb-dot" style={{ background: "#ff00cc", border: "1.5px solid #39e08a" }} />
                        OEFA Train
                      </span>
                      <span className="gb-legend__item">
                        <i className="gb-dot" style={{ background: "#ff1e56", border: "1.5px solid #ffb224" }} />
                        OEFA Test
                      </span>
                    </>
                  )}
                  {showOefaAll && !showSamples && (
                    <span className="gb-legend__item">
                      <i className="gb-dot" style={{ background: "#ff00cc", border: "1.5px solid #000" }} />
                      Botaderos OEFA (170)
                    </span>
                  )}
                  {showBlocks && (
                    <>
                      <span className="gb-legend__item">
                        <i className="gb-swatch" style={{ border: "1px dashed #39e08a", background: "rgba(57,224,138,0.12)" }} />
                        Bloque Train
                      </span>
                      <span className="gb-legend__item">
                        <i className="gb-swatch" style={{ border: "1px dashed #ff9f1c", background: "rgba(255,159,28,0.22)" }} />
                        Bloque Test
                      </span>
                    </>
                  )}
                </div>
              )}

              {showDistances && (
                <div className="gb-legend__dots">
                  <span className="gb-legend__item">
                    <i className="gb-dist-dash" style={{ color: "#ffb224" }} />
                    Dist. ruta vial
                  </span>
                  <span className="gb-legend__item">
                    <i className="gb-dist-dash" style={{ color: "#38bdf8" }} />
                    Dist. agua
                  </span>
                  <span className="gb-legend__item">
                    <i className="gb-dist-dash" style={{ color: "#d8ff33" }} />
                    Dist. CCPP
                  </span>
                  <span className="gb-legend__item">
                    <i className="gb-dist-dash" style={{ color: "#ff4da6" }} />
                    Dist. OEFA
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* COLUMNA DERECHA: RESULTADO (Gauge + Perfil ambiental + Cob_Disp_Adec + Botón 16 variables OPT16) */}
          <aside className="gb-result-col" aria-label="Resultado de evaluación">
            <div className="gb-rail__head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span>Resultado</span>
              <span className="gb-badge gb-badge--opt16">
                {evalResult?.model_version || status?.model_version || "OPT16"} · 16V
              </span>
            </div>

            <div className="gb-card">
              <div className="gb-card__title">
                <span>Susceptibilidad estimada</span>
                {evalResult?.category_code && (
                  <span className="gb-crs-badge">{evalResult.category_code}</span>
                )}
              </div>

              <SusceptibilityGauge
                pct={evalResult?.has_data ? (evalResult.susceptibility_pct ?? null) : null}
                level={evalResult?.has_data ? (evalResult.risk_level ?? "") : evalError ? "Error GEE" : "Sin datos"}
                loading={evalLoading}
              />

              <div className="gb-gauge-meta">
                {evalError ? (
                  <span className="gb-gauge-sub" style={{ color: "var(--ember)" }}>
                    {evalError}
                  </span>
                ) : evalResult?.has_data ? (
                  <>
                    <span className="gb-gauge-loc">
                      {selectedLabel ||
                        (evalResult.query_type === "province"
                          ? `Provincia de ${evalResult.province}`
                          : evalResult.province)}
                    </span>
                    <span className="gb-gauge-sub">
                      {evalResult.query_type === "point"
                        ? `${evalResult.prediction_label} · ${evalResult.oefa_status}`
                        : evalResult.query_type === "area"
                          ? `Área: ${evalResult.area_ha} ha (${evalResult.area_km2} km²) · Rango: ${evalResult.susceptibility_min_pct}%–${evalResult.susceptibility_max_pct}% · Riesgo alto: ${evalResult.high_risk_area_pct}% · OEFA: ${evalResult.oefa_botaderos_count}`
                          : `Máx. provincial: ${evalResult.susceptibility_max_pct}% · Riesgo alto: ${evalResult.high_risk_area_pct}% · OEFA: ${evalResult.oefa_botaderos_count}`}
                    </span>
                    {(evalResult.query_type === "point" || evalResult.query_type === "area") && evalResult.utm_18s && (
                      <span className="gb-gauge-sub">
                        UTM 18S: E {evalResult.utm_18s.east_m} m · N {evalResult.utm_18s.north_m} m
                      </span>
                    )}
                  </>
                ) : (
                  <span className="gb-gauge-sub">
                    {evalResult?.message ||
                      "Haz clic en cualquier punto de Áncash en el mapa para evaluar sus 16 variables (OPT16) en tiempo real."}
                  </span>
                )}
              </div>

              {evalResult?.nearest_links && evalResult.nearest_links.length > 0 && (
                <div className="gb-dist-list" aria-label="Distancias medidas con líneas punteadas">
                  {evalResult.nearest_links.map((lk) => {
                    const distText =
                      lk.distance_m >= 1000
                        ? `${(lk.distance_m / 1000).toFixed(2)} km`
                        : `${Math.round(lk.distance_m)} m`;
                    return (
                      <div key={lk.type} className="gb-dist-row" title={`${lk.label}: ${lk.feature_name}`}>
                        <span className="gb-dist-row__left">
                          <span className="gb-dist-dash" style={{ color: lk.color }} />
                          <span className="gb-dist-row__name">{lk.feature_name}</span>
                        </span>
                        <span className="gb-dist-row__val" style={{ color: lk.color }}>
                          {distText}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="gb-card">
              <div className="gb-card__title">
                <span>Perfil ambiental</span>
                <span style={{ fontSize: 10, color: "var(--fg-dim)", fontWeight: 400 }}>4 ejes clave</span>
              </div>

              <div className="gb-profile-list">
                {envProfile.map((item) => (
                  <div key={item.name} className="gb-profile-row">
                    <div className="gb-profile-row__top">
                      <span className="gb-profile-row__name">{item.name}</span>
                      <span className="gb-profile-row__val">{item.detail}</span>
                    </div>
                    <div className="gb-bar-track">
                      <div
                        className={`gb-bar-fill ${
                          item.tone === "high"
                            ? "gb-bar-fill--high"
                            : item.tone === "warn"
                              ? "gb-bar-fill--warn"
                              : ""
                        }`}
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {evalResult?.has_data && evalResult.variables && (
              <div className="gb-var-item gb-var-item--highlight" style={{ marginBottom: 8 }}>
                <span className="gb-var-item__k">Cob_Disp_Adec (%) · Gestión RRSS</span>
                <span className="gb-var-item__v">
                  {evalResult.variables.Cob_Disp_Adec !== undefined && evalResult.variables.Cob_Disp_Adec !== null
                    ? `${Number(evalResult.variables.Cob_Disp_Adec).toFixed(2)}%`
                    : "—"}
                </span>
              </div>
            )}

            <button
              type="button"
              className="gb-btn gb-btn--solid"
              onClick={() => setShowVarsModal(true)}
              disabled={!evalResult?.has_data || !evalResult.variables}
            >
              Ver las 16 variables (OPT16)
            </button>
          </aside>
        </section>

        {/* ---------- VISTA 2: VALIDACIÓN (Protocolos, Comparador de Modelos, Campana, Matriz, ROC, Auditoría) ---------- */}
        {activeNav === "validacion" && metrics && (
          <section className="gb-page">
            {/* Selector de Protocolos y Comparador entre Modelos (GEE smileRF vs Python local) */}
            {metricsProtocols && (
              <div className="gb-card">
                <div className="gb-split-bar" style={{ marginBottom: 10 }}>
                  <div>
                    <div className="gb-card__kicker" style={{ marginBottom: 2 }}>
                      Protocolos de validación científica y comparador de modelos
                    </div>
                    <div style={{ fontSize: 10.5, color: "var(--fg-dim)" }}>
                      {metricsProtocols.nota_rigor}
                    </div>
                  </div>
                  <div className="gb-seg" style={{ width: "auto" }}>
                    {(
                      [
                        ["Hist73", "Prueba Histórica (n=73)"],
                        ["DevCV5", "Dev CV5 (267)"],
                        ["FullCV5", "Full CV5 (340)"],
                        ["Nested5x4", "Nested Spatial CV 5×4"],
                      ] as const
                    ).map(([id, lbl]) => (
                      <button
                        key={id}
                        type="button"
                        className={`gb-seg__btn ${selectedProtocol === id ? "gb-seg__btn--active" : ""}`}
                        onClick={() => setSelectedProtocol(id)}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="gb-table">
                    <thead>
                      <tr>
                        <th>Modelo</th>
                        <th>Vars</th>
                        <th>Motor</th>
                        <th>ROC-AUC ({selectedProtocol})</th>
                        <th>Exactitud / BalAcc</th>
                        <th>F1 / Kappa</th>
                        <th>VIF máx</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(
                        [
                          { id: "OPT16", label: "OPT16 (Respaldo Definitivo)" },
                          { id: "REF17", label: "REF17 (Base Producción)" },
                          { id: "E04", label: "E04 (18V Precursor)" },
                          { id: "ATL17", label: "ATL17 (Anom. Local Propuesto)" },
                          { id: "E34", label: "E34 (Top 12 Parsimonioso)" },
                        ] as const
                      ).map(({ id, label }) => {
                        const py = metricsProtocols.motores_separados.Python_local_RF_equivalente[id];
                        const gee = metricsProtocols.motores_separados.GEE_smileRandomForest[id];
                        const regEntry = modelRegistry?.modelos.find((m) => m.id === id);
                        const isPendingAtl = id === "ATL17" && (!py || py.Hist73_ROCAUC === null);
                        const rocVal =
                          selectedProtocol === "Hist73"
                            ? py?.Hist73_ROCAUC ?? gee?.roc_auc ?? null
                            : selectedProtocol === "DevCV5"
                              ? py?.DevCV5_ROCAUC ?? null
                              : selectedProtocol === "FullCV5"
                                ? py?.FullCV5_ROCAUC ?? null
                                : py?.Nested5x4_ROCAUC ?? null;
                        const accVal =
                          selectedProtocol === "Hist73"
                            ? py?.Hist73_Acc !== null && py?.Hist73_Acc !== undefined
                              ? `${(py.Hist73_Acc * 100).toFixed(2)}%`
                              : gee
                                ? `${(gee.accuracy * 100).toFixed(2)}%`
                                : null
                            : selectedProtocol === "Nested5x4" && py?.Nested5x4_Error !== null && py?.Nested5x4_Error !== undefined
                              ? `Err ${(py.Nested5x4_Error * 100).toFixed(2)}%`
                              : null;

                        return (
                          <tr key={id}>
                            <td>
                              <strong style={{ color: id === "OPT16" ? "var(--acid)" : "var(--fg)" }}>{label}</strong>
                            </td>
                            <td>{regEntry?.n_vars ?? py?.N_Vars ?? "—"}</td>
                            <td style={{ fontSize: 10.5, color: "var(--fg-dim)" }}>
                              {gee ? "GEE smileRF" : ""}
                              {gee && py ? " + " : ""}
                              {py && py.Hist73_ROCAUC !== null ? "Python RF" : isPendingAtl ? "Pendiente 1 dic" : ""}
                            </td>
                            <td style={{ fontWeight: 700, color: rocVal !== null ? "var(--term)" : "var(--fg-dim)" }}>
                              {isPendingAtl ? "Pendiente de validación (1 dic)" : rocVal !== null ? rocVal.toFixed(4) : "—"}
                            </td>
                            <td>{isPendingAtl ? "—" : accVal ?? "—"}</td>
                            <td>
                              {isPendingAtl || selectedProtocol !== "Hist73"
                                ? "— / —"
                                : py?.Hist73_F1 !== null && py?.Hist73_F1 !== undefined
                                  ? `${py.Hist73_F1.toFixed(4)} / ${py.Hist73_Kappa?.toFixed(4) ?? "—"}`
                                  : gee
                                    ? `${gee.f1.toFixed(4)} / ${gee.kappa.toFixed(4)}`
                                    : "— / —"}
                            </td>
                            <td>
                              {isPendingAtl
                                ? "—"
                                : py?.Max_VIF === null || py?.Max_VIF === undefined
                                  ? id === "REF17" || id === "E04"
                                    ? "∞"
                                    : "—"
                                  : py.Max_VIF}
                            </td>
                            <td>
                              {id === "OPT16" ? (
                                <span className="gb-badge gb-badge--opt16">Activo OPT16</span>
                              ) : isPendingAtl ? (
                                <span className="gb-badge gb-badge--pending">Pendiente 1 dic</span>
                              ) : (
                                <span className="gb-badge">{regEntry?.estado || "Evaluado"}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Campana de variabilidad y dispersión real de las muestras */}
            {variability && (
              <div className="gb-card">
                <div className="gb-split-bar">
                  <div>
                    <div className="gb-card__kicker" style={{ marginBottom: 2 }}>
                      Campana de variabilidad y dispersión del modelo con las muestras reales
                    </div>
                    <div style={{ fontSize: 11, color: "var(--fg-dim)" }}>
                      Distribución de la susceptibilidad predicha (0–100%) para{" "}
                      <strong style={{ color: "#ff6b4a" }}>Botaderos OEFA (Clase 1, n = {variability.counts.class_1})</strong>{" "}
                      vs.{" "}
                      <strong style={{ color: "#39e08a" }}>No-Botadero (Clase 0, n = {variability.counts.class_0})</strong>.
                      Barras = conteo real de muestras · Curvas = campana Gaussiana ajustada (μ, σ).
                    </div>
                  </div>
                  <div className="gb-split-pills" role="group" aria-label="Filtrar partición de muestras">
                    {(
                      [
                        ["all", `Todas (${variability.counts.total_all})`],
                        ["test", `Solo Test (${variability.counts.total_test})`],
                        ["train", `Solo Train (${variability.counts.total_train})`],
                      ] as ["all" | "test" | "train", string][]
                    ).map(([id, lbl]) => (
                      <button
                        key={id}
                        type="button"
                        className={`gb-btn ${variabilitySplit === id ? "gb-btn--active" : ""}`}
                        onClick={() => setVariabilitySplit(id)}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="gb-metric-strip" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">
                      Media ± <span style={{ textTransform: "none" }}>σ</span> · Botaderos (C1)
                    </span>
                    <span className="gb-mini-kpi__val" style={{ color: "#ff6b4a" }}>
                      {variability.class_1.mean}% ± {variability.class_1.std}%
                    </span>
                  </div>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">
                      Media ± <span style={{ textTransform: "none" }}>σ</span> · No-Botadero (C0)
                    </span>
                    <span className="gb-mini-kpi__val" style={{ color: "#39e08a" }}>
                      {variability.class_0.mean}% ± {variability.class_0.std}%
                    </span>
                  </div>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">Separación (d de Cohen)</span>
                    <span className="gb-mini-kpi__val">{variability.separation.cohens_d}</span>
                  </div>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">Solapamiento de campanas</span>
                    <span className="gb-mini-kpi__val">{variability.separation.overlap_pct}%</span>
                  </div>
                </div>

                <div style={{ width: "100%", height: 290 }}>
                  <ResponsiveContainer>
                    <ComposedChart data={variability.bins} margin={{ top: 12, right: 20, left: -10, bottom: 8 }}>
                      <defs>
                        <linearGradient id="bellC0" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#39e08a" stopOpacity={0.34} />
                          <stop offset="95%" stopColor="#39e08a" stopOpacity={0.03} />
                        </linearGradient>
                        <linearGradient id="bellC1" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#ff4a24" stopOpacity={0.36} />
                          <stop offset="95%" stopColor="#ff4a24" stopOpacity={0.03} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="#27402e" strokeDasharray="3 3" />
                      <XAxis
                        dataKey="x"
                        type="number"
                        domain={[0, 100]}
                        tickCount={11}
                        unit="%"
                        stroke="#a2b3a6"
                        fontSize={10}
                      />
                      <YAxis stroke="#a2b3a6" fontSize={10} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{ background: "#07100b", border: "1px solid #3e6249", fontSize: 11 }}
                        labelFormatter={(val) => `Susceptibilidad ~${val}%`}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <ReferenceLine
                        x={50}
                        stroke="#d8ff33"
                        strokeDasharray="4 4"
                        label={{ value: "Umbral 50%", fill: "#d8ff33", fontSize: 10, position: "top" }}
                      />
                      <ReferenceLine
                        x={variability.class_0.mean}
                        stroke="#39e08a"
                        strokeDasharray="2 3"
                        label={{ value: `μ₀=${variability.class_0.mean}%`, fill: "#39e08a", fontSize: 10, position: "insideTopLeft" }}
                      />
                      <ReferenceLine
                        x={variability.class_1.mean}
                        stroke="#ff6b4a"
                        strokeDasharray="2 3"
                        label={{ value: `μ₁=${variability.class_1.mean}%`, fill: "#ff6b4a", fontSize: 10, position: "insideTopRight" }}
                      />
                      <Bar dataKey="c0_count" name="Muestras No-Botadero (C0)" fill="rgba(57, 224, 138, 0.32)" barSize={14} />
                      <Bar dataKey="c1_count" name="Muestras Botadero OEFA (C1)" fill="rgba(255, 74, 36, 0.36)" barSize={14} />
                      <Area
                        type="monotone"
                        dataKey="c0_bell"
                        name="Campana Gaussiana C0"
                        stroke="#39e08a"
                        strokeWidth={2.3}
                        fill="url(#bellC0)"
                        dot={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="c1_bell"
                        name="Campana Gaussiana C1"
                        stroke="#ff4a24"
                        strokeWidth={2.3}
                        fill="url(#bellC1)"
                        dot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>

                <table className="gb-table" style={{ marginTop: 10 }}>
                  <thead>
                    <tr>
                      <th>Grupo de muestras</th>
                      <th>n</th>
                      <th>
                        Media (<span style={{ textTransform: "none" }}>μ</span>)
                      </th>
                      <th>
                        Desv. estándar (<span style={{ textTransform: "none" }}>σ</span>)
                      </th>
                      <th>
                        Varianza (<span style={{ textTransform: "none" }}>σ²</span>)
                      </th>
                      <th>Mediana</th>
                      <th>IQR (Q1–Q3)</th>
                      <th>Mín – Máx</th>
                      <th>Acierto vs 50%</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <strong style={{ color: "#ff6b4a" }}>Botaderos OEFA (Clase 1)</strong>
                      </td>
                      <td>{variability.class_1.n}</td>
                      <td>{variability.class_1.mean}%</td>
                      <td>± {variability.class_1.std}%</td>
                      <td>{variability.class_1.variance}</td>
                      <td>{variability.class_1.median}%</td>
                      <td>
                        {variability.class_1.iqr}% ({variability.class_1.q1}–{variability.class_1.q3}%)
                      </td>
                      <td>
                        {variability.class_1.min}% – {variability.class_1.max}%
                      </td>
                      <td style={{ color: "var(--term)", fontWeight: 700 }}>
                        {variability.class_1.above_50_pct}% (&ge; 50%)
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <strong style={{ color: "#39e08a" }}>No-Botadero (Clase 0)</strong>
                      </td>
                      <td>{variability.class_0.n}</td>
                      <td>{variability.class_0.mean}%</td>
                      <td>± {variability.class_0.std}%</td>
                      <td>{variability.class_0.variance}</td>
                      <td>{variability.class_0.median}%</td>
                      <td>
                        {variability.class_0.iqr}% ({variability.class_0.q1}–{variability.class_0.q3}%)
                      </td>
                      <td>
                        {variability.class_0.min}% – {variability.class_0.max}%
                      </td>
                      <td style={{ color: "var(--term)", fontWeight: 700 }}>
                        {variability.class_0.below_50_pct}% (&lt; 50%)
                      </td>
                    </tr>
                  </tbody>
                </table>

                <p style={{ fontSize: 11, color: "var(--fg-dim)", margin: "9px 0 0", lineHeight: 1.5 }}>
                  <strong style={{ color: "var(--fg)" }}>Cómo leer esta dispersión:</strong> una campana más estrecha
                  (menor <strong>σ</strong>) indica que el modelo asigna probabilidades más consistentes a los puntos de
                  esa clase. Aquí ambas campanas están separadas por{" "}
                  <strong style={{ color: "var(--acid)" }}>{variability.separation.mean_gap_pct} puntos porcentuales</strong>{" "}
                  (<strong>d de Cohen = {variability.separation.cohens_d}</strong>, separación muy fuerte; solapamiento de
                  solo <strong>{variability.separation.overlap_pct}%</strong>) a ambos lados del umbral del 50%.
                </p>
              </div>
            )}

            <div className="gb-grid-2">
              <div className="gb-card">
                <div className="gb-card__kicker">
                  Validación espacial independiente · Bloques 25 × 25 km (Test n = {metrics.dataset.test_samples})
                </div>
                <p style={{ fontSize: 11, color: "var(--fg-dim)", marginTop: 0, lineHeight: 1.5 }}>
                  Partición balanceada 1:1 sobre <strong>{metrics.dataset.train_samples + metrics.dataset.test_samples}</strong>{" "}
                  muestras: Entrenamiento <strong>{metrics.dataset.train_samples}</strong> ({metrics.dataset.train_class_1}{" "}
                  OEFA + {metrics.dataset.train_class_0} No-Botadero) y Validación{" "}
                  <strong>{metrics.dataset.test_samples}</strong> ({metrics.dataset.test_class_1} OEFA +{" "}
                  {metrics.dataset.test_class_0} No-Botadero).
                </p>

                <div className="gb-metric-strip">
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">ROC-AUC</span>
                    <span className="gb-mini-kpi__val">{metrics.metrics.roc_auc.toFixed(4)}</span>
                  </div>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">Accuracy</span>
                    <span className="gb-mini-kpi__val">{metrics.metrics.accuracy_pct}%</span>
                  </div>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">Kappa</span>
                    <span className="gb-mini-kpi__val">{metrics.metrics.kappa.toFixed(4)}</span>
                  </div>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">Recall</span>
                    <span className="gb-mini-kpi__val">{metrics.metrics.recall_pct}%</span>
                  </div>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">Precision</span>
                    <span className="gb-mini-kpi__val">{metrics.metrics.precision_pct}%</span>
                  </div>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">F1-Score</span>
                    <span className="gb-mini-kpi__val">{metrics.metrics.f1_pct}%</span>
                  </div>
                </div>

                <table className="gb-table">
                  <thead>
                    <tr>
                      <th>Real \ Predicho (Test)</th>
                      <th style={{ textAlign: "center" }}>No Botadero (0)</th>
                      <th style={{ textAlign: "center" }}>Botadero (1)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th>No Botadero (0)</th>
                      <td className="gb-cm-diag">{metrics.metrics.confusion_matrix.tn} (TN)</td>
                      <td className="gb-cm-off">{metrics.metrics.confusion_matrix.fp} (FP)</td>
                    </tr>
                    <tr>
                      <th>Botadero (1)</th>
                      <td className="gb-cm-off">{metrics.metrics.confusion_matrix.fn} (FN)</td>
                      <td className="gb-cm-diag">{metrics.metrics.confusion_matrix.tp} (TP)</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="gb-card">
                <div className="gb-card__kicker">Curva ROC (AUC = {metrics.metrics.roc_auc.toFixed(4)})</div>
                <div style={{ width: "100%", height: 270 }}>
                  <ResponsiveContainer>
                    <LineChart data={metrics.roc_curve} margin={{ top: 10, right: 18, left: -12, bottom: 10 }}>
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
                      <Line type="monotone" dataKey="tpr" stroke="#d8ff33" strokeWidth={2.4} dot={false} name="TPR" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <p style={{ fontSize: 10.5, color: "var(--fg-dim)", margin: "6px 0 0", lineHeight: 1.45 }}>
                  La malla espacial de 98 bloques (25 km × 25 km en EPSG:32718; 65 bloques contienen muestras: 52 Train y
                  13 Test) evita que píxeles cercanos de entrenamiento y prueba inflen artificialmente el AUC.
                </p>
              </div>
            </div>

            <div className="gb-grid-2">
              <div className="gb-card">
                <div className="gb-card__kicker">
                  Resumen térmico e hídrico ({metrics.dataset.oefa_botaderos} botaderos OEFA)
                </div>
                <div className="gb-vars-grid">
                  <div className="gb-var-item">
                    <span className="gb-var-item__k">Mediana LST Áncash</span>
                    <span className="gb-var-item__v">{metrics.environmental_summary.lst_median_ancash_c} °C</span>
                  </div>
                  <div className="gb-var-item">
                    <span className="gb-var-item__k">LST media OEFA</span>
                    <span className="gb-var-item__v">
                      {metrics.environmental_summary.lst_oefa_mean_c ?? "—"} °C (+
                      {metrics.environmental_summary.lst_oefa_anomaly_c ?? "—"} °C)
                    </span>
                  </div>
                  <div className="gb-var-item">
                    <span className="gb-var-item__k">Botaderos &lt; 500 m agua</span>
                    <span className="gb-var-item__v">
                      {metrics.environmental_summary.oefa_lt_500m_water} (
                      {metrics.environmental_summary.oefa_lt_500m_water_pct}%)
                    </span>
                  </div>
                  <div className="gb-var-item">
                    <span className="gb-var-item__k">Red vial OSM 2026</span>
                    <span className="gb-var-item__v">
                      {metrics.dataset.osm_road_segments.toLocaleString("es-PE")} tramos
                    </span>
                  </div>
                </div>
              </div>

              <div className="gb-card">
                <div className="gb-card__kicker">Auditoría del inventario oficial OEFA (170 sitios)</div>
                <p style={{ fontSize: 11.5, color: "var(--fg-dim)", margin: 0, lineHeight: 1.55 }}>
                  {metrics.oefa_audit_note}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* ---------- VISTA 3: MODELO IA (Permutación vs Gini + Colinealidad VIF + 8 Algoritmos + Inspector 100 árboles) ---------- */}
        {activeNav === "modelo" && metrics && (
          <section className="gb-page">
            <div className="gb-grid-2">
              {/* Gráfico de importancia: Permutación (Dev CV5) separada de Gini (MDI) */}
              <div className="gb-card">
                <div className="gb-split-bar" style={{ marginBottom: 8 }}>
                  <div className="gb-card__kicker" style={{ marginBottom: 0 }}>
                    {importanceTab === "permutacion"
                      ? "Importancia por Permutación (Dev CV5 · OPT16 16V)"
                      : "Importancia Gini / MDI (%) en Random Forest (16 vars)"}
                  </div>
                  <div className="gb-seg" style={{ width: "auto" }}>
                    <button
                      type="button"
                      className={`gb-seg__btn ${importanceTab === "permutacion" ? "gb-seg__btn--active" : ""}`}
                      onClick={() => setImportanceTab("permutacion")}
                    >
                      Permutación (Dev CV5)
                    </button>
                    <button
                      type="button"
                      className={`gb-seg__btn ${importanceTab === "gini" ? "gb-seg__btn--active" : ""}`}
                      onClick={() => setImportanceTab("gini")}
                    >
                      Gini (MDI %)
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 10.5, color: "var(--fg-dim)", marginBottom: 8 }}>
                  {importanceTab === "permutacion"
                    ? "Mide cuánto cae el ROC-AUC en validación cruzada espacial (Dev CV5) al permutar cada variable en OPT16. No mezclar con Gini (MDI)."
                    : "Porcentaje de reducción de impureza de Gini (MDI) acumulado en los 100 árboles de Random Forest."}
                </div>
                <div style={{ width: "100%", height: 380 }}>
                  <ResponsiveContainer>
                    {importanceTab === "permutacion" ? (
                      <BarChart
                        data={OPT16_PERMUTATION_DEV_CV5}
                        layout="vertical"
                        margin={{ top: 4, right: 20, left: 26, bottom: 4 }}
                      >
                        <CartesianGrid stroke="#27402e" strokeDasharray="3 3" />
                        <XAxis type="number" stroke="#a2b3a6" fontSize={10} />
                        <YAxis dataKey="variable" type="category" stroke="#eef3ec" fontSize={10} width={124} />
                        <Tooltip
                          contentStyle={{ background: "#07100b", border: "1px solid #3e6249", fontSize: 11 }}
                          formatter={(val: number) => [val.toFixed(5), "PermImp Dev CV5"]}
                        />
                        <Bar dataKey="perm_imp" fill="#d8ff33" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    ) : (
                      <BarChart
                        data={metrics.feature_importance}
                        layout="vertical"
                        margin={{ top: 4, right: 20, left: 26, bottom: 4 }}
                      >
                        <CartesianGrid stroke="#27402e" strokeDasharray="3 3" />
                        <XAxis type="number" stroke="#a2b3a6" fontSize={10} unit="%" />
                        <YAxis dataKey="variable" type="category" stroke="#eef3ec" fontSize={10} width={118} />
                        <Tooltip
                          contentStyle={{ background: "#07100b", border: "1px solid #3e6249", fontSize: 11 }}
                          formatter={(val: number) => [`${val}%`, "Peso relativo Gini (MDI)"]}
                        />
                        <Bar dataKey="weight_pct" fill="#39e08a" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Explicación clara de Gini + sorteo aleatorio + cómo se decide la raíz */}
              <div className="gb-card">
                <div className="gb-card__kicker">
                  ¿Quién decide qué variable va en la raíz? Fórmula de Gini + sorteo aleatorio
                </div>

                <div className="gb-formula-box">
                  <div className="gb-formula-eq">G = 1 − (p₀² + p₁²)</div>
                  <div style={{ fontSize: 11, color: "var(--fg)", lineHeight: 1.5 }}>
                    El <strong>índice de impureza de Gini (G)</strong> mide cuán mezclados están los datos en una caja
                    (nodo), es decir, <strong>qué tan fácil o difícil es tomar una decisión limpia</strong> (donde{" "}
                    <code>p₁</code> es la proporción de botaderos y <code>p₀</code> la de no-botaderos).
                  </div>
                  <div className="gb-formula-scale">
                    <span className="gb-tier-badge gb-tier-badge--raro">
                      G = 0,50 → Máxima confusión (50% / 50%)
                    </span>
                    <span className="gb-tier-badge gb-tier-badge--ajuste">
                      G = 0,00 → Decisión perfecta (100% pura)
                    </span>
                  </div>
                </div>

                <div className="gb-rf-steps">
                  <div className="gb-rf-step gb-rf-step--acid">
                    <div className="gb-rf-step__num">Paso 1 · Azar controlado</div>
                    <div className="gb-rf-step__title">Sorteo de 4 variables (de 16 en OPT16)</div>
                    <p className="gb-rf-step__text">
                      En cada nodo (empezando por la <strong>raíz</strong>), el árbol saca{" "}
                      <strong>4 variables al azar</strong> (<code>variablesPerSplit = 4</code>) y entrena con un{" "}
                      <strong>63,2%</strong> de muestras (<em>bootstrap</em>). Así los 100 árboles no quedan idénticos.
                    </p>
                  </div>

                  <div className="gb-rf-step">
                    <div className="gb-rf-step__num">Paso 2 · El juez Gini</div>
                    <div className="gb-rf-step__title">Gana quien más limpia la mezcla</div>
                    <p className="gb-rf-step__text">
                      Entre esas 4 candidatas, el algoritmo prueba todos los cortes posibles y coloca en el nodo{" "}
                      <strong>la variable que más reduce el Gini</strong>. Por eso un árbol individual puede abrir con{" "}
                      <code>BSI</code> si <code>Dist_Vias</code> no salió sorteada en su raíz.
                    </p>
                  </div>

                  <div className="gb-rf-step">
                    <div className="gb-rf-step__num">Paso 3 · Por qué pesan más arriba</div>
                    <div className="gb-rf-step__title">La importancia (%) es la consecuencia</div>
                    <p className="gb-rf-step__text">
                      Cuando{" "}
                      <strong style={{ color: "var(--acid)" }}>
                        {top3Vars.map((v) => `${v.variable} (${v.weight_pct}%)`).join(", ")}
                      </strong>{" "}
                      entran en el sorteo, suelen ganar por Gini y separan muchas muestras cerca de la raíz, acumulando
                      el mayor peso relativo en los 100 árboles.
                    </p>
                  </div>

                  <div className="gb-rf-step gb-rf-step--acid">
                    <div className="gb-rf-step__num">Paso 4 · Voto colectivo</div>
                    <div className="gb-rf-step__title">Porcentaje final (0% – 100%)</div>
                    <p className="gb-rf-step__text">
                      Cada píxel de 30 m recorre los 100 árboles hasta una hoja (Clase 1 o Clase 0). Un resultado de{" "}
                      <strong>73,1%</strong> significa que <strong>~73 de los 100 árboles</strong> votaron{" "}
                      <em>Posible botadero</em>.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Bloque de Colinealidad Antes / Después (VIF ∞ → 2.93) */}
            {collinearityData && (
              <div className="gb-card">
                <div className="gb-card__kicker">
                  Eliminación de colinealidad: E04 (18V, VIF = ∞) → OPT16 (16V, VIF máx = 2.93)
                </div>
                <div className="gb-metric-strip" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))", marginBottom: 10 }}>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">Antes (E04 · 18V)</span>
                    <span className="gb-mini-kpi__val" style={{ color: "var(--ember)" }}>VIF = ∞</span>
                  </div>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">Después (OPT16 · 16V)</span>
                    <span className="gb-mini-kpi__val" style={{ color: "var(--term)" }}>
                      VIF = {collinearityData.resumen_antes_despues.OPT16_16V?.max_vif ?? 2.93}
                    </span>
                  </div>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">Correlación máx |r| OPT16</span>
                    <span className="gb-mini-kpi__val">
                      {collinearityData.resumen_antes_despues.OPT16_16V?.max_pearson_abs ?? 0.7503}
                    </span>
                  </div>
                </div>
                <div className="gb-dl-note" style={{ marginTop: 0, marginBottom: 10 }}>
                  {collinearityData.pares_criticos_eliminados.map((p) => (
                    <div key={p.par.join("-")}>
                      <strong>{p.par[0]} ↔ {p.par[1]}</strong> (r = {p.pearson_r}): {p.accion}
                    </div>
                  ))}
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table className="gb-table">
                    <thead>
                      <tr>
                        <th>Variable</th>
                        <th>VIF E04 (18V)</th>
                        <th>VIF OPT16 (16V)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {collinearityData.vif_individual.map((row) => (
                        <tr key={row.Variable}>
                          <td><strong>{row.Variable}</strong></td>
                          <td style={{ color: row.VIF_E04_18V === null || row.VIF_E04_18V > 10 ? "var(--ember)" : "var(--fg-dim)" }}>
                            {row.VIF_E04_18V === null ? "∞" : row.VIF_E04_18V}
                          </td>
                          <td style={{ color: row.VIF_OPT16_16V === "Eliminada" ? "var(--warn)" : "var(--term)", fontWeight: 700 }}>
                            {row.VIF_OPT16_16V}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tabla comparativa de los 8 algoritmos */}
            {algorithmsData && (
              <div className="gb-card">
                <div className="gb-card__kicker">
                  Comparativa de 8 algoritmos de Machine Learning (Top 12 de {algorithmsData.total_evaluaciones} evaluaciones)
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table className="gb-table">
                    <thead>
                      <tr>
                        <th>Rank</th>
                        <th>Finalista</th>
                        <th>Vars</th>
                        <th>Algoritmo</th>
                        <th>Dev ROC-AUC</th>
                        <th>Full ROC-AUC</th>
                        <th>Full F1</th>
                        <th>Full Kappa</th>
                      </tr>
                    </thead>
                    <tbody>
                      {algorithmsData.evaluaciones.slice(0, 12).map((ev) => (
                        <tr key={`${ev.Rank_80}-${ev.Finalista}-${ev.Algoritmo}`}>
                          <td>#{ev.Rank_80}</td>
                          <td><strong>{ev.Finalista}</strong></td>
                          <td>{ev.N_Vars}</td>
                          <td>{ev.Algoritmo}</td>
                          <td>{ev.Dev_ROCAUC.toFixed(4)}</td>
                          <td style={{ color: "var(--term)", fontWeight: 700 }}>{ev.Full_ROCAUC.toFixed(4)}</td>
                          <td>{ev.Full_F1.toFixed(4)}</td>
                          <td>{ev.Full_Kappa.toFixed(4)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Orden real de decisión en los 100 árboles (cuáles se preguntan primero y cuáles casi no) */}
            {treeOrder && (
              <div className="gb-card">
                <div className="gb-card__kicker">
                  Orden real en los {treeOrder.total_trees} árboles: qué variable se pregunta primero y cuáles casi no se
                  preguntan
                </div>
                <p style={{ fontSize: 11, color: "var(--fg-dim)", marginTop: 0, lineHeight: 1.5 }}>
                  Conteo exacto sobre los <strong>{treeOrder.total_splits} cortes internos</strong> de tus{" "}
                  <strong>{treeOrder.total_trees} árboles reales</strong>. Correlación entre importancia relativa (%) y
                  presencia en los árboles:{" "}
                  <strong style={{ color: "var(--acid)" }}>r = {treeOrder.pearson_weight_vs_trees}</strong>.
                </p>

                <div style={{ overflowX: "auto" }}>
                  <table className="gb-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Variable</th>
                        <th>Rol en el bosque</th>
                        <th>Raíz (Nivel 1)</th>
                        <th>Niveles 1–2</th>
                        <th>Sí se pregunta</th>
                        <th>NO se pregunta</th>
                        <th>Prof. media</th>
                        <th>Peso RF</th>
                      </tr>
                    </thead>
                    <tbody>
                      {treeOrder.variables.map((row) => (
                        <tr key={row.variable}>
                          <td>{row.rank}</td>
                          <td>
                            <strong style={{ color: "var(--fg)" }}>{row.variable}</strong>
                          </td>
                          <td>
                            <span className={`gb-tier-badge gb-tier-badge--${row.tier}`}>{row.tier_label}</span>
                          </td>
                          <td style={{ fontWeight: 700, color: row.root_hits >= 9 ? "var(--acid)" : "var(--fg-dim)" }}>
                            {row.root_hits} / {treeOrder.total_trees}
                          </td>
                          <td>{row.early_hits}</td>
                          <td style={{ color: "var(--term)", fontWeight: 700 }}>
                            {row.trees_used} / {treeOrder.total_trees}
                          </td>
                          <td style={{ color: row.trees_omitted >= 70 ? "var(--warn)" : "var(--fg-dim)" }}>
                            {row.trees_omitted} / {treeOrder.total_trees}
                          </td>
                          <td>{row.avg_depth}</td>
                          <td style={{ fontWeight: 700 }}>{row.weight_pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Inspector interactivo de los 100 árboles conectado a la importancia global */}
            <div className="gb-card">
              <div className="gb-card__kicker">
                Inspector interactivo de árboles internos (1–100) · Conexión directa con la importancia global
              </div>

              <div className="gb-tree-controls">
                {[1, 10, 25, 50, 75, 100].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`gb-btn ${treeNum === n ? "gb-btn--active" : ""}`}
                    onClick={() => setTreeNum(n)}
                  >
                    Árbol #{n}
                  </button>
                ))}
                <label style={{ fontSize: 11, color: "var(--fg-dim)", marginLeft: "auto", display: "flex", alignItems: "center", gap: 6 }}>
                  <span>Ir al árbol:</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={treeNum}
                    onChange={(e) => setTreeNum(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                    className="gb-input"
                    style={{ width: 66 }}
                  />
                </label>
                <button type="button" className="gb-btn" onClick={() => setShowRawTree((s) => !s)}>
                  {showRawTree ? "Ver nodos estructurados" : "Ver texto crudo GEE"}
                </button>
              </div>

              {treeLoading && <p style={{ color: "var(--acid)", fontSize: 11.5 }}>Cargando árbol #{treeNum}…</p>}

              {!treeLoading && treeData && treeData.trees_synced && (
                <>
                  <div className="gb-metric-strip">
                    <div className="gb-mini-kpi">
                      <span className="gb-mini-kpi__lbl">Nodos totales</span>
                      <span className="gb-mini-kpi__val">{treeData.total_nodes ?? 0}</span>
                    </div>
                    <div className="gb-mini-kpi">
                      <span className="gb-mini-kpi__lbl">Hojas de decisión</span>
                      <span className="gb-mini-kpi__val">{treeData.leaf_nodes ?? 0}</span>
                    </div>
                    <div className="gb-mini-kpi">
                      <span className="gb-mini-kpi__lbl">Profundidad máxima</span>
                      <span className="gb-mini-kpi__val">{treeData.max_depth ?? 0}</span>
                    </div>
                  </div>

                  {treeData.top_split_features && treeData.top_split_features.length > 0 && (
                    <div>
                      <div style={{ fontSize: 10.5, color: "var(--fg-dim)", marginBottom: 4 }}>
                        Variables usadas en los cortes del <strong>Árbol #{treeNum}</strong> (con su peso global en los
                        100 árboles):
                      </div>
                      <div className="gb-chip-row">
                        {treeData.top_split_features.map((f) => {
                          const gw = globalWeightByVar[f.feature];
                          const isTop = gw !== undefined && gw >= 7.0;
                          return (
                            <span key={f.feature} className={`gb-chip ${isTop ? "gb-chip--top" : ""}`}>
                              <strong>{f.feature}</strong>
                              <span>· {f.splits} cortes</span>
                              {gw !== undefined && <span style={{ opacity: 0.85 }}>({gw}% global)</span>}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {showRawTree || treeData.nodes.length === 0 ? (
                    <pre className="gb-raw-pre">{treeData.raw_text}</pre>
                  ) : (
                    <div className="gb-tree-nodes">
                      {treeData.nodes.map((nd) => (
                        <div
                          key={nd.node_id}
                          className={`gb-tree-node ${nd.is_leaf ? "gb-tree-node--leaf" : ""}`}
                          style={{ paddingLeft: 8 + nd.depth * 14 }}
                        >
                          <span>
                            <strong style={{ color: "var(--fg-dim)" }}>{nd.node_id})</strong> {nd.rule}
                            {nd.feature && globalWeightByVar[nd.feature] !== undefined && (
                              <span style={{ color: "var(--term)", fontSize: 10, marginLeft: 6 }}>
                                [{globalWeightByVar[nd.feature]}% peso]
                              </span>
                            )}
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
                <p style={{ fontSize: 10.5, color: "var(--fg-dim)", margin: "10px 0 0", lineHeight: 1.5 }}>
                  <strong>Nota metodológica:</strong> {treeData.limitations_note}
                </p>
              )}
            </div>

            {/* Glosario en lenguaje sencillo para que cualquier usuario entienda todos los términos */}
            <div className="gb-card">
              <div className="gb-card__kicker">Glosario en lenguaje sencillo (terminología del modelo)</div>
              <div className="gb-glossary-grid">
                {[
                  [
                    "Impureza de Gini (G)",
                    "Número entre 0 y 0,50 que mide cuán mezclados están los botaderos y no-botaderos dentro de un nodo. Si G = 0,50 hay máxima duda; si G = 0 la decisión es 100% limpia.",
                  ],
                  [
                    "Raíz, nodo y hoja",
                    "La raíz es la primera pregunta del árbol (donde entran todas las muestras). Cada nodo intermedio hace un corte (ej. Dist_Vias <= 187 m) y cada hoja emite el voto final (Clase 1 o 0).",
                  ],
                  [
                    "Sorteo aleatorio (variablesPerSplit = 4)",
                    "En cada pregunta el árbol solo puede elegir entre 4 variables elegidas al azar de las 16 activas (OPT16). Así no todos los árboles copian la misma ruta y el bosque aprende patrones más ricos.",
                  ],
                  [
                    "Bootstrap (63,2%)",
                    "Cada árbol se entrena con una muestra con reemplazo que cubre aprox. el 63,2% de los datos de entrenamiento. Esto hace que cada árbol vea un ángulo ligeramente distinto de Áncash.",
                  ],
                  [
                    "Importancia relativa (%)",
                    "Porcentaje que resume cuánta impureza de Gini logró eliminar cada variable sumando los 100 árboles. No se escribe a mano: surge de los cortes reales del entrenamiento.",
                  ],
                  [
                    "Campana de variabilidad (μ y σ)",
                    "Curva que muestra dónde se concentran las predicciones (media μ) y cuán dispersas están (desviación estándar σ). Una campana estrecha y bien separada indica alta consistencia.",
                  ],
                  [
                    "d de Cohen y solapamiento",
                    "Miden cuánto se separan la campana de Botaderos y la de No-Botaderos. Un d de Cohen > 2 y un solapamiento bajo (< 10%) significan excelente capacidad para distinguir ambas clases.",
                  ],
                  [
                    "ROC-AUC y Kappa",
                    "ROC-AUC (0,5 a 1,0) mide la capacidad global de separar botaderos de no-botaderos en todos los umbrales. Kappa descuenta los aciertos por puro azar (más de 0,80 es acuerdo casi perfecto).",
                  ],
                  [
                    "Validación por bloques 25 km",
                    "Divide Áncash en cuadrados de 25 × 25 km (~80% Train y ~20% Test). Evita evaluar el modelo con puntos pegados a los de entrenamiento y garantiza métricas honestas.",
                  ],
                ].map(([term, def]) => (
                  <div key={term} className="gb-gloss-item">
                    <div className="gb-gloss-item__term">{term}</div>
                    <p className="gb-gloss-item__def">{def}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ---------- VISTA 4: METODOLOGÍA (Satélites, Deltas 2020->2025, Catálogo completo 33 variables) ---------- */}
        {activeNav === "metodologia" && metrics && (
          <section className="gb-page">
            <div className="gb-card">
              <div className="gb-card__kicker">Ventanas satelitales y cálculo de Deltas (2020 → 2025)</div>
              <div className="gb-metric-strip" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
                <div className="gb-mini-kpi">
                  <span className="gb-mini-kpi__lbl">Sentinel-2 (2025)</span>
                  <span className="gb-mini-kpi__val">{metrics.dataset.s2_2025_scenes}</span>
                </div>
                <div className="gb-mini-kpi">
                  <span className="gb-mini-kpi__lbl">Sentinel-2 (2020)</span>
                  <span className="gb-mini-kpi__val">{metrics.dataset.s2_2020_scenes ?? "—"}</span>
                </div>
                <div className="gb-mini-kpi">
                  <span className="gb-mini-kpi__lbl">Landsat 8/9 (2025)</span>
                  <span className="gb-mini-kpi__val">{metrics.dataset.landsat_2025_scenes}</span>
                </div>
                <div className="gb-mini-kpi">
                  <span className="gb-mini-kpi__lbl">Landsat 8 (2020)</span>
                  <span className="gb-mini-kpi__val">{metrics.dataset.landsat_2020_scenes ?? "—"}</span>
                </div>
              </div>
              <p style={{ fontSize: 11.5, color: "var(--fg-dim)", margin: 0, lineHeight: 1.55 }}>
                Todos los <strong>Deltas</strong> miden el cambio entre el año base{" "}
                <strong>2020 (01-ene-2020 a 31-dic-2020)</strong> y el año objetivo{" "}
                <strong>2025 (01-ene-2025 a 31-dic-2025)</strong> restando directamente{" "}
                <code>Valor(2025) − Valor(2020)</code> píxel a píxel en <code>EPSG:32718</code> (resolución de 30 m).
              </p>
            </div>

            {variableCatalog ? (
              <div className="gb-card">
                <div className="gb-split-bar" style={{ marginBottom: 10 }}>
                  <div>
                    <div className="gb-card__kicker" style={{ marginBottom: 2 }}>
                      Catálogo completo de {variableCatalog.total_candidatas_evaluadas} variables candidatas (+
                      {variableCatalog.total_propuestas_pendientes} propuestas)
                    </div>
                    <div style={{ fontSize: 10.5, color: "var(--fg-dim)" }}>
                      Trazabilidad de fuentes, fórmulas, resoluciones, justificación ambiental y estado en OPT16 / ATL17.
                    </div>
                  </div>
                  <input
                    type="text"
                    className="gb-input"
                    placeholder="Buscar variable o fuente..."
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    style={{ width: 210 }}
                  />
                </div>

                <div className="gb-filter-bar">
                  {(
                    [
                      ["all", `Todas (${variableCatalog.variables.length})`],
                      ["opt16", "Seleccionadas OPT16 (16)"],
                      ["descartadas", "Descartadas"],
                      ["evaluadas", "Evaluadas"],
                      ["pendientes", "Pendientes"],
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      className={`gb-subtab ${catalogFilter === id ? "gb-subtab--active" : ""}`}
                      onClick={() => setCatalogFilter(id)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="gb-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Variable</th>
                        <th>Periodo / Res.</th>
                        <th>Fuente y Fórmula</th>
                        <th>PermImp OPT16</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {variableCatalog.variables
                        .filter((v) => {
                          if (catalogFilter === "opt16" && !v.En_OPT16) return false;
                          if (catalogFilter === "descartadas" && !v.Estado_General.toLowerCase().includes("descartada"))
                            return false;
                          if (catalogFilter === "evaluadas" && !v.Estado_General.toLowerCase().includes("evaluada"))
                            return false;
                          if (catalogFilter === "pendientes" && !v.Estado_General.toLowerCase().includes("pendiente"))
                            return false;
                          if (catalogSearch.trim()) {
                            const q = catalogSearch.toLowerCase();
                            return (
                              v.Nombre_Tecnico.toLowerCase().includes(q) ||
                              v.Nombre_Descriptivo.toLowerCase().includes(q) ||
                              v.Fuente.toLowerCase().includes(q)
                            );
                          }
                          return true;
                        })
                        .map((v) => (
                          <tr key={v.N}>
                            <td>{v.N}</td>
                            <td>
                              <strong style={{ color: v.En_OPT16 ? "var(--acid)" : "var(--fg)" }}>
                                {v.Nombre_Tecnico}
                              </strong>
                              <div style={{ fontSize: 10, color: "var(--fg-dim)" }}>{v.Nombre_Descriptivo}</div>
                              <div style={{ fontSize: 9.5, color: "var(--fg-dim)" }}>{v.Categoria}</div>
                            </td>
                            <td>
                              <div>{v.Periodo}</div>
                              <div style={{ fontSize: 10, color: "var(--fg-dim)" }}>
                                {v.Resolucion_Nativa} → {v.Resolucion_Procesamiento}
                              </div>
                            </td>
                            <td>
                              <div>{v.Fuente}</div>
                              <div style={{ color: "var(--term)", fontSize: 10, marginTop: 2 }}>{v.Formula}</div>
                              <div style={{ color: "var(--fg-dim)", fontSize: 10, marginTop: 2 }}>
                                {v.Justificacion_Ambiental}
                              </div>
                            </td>
                            <td style={{ fontWeight: 700 }}>
                              {v.Importancia_Permutacion_OPT16 !== null && v.Importancia_Permutacion_OPT16 !== undefined
                                ? v.Importancia_Permutacion_OPT16.toFixed(5)
                                : "—"}
                            </td>
                            <td>
                              {v.En_OPT16 ? (
                                <span className="gb-badge gb-badge--opt16">Seleccionada OPT16</span>
                              ) : v.Estado_General.toLowerCase().includes("pendiente") ? (
                                <span className="gb-badge gb-badge--pending">{v.Estado_General}</span>
                              ) : v.Estado_General.toLowerCase().includes("descartada") ? (
                                <span className="gb-badge gb-badge--info">{v.Estado_General}</span>
                              ) : (
                                <span className="gb-badge">{v.Estado_General}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="gb-card">
                <div className="gb-card__kicker">Trazabilidad de las 16 variables predictoras activas (OPT16)</div>
                <table className="gb-table">
                  <thead>
                    <tr>
                      <th>Variable</th>
                      <th>Periodo / Resolución</th>
                      <th>Fuente oficial y Fórmula / Delta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(metrics.variables_provenance || []).map((v) => (
                      <tr key={v.variable}>
                        <td>
                          <strong style={{ color: "var(--acid)" }}>{v.variable}</strong>
                          <div style={{ fontSize: 10, color: "var(--fg-dim)" }}>{v.grupo}</div>
                        </td>
                        <td>
                          <div>{v.periodo}</div>
                          <div style={{ fontSize: 10, color: "var(--fg-dim)" }}>Resolución: {v.resolucion}</div>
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
            )}
          </section>
        )}

        {/* ---------- VISTA 5: EXPERIMENTOS (Resumen, 1 055 configs, 8 Algoritmos, Evolución) ---------- */}
        {activeNav === "experimentos" && (
          <section className="gb-page">
            <div className="gb-subtabs" role="tablist" aria-label="Sub-pestañas de Experimentos">
              {(
                [
                  ["resumen", "1. Resumen de Investigación"],
                  ["ranking", "2. Ranking 1 055 Configuraciones"],
                  ["algoritmos", "3. Comparación 8 Algoritmos"],
                  ["evolucion", "4. Evolución Metodológica"],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={expSubTab === id}
                  className={`gb-subtab ${expSubTab === id ? "gb-subtab--active" : ""}`}
                  onClick={() => setExpSubTab(id)}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {expSubTab === "resumen" && (
              <div className="gb-card">
                <div className="gb-card__kicker">Resumen experimental integral · GeoBot Áncash OPT16</div>
                <div className="gb-metric-strip" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">Variables candidatas</span>
                    <span className="gb-mini-kpi__val">{experimentsSummary?.resumen_global.variables_candidatas ?? 33}</span>
                  </div>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">Configuraciones únicas</span>
                    <span className="gb-mini-kpi__val" style={{ color: "var(--acid)" }}>
                      {(experimentsSummary?.resumen_global.configuraciones_unicas_totales ?? 1055).toLocaleString("es-PE")}
                    </span>
                  </div>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">Algoritmos evaluados</span>
                    <span className="gb-mini-kpi__val">{experimentsSummary?.resumen_global.algoritmos_evaluados ?? 8}</span>
                  </div>
                  <div className="gb-mini-kpi">
                    <span className="gb-mini-kpi__lbl">Bloques espaciales 25×25 km</span>
                    <span className="gb-mini-kpi__val">{experimentsSummary?.resumen_global.bloques_25km ?? 65}</span>
                  </div>
                </div>
                <div className="gb-dl-note" style={{ marginTop: 10 }}>
                  Muestras totales: <strong>{experimentsSummary?.resumen_global.muestras_totales ?? 340}</strong> (
                  {experimentsSummary?.resumen_global.botaderos_oefa ?? 170} OEFA +{" "}
                  {experimentsSummary?.resumen_global.pseudoausencias ?? 170} pseudoausencias) · Train:{" "}
                  <strong>{experimentsSummary?.resumen_global.train ?? 267}</strong> · Test histórico:{" "}
                  <strong>{experimentsSummary?.resumen_global.test_historico ?? 73}</strong> · Evaluaciones finalistas ×
                  algoritmos: <strong>{experimentsSummary?.resumen_global.evaluaciones_finalistas_x_algos ?? 80}</strong>.
                </div>
              </div>
            )}

            {expSubTab === "ranking" && (
              <div className="gb-card">
                <div className="gb-split-bar" style={{ marginBottom: 10 }}>
                  <div className="gb-card__kicker" style={{ marginBottom: 0 }}>
                    Buscador y Ranking de 1 055 Configuraciones (Dev CV5)
                  </div>
                  <div className="gb-filter-bar" style={{ marginBottom: 0 }}>
                    <input
                      type="text"
                      className="gb-input"
                      placeholder="Buscar ID (ej. E04, A0434)..."
                      value={expSearch}
                      onChange={(e) => setExpSearch(e.target.value)}
                      style={{ width: 190 }}
                    />
                    <select
                      className="gb-select"
                      value={expNVarsFilter}
                      onChange={(e) => setExpNVarsFilter(e.target.value)}
                      style={{ width: 130 }}
                    >
                      <option value="all">Todas N_Vars</option>
                      <option value="12">12 vars</option>
                      <option value="16">16 vars</option>
                      <option value="17">17 vars</option>
                      <option value="18">18 vars</option>
                      <option value="24">24 vars</option>
                    </select>
                    <button
                      type="button"
                      className={`gb-subtab ${expParetoOnly ? "gb-subtab--active" : ""}`}
                      onClick={() => setExpParetoOnly((p) => !p)}
                    >
                      Solo Frontera Pareto
                    </button>
                  </div>
                </div>

                {experimentsSummary ? (
                  <div style={{ overflowX: "auto" }}>
                    <table className="gb-table">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Lote</th>
                          <th>N_Vars</th>
                          <th>CV ROC-AUC</th>
                          <th>CV F1</th>
                          <th>CV Error</th>
                          <th>Pareto</th>
                        </tr>
                      </thead>
                      <tbody>
                        {experimentsSummary.configuraciones_1055
                          .filter((row) => {
                            if (expParetoOnly && !row.pareto) return false;
                            if (expNVarsFilter !== "all" && String(row.n_vars) !== expNVarsFilter) return false;
                            if (expSearch.trim() && !row.id.toLowerCase().includes(expSearch.trim().toLowerCase())) {
                              return false;
                            }
                            return true;
                          })
                          .sort((a, b) => b.cv_rocauc - a.cv_rocauc)
                          .slice(0, 80)
                          .map((row) => (
                            <tr key={row.id}>
                              <td><strong style={{ color: "var(--acid)" }}>{row.id}</strong></td>
                              <td style={{ fontSize: 10.5, color: "var(--fg-dim)" }}>{row.lote}</td>
                              <td>{row.n_vars}</td>
                              <td style={{ color: "var(--term)", fontWeight: 700 }}>{row.cv_rocauc.toFixed(4)}</td>
                              <td>{row.cv_f1.toFixed(4)}</td>
                              <td>{row.cv_error.toFixed(4)}</td>
                              <td>
                                {row.pareto ? <span className="gb-badge gb-badge--pareto">Pareto</span> : "—"}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p style={{ fontSize: 11.5, color: "var(--fg-dim)" }}>Cargando configuraciones...</p>
                )}
              </div>
            )}

            {expSubTab === "algoritmos" && (
              <div className="gb-card">
                <div className="gb-split-bar" style={{ marginBottom: 10 }}>
                  <div className="gb-card__kicker" style={{ marginBottom: 0 }}>
                    Comparación de 8 Algoritmos ({algorithmsData?.total_evaluaciones ?? 80} evaluaciones)
                  </div>
                  {algorithmsData && (
                    <div className="gb-filter-bar" style={{ marginBottom: 0 }}>
                      <select
                        className="gb-select"
                        value={algoFilter}
                        onChange={(e) => setAlgoFilter(e.target.value)}
                        style={{ width: 185 }}
                      >
                        <option value="all">Todos los algoritmos (8)</option>
                        {Array.from(new Set(algorithmsData.evaluaciones.map((e) => e.Algoritmo))).map((a) => (
                          <option key={a} value={a}>{a}</option>
                        ))}
                      </select>
                      <select
                        className="gb-select"
                        value={finalistFilter}
                        onChange={(e) => setFinalistFilter(e.target.value)}
                        style={{ width: 170 }}
                      >
                        <option value="all">Todos los finalistas (10)</option>
                        {Array.from(new Set(algorithmsData.evaluaciones.map((e) => e.Finalista))).map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                {algorithmsData && (
                  <div style={{ overflowX: "auto" }}>
                    <table className="gb-table">
                      <thead>
                        <tr>
                          <th>Rank</th>
                          <th>Finalista</th>
                          <th>Vars</th>
                          <th>Algoritmo</th>
                          <th>Dev ROC-AUC</th>
                          <th>Full ROC-AUC</th>
                          <th>Full F1</th>
                          <th>Full Kappa</th>
                          <th>Full MCC</th>
                        </tr>
                      </thead>
                      <tbody>
                        {algorithmsData.evaluaciones
                          .filter((e) => (algoFilter === "all" || e.Algoritmo === algoFilter) && (finalistFilter === "all" || e.Finalista === finalistFilter))
                          .map((ev) => (
                            <tr key={`${ev.Rank_80}-${ev.Finalista}-${ev.Algoritmo}`}>
                              <td>#{ev.Rank_80}</td>
                              <td><strong>{ev.Finalista}</strong></td>
                              <td>{ev.N_Vars}</td>
                              <td>{ev.Algoritmo}</td>
                              <td>{ev.Dev_ROCAUC.toFixed(4)}</td>
                              <td style={{ color: "var(--term)", fontWeight: 700 }}>{ev.Full_ROCAUC.toFixed(4)}</td>
                              <td>{ev.Full_F1.toFixed(4)}</td>
                              <td>{ev.Full_Kappa.toFixed(4)}</td>
                              <td>{ev.Full_MCC.toFixed(4)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {expSubTab === "evolucion" && (
              <div className="gb-card">
                <div className="gb-card__kicker">
                  Evolución metodológica: REF17 → 33V → E04 → OPT16 → ATL17
                </div>
                <div className="gb-timeline">
                  {[
                    {
                      id: "REF17 (17V)",
                      title: "Modelo Base Original",
                      desc: "Publicado inicialmente en Railway. Conserva redundancias LST_C/Anom_Termica (r=1.0) y NDBI/BSI (r=0.9778).",
                      active: false,
                    },
                    {
                      id: "33V (Candidatas)",
                      title: "Expansión y 1 055 Configs",
                      desc: "Evaluación sistemática de 33 variables ambientales, 1 055 subconjuntos y 8 algoritmos sobre 65 bloques de 25×25 km.",
                      active: false,
                    },
                    {
                      id: "E04 (18V)",
                      title: "Base17 + Cob_Disp_Adec",
                      desc: "Incorpora gestión de residuos sólidos (Cob_Disp_Adec), elevando exactitud histórica a 97.26%, aún con VIF = ∞.",
                      active: false,
                    },
                    {
                      id: "OPT16 (16V)",
                      title: "Modelo Activo Definitivo",
                      desc: "Elimina NDBI y Anom_Termica regional (VIF ∞ → 2.93). Supera a REF17 en Hist73 (97.26%), Dev CV5 (0.9411), Full CV5 (0.9527) y Nested 5×4 (0.9497).",
                      active: true,
                    },
                    {
                      id: "ATL17 (17V)",
                      title: "Propuesto Anom. Local (1 dic)",
                      desc: "OPT16 + Anom_Termica_Local (anillo 150–1500 m). Pendiente de validación; no reutiliza métricas de OPT16.",
                      active: false,
                    },
                  ].map((step) => (
                    <div key={step.id} className={`gb-timeline-step ${step.active ? "gb-timeline-step--active" : ""}`}>
                      <div className="gb-timeline-step__id">{step.id}</div>
                      <div className="gb-timeline-step__title">{step.title}</div>
                      <div className="gb-timeline-step__desc">{step.desc}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* ==================== BARRA DE NAVEGACIÓN INFERIOR ==================== */}
      <nav className="gb-bottom-nav" aria-label="Secciones de GeoBot Áncash">
        {(
          [
            ["exploracion", "Exploración"],
            ["validacion", "Validación"],
            ["modelo", "Modelo IA"],
            ["metodologia", "Metodología"],
            ["experimentos", "Experimentos"],
          ] as [NavSection, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`gb-nav-tab ${activeNav === id ? "gb-nav-tab--active" : ""}`}
            onClick={() => setActiveNav(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* ==================== MODAL: DETALLE DE LAS 16 VARIABLES (OPT16) ==================== */}
      {showVarsModal && evalResult?.has_data && evalResult.variables && (
        <div
          className="gb-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vars-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowVarsModal(false);
          }}
        >
          <div className="gb-modal">
            <div className="gb-modal__head">
              <h2 id="vars-modal-title" className="gb-modal__title">
                Detalle de las 16 variables activas ({evalResult.model_version || "OPT16"}) ·{" "}
                {selectedLabel || evalResult.province}
              </h2>
              <button type="button" className="gb-btn" onClick={() => setShowVarsModal(false)}>
                ✕ Cerrar
              </button>
            </div>

            <div className="gb-dl-note" style={{ marginTop: 0, marginBottom: 12 }}>
              <strong>Susceptibilidad:</strong> {evalResult.susceptibility_pct}% ({evalResult.risk_level} ·{" "}
              {evalResult.category_code})
              {evalResult.query_type === "point" && evalResult.utm_18s && (
                <>
                  <br />
                  <strong>WGS84:</strong> {evalResult.lat}, {evalResult.lon} · <strong>UTM 18S (EPSG:32718):</strong>{" "}
                  E {evalResult.utm_18s.east_m} m, N {evalResult.utm_18s.north_m} m
                  <br />
                  <strong>OEFA:</strong> {evalResult.oefa_status} · <strong>Uso de suelo 2025:</strong>{" "}
                  {evalResult.uso_suelo_label} ({evalResult.uso_suelo_code})
                </>
              )}
            </div>

            <div className="gb-vars-section-title">
              <span>16 variables predictoras activas en RF OPT16</span>
              <span className="gb-badge gb-badge--opt16">VIF máx = 2.93</span>
            </div>
            <div className="gb-vars-grid">
              {Object.entries(evalResult.variables)
                .filter(([k]) => !INFORMATIVE_ONLY_VARS.has(k))
                .map(([k, v]) => {
                  const isCob = k === "Cob_Disp_Adec";
                  return (
                    <div key={k} className={`gb-var-item ${isCob ? "gb-var-item--highlight" : ""}`}>
                      <span className="gb-var-item__k">
                        {isCob ? "Cob_Disp_Adec (%)" : k}
                      </span>
                      <span className="gb-var-item__v">
                        {v === null ? "—" : isCob ? `${Number(v).toFixed(2)}%` : v}
                      </span>
                    </div>
                  );
                })}
            </div>

            {Object.entries(evalResult.variables).some(([k]) => INFORMATIVE_ONLY_VARS.has(k)) && (
              <>
                <div className="gb-vars-section-title">
                  <span>Capas informativas (fuera del RF por colinealidad)</span>
                  <span className="gb-badge gb-badge--info">Solo referencia</span>
                </div>
                <div className="gb-vars-grid">
                  {Object.entries(evalResult.variables)
                    .filter(([k]) => INFORMATIVE_ONLY_VARS.has(k))
                    .map(([k, v]) => (
                      <div key={k} className="gb-var-item gb-var-item--info">
                        <span className="gb-var-item__k">{k} (informativa)</span>
                        <span className="gb-var-item__v">{v === null ? "—" : v}</span>
                      </div>
                    ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODAL: AYUDA RÁPIDA ==================== */}
      {showHelpModal && (
        <div
          className="gb-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowHelpModal(false);
          }}
        >
          <div className="gb-modal">
            <div className="gb-modal__head">
              <h2 id="help-modal-title" className="gb-modal__title">
                Guía rápida de GeoBot Áncash
              </h2>
              <button type="button" className="gb-btn" onClick={() => setShowHelpModal(false)}>
                ✕ Cerrar
              </button>
            </div>
            <div style={{ fontSize: 12, color: "var(--fg-dim)", lineHeight: 1.6, display: "flex", flexDirection: "column", gap: 8 }}>
              <p style={{ margin: 0 }}>
                <strong style={{ color: "var(--fg)" }}>1. Exploración interactiva:</strong> haz clic en cualquier punto
                de Áncash o elige una provincia o caso de contraste en el menú izquierdo. El medidor derecho muestra en
                vivo la probabilidad del Random Forest (100 árboles) y su perfil ambiental.
              </p>
              <p style={{ margin: 0 }}>
                <strong style={{ color: "var(--fg)" }}>2. Capas GEE (OPT16 + informativas):</strong> desde{" "}
                <em>Capas temáticas</em> puedes visualizar la susceptibilidad, las 16 variables activas del Random Forest
                OPT16 (incluyendo <code>Cob_Disp_Adec</code>) y las 2 capas informativas (<code>NDBI</code> y{" "}
                <code>Anom_Termica</code>, excluidas del RF por colinealidad).
              </p>
              <p style={{ margin: 0 }}>
                <strong style={{ color: "var(--fg)" }}>3. Descargas SIG en EPSG:32718:</strong> usa el botón superior
                derecho <strong>⬇ Descargar capas SIG</strong> para exportar capas vectoriales en{" "}
                <strong>GeoPackage (.gpkg)</strong>, <strong>Shapefile (.zip)</strong> o <strong>GeoJSON</strong>, o
                cualquier capa raster en <strong>GeoTIFF (.tif)</strong> proyectada en UTM Zona 18S.
              </p>
              <p style={{ margin: 0 }}>
                <strong style={{ color: "var(--fg)" }}>4. Validación y Modelo IA:</strong> navega en la barra inferior
                para revisar la curva ROC (
                {typeof metrics?.metrics?.roc_auc === "number"
                  ? metrics.metrics.roc_auc.toFixed(4).replace(".", ",")
                  : "OPT16"}
                ), la matriz de confusión, cómo influye la importancia relativa en los
                100 árboles y la trazabilidad de fechas/deltas (2020 → 2025).
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: AVISO CUOTA EECU DEL GRUPO ==================== */}
      {pendingQuotaAction && (
        <div className="gb-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="quota-warn-title">
          <div className="gb-modal gb-modal--warn">
            <div className="gb-modal__head">
              <h2 id="quota-warn-title" className="gb-modal__title">
                ⚠ Aviso: esta acción consumirá cuota EECU del grupo
              </h2>
            </div>
            <p style={{ margin: "0 0 10px", fontSize: 12, lineHeight: 1.55 }}>
              {pendingQuotaAction === "sync"
                ? "Vas a ejecutar «Re-sincronizar caché» en Google Earth Engine (geobot-ancash-2026), lo cual re-entrena los 100 árboles del Random Forest y consume cuota EECU compartida del grupo."
                : "Vas a ejecutar «Exportar Asset 30 m» en Google Earth Engine (geobot-ancash-2026), lo cual recalcula el mapa de 16 variables (OPT16) de todo Áncash y consume cuota EECU compartida del grupo."}
            </p>
            <div className="gb-dl-note" style={{ marginTop: 0 }}>
              Para explorar el mapa, cambiar capas, descargar archivos SIG, evaluar puntos o inspeccionar los árboles{" "}
              <strong>NO necesitas ejecutar esto</strong>.
            </div>
            <div className="gb-modal__actions">
              <button type="button" className="gb-btn" onClick={() => setPendingQuotaAction(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="gb-btn gb-btn--danger"
                onClick={pendingQuotaAction === "sync" ? handleSyncCache : handleExportAsset}
              >
                Sí, continuar y consumir cuota del grupo
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ==================== CHATBOT EN TIEMPO REAL (GEMINI 3.8 FLASH) ==================== */}
      <GeoBotChat
        chatEnabled={Boolean(status?.chat_enabled)}
        evalResult={evalResult}
        selectedLabel={selectedLabel}
      />
    </div>
  );
}
