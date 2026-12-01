import { API_BASE } from "./client";

export interface GeobotStatus {
  project_id: string;
  assets_prefix: string;
  configured_stack_asset: string;
  ee_initialized: boolean;
  ee_error: string | null;
  precomputed_asset_ready: boolean;
  active_stack_asset: string | null;
  mode: "precomputed_asset" | "gee_live_on_the_fly" | "offline_cache_only";
  cache_loaded: boolean;
  cache_source: string | null;
  trees_synced: boolean;
  trees_available: number;
  model_version?: string;
  n_variables?: number;
  samples_ready?: boolean;
  blocks_ready?: boolean;
  public_readonly?: boolean;
  chat_enabled?: boolean;
  chat_model?: string;
  provinces: string[];
}

export interface FeatureWeight {
  variable: string;
  weight_pct: number;
  importance_raw?: number;
  category?: string;
}

export interface RocPoint {
  threshold: number;
  fpr: number;
  tpr: number;
}

export interface ContrastCase {
  name: string;
  lat: number;
  lon: number;
  susceptibility: number;
  susceptibility_pct: number;
  level: string;
  category_code?: string;
  dist_vias_m?: number;
  dist_hidrica_m?: number;
  lst_c?: number;
}

export interface VariableProvenance {
  variable: string;
  grupo: string;
  fuente: string;
  periodo: string;
  resolucion: string;
  formula_o_delta: string;
}

export interface GeobotMetrics {
  source: string;
  trees_synced: boolean;
  generated_at: string;
  gee_project_id: string;
  sampling_mode?: string;
  oefa_audit_note?: string;
  model_config: {
    algorithm: string;
    number_of_trees: number;
    variables_per_split: number;
    min_leaf_population: number;
    seed: number;
    spatial_block_km: number;
    exclusion_buffer_m: number;
    crs: string;
    scale_m: number;
    n_variables: number;
  };
  dataset: {
    oefa_botaderos: number;
    osm_road_segments: number;
    s2_2025_scenes: number;
    s2_2020_scenes?: number;
    landsat_2025_scenes: number;
    landsat_2020_scenes?: number;
    train_samples: number;
    test_samples: number;
    train_class_0: number;
    train_class_1: number;
    test_class_0: number;
    test_class_1: number;
  };
  metrics: {
    roc_auc: number;
    accuracy_pct: number;
    kappa: number;
    precision_pct: number;
    recall_pct: number;
    specificity_pct: number;
    f1_pct: number;
    confusion_matrix: {
      tn: number;
      fp: number;
      fn: number;
      tp: number;
      matrix: number[][];
    };
  };
  environmental_summary: {
    lst_median_ancash_c?: number;
    lst_oefa_mean_c?: number;
    lst_oefa_anomaly_c?: number;
    oefa_lt_500m_water?: number;
    oefa_lt_500m_water_pct?: number;
  };
  variables_provenance?: VariableProvenance[];
  feature_importance: FeatureWeight[];
  roc_curve: RocPoint[];
  contrast_cases_ancash: ContrastCase[];
  tree_limitations_note: string;
}

export interface TreeNode {
  node_id: number;
  depth: number;
  rule: string;
  feature: string | null;
  operator: string | null;
  threshold: number | null;
  samples: number | null;
  impurity: number | null;
  predicted_class: number | null;
  is_leaf: boolean;
}

export interface GeobotTreeResponse {
  tree_number: number;
  trees_synced: boolean;
  total_trees: number;
  limitations_note?: string;
  message?: string;
  total_nodes?: number;
  leaf_nodes?: number;
  max_depth?: number;
  top_split_features?: { feature: string; splits: number }[];
  nodes: TreeNode[];
  raw_text: string;
}

export interface GeobotTileLayer {
  key: string;
  band: string;
  name: string;
  group: string;
  used_in_rf?: boolean;
  url: string;
  overlay_url?: string;
  overlay_bounds?: [[number, number], [number, number]];
  palette: string[];
  min: number;
  max: number;
  min_label: string;
  mid_label: string;
  max_label: string;
}

export interface GeobotTilesResponse {
  mode: string;
  active_asset: string | null;
  cached_at: string;
  ttl_seconds: number;
  layer_key: string;
  layer: GeobotTileLayer;
  layers: Record<string, GeobotTileLayer>;
  available_layers: { key: string; name: string; group: string; used_in_rf?: boolean }[];
}

