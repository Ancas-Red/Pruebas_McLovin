# Graph Report - GeoBot_Ancash_Web  (2026-12-26)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1294 nodes · 3040 edges · 80 communities (61 shown, 19 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 17 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `21b9ee6b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 65
- Community 66
- Community 68
- Community 69

## God Nodes (most connected - your core abstractions)
1. `MapTool()` - 59 edges
2. `GeoBotAncash()` - 31 edges
3. `run_pipeline()` - 26 edges
4. `react` - 26 edges
5. `reqJson()` - 23 edges
6. `simulate_spread_48h()` - 20 edges
7. `ApiError` - 19 edges
8. `TerritoryType` - 19 edges
9. `ControlRail()` - 19 edges
10. `SpreadRail()` - 18 edges

## Surprising Connections (you probably didn't know these)
- `test_global_sentinel2_savi_integration_and_fallback()` --calls--> `simulate_spread_48h()`  [EXTRACTED]
  tests/test_spread_model.py → src/analytics/spread_model.py
- `test_simulate_48h_and_exports()` --calls--> `simulate_spread_48h()`  [EXTRACTED]
  tests/test_spread_model.py → src/analytics/spread_model.py
- `test_historical_anomaly_mad_zero_and_estimated()` --calls--> `attach_historical_anomalies()`  [EXTRACTED]
  tests/test_analytics.py → src/analytics/anomalies.py
- `test_sensor_comparison_never_sums_counts()` --calls--> `build_sensor_comparisons()`  [EXTRACTED]
  tests/test_analytics.py → src/analytics/sensor_comparison.py
- `test_cloud_filter_under_30_percent()` --calls--> `build_daily_records()`  [EXTRACTED]
  tests/acceptance/test_mvp_acceptance.py → src/analytics/metrics.py

## Import Cycles
- None detected.

## Communities (80 total, 19 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.07
Nodes (54): ApiError, fetchActivity(), fetchHotspots(), fetchMetadata(), fetchSensorComparison(), fetchSummary(), fetchTerritories(), fetchTerritoryMetrics() (+46 more)

### Community 1 - "Community 1"
Cohesion: 0.08
Nodes (43): apiUrl(), CalendarItem, daysInMonth(), exportCsvUrl(), fetchCalendar(), fetchRealtimeArea(), fetchReverseGeocode(), hasUsableMetadata() (+35 more)

### Community 2 - "Community 2"
Cohesion: 0.08
Nodes (44): BackendState, RealtimeAreaResponse, ReverseGeocodeLocation, Origin, Classification, CLASSIFICATION_LABELS, METRIC_LABELS, MetricItem (+36 more)

### Community 3 - "Community 3"
Cohesion: 0.06
Nodes (44): ACTIVITY_METRICS, ActivityMetric, ActivitySummary, ANOMALY_LABELS, ApiErrorBody, ApiErrorCode, COMPARISON_LABELS, ComparisonStatus (+36 more)

### Community 4 - "Community 4"
Cohesion: 0.05
Nodes (4): test_realtime_area_public_firms_fallback_and_disable_flag(), test_reverse_geocode_normalizes_country_region_province_city(), _collect_tree_features(), TestGeoBotOPT16Audit

### Community 5 - "Community 5"
Cohesion: 0.10
Nodes (28): _build_local_overlay_payload(), _ensure_opt16_eval_payload(), _ensure_tiles_used_in_rf(), geobot_blocks_geojson(), geobot_botaderos_geojson(), geobot_collinearity(), geobot_contrast_cases(), geobot_download_catalog() (+20 more)

### Community 6 - "Community 6"
Cohesion: 0.11
Nodes (17): build_blob_url(), _content_type_for(), download_processed_snapshot(), main(), resolve_blob_base_url(), upload_directory_blobs(), _confidence_bucket(), main() (+9 more)

### Community 7 - "Community 7"
Cohesion: 0.13
Nodes (32): ActivityQuery, ActivityResponse, addDays(), availablePeriodsForSensor(), CalendarResponse, getBackendState(), isoDate(), MetricQuery (+24 more)

### Community 8 - "Community 8"
Cohesion: 0.16
Nodes (20): build_feature_stack_and_training(), _build_nearest_links(), _classify_category(), _ee_nearest_feature_info(), evaluate_area(), evaluate_point(), evaluate_province(), get_active_stack_image() (+12 more)

### Community 9 - "Community 9"
Cohesion: 0.08
Nodes (29): react-dom, recharts, @types/leaflet, @types/react, @types/react-dom, typescript, vite, @vitejs/plugin-react (+21 more)

