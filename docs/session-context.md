# Continuidad — Futbol-hoy

## Estado actual (2026-12-20)

- Dirección visual «Cartel» B1 aprobada (`docs/diseno.md`, `docs/diseno/`).
- Corte 1 (portada sin IA) terminado; azules saturados de ESPN suavizados.
- Corte 2 terminado (2a, 2b, 2c). El botón de cabecera ahora se llama «Ajustes».
  - 2a: aviso «Sin actualizar» por día, zona del servidor, zona normalizada en la caché, estado desconocido impide el respaldo 3 h, escudos corruptos descartados.
  - 2b: panel «Mis ligas» (añadir, quitar, subir/bajar, restablecer) en localStorage.
  - 2c: `/api/equipos` (ESPN teams, caché 24 h) y buscador de favoritos con ★.
- Corte 3 terminado (chat con agente):
  - `src/lib/agente.ts`: Haiku 5.5 con Messages API y bucle manual de hasta 5 vueltas. Herramientas `partidos_por_fecha` (enum de fechas de ayer a +6, calculadas en código) y `proximos_de_equipo` (recorre 7 días con `obtenerDia`). Las tarjetas las elige el código (máx. 10, por hora).
  - `src/pages/api/chat.ts`: POST; sin clave responde 503 «Chat no configurado».
  - `src/cliente/chat.ts`: panel oculto tras el botón «Chat» de la cabecera.
  - Dependencia nueva: `@anthropic-ai/sdk`.
- Acceso desde el móvil (pendiente, aplazado por Piero): el servidor de desarrollo escucha solo en localhost. Opción probada: `socat TCP-LISTEN:4322,bind=192.168.1.57,fork,reuseaddr TCP:127.0.0.1:4321`; falta abrir el puerto con `pkexec ufw allow from 192.168.1.0/24 to any port 4322 proto tcp` (el diálogo de polkit caducó dos veces).

## Verificación

- Corte 3: 104 tests, typecheck y build pasan.
- argos, linceo, censor y minos aprobaron sin bloqueantes; cerbero sin críticos ni altos.
- Sin llamadas reales a Claude: falta clave (`ant auth login` o `ANTHROPIC_API_KEY` en `.dev.vars`).
- `astro check` no admite TS 7; `.astro` no está cubierto por `tsc`.

## Pendientes

- cerbero (medio):
  - Historial con turnos «assistant» enviados por el cliente (`src/lib/agente.ts:209-220`).
  - Sin comprobar Content-Type ni Origin (`src/pages/api/chat.ts:31`).
  - Sin tope de herramientas por vuelta (`src/lib/agente.ts:256`).
- minos (menor):
  - RangeError en zonas UTC+12 o más entre 00:00 y 01:00 por hoy+6, frente al margen de ±7 días de `obtenerDia`.
  - Tarjetas de varias fechas mezcladas; `juegaHoy` sin la tarjeta del finalizado.
  - Cuerpo leído antes del tope de tamaño.
  - El markdown del modelo se muestra tal cual.
  - Tab de la portada que no cambia con «Ver los N partidos» tras preguntar por ayer o mañana.
- censor (menor):
  - Un partido en vivo de ayer no aparece en `proximos_de_equipo`.
  - Los errores no tipados dan un 500 genérico.
- Menores anteriores: fetch de `/api/equipos` sin timeout; `renderAjustes` duplicado; «Sin actualizar desde» usa la hora del servidor.
- Antes de publicar: límite por IP y tope diario de tokens.
- Siguen pendientes: favicon e identidad propia.

## Siguiente paso

1. Probar el chat con una clave real.
2. Arreglar los medios de cerbero y el RangeError de minos.
3. Corte 4 (`partido_en_vivo` y `tabla_posiciones`) con `/minerva`.
