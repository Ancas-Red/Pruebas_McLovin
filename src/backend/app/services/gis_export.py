"""Exportación SIG proyectada en EPSG:32718 (WGS 84 / UTM Zona 18S).

Soporta las capas vectoriales oficiales de GeoBot Áncash en:
- GeoPackage (.gpkg) compatible con OGC 1.3 (QGIS / ArcGIS / GDAL)
- Shapefile comprimido (.zip con .shp, .shx, .dbf, .prj, .cpg)
- GeoJSON proyectado en EPSG:32718 (.geojson)
"""

from __future__ import annotations

import io
import json
import os
import re
import sqlite3
import struct
import tempfile
import zipfile
from pathlib import Path
from typing import Any

import shapefile  # pyshp
from pyproj import CRS, Transformer

TARGET_EPSG = 32718
TARGET_CRS_CODE = "EPSG:32718"

_CRS_UTM18S = CRS.from_epsg(TARGET_EPSG)
_WKT_ESRI = _CRS_UTM18S.to_wkt("WKT1_ESRI")
_WKT_GDAL = _CRS_UTM18S.to_wkt("WKT1_GDAL")
_TRANSFORMER_4326_TO_32718 = Transformer.from_crs("EPSG:4326", TARGET_CRS_CODE, always_xy=True)


VECTOR_LAYER_META: dict[str, dict[str, str]] = {
    "botaderos_oefa_170": {
        "filename": "botaderos_oefa_170.geojson",
        "export_base": "GeoBot_Ancash_Botaderos_OEFA_170_UTM18S",
        "title": "Botaderos OEFA Áncash (170 puntos)",
        "description": "Inventario oficial OEFA (170 botaderos únicos en Áncash) proyectado a EPSG:32718.",
    },
    "provincias_ancash": {
        "filename": "provincias_ancash.geojson",
        "export_base": "GeoBot_Ancash_Provincias_INEI_2023_UTM18S",
        "title": "Provincias de Áncash (20 polígonos INEI)",
        "description": "Límites provinciales oficiales INEI 2023 de Áncash en EPSG:32718.",
    },
    "bloques_25km": {
        "filename": "blocks_25km.geojson",
        "export_base": "GeoBot_Ancash_Malla_Validacion_25km_UTM18S",
        "title": "Malla de validación espacial (98 bloques 25×25 km)",
        "description": "Partición espacial Train (~80%) / Test (~20%) en bloques de 25 km × 25 km (EPSG:32718).",
    },
    "muestras_train_test": {
        "filename": "samples_partition.geojson",
        "export_base": "GeoBot_Ancash_Muestras_Train_Test_340_UTM18S",
        "title": "Muestras balanceadas Train / Test (340 puntos)",
        "description": "340 muestras (170 OEFA Clase 1 + 170 No-Botadero Clase 0) con partición espacial en EPSG:32718.",
    },
}


def _reproject_coords(coords: Any) -> Any:
    if isinstance(coords, (list, tuple)) and coords and isinstance(coords[0], (int, float)):
        x, y = _TRANSFORMER_4326_TO_32718.transform(float(coords[0]), float(coords[1]))
        return [round(x, 3), round(y, 3)]
    return [_reproject_coords(c) for c in coords]


def _reproject_geojson(fc: dict[str, Any]) -> dict[str, Any]:
    out_features = []
    for feat in fc.get("features", []):
        geom = feat.get("geometry")
        if not geom:
            continue
        new_geom = {
            "type": geom["type"],
            "coordinates": _reproject_coords(geom["coordinates"]),
        }
        out_features.append(
            {
                "type": "Feature",
                "properties": dict(feat.get("properties") or {}),
                "geometry": new_geom,
            }
        )
    return {
        "type": "FeatureCollection",
        "crs": {"type": "name", "properties": {"name": f"urn:ogc:def:crs:EPSG::{TARGET_EPSG}"}},
        "features": out_features,
    }


def _ring_signed_area(ring: list[list[float]]) -> float:
    area = 0.0
    n = len(ring)
    for i in range(n - 1):
        x1, y1 = ring[i][0], ring[i][1]
        x2, y2 = ring[i + 1][0], ring[i + 1][1]
        area += (x1 * y2) - (x2 * y1)
    return area * 0.5


