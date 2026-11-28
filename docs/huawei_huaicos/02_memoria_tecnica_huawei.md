# Memoria Técnica del Proyecto — Huawei ICT Competition 2026–2027 (Track Innovation)

**Título (ES):** *Sistema de Alerta Temprana Hiperlocal de Huaicos en Quebradas Urbanas del Perú mediante IoT en Borde e Inteligencia Artificial en Huawei Cloud*  
**Título (EN):** *Hyperlocal Early Warning System for Flash Floods (Huaicos) in Urban Ravines Using Edge IoT and Huawei Cloud AI*  
**Institución:** Universidad Nacional de Ingeniería (UNI) — Perú  
**Equipo:** Ingeniería Ambiental · Ingeniería de Software · FIEE (por confirmar)  
**Docente Asesor (Instructor):** Tino Reyna  
**Rama del repositorio:** `Huaico-Huawei`

---

## 1. Planteamiento del Problema y Brecha Operativa

### 1.1 Contexto en el Perú
Los flujos de detritos y lodo (conocidos en el Perú como **huaicos**) constituyen uno de los peligros geodinámicos más destructivos en zonas urbanas de piedemonte andino. En el corredor **Lurigancho-Chosica y Chaclacayo** (cuenca baja del río Rímac, Lima Este), las quebradas secas presentan pendientes pronunciadas, roca intrusiva fracturada y escasa cobertura vegetal, lo que provoca activaciones recurrentes entre enero y abril —agravadas durante episodios de El Niño Costero (2017) y el Ciclón Yaku (2023)— que impactan directamente viviendas asentadas sobre los conos deyectivos y la Carretera Central (Muñiz & Esenarro, 2026; Goyburo et al., 2025).

### 1.2 Por qué las soluciones actuales son insuficientes
1. **Alertas regionales poco accionables:** Los avisos meteorológicos convencionales cubren provincias o cuencas amplias y no distinguen qué quebrada específica se activará ni con cuántos minutos de anticipación.
2. **Escasez de instrumentación continua por quebrada:** La mayoría de quebradas urbanas carecen de redes densas de pluviómetros y sensores de tirante en tiempo real, y las barreras transversales instaladas suelen colmatarse rápidamente si no se acompañan de monitoreo continuo (Muñiz & Esenarro, 2026).
3. **Modelos físicos demasiado lentos para tiempo real:** Los simuladores hidráulicos bidimensionales (FLO-2D, HEC-RAS 2D) son excelentes para mapas de peligro estáticos, pero exigen alto coste computacional y no permiten inferencia en segundos frente a tormentas convectivas súbitas (Ikhsan et al., 2025).

---

## 2. Propuesta de Valor y Distintivo Tecnológico

Proponemos un **Sistema de Alerta Temprana (SAT) Hiperlocal** que evalúa el riesgo **quebrada por quebrada** en tiempo real combinando:
1. **Física hidrológica calibrada por microcuenca:** Umbrales empíricos y parámetros geomorfológicos locales (pendiente $S$, Número de Curva $CN$, lluvia antecedente $P_{24\text{h}}, P_{72\text{h}}$ e intensidad horaria $I$).
2. **Inteligencia Artificial sobre ecosistema Huawei:** Entrenamiento e inferencia de baja latencia con **MindSpore** y **Huawei Cloud ModelArts**, optimizado para conjuntos de datos pequeños y desbalanceados.
3. **Gemelo Digital IoT (Estrategia Presupuesto Cero):** Nodos virtuales de sensores en quebrada que publican telemetría real en formato **MQTT** hacia **Huawei Cloud IoTDA**, alimentados con series meteorológicas y físicas reales. Esto permite validar toda la cadena tecnológica *end-to-end* sin depender de compra inmediata de hardware costoso y deja el sistema listo para conectar sensores físicos (ESP32/LoRaWAN) sin cambiar una sola línea de la nube.

---

## 3. Arquitectura Técnica sobre Ecosistema Huawei

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ CAPA DE CAMPO / BORDE (EDGE IoT — REAL O GEMELO DIGITAL DE ALTA FIDELIDAD) │
│  • Nodos por quebrada: Pluviómetro (mm/h), Tirante ultrasónico (m),     │
│    Humedad de suelo (m³/m³), Vibración/Geófono (m/s²)                   │
│  • Protocolo estándar: MQTT sobre TLS (JSON IoTDA)                      │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ CAPA DE INGESTA Y ALMACENAMIENTO — HUAWEI CLOUD                         │
│  • Huawei Cloud IoTDA (IoT Device Access): gestión de nodos y reglas    │
│  • Huawei Cloud OBS (Object Storage Service): históricos y datasets     │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ CAPA DE INTELIGENCIA ARTIFICIAL — HUAWEI AI STACK                       │
│  • Huawei Cloud ModelArts + MindSpore:                                  │
│      - Preprocesamiento físico (escorrentía SCS-CN, acumulados 24/72 h) │
│      - Red neuronal ligera (MLP / clasificador de riesgo calibrado)     │
│      - Salida: P_huaico ∈ [0, 1] y nivel de alerta (Verde/Amarillo/     │
│        Naranja/Rojo) con latencia de inferencia < 100 ms                │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ CAPA DE APLICACIÓN Y DIFUSIÓN COMUNITARIA                               │
│  • API REST (FastAPI) + Panel Web Hiperlocal por Quebrada               │
│  • Semáforo en tiempo real, curva de lluvia acumulada y protocolo       │
│    de acción para Defensa Civil / municipalidades distritales           │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Fundamento Físico-Hidrológico y Unidades de Medida

