# Continuidad — Futbol-hoy

## Estado actual (2026-12-20)

- Commit `206aae7` movimiento según `docs/spec-movimiento.md` con `/minerva`, 4 cortes en 1 iteración cada uno; 206 tests; typecheck y build pasan; minos SIN BLOQUEANTES; linceo: CLS 0,017, INP ~64 ms, consola limpia.
  - Módulos nuevos: `src/lib/muelle.ts`, `eventos.ts`, `sonido.ts`, `tiron.ts`; `src/cliente/movimiento.ts`, `silbato.ts`.
  - Ajuste «Sonido y vibración» bajo «General» en Ajustes > Ligas (clave `futbolhoy:sonido`).
  - Commit `580decb`: placa que gira y franja del ganador, §3.4.5/6; censor APROBADO, minos sin bloqueantes; 206 tests.
  - Menores: con movimiento reducido el mini cartel recibe dos fundidos superpuestos; el giro de la placa solo hace la entrada (−90°→0); desmarcar favorito sin rebote (la fila desaparece); píldora ausente hasta cargar el JS; AudioContext creado con el ajuste apagado; si `pedir` falla al volver de segundo plano se pierde una celebración; aviso de gol solapa logo y «Ajustes»; vivo→finalizado con etiqueta y marcador cambiado cuenta como gol; primer pitido tras el primer gesto puede perderse; CLS 0,071 del pie al crecer «Resultados» tras un final por temporizador (ya existía).
  - M3/M7 (cuenta atrás que rueda, reloj del partido) sin probar con partidos reales.
- Commit `0aac77c` (colores v2): colores de club según `docs/spec-rediseno.md` §3.8 (blanco/negro por croma, alterno antes que neutro, ΔE OKLab, aclarado conservando tono, color dominante del escudo si ESPN da negro/negro o blanco/gris, contorno del escudo); resultados sin atenuado con franja verde separada del ganador; tema claro blanco neutro (#fff, líneas #e6e6e6, filo 1 px). 180 tests; censor APROBADO; linceo OK.
- Repo en GitHub privado `p-poblete/futbol-hoy` (rama `main`; `master` renombrada). Rama local `corte-1-portada` sin subir.
- Pendiente: conectar Workers Builds desde el panel (Workers & Pages → futbol-hoy → Settings → Builds → Connect; build `npm test && npm run build`, deploy `npx cf deploy`, raíz `/`). Riesgos: nombre del Worker (config en `cloudflare.config.ts`, no wrangler) y permiso `ai:write` del token de build (si falla, variable `CLOUDFLARE_API_TOKEN`).
- Menores de colores v2: caché de escudos sin límite; sin reintento si falla el análisis; escudos lazy fuera de pantalla salen gris hasta cargar; Zamalek, Vissel Kobe y Tokyo Verdy quedan grises (escudo sin color dominante); en oscuro los colores claros se apagan (decisión de Piero); plan aparte para escritorio; ★ en mini cartel; escudo de «Tu equipo» a 56 px.
- Rediseño v2 terminado con `/minerva` (spec `docs/spec-rediseno.md`, 6 cortes): identidad Barlow/Schibsted y césped; placa fija con `mitadContraPlaca` y cuenta atrás; capas En vivo/Próximos/Resultados/Otras ligas con mini cartel; Tu equipo protagonista; Ajustes en `<dialog>` con pestañas y regiones; esqueletos (CLS 0,83→0,018).
- Crítica Nielsen final 2,9 y 2,8 (C20 pide ≥3,3). Causa principal: «En otras ligas» antes de Resultados en el nivel 2; Piero decidió mantenerlo. Sin P0.
- Chat fuera de la vista (sin botón ni sección; el backend sigue).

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

- Colores v2 (`0aac77c`): 180 tests; censor APROBADO; linceo OK.
- Rediseño v2: typecheck, 169 tests y build pasan. Corte 3 a la 2.ª iteración (bloqueante de `minos`: el nivel 4 ocultaba partidos sin confirmar). CLS 0,018.
- Corte 3b: typecheck y 112 tests pasan.
- Build y dev requieren sesión de Cloudflare (`cf login` o `CLOUDFLARE_API_TOKEN`), porque el binding AI es remoto incluso en prerender. Sin ella, el build falla solo por credenciales.
- censor aprobó; minos sin bloqueantes; cerbero sin críticos ni altos.
- linceo no se ejecutó (sin sesión de Cloudflare).

## Pendientes

- Movimiento (pendientes menores de minos y de prueba real, ver Estado actual): con movimiento reducido, el mini cartel recibe dos fundidos superpuestos; el giro de la placa solo hace la entrada (−90°→0); desmarcar favorito sin rebote; píldora ausente hasta cargar el JS; AudioContext con el ajuste apagado; pérdida de celebración si `pedir` falla al volver de segundo plano; aviso de gol que solapa logo y «Ajustes»; vivo→finalizado con etiqueta y marcador cambiado cuenta como gol; primer pitido tras el primer gesto; CLS 0,071 del pie al crecer «Resultados» (ya existía); M3/M7 sin probar con partidos reales.
- Pasada de Unslop (antislop) sobre la interfaz.
- Logo de la app con la skill `logo-design`.
- Commit `0b13737` («Sin confirmar» en partidos por jugar con la hora pasada) sin subir; subirlo despliega por Workers Builds.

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

1. Conectar Workers Builds desde el panel (ver Estado actual) y comprobar un despliegue desde `main`.
2. Spec del escritorio (1280 px, columna estrecha) con su propio plan, como pidió Piero. Pendientes del rediseño: escudo de «Tu equipo» pedido a 56 px y mostrado a 80 (borroso en alta densidad); el mini cartel no lleva ★ (spec §3.5); foco de «Actualizar» sin probar en navegador; `docs/diseno.md` desfasado frente a v2; copia Impeccable 4.8.0 de Codex.
3. Caché en workers.dev: las peticiones repetidas no se aceleran (la Cache API probablemente no actúa en workers.dev, riesgo de §8). Medir y, si se confirma, usar el respaldo en memoria o un dominio propio. Cada pregunta con equipo hace ~46 subpeticiones (límite Free: 50).
4. Calidad del modelo: «¿qué partidos hay hoy?» llegó a decir «4 pendientes» con todos finalizados; los modelos mejores (gpt-oss-120b, deepseek) no están en el plan Free. Medirlo en el corte 5.
5. Pendiente menor: tarjetas de equipo y de fecha mezcladas si el modelo consulta ambas; error de cuota 3036 sin confirmar en real.
6. Corte 4 (`partido_en_vivo` y `tabla_posiciones`) con `/minerva`.