def _ensure_closed_ring(ring: list[list[float]]) -> list[list[float]]:
    if not ring:
        return ring
    if ring[0][0] != ring[-1][0] or ring[0][1] != ring[-1][1]:
        return [*ring, list(ring[0])]
    return ring


def _orient_ring(ring: list[list[float]], clockwise: bool) -> list[list[float]]:
    closed = _ensure_closed_ring(ring)
    area = _ring_signed_area(closed)
    # area > 0 = CCW, area < 0 = CW
    is_cw = area < 0
    if is_cw != clockwise:
        return list(reversed(closed))
    return closed


def _sanitize_dbf_fields(features: list[dict[str, Any]]) -> list[tuple[str, str, str, int, int]]:
    """Devuelve lista de (orig_key, dbf_name, field_type, size, decimal)."""
    all_keys: list[str] = []
    seen: set[str] = set()
    for feat in features:
        for k in (feat.get("properties") or {}).keys():
            if k not in seen:
                seen.add(k)
                all_keys.append(k)

    used_names: set[str] = set()
    specs: list[tuple[str, str, str, int, int]] = []
    for key in all_keys:
        clean = re.sub(r"[^A-Za-z0-9_]", "_", str(key))[:10] or "FIELD"
        candidate = clean
        idx = 1
        while candidate.upper() in used_names:
            suffix = str(idx)
            candidate = f"{clean[: 10 - len(suffix)]}{suffix}"
            idx += 1
        used_names.add(candidate.upper())

        vals = [(f.get("properties") or {}).get(key) for f in features]
        non_null = [v for v in vals if v is not None]
        if non_null and all(isinstance(v, bool) for v in non_null):
            specs.append((key, candidate, "C", 10, 0))
        elif non_null and all(isinstance(v, int) and not isinstance(v, bool) for v in non_null):
            specs.append((key, candidate, "N", 18, 0))
        elif non_null and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in non_null):
            specs.append((key, candidate, "F", 19, 6))
        else:
            max_len = max((len(str(v).encode("utf-8")) for v in non_null), default=16)
            specs.append((key, candidate, "C", min(254, max(16, max_len + 8)), 0))
    return specs


def _build_shapefile_zip(reprojected_fc: dict[str, Any], base_name: str) -> bytes:
    features = reprojected_fc.get("features") or []
    if not features:
        raise ValueError("La capa no contiene geometrías para exportar.")

    geom_types = {f["geometry"]["type"] for f in features}
    if geom_types <= {"Point"}:
        shape_type = shapefile.POINT
    elif geom_types <= {"Polygon", "MultiPolygon"}:
        shape_type = shapefile.POLYGON
    elif geom_types <= {"LineString", "MultiLineString"}:
        shape_type = shapefile.POLYLINE
    else:
        raise ValueError(f"Tipo de geometría no soportado en Shapefile: {geom_types}")

    shp_buf = io.BytesIO()
    shx_buf = io.BytesIO()
    dbf_buf = io.BytesIO()

    writer = shapefile.Writer(shp=shp_buf, shx=shx_buf, dbf=dbf_buf, shapeType=shape_type, encoding="utf-8")
    field_specs = _sanitize_dbf_fields(features)
    if not field_specs:
        writer.field("ID", "N", 10, 0)
    else:
        for _, dbf_name, ftype, size, dec in field_specs:
            writer.field(dbf_name, ftype, size, dec)

    for idx, feat in enumerate(features, start=1):
        geom = feat["geometry"]
        gtype = geom["type"]
        coords = geom["coordinates"]

        if shape_type == shapefile.POINT:
            writer.point(float(coords[0]), float(coords[1]))
        elif shape_type == shapefile.POLYGON:
            parts: list[list[list[float]]] = []
            if gtype == "Polygon":
                for r_idx, ring in enumerate(coords):
                    parts.append(_orient_ring(ring, clockwise=(r_idx == 0)))
            elif gtype == "MultiPolygon":
                for poly in coords:
                    for r_idx, ring in enumerate(poly):
                        parts.append(_orient_ring(ring, clockwise=(r_idx == 0)))
            writer.poly(parts)
        elif shape_type == shapefile.POLYLINE:
            if gtype == "LineString":
                writer.line([coords])
            else:
                writer.line(coords)

        props = feat.get("properties") or {}
        if not field_specs:
            writer.record(idx)
        else:
            row = []
            for orig_key, _, ftype, size, _ in field_specs:
                val = props.get(orig_key)
                if val is None:
                    row.append(None)
                elif ftype == "C":
                    s = str(val)
                    row.append(s[:size])
                elif ftype == "N":
                    row.append(int(val))
                elif ftype == "F":
                    row.append(float(val))
                else:
                    row.append(val)
            writer.record(*row)

    writer.close()

    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(f"{base_name}.shp", shp_buf.getvalue())
        zf.writestr(f"{base_name}.shx", shx_buf.getvalue())
        zf.writestr(f"{base_name}.dbf", dbf_buf.getvalue())
        zf.writestr(f"{base_name}.prj", _WKT_ESRI)
        zf.writestr(f"{base_name}.cpg", "UTF-8")
    return zip_buf.getvalue()


