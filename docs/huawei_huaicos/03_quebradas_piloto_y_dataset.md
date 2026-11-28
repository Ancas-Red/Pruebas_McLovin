# Caracterización de Quebradas Piloto y Esquema del Dataset (Lima Este)

Este documento define las **5 quebradas piloto** del corredor Lurigancho-Chosica y Chaclacayo (cuenca baja del río Rímac) y el esquema exacto de datos utilizado tanto por el **Simulador IoT MQTT (Huawei Cloud IoTDA)** como por el **modelo de IA en MindSpore**.

---

## 1. Catálogo de Quebradas Piloto

| ID | Quebrada | Distrito | Latitud ($^\circ$) | Longitud ($^\circ$) | Área $A$ ($\text{km}^2$) | Pendiente cauce $S$ ($\%$) | Número de Curva $CN$ (adim.) | Referencia / Calibración |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `Q01_LIBERTAD` | Quebrada Libertad | Lurigancho-Chosica | $-11.9365$ | $-76.6952$ | $0.54$ | $42.6$ | $87.0$ | Calibración directa de Muñiz & Esenarro (2026) |
| `Q02_QUIRIO` | Quebrada Quirio | Lurigancho-Chosica | $-11.9398$ | $-76.7064$ | $2.85$ | $36.5$ | $86.0$ | Quebrada urbana crítica (alta recurrencia histórica) |
| `Q03_CAROSSIO` | Quebrada Carossio | Lurigancho-Chosica | $-11.9432$ | $-76.6989$ | $1.12$ | $39.8$ | $86.5$ | Impacto directo sobre Carretera Central |
| `Q04_PEDREGAL` | Quebrada Pedregal | Lurigancho-Chosica | $-11.9341$ | $-76.6885$ | $4.20$ | $34.2$ | $85.5$ | Historial severo (1987, 2015, 2017) |
| `Q05_CONDORES` | Quebrada Los Cóndores | Chaclacayo | $-11.9765$ | $-76.7680$ | $3.10$ | $33.0$ | $85.0$ | Corredor urbano Chaclacayo — río Rímac |

> **Nota sobre unidades:**
> - **Latitud / Longitud ($^\circ$):** Grados decimales en sistema WGS84 para georreferenciar cada nodo en el mapa web.
> - **Área $A$ ($\text{km}^2$):** Superficie captadora de lluvia de la microcuenca.
> - **Pendiente $S$ ($\%$):** Relación entre desnivel vertical y distancia horizontal multiplicada por $100$; cuantifica el impulso gravitacional del flujo.
> - **Número de Curva $CN$ (adimensional, $0$–$100$):** Parámetro hidrológico SCS que cuantifica cuánta lluvia se convierte en escorrentía superficial en lugar de infiltrarse.

---

## 2. Esquema de Variables de Entrada (Telemetría IoT + Estáticas)

Cada registro enviado por un nodo (real o simulado) hacia **Huawei Cloud IoTDA** y consumido por el modelo **MindSpore** contiene:

| Campo JSON / CSV | Significado | Unidad | Rango Operativo | Justificación Física |
| :--- | :--- | :---: | :---: | :--- |
| `quebrada_id` | Identificador único de la quebrada | Texto | `Q01`–`Q05` | Permite la evaluación hiperlocal individualizada. |
| `timestamp_utc` | Marca de tiempo ISO-8601 | UTC | — | Sincronización de series temporales y cálculo de latencia. |
| `rain_intensity_mm_h` | Intensidad de lluvia instantánea ($I$) | $\text{mm/h}$ | $0.0$ – $45.0$ | Tasa de aporte de agua ($1\text{ mm/h} = 1\text{ L/m}^2\cdot\text{h}$). |
| `rain_24h_mm` | Precipitación acumulada últimas $24\text{ h}$ ($P_{24\text{h}}$) | $\text{mm}$ | $0.0$ – $80.0$ | Principal detonante operativo (umbral crítico $\approx 20\text{ mm}$). |
| `rain_72h_mm` | Precipitación antecedente $72\text{ h}$ ($P_{72\text{h}}$) | $\text{mm}$ | $0.0$ – $120.0$ | Mide el pre-humedecimiento progresivo del suelo antes de la tormenta. |
| `soil_moisture_m3_m3` | Humedad volumétrica del suelo ($\theta$) | $\text{m}^3/\text{m}^3$ | $0.05$ – $0.50$ | Fracción de poros llenos de agua; reduce la cohesión del talud. |
| `flow_depth_m` | Nivel / tirante de flujo en cauce ($h$) | $\text{m}$ | $0.00$ – $5.00$ | Confirmación hidráulica directa de activación en quebrada. |
| `vibration_rms_m_s2` | Vibración del terreno (geófono/acelerómetro) | $\text{m/s}^2$ | $0.00$ – $3.50$ | Detecta el paso de bloques y detritos gruesos aguas arriba. |
| `slope_pct` | Pendiente media del cauce ($S$) | $\%$ | $20.0$ – $60.0$ | Factor geomorfológico estático de susceptibilidad. |
| `curve_number` | Número de Curva SCS ($CN$) | Adim. | $70.0$ – $95.0$ | Controla la generación de escorrentía directa $Q_{\text{esc}}$ ($\text{mm}$). |
| `runoff_scs_mm` | Escorrentía directa calculada ($Q_{\text{esc}}$) | $\text{mm}$ | $0.0$ – $60.0$ | Variable física derivada (ingeniería de características). |

---

## 3. Formato de Mensaje MQTT Compatible con Huawei Cloud IoTDA

```json
{
  "services": [
    {
      "service_id": "HuaicoTelemetry",
      "properties": {
        "quebrada_id": "Q01_LIBERTAD",
        "rain_intensity_mm_h": 4.8,
        "rain_24h_mm": 21.4,
        "rain_72h_mm": 34.0,
        "soil_moisture_m3_m3": 0.36,
        "flow_depth_m": 0.42,
        "vibration_rms_m_s2": 0.85
      },
      "event_time": "20261128T214500Z"
    }
  ]
}
```