Para que la IA no sea una "caja negra", el modelo incorpora variables físicas con significado hidrológico explícito:

1. **Escorrentía superficial estimada (Método SCS-CN):**
   $$S_{\text{ret}} = \frac{25400}{CN} - 254 \quad [\text{mm}]$$
   $$Q_{\text{esc}} = \frac{(P_{24\text{h}} - 0.2\,S_{\text{ret}})^2}{P_{24\text{h}} + 0.8\,S_{\text{ret}}} \quad [\text{mm}], \quad \text{para } P_{24\text{h}} > 0.2\,S_{\text{ret}}$$
   * **Unidades y justificación:** $S_{\text{ret}}$ (retención potencial máxima del suelo) y $Q_{\text{esc}}$ (lámina de escorrentía directa) se expresan en **milímetros ($\text{mm}$)** porque $1\text{ mm}$ de lámina equivale exactamente a $1\text{ L/m}^2$ sobre la microcuenca. El Número de Curva ($CN$, adimensional, de $0$ a $100$) refleja la impermeabilidad y baja cobertura vegetal de la quebrada (en Chosica, $CN \approx 87.0$; Muñiz & Esenarro, 2026).

2. **Índice de Intensidad-Duración y Lluvia Antecedente:**
   * **Intensidad de lluvia ($I$, en $\text{mm/h}$):** Mide la velocidad de aporte de agua por metro cuadrado. En cuencas áridas peruanas, $I \ge 1.13\text{ mm/h}$ sostenida durante $5\text{ h}$ o picos $I > 1.25\text{ mm/h}$ elevan drásticamente el riesgo (Goyburo et al., 2025).
   * **Lluvia acumulada en $24\text{ h}$ ($P_{24\text{h}}$, en $\text{mm}$):** Umbral operativo de activación de alerta temprana en quebradas andinas de Perú fijado en $20\text{ mm/24 h}$ (Flores et al., 2026), con eventos destructivos en Chosica desde $19.5\text{ mm/24 h}$ (Muñiz & Esenarro, 2026).
   * **Lluvia antecedente de $72\text{ h}$ ($P_{72\text{h}}$, en $\text{mm}$) y humedad volumétrica del suelo ($\theta$, en $\text{m}^3/\text{m}^3$):** Representan la saturación previa del terreno; al aumentar $\theta$, disminuye la resistencia al corte del suelo y se necesita menos lluvia para disparar el flujo de detritos.

3. **Variables geomorfológicas e hidráulicas por quebrada:**
   * **Pendiente del cauce ($S$, en $\%$ o $^\circ$):** Controla la energía gravitacional de arrastre.
   * **Tirante o nivel en cauce ($h$, en $\text{m}$):** Altura instantánea de la mezcla agua-sedimento medida en el punto de control respecto al lecho seco.
   * **Caudal detrítico ($Q$, en $\text{m}^3/\text{s}$):** Volumen de flujo que cruza la sección de control por segundo.

---

## 5. Niveles Operativos de Alerta Hiperlocal

| Nivel de Alerta | Probabilidad $P_{\text{huaico}}$ (adimensional) | Condición Física Típica | Acción Recomendada |
| :---: | :---: | :--- | :--- |
| **VERDE (Normal)** | $0.00 \le P < 0.25$ | $P_{24\text{h}} < 5\text{ mm}$, $I < 0.8\text{ mm/h}$, $h < 0.10\text{ m}$ | Monitoreo rutinario cada $15\text{ min}$. |
| **AMARILLO (Vigilancia)** | $0.25 \le P < 0.55$ | $5 \le P_{24\text{h}} < 12\text{ mm}$ o lluvia antecedente elevada | Aviso a comité distrital; aumentar frecuencia de telemetría a $1\text{ min}$. |
| **NARANJA (Preparación)** | $0.55 \le P < 0.80$ | $12 \le P_{24\text{h}} < 20\text{ mm}$ o $I \ge 1.25\text{ mm/h}$ con suelo húmedo | Alerta preventiva en cono deyectivo; preparar rutas de evacuación. |
| **ROJO (Evacuación Inmediata)** | $P \ge 0.80$ | $P_{24\text{h}} \ge 20\text{ mm}$ y/o incremento brusco de $h$ ($\ge 0.35\text{ m}$) | Evacuación inmediata de zonas ribereñas y cierre preventivo de cruces viales. |

---

## 6. Alineamiento con Criterios del Jurado Huawei y *Green Development Award*

1. **Innovación del escenario:** Transición de alertas regionales tardías a alertas hiperlocales por quebrada urbana en un país de altísima vulnerabilidad climática.
2. **Completitud técnica sobre Huawei:** Integración real de **IoTDA + OBS + ModelArts + MindSpore** con arquitectura documentada y código reproducible.
3. **Escalabilidad y viabilidad:** Al apoyarse en datos satelitales/meteorológicos abiertos y un diseño modular compatible con sensores de bajo costo, es replicable en las decenas de quebradas críticas de Lima, Áncash, Arequipa, Cusco y Piura.
4. **Impacto ambiental y climático (*Green Development Award*):** Contribuye directamente a la adaptación al cambio climático y la reducción del riesgo de desastres hidrometeorológicos (ODS 11 y ODS 13), minimizando además la huella energética mediante inferencia ligera en borde/nube.

---

## 7. Referencias (APA 7)
Ver detalle completo y enlaces verificados en [01_base_cientifica_apa7.md](01_base_cientifica_apa7.md).