def _wkb_point(coords: list[float]) -> bytes:
    return struct.pack("<BIdd", 1, 1, float(coords[0]), float(coords[1]))


def _wkb_polygon(rings: list[list[list[float]]]) -> bytes:
    out = bytearray(struct.pack("<BII", 1, 3, len(rings)))
    for ring in rings:
        closed = _ensure_closed_ring(ring)
        out.extend(struct.pack("<I", len(closed)))
        for pt in closed:
            out.extend(struct.pack("<dd", float(pt[0]), float(pt[1])))
    return bytes(out)


def _wkb_multipolygon(polys: list[list[list[list[float]]]]) -> bytes:
    out = bytearray(struct.pack("<BII", 1, 6, len(polys)))
    for poly in polys:
        out.extend(_wkb_polygon(poly))
    return bytes(out)


def _geom_bbox(geom: dict[str, Any]) -> tuple[float, float, float, float]:
    xs: list[float] = []
    ys: list[float] = []

    def _collect(c: Any) -> None:
        if isinstance(c, (list, tuple)) and c and isinstance(c[0], (int, float)):
            xs.append(float(c[0]))
            ys.append(float(c[1]))
        elif isinstance(c, (list, tuple)):
            for item in c:
                _collect(item)

    _collect(geom["coordinates"])
    return min(xs), max(xs), min(ys), max(ys)


def _gpkg_geom_blob(geom: dict[str, Any], force_multipolygon: bool = False) -> tuple[bytes, tuple[float, float, float, float]]:
    gtype = geom["type"]
    coords = geom["coordinates"]
    minx, maxx, miny, maxy = _geom_bbox(geom)

    if gtype == "Point":
        wkb = _wkb_point(coords)
    elif gtype == "Polygon":
        if force_multipolygon:
            wkb = _wkb_multipolygon([coords])
        else:
            wkb = _wkb_polygon(coords)
    elif gtype == "MultiPolygon":
        wkb = _wkb_multipolygon(coords)
    else:
        raise ValueError(f"Tipo de geometría no soportado en GeoPackage: {gtype}")

    # GeoPackage Binary Header: magic "GP", version 0, flags=0x03 (little-endian + XY envelope), srs_id=32718
    header = struct.pack("<2sBBi4d", b"GP", 0, 0x03, TARGET_EPSG, minx, maxx, miny, maxy)
    return header + wkb, (minx, maxx, miny, maxy)


