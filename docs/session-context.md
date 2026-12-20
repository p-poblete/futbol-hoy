# Continuidad — Futbol-hoy

## Estado actual (2026-12-20)

- Dirección visual «Cartel» B1 aprobada (`docs/diseno.md`, `docs/diseno/`).
- Corte 1 (portada sin IA) terminado; azules saturados de ESPN suavizados.
- Corte 2 terminado (2a, 2b, 2c). El botón de cabecera ahora se llama «Ajustes».
  - 2a: aviso «Sin actualizar» por día, zona del servidor, zona normalizada en la caché, estado desconocido impide el respaldo 3, escudos corruptos descartados.
  - 2b: panel «Mis ligas» (añadir, quitar, subir/bajar, restablecer) en localStorage.
  - 2c: `/api/equipos` (ESPN teams, caché 24 h) y buscador de favoritos con ★.
- Acceso desde el móvil (pendiente, aplazado por Piero): el servidor de desarrollo escucha solo en localhost. Opción probada: `socat TCP-LISTEN:4322,bind=192.168.1.57,fork,reuseaddr TCP:127.0.0.1:4321`; falta abrir el puerto con `pkexec ufw allow from 192.168.1.0/24 to any port 4322 proto tcp` (el diálogo de polkit caducó dos veces).

## Verificación

- 85 tests, typecheck y build pasan.
- censor: 2a, 2b y 2c aprobados en 1 iteración cada uno.
- linceo: criterios 6 y 16 probados en navegador a 360 y 1280 px.
- minos: sin bloqueantes.
- `astro check` no admite TS 7; `.astro` no está cubierto por `tsc`.

## Pendientes (de minos)

1. `src/lib/portada.ts:157`: el nivel 4 nuevo «Estado sin confirmar: mira «Más tarde»» no está en la spec. Un partido desconocido ya pasado bloquea el respaldo 3 todo el día. Decidir y anotar en la spec.
2. `src/lib/equipos.ts:61`: solo pide el primer slug de cada competición («Selecciones» solo trae fifa.world). Con fallos persistentes recarga cada 5 min.
3. Menores: fetch de `/api/equipos` sin timeout; `renderAjustes` duplicado; «Sin actualizar desde» usa `actualizado` del servidor.
- Siguen pendientes: favicon e identidad propia.

## Siguiente paso

1. Resolver pendientes (1) y (2).
2. Corte 3 (chat con agente) con `/minerva`.
