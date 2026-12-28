# Continuidad — Futbol-hoy

## Estado actual (2026-12-28)

- Tirar para actualizar (2026-12-28): desde cualquier punto en táctil, umbral de unos 94 px y balón girando hasta que llegan los datos (`docs/spec-movimiento.md` §3.5). Probado con toques emulados; falta en teléfono real.
- ESPN da 403 a algunos centros de datos de Cloudflare (visto en GIG) y el reintento desde allí no basta: `src/cliente/api.ts` hace que el navegador pregunte a ESPN directamente (CORS abierto) si la API falla o solo tiene copia. `/api/equipos` no tiene este respaldo.
- Detalle del partido (2026-12-28, `docs/spec-detalle.md`): cada cartel lleva un botón `.abre` que abre `<dialog id="detalle">`; `GET /api/partido?id=` (`src/lib/detalle.ts`) reduce el `summary` de ESPN; HTML en `src/cliente/detalle.ts`. En propia puerta, `team` de ESPN es el equipo beneficiado. Refresco en vivo probado con un partido simulado, no real. Posibles siguientes: tabla por liga, cabecera fija, más días, filtros.
- Relieve e interactividad (2026-12-28): sombras y volumen en carteles, hover (3 %, escudos 16 %), fondo oscuro `#191918`, «Actualizar» con «Actualizando…»/«Al día». Mini cartel sin marcador con columna de 88 px («Cancelado» se cortaba). 217 tests, typecheck y build OK.
- ESPN responde 403 de forma intermitente a la web publicada (3 de 20 peticiones de prueba): `espn.ts` reintenta una vez y `servicio.ts` sirve la última copia buena (3 h, `copia: true` → «Sin actualizar desde»). `/api/partidos` y `/api/equipos` registran el motivo del fallo. Pendiente: mirar en Observability cuántos 403 quedan; el login de `cf` no tiene ese permiso.
- «Hoy» ya no muestra partidos de mañana (retirado el respaldo de nivel 3) ni pide ese día: si no queda nada, «No quedan partidos hoy». «Mañana» se carga al abrirla.
- Logs de Workers activados (2026-12-27) con `observability` en `cloudflare.config.ts`: solo lo que registra el código (errores), 7 días como máximo; el registro por petición se desactivó el 2026-12-28 porque guardaría la IP; antes no se guardaba nada. La portada es estática y no aparece; las preguntas del chat no se registran.
- Ajustes por secciones (2026-12-22): pestaña «Competiciones» con Mis ligas, Mis copas (Internacionales, Nacionales) y Mis selecciones; cada lista se ordena aparte (`MIAS` en `app.ts`, `moverEnSublista`), sobre la misma clave `futbolhoy:mis-ligas`. «Equipos» carga la lista al abrirse: favoritos arriba y buscador debajo, sin botón previo. 216 tests, typecheck y build OK; teclado, arrastre y quitar probados en navegador.
- Estructura por tipo de competición (2026-12-22): `GRUPOS` en `catalogo.ts` (Grandes ligas, Copas internacionales, Copas nacionales, Selecciones, Más ligas; sustituye a `Region`), modelo FotMob/ESPN. En la portada cada capa se separa con `separarPorBloque` (Ligas, Copas, Selecciones, Resto del mundo), primero el bloque del partido más relevante. 10 copas nuevas; las 8 nacionales de las 5 grandes ligas van en `LISTA_INICIAL` (decisión de Piero). Quien ya guardó su lista no las recibe: «Restablecer lista inicial». Las copas nacionales no se piden en `/api/equipos` (límite de subpeticiones). 215 tests, typecheck y build OK; bloque «Selecciones» y «Resultados» dividido sin ver con partidos reales.
- Logo definitivo (2026-12-22): FÚTBOL HOY con la O como balón; paneles verdes, rojos y con latido si hay partidos en vivo. Guía y maestros en `docs/marca/`; favicon, iconos y manifest (`standalone`) en `public/`. 214 tests, typecheck y linceo y build OK. Estado en vivo probado forzando la clase, no con un partido real.
- Escritorio «Escaparate» (`docs/spec-escritorio.md`, desviaciones en §11) con `/minerva`: 2 cortes en 1 iteración cada uno; 214 tests, typecheck y build pasan; censor y minos sin bloqueantes; linceo OK con partidos simulados. Publicado el 2026-12-22 (`25d5cc1`).
- Menores del backend: límite por IP con IPv6 por /64, cuerpo con tope de lectura, historial a 300, ESPN y equipos una vez por pregunta (`memorizar`), tope del mapa de zonas, `proximos_de_liga` ve los partidos en vivo desde ayer, tests de ruta del chat (429 y 413).
- Comprobado: la caché sí actúa en workers.dev (`actualizado` se repite entre peticiones).