def _build_geopackage_bytes(reprojected_fc: dict[str, Any], table_name: str, description: str) -> bytes:
    features = reprojected_fc.get("features") or []
    if not features:
        raise ValueError("La capa no contiene geometrías para exportar.")

    safe_table = re.sub(r"[^a-zA-Z0-9_]", "_", table_name).lower()
    geom_types = {f["geometry"]["type"] for f in features}
    force_multi = False
    if geom_types == {"Point"}:
        gpkg_geom_type = "POINT"
    elif geom_types == {"Polygon"}:
        gpkg_geom_type = "POLYGON"
    elif geom_types <= {"Polygon", "MultiPolygon"}:
        gpkg_geom_type = "MULTIPOLYGON"
        force_multi = True
    else:
        raise ValueError(f"Tipo de geometría no soportado en GeoPackage: {geom_types}")

    # Inferir columnas SQLite limpias
    all_keys: list[str] = []
    seen: set[str] = set()
    for feat in features:
        for k in (feat.get("properties") or {}).keys():
            if k not in seen:
                seen.add(k)
                all_keys.append(k)

    col_defs: list[tuple[str, str, str]] = []
    used_cols = {"fid", "geom"}
    for key in all_keys:
        col = re.sub(r"[^A-Za-z0-9_]", "_", str(key))
        if not col or col[0].isdigit():
            col = f"col_{col}"
        base_col = col
        i = 1
        while col.lower() in used_cols:
            col = f"{base_col}_{i}"
            i += 1
        used_cols.add(col.lower())

        vals = [(f.get("properties") or {}).get(key) for f in features if (f.get("properties") or {}).get(key) is not None]
        if vals and all(isinstance(v, int) and not isinstance(v, bool) for v in vals):
            sql_type = "INTEGER"
        elif vals and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in vals):
            sql_type = "REAL"
        else:
            sql_type = "TEXT"
        col_defs.append((key, col, sql_type))

    tmp_fd, tmp_path = tempfile.mkstemp(suffix=".gpkg")
    os.close(tmp_fd)
    try:
        conn = sqlite3.connect(tmp_path)
        cur = conn.cursor()
        cur.execute("PRAGMA application_id = 1196444487")  # 0x47504B47 ('GPKG')
        cur.execute("PRAGMA user_version = 10300")  # OGC GeoPackage 1.3

        cur.executescript(
            """
            CREATE TABLE gpkg_spatial_ref_sys (
                srs_name TEXT NOT NULL,
                srs_id INTEGER NOT NULL PRIMARY KEY,
                organization TEXT NOT NULL,
                organization_coordsys_id INTEGER NOT NULL,
                definition TEXT NOT NULL,
                description TEXT
            );
            CREATE TABLE gpkg_contents (
                table_name TEXT NOT NULL PRIMARY KEY,
                data_type TEXT NOT NULL,
                identifier TEXT UNIQUE,
                description TEXT DEFAULT '',
                last_change DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
                min_x DOUBLE,
                min_y DOUBLE,
                max_x DOUBLE,
                max_y DOUBLE,
                srs_id INTEGER,
                CONSTRAINT fk_gc_r_srs_id FOREIGN KEY (srs_id) REFERENCES gpkg_spatial_ref_sys(srs_id)
            );
            CREATE TABLE gpkg_geometry_columns (
                table_name TEXT NOT NULL,
                column_name TEXT NOT NULL,
                geometry_type_name TEXT NOT NULL,
                srs_id INTEGER NOT NULL,
                z TINYINT NOT NULL,
                m TINYINT NOT NULL,
                CONSTRAINT pk_geom_cols PRIMARY KEY (table_name, column_name),
                CONSTRAINT uk_gc_table_name UNIQUE (table_name),
                CONSTRAINT fk_gc_tn FOREIGN KEY (table_name) REFERENCES gpkg_contents(table_name),
                CONSTRAINT fk_gc_srs FOREIGN KEY (srs_id) REFERENCES gpkg_spatial_ref_sys(srs_id)
            );
            """
        )

        wkt_4326 = CRS.from_epsg(4326).to_wkt("WKT1_GDAL")
        cur.executemany(
            "INSERT INTO gpkg_spatial_ref_sys (srs_name, srs_id, organization, organization_coordsys_id, definition, description) VALUES (?, ?, ?, ?, ?, ?)",
            [
                ("Undefined cartesian SRS", -1, "NONE", -1, "undefined", "undefined cartesian coordinate reference system"),
                ("Undefined geographic SRS", 0, "NONE", 0, "undefined", "undefined geographic coordinate reference system"),
                ("WGS 84 geodetic", 4326, "EPSG", 4326, wkt_4326, "longitude/latitude coordinates in decimal degrees on the WGS 84 spheroid"),
                ("WGS 84 / UTM zone 18S", TARGET_EPSG, "EPSG", TARGET_EPSG, _WKT_GDAL, "Projected CRS for Áncash, Peru (UTM Zone 18S)"),
            ],
        )

        col_sql = ", ".join([f'"{col}" {sql_type}' for _, col, sql_type in col_defs])
        create_feat = f'CREATE TABLE "{safe_table}" (fid INTEGER PRIMARY KEY AUTOINCREMENT, geom BLOB'
        if col_sql:
            create_feat += f", {col_sql}"
        create_feat += ")"
        cur.execute(create_feat)

        global_minx = float("inf")
        global_maxx = float("-inf")
        global_miny = float("inf")
        global_maxy = float("-inf")

        placeholders = ", ".join(["?"] * (1 + len(col_defs)))
        col_names_sql = ", ".join(["geom"] + [f'"{col}"' for _, col, _ in col_defs])
        insert_sql = f'INSERT INTO "{safe_table}" ({col_names_sql}) VALUES ({placeholders})'

        rows_to_insert = []
        for feat in features:
            blob, (minx, maxx, miny, maxy) = _gpkg_geom_blob(feat["geometry"], force_multipolygon=force_multi)
            global_minx = min(global_minx, minx)
            global_maxx = max(global_maxx, maxx)
            global_miny = min(global_miny, miny)
            global_maxy = max(global_maxy, maxy)

            props = feat.get("properties") or {}
            row: list[Any] = [sqlite3.Binary(blob)]
            for orig_key, _, sql_type in col_defs:
                val = props.get(orig_key)
                if val is None:
                    row.append(None)
                elif sql_type == "INTEGER":
                    row.append(int(val))
                elif sql_type == "REAL":
                    row.append(float(val))
                else:
                    row.append(str(val))
            rows_to_insert.append(tuple(row))

        cur.executemany(insert_sql, rows_to_insert)

        cur.execute(
            """
            INSERT INTO gpkg_contents (table_name, data_type, identifier, description, min_x, min_y, max_x, max_y, srs_id)
            VALUES (?, 'features', ?, ?, ?, ?, ?, ?, ?)
            """,
            (safe_table, safe_table, description, global_minx, global_miny, global_maxx, global_maxy, TARGET_EPSG),
        )
        cur.execute(
            """
            INSERT INTO gpkg_geometry_columns (table_name, column_name, geometry_type_name, srs_id, z, m)
            VALUES (?, 'geom', ?, ?, 0, 0)
            """,
            (safe_table, gpkg_geom_type, TARGET_EPSG),
        )
        conn.commit()
        conn.close()
        return Path(tmp_path).read_bytes()
    finally:
        if os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


