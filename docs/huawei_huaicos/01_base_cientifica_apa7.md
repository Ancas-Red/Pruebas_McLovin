# Base Científica y Referencias Bibliográficas (APA 7) — Alerta Temprana de Huaicos en Perú

Este documento reúne la evidencia científica verificada que sustenta los umbrales de precipitación, las variables físicas del modelo y la arquitectura híbrida (física + IoT + Machine Learning) del proyecto en la rama `Huaico-Huawei`.

---

## 1. Hallazgos Cuantitativos Clave para el Modelo (con Unidades de Medida)

1. **Umbrales de lluvia empíricos en cuencas áridas y quebradas de Lima (Perú):**
   - **Lluvia total de evento:** Eventos que superan los $10\text{ mm}$ de precipitación acumulada disparan de forma consistente flujos de lodo/huaicos en la costa árida peruana, mientras que en los eventos extremos de El Niño Costero (2017) y Ciclón Yaku (2023) se registraron acumulados de $12\text{ mm}$ a $20.49\text{ mm}$ en $24\text{ h}$ precedidos por lluvias ligeras antecedentes (Goyburo et al., 2025).
   - **Intensidad y duración:** Lluvias con una intensidad $I \ge 1.13\text{ mm/h}$ sostenida durante al menos $5\text{ h}$, o picos de intensidad $I > 1.25\text{ mm/h}$, representan un riesgo sustancial de activación de quebradas (Goyburo et al., 2025). *(Nota de unidades: $1\text{ mm/h}$ equivale a $1\text{ L/m}^2$ por cada hora; en suelos áridos con escasa cobertura vegetal y pendiente alta, esa tasa supera rápidamente la infiltración inicial).*
   - **Umbral operativo en $24\text{ h}$ para sistemas de alerta temprana (SAT) andinos:** En cuencas andinas peruanas con escasez de datos (caso Chasquitambo, calibrado con el Ciclón Yaku 2023), se propone un umbral operativo de **$20\text{ mm}$ en $24\text{ h}$** para activar protocolos de monitoreo y alerta temprana, donde los flujos extremos alcanzan velocidades de hasta $4.5\text{ m/s}$ y tirantes de $7.0\text{ m}$ (Flores et al., 2026).

2. **Parámetros hidrológicos y geomorfológicos específicos de Chosica (Lurigancho-Chosica, Lima):**
   - En la subcuenca **Libertad (Chosica)**, con una superficie de $0.54\text{ km}^2$, longitud de cauce de $1.34\text{ km}$ y pendiente media de la cuenca de $68.05\,\%$ ($42.6\,\%$ en el cauce), la escorrentía domina rápidamente sobre la infiltración (Número de Curva $CN = 87.0$) y el evento histórico del 25 de enero de 2017 se detonó con $19.5\text{ mm}$ en $24\text{ h}$ (Muñiz & Esenarro, 2026).
   - Las precipitaciones máximas de diseño en $24\text{ h}$ para Chosica oscilan entre $22.98\text{ mm}$ ($T_R = 25\text{ años}$) y $39.13\text{ mm}$ ($T_R = 100\text{ años}$), con concentraciones volumétricas de sedimentos $C_v$ entre $0.20$ y $0.35$ (adimensional, fracción volumen sólido/volumen total) (Muñiz & Esenarro, 2026).

3. **Justificación de IA ligera + IoT en cuencas con pocos eventos históricos:**
   - Los registros históricos de huaicos suelen ser pequeños y muy desbalanceados (pocos días con huaico frente a cientos de días secos). Modelos supervisados ligeros e interpretables entrenados con variables de magnitud de lluvia y dinámica temporal logran métricas altas ($\text{AUC-ROC} = 0.890$, $F_1\text{-macro} = 0.911$) incluso con inventarios reducidos (Ikhsan et al., 2025).
   - La literatura reciente respalda combinar **sensores IoT locales** (alta frecuencia temporal) con **restricciones físicas hidrológicas** y **aprendizaje automático** en la nube para generar alertas tempranas accionables (Kosmanos et al., 2026).

---

## 2. Quebradas Piloto Propuestas (Lima Este — Chosica / Chaclacayo)

Para demostrar el carácter **hiperlocal** del sistema (evaluar quebrada por quebrada y no todo Lima como un bloque), se propone iniciar con un conjunto piloto en el valle del Rímac:
1. **Quebrada Libertad** (Lurigancho-Chosica) — cuenta con parámetros calibrados publicados ($A = 0.54\text{ km}^2$, $CN = 87.0$, $S_{\text{cauce}} = 42.6\,\%$) ideales para validar nuestro modelo físico-IA.
2. **Quebrada Quirio** (Lurigancho-Chosica) — una de las de mayor recurrencia histórica y alta densidad urbana en su cono deyectivo.
3. **Quebrada Carossio** (Lurigancho-Chosica) — crítica por su impacto directo sobre la Carretera Central.
4. **Quebrada Pedregal** (Lurigancho-Chosica) — quebrada emblemática con historial documentado desde 1987 y 2015–2017.
5. **Quebrada Los Cóndores / Huascarán** (Chaclacayo) — representativa del corredor Chaclacayo hacia el río Rímac.

---

## 3. Referencias Bibliográficas (Formato APA 7)

- Flores, H., Medina, K., Castillo-Vergara, F., Iribarren, P., Azócar, G., Salazar, C., & Loarte, E. (2026). Numerical simulation of rainfall-induced debris flows triggered by Cyclone Yaku 2023 in Chasquitambo, Peru. *Hydrology*, *13*(3), 83. https://www.mdpi.com/2306-5338/13/3/83
- Goyburo, A., Gutierrez, L., Rau, P., & Lavado-Casimiro, W. (2025). Empirical rainfall thresholds for mudflow events in an arid basin of the Peruvian coast. *Frontiers in Water*, *7*, 1637115. https://doi.org/10.3389/frwa.2025.1637115
- Ikhsan, J., Fuqaha, S., & Putra, A. P. (2025). Machine learning for rainfall-driven debris flow prediction in data-scarce volcanic watersheds. *Revue d'Intelligence Artificielle / IIETA*. https://iieta.org/download/file/fid/192251
- Kosmanos, D., Kokkinou, D., & Karetsos, G. T. (2026). A comprehensive survey on IoT and machine learning for flood early warning systems. *Electronics*, *15*(22), 5243. https://www.mdpi.com/2079-9292/15/22/5243
- Muñiz, M. H., & Esenarro, D. (2026). Effect of barrier location on debris flow in a watershed in Chosica, Peru. *Infrastructures*, *11*(7), 226. https://doi.org/10.3390/infrastructures11070226