### Community 10 - "Community 10"
Cohesion: 0.12
Nodes (23): DUSK_PAL, Globe(), drawOrbit(), drawSat(), frame(), orbPt(), resize(), LAND_PAL (+15 more)

### Community 11 - "Community 11"
Cohesion: 0.11
Nodes (24): McTropicCoder(), PhaseEngines(), Props, TechTerminal(), PHASE1_TREE_GATES, PHASE2_SPREAD_STEPS, PhaseGate, PhasePhysicalStep (+16 more)

### Community 12 - "Community 12"
Cohesion: 0.08
Nodes (10): attach_historical_anomalies(), build_sensor_comparisons(), test_calendar_endpoint_and_anomaly_baseline_years(), test_cloud_filter_under_30_percent(), test_decision_tree_n0_to_n3b_and_150m_water_buffer_attenuation(), test_no_cross_sensor_summing(), test_no_spread_prediction_language_on_phase1_endpoints(), test_province_and_hydro_unit_separation() (+2 more)

### Community 13 - "Community 13"
Cohesion: 0.11
Nodes (23): NO_OBSERVATION, CalendarStrip(), clampPanelHeight(), defaultPanelHeight(), M_FULL, M_SHORT, MonthRow(), CalendarTerrain3D() (+15 more)

### Community 14 - "Community 14"
Cohesion: 0.15
Nodes (15): _build_geopackage_bytes(), _build_shapefile_zip(), _ensure_closed_ring(), export_vector_utm18s(), _geom_bbox(), _collect(), _gpkg_geom_blob(), _orient_ring() (+7 more)

### Community 15 - "Community 15"
Cohesion: 0.11
Nodes (21): react, Drawer(), Props, Lightbox(), Props, Props, areaAt(), cardinal() (+13 more)

### Community 16 - "Community 16"
Cohesion: 0.10
Nodes (8): health(), serve_frontend(), _build_summary_provenance(), _date_in_ranges(), load_json(), _period_in_ranges(), root_probe(), _territory_centroid_and_geom()

### Community 17 - "Community 17"
Cohesion: 0.08
Nodes (24): API_BASE, AlgorithmEvalRow, ClassDispersionStats, ContrastCase, ExperimentRow, FeatureWeight, GeobotChatResponse, GeobotStatus (+16 more)

### Community 18 - "Community 18"
Cohesion: 0.16
Nodes (10): build_spread_forecast_payload(), _compass_label(), export_all_phase2_products(), export_animation_gif_mp4(), export_impact_infographics(), _load_territory_feature(), _plot_geom_boundary(), run_phase2_pipeline() (+2 more)

### Community 19 - "Community 19"
Cohesion: 0.15
Nodes (12): _bilinear_resize(), build_territory_grids(), compute_savi(), _fbm_grid(), _fetch_open_meteo_dem_grid(), _fetch_planetary_computer_savi_grid(), _read_band(), _sign() (+4 more)

### Community 20 - "Community 20"
Cohesion: 0.15
Nodes (20): initials(), Member, TEAM, BatchRevealOptions, RevealContext, revealFooterFirstIfJumping(), revealSectionBatch(), triggerReveal() (+12 more)

### Community 21 - "Community 21"
Cohesion: 0.09
Nodes (21): AlgorithmComparisonResponse, CollinearityResponse, ExperimentsSummaryResponse, GeobotMetrics, GeobotTileLayer, ModelRegistryResponse, TreeOrderResponse, VariableCatalogResponse (+13 more)

### Community 22 - "Community 22"
Cohesion: 0.15
Nodes (21): evaluateGeobot(), fetchGeobotAlgorithms(), fetchGeobotBlocks(), fetchGeobotBotaderos(), fetchGeobotCollinearity(), fetchGeobotContrastCases(), fetchGeobotExperimentsSummary(), fetchGeobotMetricsProtocols() (+13 more)

### Community 23 - "Community 23"
Cohesion: 0.12
Nodes (13): handleBrowserGif(), SATELLITE_TILES, encodeGif(), GifFrame, lzwEncode(), buildPalette(), CUBE_LEVELS, cubeIndex() (+5 more)

### Community 24 - "Community 24"
Cohesion: 0.16
Nodes (20): clusterHotspotsIntoEnclosures(), convexHullLatLon(), distanceKm(), enclosurePolygonLatLon(), featureCentroid(), featureOuterRings(), GeoJsonPolygonLike, offsetLatLon() (+12 more)

