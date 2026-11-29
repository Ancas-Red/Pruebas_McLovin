---
name: evaluacion-manuscrito-ambiental
description: Flujo guiado en español para evaluar manuscritos o borradores de ciencias e ingeniería ambiental orientados a Environmental Science & Technology (ES&T) u otras revistas ambientales, combinando análisis de encaje, revisión independiente y contraste bibliográfico.
---

# Evaluación de Manuscrito Ambiental (ES&T)

Usa esta skill cuando el usuario quiera evaluar, mejorar o preparar un borrador, resumen o manuscrito ambiental para enviarlo a **Environmental Science & Technology (ES&T)** o decidir si conviene redirigirlo a otra revista.

## Flujo de trabajo

1. **Leer criterios base**:
   - Lee `../environmental-science-and-technology/SKILL.md`.
   - Antes de dar recomendaciones finales de envío, consulta `../../resources/source-basis.md` y `../../resources/official-source-map.md`.

2. **Contrastar novedad y antecedentes (si hay skills científicas activas)**:
   - Si el manuscrito menciona compuestos o contaminantes concretos, usa `pubchem-database` para verificar identidades químicas/propiedades si hace falta.
   - Usa `literature-search-openalex`, `literature-search-europepmc` o `pubmed-database` (del plugin `science`) para comprobar si la aportación mecanística propuesta ya está publicada o cómo posicionarse frente a trabajos recientes.

3. **Auditoría independiente con `revisor-est`**:
   - Invoca al subagente `revisor-est` pasándole únicamente el texto del borrador/resumen y los datos experimentales declarados (sin el historial de conversación) para detectar sesgos, lagunas de QA/QC o riesgos de *desk-reject*.

4. **Verificación de instrucciones oficiales en vivo**:
   - Si el usuario está cerca del envío final, busca las *Author Guidelines* actuales de *Environmental Science & Technology* en ACS Publications para confirmar límites de extensión, formato de resumen, organización de *Supporting Information* (SI) y política de datos/IA.

5. **Formato de salida**:
   - Responde en español de España claro y estructurado.
   - Incluye el bloque resumen estándar de `environmental-science-and-technology` (`[Fit]`, `[Target]`, `[Topic tags]`, `[Method/evidence]`, `[Top risk]`, `[Official items to re-check]`, `[Re-route suggestion]`) seguido de recomendaciones accionables concretas.
