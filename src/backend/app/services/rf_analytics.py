"""Analítica estadística en tiempo real para GeoBot Áncash (0 EECU).

1. Campana de variabilidad y dispersión sobre las 340 muestras reales
   (Botaderos OEFA Clase 1 vs. Pseudoausencias Clase 0; filtro All / Test / Train).
2. Orden real de decisión en los 100 árboles del Random Forest
   (veces en raíz, niveles 1–2, presencia/omisión en los 100 árboles y profundidad media).
"""

from __future__ import annotations

import math
import re
from collections import defaultdict
from typing import Any


def _percentile(sorted_vals: list[float], p: float) -> float:
    if not sorted_vals:
        return 0.0
    if len(sorted_vals) == 1:
        return sorted_vals[0]
    k = (len(sorted_vals) - 1) * p
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return sorted_vals[int(k)]
    return sorted_vals[f] * (c - k) + sorted_vals[c] * (k - f)


def _normal_pdf(x: float, mu: float, sigma: float) -> float:
    s = max(sigma, 1e-6)
    return math.exp(-0.5 * ((x - mu) / s) ** 2) / (s * math.sqrt(2.0 * math.pi))


def _summarize_values(vals: list[float]) -> dict[str, Any]:
    n = len(vals)
    if n == 0:
        return {
            "n": 0,
            "mean": 0.0,
            "std": 0.0,
            "variance": 0.0,
            "median": 0.0,
            "q1": 0.0,
            "q3": 0.0,
            "iqr": 0.0,
            "min": 0.0,
            "max": 0.0,
            "cv_pct": 0.0,
            "above_50_pct": 0.0,
            "below_50_pct": 0.0,
        }
    sv = sorted(vals)
    mean = sum(sv) / n
    var = sum((v - mean) ** 2 for v in sv) / max(1, n - 1)
    std = math.sqrt(var)
    q1 = _percentile(sv, 0.25)
    med = _percentile(sv, 0.50)
    q3 = _percentile(sv, 0.75)
    iqr = q3 - q1
    cv = (std / mean * 100.0) if mean > 1e-6 else 0.0
    above_50 = sum(1 for v in sv if v >= 50.0) / n * 100.0
    return {
        "n": n,
        "mean": round(mean, 2),
        "std": round(std, 2),
        "variance": round(var, 2),
        "median": round(med, 2),
        "q1": round(q1, 2),
        "q3": round(q3, 2),
        "iqr": round(iqr, 2),
        "min": round(sv[0], 2),
        "max": round(sv[-1], 2),
        "cv_pct": round(cv, 1),
        "above_50_pct": round(above_50, 1),
        "below_50_pct": round(100.0 - above_50, 1),
    }


def compute_variability_stats(sample_predictions: dict[str, Any], split: str = "all") -> dict[str, Any]:
    split_norm = (split or "all").strip().lower()
    if split_norm not in {"all", "test", "train"}:
        raise ValueError("El parámetro split debe ser 'all', 'test' o 'train'.")

    all_rows = sample_predictions.get("samples") or []
    if split_norm == "all":
        rows = all_rows
    else:
        rows = [r for r in all_rows if r.get("particion") == split_norm]

    c0_vals = [float(r["susceptibility_pct"]) for r in rows if int(r["clase"]) == 0]
    c1_vals = [float(r["susceptibility_pct"]) for r in rows if int(r["clase"]) == 1]
    all_vals = c0_vals + c1_vals

    s0 = _summarize_values(c0_vals)
    s1 = _summarize_values(c1_vals)
    s_all = _summarize_values(all_vals)

    # Separación entre campanas: d de Cohen y solapamiento numérico de ambas Gaussianas en [0, 100]
    n0, n1 = s0["n"], s1["n"]
    if n0 > 1 and n1 > 1:
        pooled_var = ((n0 - 1) * s0["variance"] + (n1 - 1) * s1["variance"]) / max(1, n0 + n1 - 2)
        cohens_d = (s1["mean"] - s0["mean"]) / math.sqrt(max(pooled_var, 1e-6))
    else:
        cohens_d = 0.0

    # Integración trapezoidal del solapamiento entre campanas N(mu0, s0) y N(mu1, s1) en [0, 100]
    step = 0.5
    overlap = 0.0
    x = 0.0
    while x <= 100.0:
        p0 = _normal_pdf(x, s0["mean"], max(s0["std"], 1.0))
        p1 = _normal_pdf(x, s1["mean"], max(s1["std"], 1.0))
        overlap += min(p0, p1) * step
        x += step
    overlap_pct = round(min(100.0, overlap * 100.0), 1)

    # 20 intervalos de 5% (0-5, 5-10, ..., 95-100) con conteo real + campana Gaussiana escalada al conteo
    bin_width = 5.0
    bins: list[dict[str, Any]] = []
    for i in range(20):
        lo = i * bin_width
        hi = lo + bin_width
        center = lo + bin_width / 2.0
        if i == 19:
            cnt0 = sum(1 for v in c0_vals if lo <= v <= hi)
            cnt1 = sum(1 for v in c1_vals if lo <= v <= hi)
        else:
            cnt0 = sum(1 for v in c0_vals if lo <= v < hi)
            cnt1 = sum(1 for v in c1_vals if lo <= v < hi)

        bell0 = round(n0 * bin_width * _normal_pdf(center, s0["mean"], max(s0["std"], 1.0)), 2) if n0 else 0.0
        bell1 = round(n1 * bin_width * _normal_pdf(center, s1["mean"], max(s1["std"], 1.0)), 2) if n1 else 0.0
        bins.append(
            {
                "x": center,
                "range_label": f"{int(lo)}–{int(hi)}%",
                "c0_count": cnt0,
                "c1_count": cnt1,
                "c0_bell": bell0,
                "c1_bell": bell1,
            }
        )

    return {
        "split": split_norm,
        "generated_at": sample_predictions.get("generated_at"),
        "active_asset": sample_predictions.get("active_asset"),
        "counts": {
            "total": len(rows),
            "class_0": n0,
            "class_1": n1,
            "total_all": len(all_rows),
            "total_test": sum(1 for r in all_rows if r.get("particion") == "test"),
            "total_train": sum(1 for r in all_rows if r.get("particion") == "train"),
        },
        "class_0": s0,
        "class_1": s1,
        "overall": s_all,
        "separation": {
            "cohens_d": round(cohens_d, 2),
            "mean_gap_pct": round(s1["mean"] - s0["mean"], 2),
            "overlap_pct": overlap_pct,
        },
        "bins": bins,
    }


