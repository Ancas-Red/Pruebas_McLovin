"""Script de entrenamiento oficial para Huawei Cloud ModelArts (MindSpore).

Uso en local o en un Notebook / Training Job de Huawei Cloud ModelArts:
    python -m src.huaicos.train_modelarts --epochs 120 --lr 0.01

Si `mindspore` está instalado (entorno ModelArts / Ascend / CPU), entrena la red
neuronal `MindSporeHuaicoNet` (9 -> 16 -> 8 -> 1) con `BCEWithLogitsLoss` y
`Adam`, y exporta el checkpoint `.ckpt` junto con las métricas.
Si `mindspore` no está instalado localmente, ejecuta automáticamente el
entrenamiento compatible de `src.huaicos.model_mindspore` para validación.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from src.huaicos.dataset_generator import DEFAULT_DATASET_PATH, FEATURE_COLUMNS
from src.huaicos.model_mindspore import (
    MINDSPORE_DISPONIBLE,
    calcular_metricas,
    cargar_dataset_csv,
    entrenar_y_evaluar,
)

ROOT = Path(__file__).resolve().parents[2]
MODELARTS_OUTPUT_DIR = ROOT / "data" / "huaicos" / "modelarts_output"


def entrenar_en_modelarts(epochs: int = 120, lr: float = 0.01) -> dict:
    MODELARTS_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    if not MINDSPORE_DISPONIBLE:
        metricas = entrenar_y_evaluar()
        metricas["nota_entorno"] = (
            "MindSpore no instalado en este entorno local; se ejecutó el motor "
            "compatible. Subir este script a Huawei Cloud ModelArts para entrenar "
            "MindSporeHuaicoNet nativo y exportar .ckpt."
        )
        return metricas

    import mindspore as ms  # type: ignore
    from mindspore import Tensor, nn, ops  # type: ignore
    from src.huaicos.model_mindspore import (
        MindSporeHuaicoNet,
        _calcular_normalizacion,
        _normalizar,
    )

    ms.set_context(mode=ms.PYNATIVE_MODE)
    x_all, y_all = cargar_dataset_csv(DEFAULT_DATASET_PATH)
    corte = int(0.8 * len(x_all))
    x_train_raw, y_train = x_all[:corte], y_all[:corte]
    x_test_raw, y_test = x_all[corte:], y_all[corte:]

    medias, desv = _calcular_normalizacion(x_train_raw)
    x_train = Tensor(_normalizar(x_train_raw, medias, desv), ms.float32)
    y_train_t = Tensor([[float(v)] for v in y_train], ms.float32)
    x_test = Tensor(_normalizar(x_test_raw, medias, desv), ms.float32)

    net = MindSporeHuaicoNet(n_features=len(FEATURE_COLUMNS))
    loss_fn = nn.BCEWithLogitsLoss()
    optimizer = nn.Adam(net.trainable_params(), learning_rate=lr)

    def forward_fn(data, label):
        logits = net(data)
        return loss_fn(logits, label)

    grad_fn = ms.value_and_grad(forward_fn, None, optimizer.parameters)

    net.set_train(True)
    for _ in range(epochs):
        _, grads = grad_fn(x_train, y_train_t)
        optimizer(grads)

    net.set_train(False)
    probs = ops.sigmoid(net(x_test)).asnumpy().flatten().tolist()
    metricas = calcular_metricas(y_test, probs)
    metricas["motor"] = "Huawei MindSpore Nativo (ModelArts)"

    ckpt_path = MODELARTS_OUTPUT_DIR / "huaico_mindspore.ckpt"
    ms.save_checkpoint(net, str(ckpt_path))
    (MODELARTS_OUTPUT_DIR / "metricas_modelarts.json").write_text(
        json.dumps(metricas, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return metricas


def main() -> None:
    parser = argparse.ArgumentParser(description="Entrenamiento Huawei ModelArts MindSpore")
    parser.add_argument("--epochs", type=int, default=120)
    parser.add_argument("--lr", type=float, default=0.01)
    args = parser.parse_args()
    res = entrenar_en_modelarts(epochs=args.epochs, lr=args.lr)
    print(json.dumps(res, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
