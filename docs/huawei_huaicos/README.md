# Índice Maestro — SAT Hiperlocal de Huaicos (Rama `Huaico-Huawei`)

**Concurso:** Huawei ICT Competition 2026–2027 · Track *Innovation Competition*  
**Institución:** Universidad Nacional de Ingeniería (UNI) — Perú  
**Docente Asesor:** Tino Reyna  

---

## Documentación Técnica (`docs/huawei_huaicos/`)
1. [00_plan_y_arquitectura.md](00_plan_y_arquitectura.md) — Plan general, estrategia de presupuesto cero y variables físicas con unidades.
2. [01_base_cientifica_apa7.md](01_base_cientifica_apa7.md) — Umbrales hidrológicos calibrados en Perú y 5 referencias científicas verificadas en formato **APA 7**.
3. [02_memoria_tecnica_huawei.md](02_memoria_tecnica_huawei.md) — Memoria Técnica lista para la entrega de la Fase Nacional (febrero 2027).
4. [03_quebradas_piloto_y_dataset.md](03_quebradas_piloto_y_dataset.md) — Caracterización de las 5 quebradas piloto (Chosica / Chaclacayo) y formato JSON MQTT de Huawei Cloud IoTDA.
5. [04_guia_despliegue_huawei_cloud.md](04_guia_despliegue_huawei_cloud.md) — Paso a paso para OBS, ModelArts (MindSpore) e IoTDA.
6. [05_guion_presentacion_y_video_demo.md](05_guion_presentacion_y_video_demo.md) — Guion del video demo y sustentación en inglés (15 min + 5 min Q&A).

---

## Código Fuente (`src/huaicos/`) y Lanzador
- `src/huaicos/config.py` — Parámetros de las 5 quebradas, cálculo físico SCS-CN (`mm`) y semáforo de alertas.
- `src/huaicos/dataset_generator.py` — Generador del dataset calibrado (`2 500` muestras).
- `src/huaicos/iot_simulator.py` — Gemelo Digital IoT compatible con Huawei Cloud IoTDA (MQTT).
- `src/huaicos/weather_live.py` — Conector de clima en vivo (Open-Meteo sin API key) con respaldo offline.
- `src/huaicos/model_mindspore.py` — Modelo de IA (`MindSporeHuaicoNet` + motor portable local).
- `src/huaicos/train_modelarts.py` — Script dedicado de entrenamiento para Huawei Cloud ModelArts.
- `src/huaicos/api_demo.py` — API REST FastAPI + servidor del Dashboard web.
- `src/huaicos/static/index.html` — Dashboard interactivo con mapa Leaflet, escenarios en vivo y visor MQTT IoTDA.
- `iniciar_demo_huaicos.bat` — Lanzador de doble clic para Windows.
- `tests/test_huaicos.py` — Suite de pruebas automatizadas.
