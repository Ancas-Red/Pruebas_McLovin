# Graph Report - Pruebas_McLovin  (2026-12-28)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1045 nodes · 2469 edges · 64 communities (52 shown, 12 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 12 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `50f5b470`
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

## God Nodes (most connected - your core abstractions)
1. `MapTool()` - 61 edges
2. `run_pipeline()` - 26 edges
3. `react` - 25 edges
4. `simulate_spread_48h()` - 20 edges
5. `TerritoryType` - 19 edges
6. `ControlRail()` - 19 edges
7. `SpreadRail()` - 18 edges
8. `Sensor` - 16 edges
9. `compilerOptions` - 16 edges
10. `DailyRow` - 15 edges

## Surprising Connections (you probably didn't know these)
- `test_global_sentinel2_savi_integration_and_fallback()` --calls--> `simulate_spread_48h()`  [EXTRACTED]
  tests/test_spread_model.py → src/analytics/spread_model.py
- `test_simulate_48h_and_exports()` --calls--> `simulate_spread_48h()`  [EXTRACTED]
  tests/test_spread_model.py → src/analytics/spread_model.py
- `test_compute_savi_range_and_behavior()` --calls--> `compute_savi()`  [EXTRACTED]
  tests/test_spread_model.py → src/analytics/spread_model.py
- `test_hotspots_geojson_spatial_filter()` --calls--> `write_hotspots_geojson()`  [EXTRACTED]
  tests/test_analytics.py → src/analytics/hotspots_geojson.py
- `test_fixtures_vs_processed_separation()` --calls--> `build_metadata()`  [EXTRACTED]
  tests/acceptance/test_mvp_acceptance.py → src/analytics/run_pipeline.py

## Import Cycles
- None detected.

## Communities (64 total, 12 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.06
Nodes (43): apiUrl(), exportCsvUrl(), fetchCalendar(), fetchRealtimeArea(), fetchReverseGeocode(), postSpreadSimulate(), probeBackend(), qs() (+35 more)

### Community 1 - "Community 1"
Cohesion: 0.05
Nodes (45): ACTIVITY_METRICS, ActivityMetric, ActivitySummary, ANOMALY_LABELS, ApiErrorBody, ApiErrorCode, COMPARISON_LABELS, ComparisonStatus (+37 more)

### Community 2 - "Community 2"
Cohesion: 0.09
Nodes (34): Classification, CLASSIFICATION_LABELS, METRIC_LABELS, MetricItem, SENSOR_META, anchorFor(), BASE_LAYERS, BaseLayerId (+26 more)

### Community 3 - "Community 3"
Cohesion: 0.10
Nodes (32): SensorSignal, SignalStatus, TerritoryFeature, boxOf(), conditionsOfPeriod(), dailyRow(), DEFAULT_TERRITORY, demSourceForYear() (+24 more)

### Community 4 - "Community 4"
Cohesion: 0.10
Nodes (17): build_blob_url(), _content_type_for(), download_processed_snapshot(), main(), resolve_blob_base_url(), upload_directory_blobs(), _confidence_bucket(), main() (+9 more)

### Community 5 - "Community 5"
Cohesion: 0.12
Nodes (32): addDays(), availablePeriodsForSensor(), CalendarItem, daysInMonth(), Health, inRanges(), isAnalysisDateAvailable(), isDateAvailable() (+24 more)

### Community 6 - "Community 6"
Cohesion: 0.14
Nodes (30): ActivityQuery, ActivityResponse, CalendarResponse, getBackendState(), MetricQuery, SummaryQuery, DailyRow, HotspotFeature (+22 more)

### Community 8 - "Community 8"
Cohesion: 0.12
Nodes (23): DUSK_PAL, Globe(), drawOrbit(), drawSat(), frame(), orbPt(), resize(), LAND_PAL (+15 more)

