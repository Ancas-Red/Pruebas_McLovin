# Guion de Video Demostrativo (Fase Nacional) y Sustentación en Inglés (Regional / Global)

---

## Parte A — Guion del Video Demostrativo (Fase Nacional, ~3 min 30 s)

> **Regla de la Guía Huawei:** Evidencia audiovisual clara, sin cortes engañosos, mostrando entradas → procesamiento con tecnologías Huawei → resultados en un escenario real o simulado de alta fidelidad.

1. **0:00 – 0:35 | El Problema (Ingeniería Ambiental):**
   - Mostrar mapa de Chosica / Chaclacayo y explicar por qué los huaicos en quebradas como Libertad o Quirio se activan con tormentas rápidas ($\ge 20\text{ mm/24 h}$) y por qué las alertas regionales llegan tarde.
2. **0:35 – 1:15 | Arquitectura Huawei (FIEE / Software):**
   - Mostrar el diagrama **IoTDA → OBS → ModelArts / MindSpore → Dashboard Hiperlocal**.
   - Mostrar brevemente el código de `train_modelarts.py` (`MindSporeHuaicoNet`) y las métricas de validación (`Accuracy 99.2 %`, `Recall 100 %`, `ROC-AUC 0.9995`, latencia `< 1 ms`).
3. **1:15 – 2:45 | Demo en Vivo Sin Cortes (Todo el Equipo):**
   - Abrir `http://127.0.0.1:8010` con `iniciar_demo_huaicos.bat`.
   - Clic en **Normal (Seco)**: las 5 quebradas en **VERDE**; mostrar la trama JSON oficial de Huawei Cloud IoTDA abajo a la derecha.
   - Clic en **Pre-Huaico**: las quebradas pasan a **AMARILLO / NARANJA**; explicar el aumento de escorrentía SCS-CN ($Q_{\text{esc}}$ en $\text{mm}$) y humedad $\theta$ ($\text{m}^3/\text{m}^3$).
   - Clic en **Extremo Yaku (2023)**: todas las quebradas críticas pasan a **ROJO (Evacuación Inmediata)** y se muestran las acciones para Defensa Civil.
   - Clic en **Clima Real En Vivo (Open-Meteo)** y **Prueba Manual** modificando $P_{24\text{h}} = 22\text{ mm}$ en `Q01_LIBERTAD`.
4. **2:45 – 3:30 | Impacto y Cierre:**
   - Exportar el reporte JSON y destacar la escalabilidad a todas las quebradas andinas del Perú con costo mínimo y alineamiento al *Green Development Award*.

---

## Parte B — Sustentación Presencial en Inglés (15 min Exposición + 5 min Q&A)

> **Regla de la Guía Huawei:** Suben los **3 estudiantes juntos** al escenario. Todo en **inglés hablado**.

### Reparto de los 15 minutos
- **0:00 – 2:00 (2 min) — Integrante 1 (Ambiental):** *Problem & Hydrological Context.*
  - *"In Peru, urban ravines in Lurigancho-Chosica and Chaclacayo suffer sudden debris flows—locally known as huaicos—triggered by intense rainfall above 20 millimeters in 24 hours. Regional forecasts fail because each ravine has different slope, curve number, and soil saturation."*
- **2:00 – 6:00 (4 min) — Integrante 2 (FIEE / Software):** *Technical Architecture on Huawei Cloud.*
  - *"Our system connects edge IoT telemetry via MQTT to Huawei Cloud IoTDA, stores historical series in OBS, and runs a lightweight MindSpore neural network trained in ModelArts combining physical SCS-CN runoff with real-time sensor variables."*
- **6:00 – 11:00 (5 min) — Los 3 juntos:** *Live Demonstration.*
  - Uno opera los botones del Dashboard (Normal → Pre-Huaico → Yaku → Live Weather), otro explica la trama MQTT IoTDA y el tercero explica el cambio físico de escorrentía $Q_{\text{esc}}$ y tirante $h$ en cada quebrada.
- **11:00 – 15:00 (4 min) — Integrante 3:** *Validation, Business Model & Green Impact.*
  - *"On 500 test cases calibrated with Peruvian coastal and Andean thresholds, our model achieved 99.2% accuracy, 100% recall, and 0.002 milliseconds inference latency. It scales to municipalities at low cost and directly supports climate resilience."*

### Preguntas frecuentes del Jurado (5 min Q&A en Inglés)
1. **Why simulated IoT / Digital Twin instead of physical sensors?**
   - *"Our MQTT payload strictly matches Huawei Cloud IoTDA. By validating the pipeline with a high-fidelity Digital Twin fed by real Open-Meteo and SENAMHI-calibrated thresholds, any low-cost ESP32 or LoRaWAN node can plug in without changing a single line of our cloud architecture."*
2. **How do you avoid false alarms or missed huaicos with small datasets?**
   - *"We embed physical hydrological features—specifically SCS-CN direct runoff in millimeters and 72-hour antecedent rainfall—so the MindSpore network learns physically consistent thresholds and achieves 100% recall on critical events."*
3. **What is the latency and deployment cost?**
   - *"Inference runs in under 1 millisecond, and the entire prototype runs within Huawei Cloud Free Tier and student credits, making it financially viable for Peruvian district municipalities."*