### Community 25 - "Community 25"
Cohesion: 0.16
Nodes (11): _bbox_of_coords(), build_hotspots_geojson(), _IndexedRing, main(), map_firms_sensor(), _parse_confidence(), _parse_float(), _point_in_polygon_rings() (+3 more)

### Community 26 - "Community 26"
Cohesion: 0.16
Nodes (16): ISOCHRONE_STEPS_H, fbm(), hash2(), headRos(), lengthToBreadth(), MinHeap, moistureFactor(), rampColor() (+8 more)

### Community 27 - "Community 27"
Cohesion: 0.17
Nodes (11): build_metadata(), _contiguous_date_ranges(), _has_any_env_value(), _is_useful_daily_record(), _load_province_landcover_from_districts(), _load_static_terrain(), _load_verified_dates(), main() (+3 more)

### Community 28 - "Community 28"
Cohesion: 0.25
Nodes (18): ApiError, check_date(), check_date_syntax(), check_period_syntax(), check_sensor(), check_type(), find_territory(), health() (+10 more)

### Community 29 - "Community 29"
Cohesion: 0.13
Nodes (10): _dedupe_place_parts(), _fetch_open_meteo_current(), _fetch_open_meteo_dem_slope_py(), _fetch_open_meteo_wind_for_date(), realtime_area(), _realtime_enabled(), reverse_geocode(), _reverse_geocode_coords() (+2 more)

### Community 30 - "Community 30"
Cohesion: 0.18
Nodes (9): aggregate_daily_env_monthly(), build_daily_records(), _iter_dates(), parse_float(), parse_int(), summarize_monthly_activity(), _weighted_and_arithmetic_mean(), test_fixtures_vs_processed_separation() (+1 more)

### Community 31 - "Community 31"
Cohesion: 0.18
Nodes (15): SiteFooter(), CONV_CATEGORIES, CONV_GATES, CONV_GLOSSARY, CONV_STANDARDS, ConvCategory, ConvGate, ConvIconKey (+7 more)

### Community 32 - "Community 32"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+9 more)

### Community 33 - "Community 33"
Cohesion: 0.22
Nodes (11): comparison_rows(), conditions_rows(), daily_rows(), envelope(), main(), max_streak(), metadata(), summary_rows() (+3 more)

### Community 34 - "Community 34"
Cohesion: 0.14
Nodes (8): _date_has_live_firms_fallback(), _fetch_firms_historical_day(), _fetch_firms_historical_points(), _fetch_firms_historical_range(), _is_low_confidence_row(), _territory_bbox(), _walk(), _territory_geometry()

### Community 35 - "Community 35"
Cohesion: 0.34
Nodes (10): run_pipeline(), _write_json(), test_dem_epoch_separation_with_static_terrain(), test_end_to_end_pipeline_with_temp_dirs(), test_hotspots_geojson_spatial_filter(), test_metadata_excludes_unrecorded_and_cloudy_boundary_days_and_months(), test_metadata_metrics_and_environmental_sources(), test_processed_territories_geojson_contract() (+2 more)

### Community 36 - "Community 36"
Cohesion: 0.13
Nodes (14): key, sync, value, services, autoDeploy, branch, dockerfilePath, envVars (+6 more)

### Community 37 - "Community 37"
Cohesion: 0.24
Nodes (12): cardinal(), COMPASS, drawGrid(), greenRamp(), greyRamp(), panelFrame(), rampBar(), renderSpreadReport() (+4 more)

### Community 38 - "Community 38"
Cohesion: 0.24
Nodes (9): ChatRequest, EvaluateRequest, geobot_chat_endpoint(), geobot_evaluate(), geobot_export_asset(), geobot_sync_cache(), QuotaConfirmRequest, _require_admin_in_readonly() (+1 more)

### Community 39 - "Community 39"
Cohesion: 0.23
Nodes (5): main(), _round_coords(), main(), _round_coords(), _simplify_feature_geometry()

### Community 40 - "Community 40"
Cohesion: 0.28
Nodes (7): length_to_breadth(), slope_factor(), compute_tree_decision_order(), compute_variability_stats(), _normal_pdf(), _percentile(), _summarize_values()

### Community 41 - "Community 41"
Cohesion: 0.15
Nodes (9): computePopoverGeometry(), MAP_TOUR_STEPS, Placement, Props, SpotlightRect, SPREAD_TOUR_STEPS, TOUR_STORAGE_KEY, TourPhase (+1 more)

