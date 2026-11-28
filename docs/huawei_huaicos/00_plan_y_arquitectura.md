# Sistema de Alerta Temprana Hiperlocal de Huaicos en Quebradas Urbanas del Perú (Huawei ICT Competition 2026–2027)

- **Rama de trabajo:** `Huaico-Huawei` (`main` se conserva intacta como plantilla base).
- **Track:** Innovation Competition (Huawei ICT Competition 2026–2027).
- **Equipo (UNI):** Ingeniería Ambiental, Ingeniería de Software, FIEE (por confirmar) + Docente Asesor: **Tino Reyna**.
- **Título oficial (ES):** *Sistema de Alerta Temprana Hiperlocal de Huaicos en Quebradas Urbanas del Perú mediante IoT en Borde e Inteligencia Artificial en Huawei Cloud*.
- **Título oficial (EN):** *Hyperlocal Early Warning System for Flash Floods (Huaicos) in Urban Ravines Using Edge IoT and Huawei Cloud AI*.

---

## 1. Estrategia Tecnológica y de Presupuesto Cero (Huawei Free Tier + Simulación de Alta Fidelidad)

De acuerdo con la *Guía del Concurso Huawei ICT Competition 2026–2027* (Fase Nacional), el sistema puede demostrarse operando en **un escenario real o simulado de alta fidelidad** sin exigir compra de hardware costoso:

1. **Acceso inmediato a herramientas Huawei (sin esperar a pasar fases):**
   - **MindSpore:** Marco de IA *open source* de Huawei instalable localmente (`pip install mindspore`) desde el día 1.
   - **Huawei Cloud (Capa Gratuita / Créditos de Desarrollador):** Permite usar **ModelArts** (entrenamiento e inferencia), **OBS** (almacenamiento de objetos), **IoTDA** (ingesta de dispositivos por protocolo MQTT) y cómputo en la nube desde el inicio del proyecto.
2. **Distintivo técnico sin presupuesto de hardware:**
   - **Gemelo Digital / Simulador IoT de Alta Fidelidad:** Nodos virtuales de quebrada que publican telemetría real en formato **MQTT** hacia **Huawei Cloud IoTDA**, alimentados con series meteorológicas y topográficas reales de quebradas críticas (Chosica, Chaclacayo y sierra del Perú).
   - **Rigor físico e hidrológico hiperlocal:** Calibración por quebrada individual (pendiente, área de aporte, saturación antecedente del suelo e intensidad de lluvia) en lugar de alertas regionales genéricas.

---

## 2. Arquitectura Técnica (Ecosistema Huawei)

```text
[Datos Reales: Precipitación / DEM / Suelo] + [Simulador IoT MQTT (FIEE)]
        │
        ▼
[Huawei Cloud IoTDA] ──► [Huawei Cloud OBS / Base de Datos]
                                │
                                ▼
                  [ModelArts + MindSpore]
          (Predicción de riesgo de activación de quebrada)
                                │
                                ▼
         [Backend API + Dashboard Web de Alerta Temprana]
            (Semáforo hiperlocal por quebrada urbana)
```

---

## 3. Variables Físicas Clave del Modelo (con Unidades de Medida)

| Variable | Símbolo | Unidad de medida | Por qué se usa esta unidad |
| :--- | :---: | :---: | :--- |
| Intensidad de precipitación | $I$ | $\text{mm/h}$ | Mide la lámina de lluvia caída por unidad de tiempo ($1\text{ mm} = 1\text{ L/m}^2$); determina si la lluvia supera la capacidad de infiltración del suelo y detona escorrentía rápida. |
| Lluvia acumulada antecedente (24 h / 72 h) | $P_{24\text{h}}, P_{72\text{h}}$ | $\text{mm}$ | Representa el volumen de agua retenido previamente en la microcuenca por metro cuadrado; un suelo saturado reduce el umbral necesario para activar un huaico. |
| Pendiente media de la quebrada | $S$ | $^\circ$ o $\%$ | Cuantifica la inclinación del terreno; controla directamente la componente gravitacional que moviliza sedimentos y detritos. |
| Área de aporte de la microcuenca | $A$ | $\text{km}^2$ | Define la superficie que capta lluvia hacia el cauce principal, necesaria para estimar el caudal pico. |
| Nivel de flujo / tirante en cauce | $h$ | $\text{m}$ | Altura de la lámina de agua o flujo de detritos medida en el punto de control del sensor IoT respecto al lecho seco. |
| Caudal líquido o detrítico estimado | $Q$ | $\text{m}^3/\text{s}$ | Volumen de mezcla agua-sedimento que atraviesa una sección transversal por segundo; permite dimensionar el impacto aguas abajo. |
| Humedad volumétrica del suelo | $\theta$ | $\text{m}^3/\text{m}^3$ (o $\%$) | Fracción de volumen de agua por volumen de suelo; indica proximidad al punto de saturación e inestabilidad de ladera. |
| Probabilidad de activación de huaico | $P_{\text{huaico}}$ | Adimensional ($0\text{ a }1$, o $\%$) | Salida del modelo de IA (MindSpore) para activar niveles de alerta (Verde / Amarillo / Naranja / Rojo). |

---

## 4. Hitos hacia el 70 % del Prototipo y Base Bibliográfica

1. **Hito 1 — Base Científica (APA 7):** Recopilar y estructurar artículos revisados por pares sobre umbrales de lluvia para huaicos/flujos de detritos en Perú (Chosica/Rímac), modelos hidrológicos e IA aplicada a alertas tempranas.
2. **Hito 2 — Dataset y Variables de Quebradas Piloto:** Delimitar 3 a 5 quebradas críticas (ej. Quirio, Pedregal, Carossio, Rayos de Sol en Chosica/Chaclacayo) usando el DEM existente y datos climáticos.
3. **Hito 3 — Modelo en MindSpore / ModelArts:** Entrenar el clasificador/predictor de riesgo y exportar métricas de validación (Precision, Recall, F1-score, AUC).
4. **Hito 4 — Simulador IoT MQTT + Dashboard:** Conectar el flujo de datos simulado en tiempo real con el panel visual de alertas hiperlocales (alcanzando el $\ge 70\,\%$ del prototipo funcional para gestionar el contacto con el coordinador UNI e inscripción).
