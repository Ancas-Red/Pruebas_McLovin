# Guía de Despliegue en Huawei Cloud (Capa Gratuita / Créditos de Desarrollador)

Esta guía detalla los pasos exactos para ejecutar el proyecto en el ecosistema oficial de **Huawei Cloud** sin presupuesto de hardware, cumpliendo al 100 % el requisito tecnológico del *Track Innovation*.

---

## 1. Almacenamiento del Dataset en Huawei Cloud OBS
1. Inicia sesión en la consola de **Huawei Cloud** (región recomendada: `LA-Sao Paulo1` o `LA-Mexico1` por menor latencia desde Perú).
2. Abre **OBS (Object Storage Service)** y crea un bucket privado llamado `sat-huaicos-uni-data`.
3. Sube el archivo generado localmente:
   - `data/huaicos/dataset_quebradas_piloto.csv`
   - `src/huaicos/train_modelarts.py`

---

## 2. Entrenamiento Nativo de MindSpore en Huawei Cloud ModelArts
1. Abre **ModelArts → DevEnviron → Notebook** (selecciona la imagen gratuita con **MindSpore + Python** en CPU o Ascend/GPU si tienes créditos activos).
2. Sube la carpeta `src/huaicos/` y `data/huaicos/dataset_quebradas_piloto.csv` al entorno de trabajo (o descárgalos desde OBS).
3. Ejecuta en la terminal del Notebook de ModelArts:
   ```bash
   python -m src.huaicos.train_modelarts --epochs 120 --lr 0.01
   ```
4. El script detectará `mindspore` nativamente, entrenará `MindSporeHuaicoNet` ($9 \rightarrow 16 \rightarrow 8 \rightarrow 1$) con `BCEWithLogitsLoss` y `Adam`, y guardará:
   - `data/huaicos/modelarts_output/huaico_mindspore.ckpt`
   - `data/huaicos/modelarts_output/metricas_modelarts.json`

---

## 3. Conexión IoT en Tiempo Real con Huawei Cloud IoTDA
1. Abre **IoTDA (IoT Device Access)** en Huawei Cloud y crea una instancia gratuita.
2. Crea un **Producto** llamado `EstacionQuebradaHuaico` con protocolo **MQTT** y formato **JSON**.
3. Define el servicio `HuaicoTelemetry` con las propiedades exactas de `docs/huawei_huaicos/03_quebradas_piloto_y_dataset.md`:
   - `quebrada_id` (string), `rain_intensity_mm_h` (decimal), `rain_24h_mm` (decimal), `rain_72h_mm` (decimal), `soil_moisture_m3_m3` (decimal), `flow_depth_m` (decimal), `vibration_rms_m_s2` (decimal).
4. Registra un dispositivo (ej. `Q01_LIBERTAD`) y guarda su `Device ID` y `Secret` **únicamente en variables de entorno** (nunca en el código):
   ```powershell
   $env:HUAWEI_IOTDA_HOST="tu-endpoint-iotda.iot-mqtts.la-south-2.myhuaweicloud.com"
   $env:HUAWEI_IOTDA_PORT="1883"
   $env:HUAWEI_IOTDA_DEVICE_ID="tu_device_id"
   $env:HUAWEI_IOTDA_SECRET="tu_secret"
   ```
5. Ejecuta `publicar_mqtt_huawei_iotda(...)` desde `src/huaicos/iot_simulator.py` para enviar tramas reales al broker de Huawei Cloud.