### Community 42 - "Community 42"
Cohesion: 0.23
Nodes (10): Compact(), Full(), Logo(), Props, DECK_CARDS, McTropicReader(), ShuffleCard, OrbitalLoader() (+2 more)

### Community 43 - "Community 43"
Cohesion: 0.20
Nodes (6): _collect_firms_public_area(), _fetch_firms_public_source(), _fetch_firms_source(), _fetch_firms_source_cached(), _firms_row_to_feature(), _run_area_firms()

### Community 44 - "Community 44"
Cohesion: 0.24
Nodes (4): assess_conditions(), _compute_seasonal_quantiles(), _percentile(), test_decision_tree_branches_and_missing_gate()

### Community 45 - "Community 45"
Cohesion: 0.31
Nodes (10): Basemap, lat2y(), loadImage(), lon2x(), LonLatBounds, pickZoom(), RELIEF_TILES, stitchBasemap() (+2 more)

### Community 46 - "Community 46"
Cohesion: 0.27
Nodes (4): _build_isochrones_geojson(), _fetch_open_meteo_hourly(), get_hourly_wind_series(), simulate_spread_48h()

### Community 47 - "Community 47"
Cohesion: 0.28
Nodes (4): add_cache_header(), api_error_handler(), unhandled_error_handler(), validation_error_handler()

### Community 48 - "Community 48"
Cohesion: 0.28
Nodes (5): export_qgis_shapefiles(), main(), test_global_sentinel2_savi_integration_and_fallback(), test_phase2_api_endpoints(), test_simulate_48h_and_exports()

### Community 49 - "Community 49"
Cohesion: 0.29
Nodes (3): leaflet, leaflet@^1.9.4, App()

### Community 50 - "Community 50"
Cohesion: 0.39
Nodes (4): ask_geobot_chat(), _build_system_instruction(), is_chat_configured(), _load_opt16_ai_context()

### Community 51 - "Community 51"
Cohesion: 0.29
Nodes (6): _closest_point_on_geojson_geom(), _check_pt(), _check_ring_or_line(), _closest_point_on_segment_xy(), _get_utm_transformers(), utm18s_to_wgs84()

### Community 52 - "Community 52"
Cohesion: 0.38
Nodes (3): export_csv(), _parse_firms_csv_tuples(), test_null_never_becomes_zero_and_csv_preserves_empty_nulls()

### Community 53 - "Community 53"
Cohesion: 0.29
Nodes (3): _contiguous_date_ranges(), _is_useful_daily_record(), _reconcile_metadata_with_daily()

### Community 54 - "Community 54"
Cohesion: 0.33
Nodes (6): GeobotEvalResult, sendGeobotChat(), ChatMsg, GeoBotChat(), sendMessage(), STARTER_PROMPTS

### Community 55 - "Community 55"
Cohesion: 0.43
Nodes (4): Props, parse(), Route, useRoute()

### Community 56 - "Community 56"
Cohesion: 0.40
Nodes (5): DockBar(), DockItem, Icon(), IconName, Props

### Community 57 - "Community 57"
Cohesion: 0.33
Nodes (5): LineKind, SessionId, SESSIONS, TermLine, TermSession

### Community 58 - "Community 58"
Cohesion: 0.40
Nodes (3): build_and_save_model_cache(), generate_spatial_blocks_geojson(), _collect_xy()

### Community 60 - "Community 60"
Cohesion: 0.67
Nodes (3): _dispatch_spread_request(), spread_export(), spread_simulate()

### Community 61 - "Community 61"
Cohesion: 0.50
Nodes (4): fetchGeobotMetrics(), fetchGeobotStatus(), syncGeobotCache(), handleSyncCache()

## Knowledge Gaps
- **19 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Community 15` to `Community 2`, `Community 7`, `Community 9`, `Community 10`, `Community 11`, `Community 13`, `Community 20`, `Community 21`, `Community 31`, `Community 41`, `Community 42`, `Community 49`, `Community 54`, `Community 55`, `Community 57`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.06994047619047619 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.08220211161387632 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.07678075855689177 - nodes in this community are weakly interconnected._
- **Should `Community 3` be split into smaller, more focused modules?**
  _Cohesion score 0.057971014492753624 - nodes in this community are weakly interconnected._
- **Should `Community 4` be split into smaller, more focused modules?**
  _Cohesion score 0.045454545454545456 - nodes in this community are weakly interconnected._
- **Should `Community 5` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._