def compute_tree_decision_order(model_cache: dict[str, Any]) -> dict[str, Any]:
    raw_trees: list[str] = model_cache.get("trees_raw") or []
    total_trees = len(raw_trees)
    imp_list = model_cache.get("feature_importance") or []
    imp_map = {str(x["variable"]): float(x["weight_pct"]) for x in imp_list}

    lvl1 = defaultdict(int)
    lvl12 = defaultdict(int)
    depths_all: dict[str, list[int]] = defaultdict(list)
    first_depths: dict[str, list[int]] = defaultdict(list)
    trees_with: dict[str, set[int]] = defaultdict(set)

    line_re = re.compile(r"^(\s*)(\d+)\)\s+([A-Za-z0-9_]+)\s*(<=|>=|<|>)")

    for ti, raw in enumerate(raw_trees):
        seen_min: dict[str, int] = {}
        for ln in str(raw).splitlines():
            m = line_re.match(ln)
            if not m:
                continue
            dep = len(m.group(1))
            nid = int(m.group(2))
            feat = m.group(3)
            # Cada corte binario aparece dos veces (<= y >) con node_id par e impar; contamos 1 vez
            if feat == "root" or nid % 2 != 0:
                continue
            trees_with[feat].add(ti)
            depths_all[feat].append(dep)
            if dep == 1:
                lvl1[feat] += 1
            if dep <= 2:
                lvl12[feat] += 1
            if feat not in seen_min or dep < seen_min[feat]:
                seen_min[feat] = dep
        for f, md in seen_min.items():
            first_depths[f].append(md)

    rows = []
    total_splits_forest = 0
    for var, weight in imp_map.items():
        used = len(trees_with[var])
        omitted = max(0, total_trees - used)
        ds = depths_all[var]
        fds = first_depths[var]
        splits = len(ds)
        total_splits_forest += splits
        avg_d = round(sum(ds) / len(ds), 2) if ds else 0.0
        avg_first = round(sum(fds) / len(fds), 2) if fds else 0.0
        r_hits = lvl1[var]
        e_hits = lvl12[var]

        if r_hits >= 9 and omitted < 60:
            tier = "raiz"
            tier_label = "Primera pregunta"
        elif omitted >= 70:
            tier = "raro"
            tier_label = "Casi no se pregunta"
        else:
            tier = "ajuste"
            tier_label = "Ajuste fino"

        rows.append(
            {
                "variable": var,
                "weight_pct": round(weight, 2),
                "root_hits": r_hits,
                "early_hits": e_hits,
                "trees_used": used,
                "trees_omitted": omitted,
                "total_splits": splits,
                "avg_depth": avg_d,
                "avg_first_depth": avg_first,
                "tier": tier,
                "tier_label": tier_label,
            }
        )

    rows.sort(key=lambda r: (-r["root_hits"], -r["early_hits"], -r["trees_used"], -r["weight_pct"]))
    for rank, row in enumerate(rows, start=1):
        row["rank"] = rank

    # Correlación de Pearson entre importancia relativa (%) y presencia en árboles
    xs = [r["weight_pct"] for r in rows]
    ys = [r["trees_used"] for r in rows]
    mx = sum(xs) / max(1, len(xs))
    my = sum(ys) / max(1, len(ys))
    num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    den = math.sqrt(sum((x - mx) ** 2 for x in xs) * sum((y - my) ** 2 for y in ys))
    corr = round(num / den, 3) if den > 1e-9 else 0.0

    return {
        "total_trees": total_trees,
        "total_splits": total_splits_forest,
        "pearson_weight_vs_trees": corr,
        "variables": rows,
    }
