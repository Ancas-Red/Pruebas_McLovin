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
  available_layers: { key: string; name: string; group: string }[];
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