- Commit `39b234f`: arreglados 4 menores del movimiento (aviso de gol bajo la cabecera, sin doble fundido reducido, AudioContext solo con sonido, suspendido no cuenta como gol) y pasada anti-slop con `impeccable` (detector limpio; plural, flecha SVG, caret/accent-color). 206 tests y typecheck OK. Sin revisión visual: el control de seguridad bloqueó el script de capturas de linceo; Piero lo revisa en el móvil.
- Commit `206aae7` movimiento según `docs/spec-movimiento.md` con `/minerva`, 4 cortes en 1 iteración cada uno; 206 tests; typecheck y build pasan; minos SIN BLOQUEANTES; linceo: CLS 0,017, INP ~64 ms, consola limpia.
  - Módulos nuevos: `src/lib/muelle.ts`, `eventos.ts`, `sonido.ts`, `tiron.ts`; `src/cliente/movimiento.ts`, `silbato.ts`.
  - Ajuste «Sonido y vibración» bajo «General» en Ajustes > Ligas (clave `futbolhoy:sonido`).
  - Commit `580decb`: placa que gira y franja del ganador, §3.4.5/6; censor APROBADO, minos sin bloqueantes; 206 tests.
  - Menores: el giro de la placa solo hace la entrada (−90°→0); desmarcar favorito sin rebote (la fila desaparece); píldora ausente hasta cargar el JS; si `pedir` falla al volver de segundo plano se pierde una celebración; primer pitido tras el primer gesto puede perderse; CLS 0,071 del pie al crecer «Resultados» tras un final por temporizador (ya existía).
  - M3/M7 (cuenta atrás que rueda, reloj del partido) sin probar con partidos reales.
- Commit `0aac77c` (colores v2): colores de club según `docs/spec-rediseno.md` §3.8 (blanco/negro por croma, alterno antes que neutro, ΔE OKLab, aclarado conservando tono, color dominante del escudo si ESPN da negro/negro o blanco/gris, contorno del escudo); resultados sin atenuado con franja verde separada del ganador; tema claro blanco neutro (#fff, líneas #e6e6e6, filo 1 px). 180 tests; censor APROBADO; linceo OK.
- Repo en GitHub público `p-poblete/futbol-hoy` desde el 2026-12-28: no escribir datos personales en `docs/` (rama `main`; `master` renombrada). Rama local `corte-1-portada` sin subir.
- Workers Builds conectado: cada push a `main` despliega. Comprobado el 2026-12-20 con `cc06a86` (el JS publicado incluye «Sonido y vibración»).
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

- Movimiento (pendientes menores de minos y de prueba real, ver Estado actual): el giro de la placa solo hace la entrada (−90°→0); desmarcar favorito sin rebote; píldora ausente hasta cargar el JS; pérdida de celebración si `pedir` falla al volver de segundo plano; primer pitido tras el primer gesto; CLS 0,071 del pie al crecer «Resultados» (ya existía); M3/M7 sin probar con partidos reales.

- Confirmar con una llamada real el error de cuota (3036 / «daily free allocation», criterio 17) y medir Neurons.
- cerbero (medio): quien controle un /48 IPv6 aún puede agotar la cuota diaria de IA; hace falta un tope diario global.
- cerbero (bajo): la lectura del cuerpo no tiene plazo; la clave «sin-ip» es compartida en local.
- Escritorio: ver con datos reales y en pantalla táctil; esquinas de Ajustes con barra de desplazamiento y halo del interruptor retocados sin nueva captura; E17 cabe por 5 px; pulsar en el velo y soltar dentro cierra Ajustes.
- minos (menor):
  - Tarjetas de varias fechas mezcladas; `juegaHoy` sin la tarjeta del finalizado.
  - El markdown del modelo se muestra tal cual.
  - Tab de la portada que no cambia con «Ver los N partidos» tras preguntar por ayer o mañana.
- censor (menor):
  - Los errores no tipados dan un 500 genérico.
- Menores anteriores: `renderAjustes` duplicado; «Sin actualizar desde» usa la hora del servidor.
- Antes de publicar: tope diario de tokens (el límite por IP ya está).
- Siguen pendientes: favicon e identidad propia.

## Siguiente paso

1. (Hecho) Workers Builds desplegando desde `main`.
2. Escritorio publicado: falta que Piero lo revise con datos reales. Pendientes del rediseño: escudo de «Tu equipo» pedido a 56 px y mostrado a 80 (borroso en alta densidad); el mini cartel no lleva ★ (spec §3.5); foco de «Actualizar» sin probar en navegador; `docs/diseno.md` desfasado frente a v2; copia Impeccable 4.8.0 de Codex.
3. (Hecho) Caché en workers.dev comprobada. Sin medir tras `memorizar`: Cada pregunta con equipo hace ~46 subpeticiones (límite Free: 50).
4. Calidad del modelo: «¿qué partidos hay hoy?» llegó a decir «4 pendientes» con todos finalizados; los modelos mejores (gpt-oss-120b, deepseek) no están en el plan Free. Medirlo en el corte 5.
5. Pendiente menor: tarjetas de equipo y de fecha mezcladas si el modelo consulta ambas; error de cuota 3036 sin confirmar en real.
6. Corte 4 (`partido_en_vivo` y `tabla_posiciones`) con `/minerva`.
