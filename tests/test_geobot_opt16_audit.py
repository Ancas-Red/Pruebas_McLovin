"""Auditoría automatizada EGM para GeoBot Áncash OPT16 (16 variables)."""

from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.backend.app.geobot_main import app  # noqa: E402

OPT16_VARIABLES = {
    "NDVI",
    "BSI",
    "LST_C",
    "Pendiente",
    "Elevacion",
    "Dist_Vias",
    "Dist_CCPP",
    "Dist_Hidrica",
    "Densidad_Pob",
    "Pob_Influencia_1km",
    "Uso_Suelo",
    "Delta_NDVI",
    "Delta_BSI",
    "Delta_LST",
    "Delta_Pob",
    "Cob_Disp_Adec",
}
EXCLUDED_VARIABLES = {"NDBI", "Anom_Termica"}


def _collect_tree_features(node: dict | None, found: set[str]) -> None:
    if not isinstance(node, dict):
        return
    feature = node.get("feature")
    if isinstance(feature, str) and feature:
        found.add(feature)
    for child_key in ("left", "right"):
        if child_key in node:
            _collect_tree_features(node[child_key], found)


class TestGeoBotOPT16Audit(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app)

    def test_status_opt16(self) -> None:
        resp = self.client.get("/api/v1/geobot/status")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data.get("model_version"), "OPT16")
        self.assertEqual(data.get("n_variables"), 16)

    def test_metrics_opt16(self) -> None:
        resp = self.client.get("/api/v1/geobot/metrics")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data.get("model_version"), "OPT16")
        model_cfg = data.get("model_config", {})
        self.assertEqual(model_cfg.get("model_version"), "OPT16")
        self.assertEqual(model_cfg.get("n_variables"), 16)
        importances = data.get("feature_importance", [])
        self.assertEqual(len(importances), 16)
        names = {item.get("variable") for item in importances}
        self.assertEqual(names, OPT16_VARIABLES)
        self.assertTrue(names.isdisjoint(EXCLUDED_VARIABLES))

    def test_opt16_research_endpoints(self) -> None:
        endpoints = [
            "/api/v1/geobot/models/registry",
            "/api/v1/geobot/experiments/summary",
            "/api/v1/geobot/experiments/algorithms",
            "/api/v1/geobot/variables/catalog",
            "/api/v1/geobot/collinearity",
            "/api/v1/geobot/metrics/protocols",
        ]
        for path in endpoints:
            with self.subTest(path=path):
                resp = self.client.get(path)
                self.assertEqual(resp.status_code, 200, f"Fallo en {path}: {resp.text}")
                payload = resp.json()
                self.assertTrue(payload, f"Respuesta vacía en {path}")

    def test_tiles_active_and_informative_layers(self) -> None:
        for layer in ("susceptibilidad", "cob_disp_adec"):
            with self.subTest(layer=layer):
                resp = self.client.get(f"/api/v1/geobot/tiles?layer={layer}")
                self.assertEqual(resp.status_code, 200)
                data = resp.json()
                layer_meta = data.get("layer", {})
                self.assertTrue(layer_meta.get("used_in_rf"), f"{layer} debe tener used_in_rf=True")
                overlay_url = layer_meta.get("overlay_url")
                self.assertIsInstance(overlay_url, str)
                self.assertTrue(overlay_url.startswith("/api/v1/geobot/"))
                img_resp = self.client.get(overlay_url)
                self.assertEqual(img_resp.status_code, 200, f"Overlay {overlay_url} no devolvió 200")
                self.assertGreater(len(img_resp.content), 100)

        for info_layer in ("ndbi", "anom_termica"):
            with self.subTest(layer=info_layer):
                resp = self.client.get(f"/api/v1/geobot/tiles?layer={info_layer}")
                self.assertEqual(resp.status_code, 200)
                data = resp.json()
                layer_meta = data.get("layer", {})
                self.assertIs(layer_meta.get("used_in_rf"), False, f"{info_layer} debe tener used_in_rf=False")
                overlay_url = layer_meta.get("overlay_url")
                self.assertIsInstance(overlay_url, str)
                img_resp = self.client.get(overlay_url)
                self.assertEqual(img_resp.status_code, 200)

    def test_trees_and_tree_order_only_use_opt16_vars(self) -> None:
        order_resp = self.client.get("/api/v1/geobot/tree-order")
        self.assertEqual(order_resp.status_code, 200)
        order_data = order_resp.json()
        self.assertEqual(order_data.get("total_trees"), 100)
        order_vars = order_data.get("variables", [])
        self.assertEqual(len(order_vars), 16)
        order_names = {item.get("variable") for item in order_vars}
        self.assertEqual(order_names, OPT16_VARIABLES)
        self.assertTrue(order_names.isdisjoint(EXCLUDED_VARIABLES))

        tree1_resp = self.client.get("/api/v1/geobot/trees/1")
        self.assertEqual(tree1_resp.status_code, 200)
        tree1_data = tree1_resp.json()
        used_features = {
            node.get("feature")
            for node in tree1_data.get("nodes", [])
            if node.get("feature")
        }
        self.assertTrue(used_features, "El árbol 1 debe tener al menos un nodo de corte")
        self.assertTrue(used_features.issubset(OPT16_VARIABLES), f"Variables inesperadas: {used_features - OPT16_VARIABLES}")
        self.assertTrue(used_features.isdisjoint(EXCLUDED_VARIABLES))

    def test_readonly_blocks_admin_posts_and_tiles_asset(self) -> None:
        with patch.dict(os.environ, {"GEOBOT_PUBLIC_READONLY": "1", "GEOBOT_ADMIN_TOKEN": ""}, clear=False):
            sync_resp = self.client.post("/api/v1/geobot/sync-cache", json={"confirm_quota": True})
            self.assertEqual(sync_resp.status_code, 403, f"sync-cache debió devolver 403: {sync_resp.text}")
            export_resp = self.client.post("/api/v1/geobot/export-asset", json={"confirm_quota": True})
            self.assertEqual(export_resp.status_code, 403, f"export-asset debió devolver 403: {export_resp.text}")

            tiles_resp = self.client.get("/api/v1/geobot/tiles?layer=susceptibilidad")
            self.assertEqual(tiles_resp.status_code, 200)
            active_asset = tiles_resp.json().get("active_asset") or ""
            self.assertIn("GeoBot_Ancash_OPT16_Definitivo_Stack_30m_v2", active_asset)


if __name__ == "__main__":
    unittest.main(verbosity=2)