export interface NearestDistanceLink {
  type: "vias" | "agua" | "ccpp" | "oefa";
  label: string;
  feature_name: string;
  from: [number, number];
  to: [number, number];
  distance_m: number;
  color: string;
  alert?: string | null;
}

export interface GeobotEvalResult {
  query_type: "point" | "province" | "area";
  area_mode?: "polygon" | "radius";
  area_ha?: number;
  area_km2?: number;
  radius_m?: number | null;
  mode: string;
  model_version?: string;
  n_variables?: number;
  active_asset: string | null;
  has_data: boolean;
  in_ancash?: boolean;
  province: string;
  lat?: number;
  lon?: number;
  utm_18s?: { east_m: number; north_m: number };
  susceptibility?: number;
  susceptibility_pct?: number;
  susceptibility_max_pct?: number;
  susceptibility_min_pct?: number;
  high_risk_area_pct?: number;
  prediction_binary?: number;
  prediction_label?: string;
  risk_level?: string;
  category_code?: string;
  category_range?: string;
  oefa_nearby_100m?: number;
  oefa_status?: string;
  oefa_botaderos_count?: number;
  uso_suelo_code?: number;
  uso_suelo_label?: string;
  variables?: Record<string, number | null>;
  nearest_links?: NearestDistanceLink[];
  message?: string;
}

async function reqJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}/geobot${path}`, {
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      "ngrok-skip-browser-warning": "true",
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }
  if (!res.ok) {
    const msg =
      (data as { detail?: string; message?: string } | null)?.detail ||
      (data as { detail?: string; message?: string } | null)?.message ||
      `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

export const fetchGeobotStatus = () => reqJson<GeobotStatus>("/status");
export const fetchGeobotMetrics = () => reqJson<GeobotMetrics>("/metrics");
export const fetchGeobotTree = (num: number) => reqJson<GeobotTreeResponse>(`/trees/${num}`);
export const fetchGeobotProvinces = () => reqJson<GeoJSON.FeatureCollection>("/geo/provinces");
export const fetchGeobotBotaderos = () => reqJson<GeoJSON.FeatureCollection>("/geo/botaderos");
export const fetchGeobotBlocks = () => reqJson<GeoJSON.FeatureCollection>("/geo/blocks");
export const fetchGeobotSamples = () => reqJson<GeoJSON.FeatureCollection>("/geo/samples");
export const fetchGeobotTiles = (layer = "susceptibilidad", refresh = false) =>
  reqJson<GeobotTilesResponse>(
    `/tiles?layer=${encodeURIComponent(layer)}${refresh ? "&refresh=true" : ""}`
  );
export const fetchGeobotContrastCases = () =>
  reqJson<{ cases: ContrastCase[] }>("/contrast-cases");