def export_vector_utm18s(geobot_dir: Path, layer_key: str, fmt: str) -> tuple[bytes, str, str]:
    """Exporta una capa vectorial oficial proyectada a EPSG:32718.

    Retorna: (contenido_bytes, media_type, filename).
    """
    key = (layer_key or "").strip().lower()
    if key not in VECTOR_LAYER_META:
        raise ValueError(f"Capa vectorial desconocida: {layer_key}. Válidas: {', '.join(VECTOR_LAYER_META)}")

    fmt_norm = (fmt or "gpkg").strip().lower()
    if fmt_norm not in {"gpkg", "shp", "geojson"}:
        raise ValueError("Formato inválido. Usa 'gpkg' (GeoPackage), 'shp' (Shapefile .zip) o 'geojson'.")

    meta = VECTOR_LAYER_META[key]
    src_path = geobot_dir / meta["filename"]
    if not src_path.exists():
        raise FileNotFoundError(f"No se encontró el archivo fuente {meta['filename']}.")

    raw_fc = json.loads(src_path.read_text(encoding="utf-8"))
    reprojected = _reproject_geojson(raw_fc)
    base = meta["export_base"]

    if fmt_norm == "geojson":
        payload = json.dumps(reprojected, ensure_ascii=False).encode("utf-8")
        return payload, "application/geo+json; charset=utf-8", f"{base}.geojson"

    if fmt_norm == "shp":
        payload = _build_shapefile_zip(reprojected, base)
        return payload, "application/zip", f"{base}.zip"

    payload = _build_geopackage_bytes(reprojected, table_name=key, description=meta["description"])
    return payload, "application/geopackage+sqlite3", f"{base}.gpkg"