### Community 9 - "Community 9"
Cohesion: 0.16
Nodes (22): ApiError, fetchActivity(), fetchHotspots(), fetchMetadata(), fetchSensorComparison(), fetchSummary(), fetchTerritories(), fetchTerritoryMetrics() (+14 more)

### Community 10 - "Community 10"
Cohesion: 0.14
Nodes (13): _bilinear_resize(), _build_isochrones_geojson(), build_territory_grids(), compute_savi(), _fbm_grid(), _fetch_open_meteo_dem_grid(), _fetch_planetary_computer_savi_grid(), _read_band() (+5 more)

### Community 11 - "Community 11"
Cohesion: 0.14
Nodes (15): BackendState, App(), Props, SiteFooter(), NavContext, Props, SiteNav(), STATE (+7 more)

### Community 12 - "Community 12"
Cohesion: 0.12
Nodes (22): McTropicCoder(), PhaseEngines(), Props, PHASE1_TREE_GATES, PHASE2_SPREAD_STEPS, PhaseGate, PhasePhysicalStep, PIPELINE_STAGES (+14 more)

### Community 13 - "Community 13"
Cohesion: 0.08
Nodes (23): runs-on, steps, concurrency, cancel-in-progress, group, PYTHONUTF8, jobs, build-graph (+15 more)

### Community 14 - "Community 14"
Cohesion: 0.12
Nodes (19): API_BASE, Drawer(), Props, Lightbox(), Props, areaAt(), cardinal(), COMPASS (+11 more)

### Community 15 - "Community 15"
Cohesion: 0.15
Nodes (20): initials(), Member, TEAM, BatchRevealOptions, RevealContext, revealFooterFirstIfJumping(), revealSectionBatch(), triggerReveal() (+12 more)

### Community 16 - "Community 16"
Cohesion: 0.12
Nodes (13): handleBrowserGif(), encodeGif(), GifFrame, lzwEncode(), INFERNO, buildPalette(), CUBE_LEVELS, cubeIndex() (+5 more)

### Community 17 - "Community 17"
Cohesion: 0.16
Nodes (11): _bbox_of_coords(), build_hotspots_geojson(), _IndexedRing, main(), map_firms_sensor(), _parse_confidence(), _parse_float(), _point_in_polygon_rings() (+3 more)

### Community 18 - "Community 18"
Cohesion: 0.16
Nodes (12): build_metadata(), _contiguous_date_ranges(), _has_any_env_value(), _is_useful_daily_record(), _load_province_landcover_from_districts(), _load_static_terrain(), _load_verified_dates(), main() (+4 more)

### Community 19 - "Community 19"
Cohesion: 0.16
Nodes (9): aggregate_daily_env_monthly(), build_daily_records(), _iter_dates(), parse_float(), parse_int(), summarize_monthly_activity(), _weighted_and_arithmetic_mean(), test_fixtures_vs_processed_separation() (+1 more)

### Community 20 - "Community 20"
Cohesion: 0.10
Nodes (7): _aggregate_env_metric_for_period(), _build_summary_data_quality(), _build_summary_provenance(), _date_in_ranges(), _period_in_ranges(), root_probe(), _territory_centroid_and_geom()

### Community 21 - "Community 21"
Cohesion: 0.30
Nodes (18): check_date(), check_date_syntax(), check_period_syntax(), check_sensor(), check_type(), export_csv(), find_territory(), health() (+10 more)

### Community 22 - "Community 22"
Cohesion: 0.14
Nodes (18): @types/leaflet, @types/react, @types/react-dom, typescript, vite, @vitejs/plugin-react, description, devDependencies (+10 more)

### Community 23 - "Community 23"
Cohesion: 0.17
Nodes (15): ISOCHRONE_STEPS_H, fbm(), hash2(), headRos(), lengthToBreadth(), MinHeap, moistureFactor(), rampColor() (+7 more)