export const evaluateGeobot = (body: {
  lat?: number;
  lon?: number;
  utm_east?: number;
  utm_north?: number;
  radius_m?: number;
  polygon?: [number, number][];
  province?: string;
}) =>
  reqJson<GeobotEvalResult>("/evaluate", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const syncGeobotCache = () =>
  reqJson<{ status: string; trees_available: number; roc_auc: number; generated_at: string }>(
    "/sync-cache",
    { method: "POST", body: JSON.stringify({ confirm_quota: true }) }
  );

export const triggerGeobotExport = () =>
  reqJson<{ task_id: string; asset_id: string; state: string; message: string }>("/export-asset", {
    method: "POST",
    body: JSON.stringify({ confirm_quota: true }),
  });

export interface RasterDownloadResponse {
  layer_key: string;
  band: string;
  layer_name: string;
  filename: string;
  crs: string;
  scale_m: number;
  format: string;
  mode: string;
  active_asset: string | null;
  url: string;
}

export const getVectorDownloadUrl = (
  layer: "botaderos_oefa_170" | "provincias_ancash" | "bloques_25km" | "muestras_train_test",
  fmt: "gpkg" | "shp" | "geojson"
) => `${API_BASE}/geobot/download/vector?layer=${encodeURIComponent(layer)}&fmt=${encodeURIComponent(fmt)}`;

export const requestRasterDownload = (layer: string, scale = 100) =>
  reqJson<RasterDownloadResponse>(
    `/download/raster?layer=${encodeURIComponent(layer)}&scale=${encodeURIComponent(String(scale))}`
  );

export interface ClassDispersionStats {
  n: number;
  mean: number;
  std: number;
  variance: number;
  median: number;
  q1: number;
  q3: number;
  iqr: number;
  min: number;
  max: number;
  cv_pct: number;
  above_50_pct: number;
  below_50_pct: number;
}

export interface VariabilityBin {
  x: number;
  range_label: string;
  c0_count: number;
  c1_count: number;
  c0_bell: number;
  c1_bell: number;
}

export interface VariabilityResponse {
  split: "all" | "test" | "train";
  generated_at: string | null;
  active_asset: string | null;
  counts: {
    total: number;
    class_0: number;
    class_1: number;
    total_all: number;
    total_test: number;
    total_train: number;
  };
  class_0: ClassDispersionStats;
  class_1: ClassDispersionStats;
  overall: ClassDispersionStats;
  separation: {
    cohens_d: number;
    mean_gap_pct: number;
    overlap_pct: number;
  };
  bins: VariabilityBin[];
}

export interface TreeOrderRow {
  rank: number;
  variable: string;
  weight_pct: number;
  root_hits: number;
  early_hits: number;
  trees_used: number;
  trees_omitted: number;
  total_splits: number;
  avg_depth: number;
  avg_first_depth: number;
  tier: "raiz" | "ajuste" | "raro";
  tier_label: string;
}

export interface TreeOrderResponse {
  total_trees: number;
  total_splits: number;
  pearson_weight_vs_trees: number;
  variables: TreeOrderRow[];
}

export const fetchGeobotVariability = (split: "all" | "test" | "train" = "all") =>
  reqJson<VariabilityResponse>(`/variability?split=${encodeURIComponent(split)}`);

export const fetchGeobotTreeOrder = () => reqJson<TreeOrderResponse>("/tree-order");

export interface GeobotChatResponse {
  reply: string;
  interaction_id: string | null;
  model: string;
}

export const sendGeobotChat = (body: {
  message: string;
  previous_interaction_id?: string | null;
  eval_context?: Record<string, unknown> | null;
}) =>
  reqJson<GeobotChatResponse>("/chat", {
    method: "POST",
    body: JSON.stringify(body),
  });

// ==================== NUEVOS ENDPOINTS OPT16 / EXPERIMENTOS ====================

export type ModelStatus =
  | "OPERATIVO_EN_RAILWAY"
  | "CANDIDATO_RESPALDO_EVALUADO"
  | "CANDIDATO_PRIORITARIO_PENDIENTE_01DIC"
  | "EXPERIMENTAL_EVALUADO";

export interface ModelRegistryEntry {
  id: "REF17" | "OPT16" | "ATL17" | "E04" | "A0434" | "E34" | string;
  nombre: string;
  n_vars: number;
  estado: ModelStatus;
  motor_oficial: string;
  asset_gee: string | null;
  cumple_ga144_grupos: boolean;
  notas: string;
}

export interface ModelRegistryResponse {
  version_paquete: string;
  fecha_generacion: string;
  proyecto_gee: string;
  modelos: ModelRegistryEntry[];
}

export interface VariableCatalogItem {
  N: number;
  Nombre_Tecnico: string;
  Nombre_Descriptivo: string;
  Categoria: string;
  Definicion: string;
  Unidad: string;
  Fuente: string;
  ID_Producto: string;
  Periodo: string;
  Resolucion_Nativa: string;
  Resolucion_Procesamiento: string;
  Formula: string;
  Procedimiento_Calculo: string;
  Justificacion_Ambiental: string;
  Limitaciones: string;
  Importancia_Permutacion_OPT16: number | null;
  Frecuencia_Top50_de_1000: number | null;
  Estado_General: string;
  En_REF17: boolean;
  En_E04: boolean;
  En_OPT16: boolean;
  En_ATL17_Propuesto: boolean;
  En_A0434: boolean;
}

export interface VariableCatalogResponse {
  total_candidatas_evaluadas: number;
  total_propuestas_pendientes: number;
  variables: VariableCatalogItem[];
}

export interface ExperimentRow {
  id: string;
  lote: "50_Iniciales" | "1000_Avanzadas" | "5_Optimizacion_E04" | string;
  n_vars: number;
  cv_rocauc: number;
  cv_f1: number;
  cv_error: number;
  pareto: boolean;
}

export interface ExperimentsSummaryResponse {
  resumen_global: {
    provincias: number;
    botaderos_oefa: number;
    pseudoausencias: number;
    muestras_totales: number;
    train: number;
    test_historico: number;
    bloques_25km: number;
    variables_originales: number;
    variables_candidatas: number;
    variables_propuestas_pendientes: number;
    configuraciones_iniciales: number;
    configuraciones_avanzadas: number;
    configuraciones_e04_nuevas: number;
    configuraciones_unicas_totales: number;
    algoritmos_evaluados: number;
    evaluaciones_finalistas_x_algos: number;
    modelos_comparacion_equivalente: number;
    variantes_e04: number;
  };
  configuraciones_1055: ExperimentRow[];
}

export interface AlgorithmEvalRow {
  Rank_80: number;
  Finalista: string;
  N_Vars: number;
  Algoritmo: string;
  Dev_ROCAUC: number;
  Dev_Error_Rate: number;
  Full_ROCAUC: number;
  Full_ROCAUC_SD: number;
  Full_PRAUC: number;
  Full_Error_Rate: number;
  Full_F1: number;
  Full_BalAcc: number;
  Full_Kappa: number;
  Full_MCC: number;
}

export interface AlgorithmComparisonResponse {
  total_evaluaciones: number;
  algoritmos: number;
  finalistas: number;
  evaluaciones: AlgorithmEvalRow[];
}

export interface CollinearityResponse {
  pares_criticos_eliminados: {
    par: [string, string];
    pearson_r: number;
    accion: string;
  }[];
  resumen_antes_despues: Record<
    string,
    {
      max_pearson_abs: number | null;
      max_vif: number | null;
      nota_vif: string;
    }
  >;
  vif_individual: {
    Variable: string;
    VIF_E04_18V: number | null;
    VIF_OPT16_16V: string;
  }[];
}

export interface ProtocolGeeMetric {
  accuracy: number;
  error_rate: number;
  roc_auc: number;
  f1: number;
  kappa: number;
  precision: number;
  recall: number;
  specificity: number;
  cm: number[][];
  fuente: string;
}

export interface ProtocolPythonMetric {
  N_Vars: number | null;
  Hist73_ROCAUC: number | null;
  Hist73_Acc: number | null;
  Hist73_Error: number | null;
  Hist73_F1: number | null;
  Hist73_Kappa: number | null;
  Hist73_MCC: number | null;
  Hist73_Sens: number | null;
  Hist73_Spec: number | null;
  Hist73_PRAUC: number | null;
  Hist73_BalAcc: number | null;
  Hist73_CM: string | null;
  DevCV5_ROCAUC: number | null;
  FullCV5_ROCAUC: number | null;
  Nested5x4_ROCAUC: number | null;
  Nested5x4_Error: number | null;
  Nested5x4_SD: number | null;
  Max_VIF: number | null;
  Max_Corr_Abs: number | null;
  Runtime_s: number | null;
}

export interface ModelMetricsProtocolsResponse {
  nota_rigor: string;
  particion: {
    total: number;
    presencias: number;
    pseudoausencias: number;
    train: number;
    test_historico: number;
    bloques_25km_total: number;
    bloques_train: number;
    bloques_test: number;
  };
  motores_separados: {
    GEE_smileRandomForest: Record<string, ProtocolGeeMetric | null>;
    Python_local_RF_equivalente: Record<string, ProtocolPythonMetric | null>;
  };
  curvas_roc_test_historico_python: Record<string, { fpr: number; tpr: number }[]>;
}

export const fetchGeobotModelRegistry = () => reqJson<ModelRegistryResponse>("/models/registry");
export const fetchGeobotExperimentsSummary = () => reqJson<ExperimentsSummaryResponse>("/experiments/summary");
export const fetchGeobotAlgorithms = () => reqJson<AlgorithmComparisonResponse>("/experiments/algorithms");
export const fetchGeobotVariableCatalog = () => reqJson<VariableCatalogResponse>("/variables/catalog");
export const fetchGeobotCollinearity = () => reqJson<CollinearityResponse>("/collinearity");
export const fetchGeobotMetricsProtocols = () => reqJson<ModelMetricsProtocolsResponse>("/metrics/protocols");
