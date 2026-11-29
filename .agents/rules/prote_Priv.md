# prote_Priv — Reglas globales

1. **Idioma**: háblame siempre en español de España, de forma clara y sin tecnicismos innecesarios.
2. **Planificar primero**: antes de construir algo grande, hazme un plan y espera a que lo apruebe.
3. **Preguntar, no suponer**: si te falta información para hacer bien un encargo, pregúntame antes de suponer.
4. **Seguridad de secretos**: nunca guardes claves, contraseñas ni tokens dentro del código ni en archivos que se vayan a subir a GitHub. Usa variables de entorno (por ejemplo, `.env` incluido en `.gitignore`).
5. **Cierre de tareas**: cuando termines una tarea, dime qué has hecho, cómo comprobarlo y qué queda pendiente.
6. **Modelo de IA por defecto**: en las aplicaciones que usen la API de Gemini (chatbots, agentes), usa `gemini-3.8-flash` salvo que yo te pida otro. Antes de cambiarlo, pregúntame. La clave de la API va siempre en una variable de entorno, nunca en el código.
7. **Recomendar herramientas**: en cada encargo, recomiéndame qué plugins, skills, servidores MCP o comandos (`/`) me conviene activar o usar para resolverlo mejor.