### Community 24 - "Community 24"
Cohesion: 0.19
Nodes (9): build_spread_forecast_payload(), _compass_label(), export_all_phase2_products(), export_animation_gif_mp4(), export_impact_infographics(), _load_territory_feature(), _plot_geom_boundary(), run_phase2_pipeline() (+1 more)

### Community 25 - "Community 25"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+9 more)

### Community 26 - "Community 26"
Cohesion: 0.13
Nodes (7): attach_historical_anomalies(), test_calendar_endpoint_and_anomaly_baseline_years(), test_cloud_filter_under_30_percent(), test_no_spread_prediction_language_on_phase1_endpoints(), test_null_never_becomes_zero_and_csv_preserves_empty_nulls(), test_province_and_hydro_unit_separation(), test_historical_anomaly_mad_zero_and_estimated()

### Community 27 - "Community 27"
Cohesion: 0.15
Nodes (8): _date_has_live_firms_fallback(), _fetch_firms_historical_day(), _fetch_firms_historical_points(), _fetch_firms_historical_range(), _is_low_confidence_row(), _territory_bbox(), _walk(), _territory_geometry()

### Community 28 - "Community 28"
Cohesion: 0.30
Nodes (10): run_pipeline(), load_json(), test_dem_epoch_separation_with_static_terrain(), test_end_to_end_pipeline_with_temp_dirs(), test_hotspots_geojson_spatial_filter(), test_metadata_excludes_unrecorded_and_cloudy_boundary_days_and_months(), test_metadata_metrics_and_environmental_sources(), test_processed_territories_geojson_contract() (+2 more)

### Community 29 - "Community 29"
Cohesion: 0.19
Nodes (11): react, Compact(), Full(), Logo(), Props, DECK_CARDS, McTropicReader(), ShuffleCard (+3 more)

### Community 30 - "Community 30"
Cohesion: 0.23
Nodes (13): stitchBasemap(), cardinal(), COMPASS, drawGrid(), greenRamp(), greyRamp(), panelFrame(), rampBar() (+5 more)

### Community 31 - "Community 31"
Cohesion: 0.24
Nodes (11): comparison_rows(), conditions_rows(), daily_rows(), envelope(), main(), max_streak(), metadata(), summary_rows() (+3 more)

### Community 32 - "Community 32"
Cohesion: 0.21
Nodes (13): CONV_CATEGORIES, CONV_GATES, CONV_GLOSSARY, CONV_STANDARDS, ConvCategory, ConvGate, ConvIconKey, ConvStandard (+5 more)

### Community 33 - "Community 33"
Cohesion: 0.22
Nodes (5): main(), _round_coords(), main(), _round_coords(), _simplify_feature_geometry()

### Community 34 - "Community 34"
Cohesion: 0.20
Nodes (6): length_to_breadth(), simulate_spread_48h(), slope_factor(), _fetch_open_meteo_dem_slope_py(), _run_lightweight_global_spread(), _run_phase2_simulation()

### Community 35 - "Community 35"
Cohesion: 0.17
Nodes (3): build_sensor_comparisons(), test_no_cross_sensor_summing(), test_sensor_comparison_never_sums_counts()

### Community 36 - "Community 36"
Cohesion: 0.18
Nodes (7): _collect_firms_public_area(), _dedupe_place_parts(), _fetch_open_meteo_current(), _fetch_open_meteo_wind_for_date(), realtime_area(), _reverse_geocode_coords(), _select_firms_public_region()

### Community 37 - "Community 37"
Cohesion: 0.19
Nodes (6): _fetch_firms_public_source(), _fetch_firms_source(), _fetch_firms_source_cached(), _firms_row_to_feature(), _parse_firms_csv_tuples(), _run_area_firms()

### Community 38 - "Community 38"
Cohesion: 0.19
Nodes (5): assess_conditions(), _compute_seasonal_quantiles(), _percentile(), test_decision_tree_n0_to_n3b_and_150m_water_buffer_attenuation(), test_decision_tree_branches_and_missing_gate()

