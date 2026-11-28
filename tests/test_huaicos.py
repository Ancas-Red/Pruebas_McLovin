"""Pruebas automatizadas del módulo SAT Hiperlocal de Huaicos (rama Huaico-Huawei)."""

from __future__ import annotations

from pathlib import Path

from src.huaicos.api_demo import (
    STATIC_DASHBOARD,
    TelemetriaEntrada,
    consultar_clima_real,
    estado,
    listar_quebradas,
    predecir_riesgo,
    simular_escenario,
)
from src.huaicos.train_modelarts import entrenar_en_modelarts
from src.huaicos.config import calcular_escorrentia_scs_mm, clasificar_nivel_alerta
from src.huaicos.dataset_generator import generar_dataset_piloto
from src.huaicos.iot_simulator import generar_telemetria_quebrada
from src.huaicos.model_mindspore import entrenar_y_evaluar, predecir_desde_propiedades


def test_escorrentia_scs_cn_fisica() -> None:
    # Para CN = 87.0: S_ret = 25400/87 - 254 = 37.954 mm; Ia = 0.2 * S_ret = 7.591 mm
    assert calcular_escorrentia_scs_mm(5.0, 87.0) == 0.0
    q_20 = calcular_escorrentia_scs_mm(20.0, 87.0)
    assert 2.5 < q_20 < 4.0


def test_niveles_alerta() -> None:
    assert clasificar_nivel_alerta(0.10)["nivel"] == "VERDE"
    assert clasificar_nivel_alerta(0.40)["nivel"] == "AMARILLO"
    assert clasificar_nivel_alerta(0.65)["nivel"] == "NARANJA"
    assert clasificar_nivel_alerta(0.92)["nivel"] == "ROJO"


def test_pipeline_completo_y_metricas(tmp_path: Path) -> None:
    ds_path = tmp_path / "dataset.csv"
    w_path = tmp_path / "weights.json"
    m_path = tmp_path / "metrics.json"

    resumen = generar_dataset_piloto(output_path=ds_path, n_muestras=1000, seed=123)
    assert resumen["total_registros"] == 1000
    assert 10.0 <= float(resumen["porcentaje_positivos"]) <= 45.0

    metricas = entrenar_y_evaluar(
        dataset_path=ds_path,
        weights_path=w_path,
        metrics_path=m_path,
    )
    assert float(metricas["accuracy"]) >= 0.90
    assert float(metricas["f1_score"]) >= 0.85
    assert float(metricas["roc_auc"]) >= 0.95

    trama_normal = generar_telemetria_quebrada("Q01_LIBERTAD", "normal", seed=1)
    trama_extrema = generar_telemetria_quebrada("Q01_LIBERTAD", "extremo_yaku", seed=1)

    pred_normal = predecir_desde_propiedades(
        trama_normal["services"][0]["properties"], weights_path=w_path
    )
    pred_extrema = predecir_desde_propiedades(
        trama_extrema["services"][0]["properties"], weights_path=w_path
    )
    assert pred_normal["nivel_alerta"] == "VERDE"
    assert pred_extrema["nivel_alerta"] == "ROJO"


def test_api_endpoints() -> None:
    r_q = listar_quebradas()
    assert r_q["total"] == 5

    r_sim = simular_escenario("extremo_yaku")
    assert len(r_sim["evaluaciones"]) == 5
    assert len(r_sim["tramas_iotda"]) == 5
    assert all(ev["nivel_alerta"] in ("NARANJA", "ROJO") for ev in r_sim["evaluaciones"])

    r_clima = consultar_clima_real(offline=True)
    assert len(r_clima["evaluaciones"]) == 5
    assert "RESPALDO_OFFLINE" in r_clima["fuentes"]

    m_ma = entrenar_en_modelarts(epochs=50, lr=0.01)
    assert float(m_ma["accuracy"]) >= 0.90

    entrada = TelemetriaEntrada(
        quebrada_id="Q01_LIBERTAD",
        rain_intensity_mm_h=5.2,
        rain_24h_mm=22.0,
        rain_72h_mm=36.0,
        soil_moisture_m3_m3=0.38,
        flow_depth_m=0.55,
        vibration_rms_m_s2=0.95,
    )
    r_pred = predecir_riesgo(entrada)
    assert r_pred["nivel_alerta"] == "ROJO"
    assert r_pred["probabilidad_huaico"] >= 0.80
    assert STATIC_DASHBOARD.exists()
    assert estado()["estado"] == "operativo"
