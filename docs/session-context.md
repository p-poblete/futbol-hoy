# Continuidad — Futbol-hoy

## Estado actual (2026-12-20)

- Ronda visual (sin commit):
  - Chat fuera de la vista: se quitaron el botón y la sección, y ya no se importa `chat.ts`; el backend sigue.
  - Franja superior verde `#123f2b` a todo el ancho; Ajustes se despliega en ella como vista propia.
  - Ligas ordenables arrastrando con la agarradera o con el teclado (Espacio, flechas, Escape); `moverA` en `preferencias.ts` con su test.
  - Logos de liga del CDN de ESPN (`logoLiga` en `catalogo.ts`) y escudos reducidos con el combinador.
  - Partidos agrupados por liga, iconos SVG y placa al tono `--tab` cuando una mitad se le parece.
  - Revisado con Impeccable (A y B): media de Nielsen 3,0 y CLI sin hallazgos.

- Dirección visual «Cartel» B1 aprobada (`docs/diseno.md`, `docs/diseno/`).
- Corte 1 (portada sin IA) terminado; azules saturados de ESPN suavizados.
- Corte 2 terminado (2a, 2b, 2c). El botón de cabecera ahora se llama «Ajustes».
  - 2a: aviso «Sin actualizar» por día, zona del servidor, zona normalizada en la caché, estado desconocido impide el respaldo 3 h, escudos corruptos descartados.
  - 2b: panel «Mis ligas» (añadir, quitar, subir/bajar, restablecer) en localStorage.
  - 2c: `/api/equipos` (ESPN teams, caché 24 h) y buscador de favoritos con ★.
- Corte 3 terminado (chat con agente). Sustituido en 3b por Workers AI.
- Corte 3b terminado (chat con Workers AI, plan Free):
  - `src/lib/agente.ts`: `env.AI.run` con `@cf/zai-org/glm-4.7-flash`; cliente inyectable. Historial solo de usuario; tope de 3 herramientas por vuelta.
  - `cloudflare.config.ts`: AI remoto en dev; LIMITADOR de 10 peticiones por 60 s según CF-Connecting-IP.
  - `src/lib/peticion.ts`: valida Content-Type y origen (415/403/429).
  - `src/lib/servicio.ts`: RangeError en UTC+14 arreglado.
  - Quitado `@anthropic-ai/sdk`; `cf` como devDependency.
- Publicado (2026-12-20) en https://futbol-hoy.ppobletea.workers.dev con `npx cf deploy` (versión d7a6629b). Vuelta atrás: desde el panel de Workers (Deployments) o volviendo a desplegar un commit anterior.
- Chat mejorado tras simular ~45 preguntas de usuario: resúmenes redactados en código, equipo (o apodo) detectado en la pregunta y consultado antes del modelo, último resultado del equipo, `proximos_de_liga`, «todas» solo si se pide, tarjetas de la última fecha, texto sin markdown/CJK, respaldo si el modelo responde vacío. censor aprobó.
- Desarrollo: `npm run dev` arranca sin sesión (chat 503); `CF_AI_REMOTO=1 npm run dev` conecta Workers AI. Build y deploy necesitan sesión de Cloudflare.
- Login de Cloudflare con scopes mínimos: `npx cf auth login --scopes account:read user:read ai:write workers_scripts:write` (el login por defecto pide 477 permisos, incluidos los de crear tokens).
- Acceso desde el móvil por la red local: descartado por Piero (ya hay versión publicada).

## Verificación

- Corte 3b: typecheck y 112 tests pasan.
- Build y dev requieren sesión de Cloudflare (`cf login` o `CLOUDFLARE_API_TOKEN`), porque el binding AI es remoto incluso en prerender. Sin ella, el build falla solo por credenciales.
- censor aprobó; minos sin bloqueantes; cerbero sin críticos ni altos.
- linceo no se ejecutó (sin sesión de Cloudflare).

## Pendientes

- Confirmar con una llamada real el error de cuota (3036 / «daily free allocation», criterio 17) y medir Neurons.
- cerbero (medio):
  - El límite por IP es esquivable rotando IPv6; usar prefijo /64.
  - Multiplicación de subpeticiones a ESPN (5 vueltas × 3 herramientas × 7 días); poner tope por petición o deduplicar.
- cerbero (bajo):
  - El historial admite 1000 caracteres frente a 300 de la pregunta.
  - La clave «sin-ip» es compartida en local.
- minos (menor):
  - Faltan tests de ruta para el 429 de cuota y para el 429 de límite por IP.
  - Tarjetas de varias fechas mezcladas; `juegaHoy` sin la tarjeta del finalizado.
  - Cuerpo leído antes del tope de tamaño.
  - El markdown del modelo se muestra tal cual.
  - Tab de la portada que no cambia con «Ver los N partidos» tras preguntar por ayer o mañana.
- censor (menor):
  - Un partido en vivo de ayer no aparece en `proximos_de_equipo`.
  - Los errores no tipados dan un 500 genérico.
- Menores anteriores: fetch de `/api/equipos` sin timeout; `renderAjustes` duplicado; «Sin actualizar desde» usa la hora del servidor.
- Antes de publicar: tope diario de tokens (el límite por IP ya está).
- Siguen pendientes: favicon e identidad propia.

## Siguiente paso

1. Caché en workers.dev: las peticiones repetidas no se aceleran (la Cache API probablemente no actúa en workers.dev, riesgo de §8). Medir y, si se confirma, usar el respaldo en memoria o un dominio propio. Cada pregunta con equipo hace ~46 subpeticiones (límite Free: 50).
2. Calidad del modelo: «¿qué partidos hay hoy?» llegó a decir «4 pendientes» con todos finalizados; los modelos mejores (gpt-oss-120b, deepseek) no están en el plan Free. Medirlo en el corte 5.
3. Pendiente menor: tarjetas de equipo y de fecha mezcladas si el modelo consulta ambas; error de cuota 3036 sin confirmar en real.
4. Corte 4 (`partido_en_vivo` y `tabla_posiciones`) con `/minerva`.