### Community 39 - "Community 39"
Cohesion: 0.23
Nodes (6): export_qgis_shapefiles(), get_hourly_wind_series(), main(), test_global_sentinel2_savi_integration_and_fallback(), test_phase2_api_endpoints(), test_simulate_48h_and_exports()

### Community 40 - "Community 40"
Cohesion: 0.24
Nodes (5): add_cache_header(), api_error_handler(), ApiError, unhandled_error_handler(), validation_error_handler()

### Community 41 - "Community 41"
Cohesion: 0.31
Nodes (9): isUnobserved(), CalendarStrip(), clampPanelHeight(), defaultPanelHeight(), M_FULL, M_SHORT, MonthRow(), CalendarTerrain3D() (+1 more)

### Community 42 - "Community 42"
Cohesion: 0.24
Nodes (9): catmullRom(), HoveredVertex, M_FULL, M_SHORT, Props, Pt3, sampleGrid(), MonthCell (+1 more)

### Community 43 - "Community 43"
Cohesion: 0.29
Nodes (10): Basemap, lat2y(), loadImage(), lon2x(), LonLatBounds, pickZoom(), RELIEF_TILES, SATELLITE_TILES (+2 more)

### Community 44 - "Community 44"
Cohesion: 0.22
Nodes (3): _fetch_open_meteo_hourly(), head_ros_m_min(), moisture_factor()

### Community 45 - "Community 45"
Cohesion: 0.29
Nodes (5): _dispatch_spread_request(), _realtime_enabled(), reverse_geocode(), spread_export(), spread_simulate()

### Community 46 - "Community 46"
Cohesion: 0.25
Nodes (8): leaflet, react-dom, recharts, dependencies, leaflet@^1.9.4, react@^18.3.1, react-dom@^18.3.1, recharts@^2.12.7

### Community 47 - "Community 47"
Cohesion: 0.25
Nodes (6): LineKind, SessionId, SESSIONS, TechTerminal(), TermLine, TermSession

### Community 48 - "Community 48"
Cohesion: 0.29
Nodes (3): _contiguous_date_ranges(), _is_useful_daily_record(), _reconcile_metadata_with_daily()

### Community 49 - "Community 49"
Cohesion: 0.43
Nodes (5): cividis(), inferno(), infernoCss(), RGB, sample()

### Community 50 - "Community 50"
Cohesion: 0.40
Nodes (5): DockBar(), DockItem, Icon(), IconName, Props

### Community 51 - "Community 51"
Cohesion: 0.40
Nodes (5): scripts, build, dev, preview, typecheck

### Community 53 - "Community 53"
Cohesion: 0.67
Nodes (3): Props, SpreadResult, ReportContext

## Knowledge Gaps
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Community 29` to `Community 0`, `Community 2`, `Community 6`, `Community 8`, `Community 11`, `Community 12`, `Community 14`, `Community 15`, `Community 22`, `Community 32`, `Community 41`, `Community 42`, `Community 46`, `Community 47`?**
  _High betweenness centrality (0.118) - this node is a cross-community bridge._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.0649895178197065 - nodes in this community are weakly interconnected._
- **Why does `MapTool()` connect `Community 0` to `Community 1`, `Community 2`, `Community 5`, `Community 6`, `Community 9`, `Community 11`, `Community 14`, `Community 23`, `Community 29`, `Community 41`, `Community 50`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.05365402405180388 - nodes in this community are weakly interconnected._
- **Why does `renderSpreadGif()` connect `Community 16` to `Community 14`, `Community 30`?**
  _High betweenness centrality (0.012) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.08502024291497975 - nodes in this community are weakly interconnected._
- **Should `Community 3` be split into smaller, more focused modules?**
  _Cohesion score 0.1036036036036036 - nodes in this community are weakly interconnected._