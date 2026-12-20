# Continuidad — Futbol-hoy

## Estado actual (2026-12-20)

- Dirección visual «Cartel» B1 aprobada (`docs/diseno.md`, `docs/diseno/`).
- Corte 1 (portada sin IA) terminado en la rama `corte-1-portada`, en dos subcortes:
  - 1a: lógica pura, proveedor ESPN, `/api/partidos` con caché en memoria o `caches.default`.
  - 1b: portada de cliente: pestañas Ayer/Hoy/Mañana, cartel B1, colores de club con contraste de escudo, actualización automática, errores visibles.
- Spec en v0.7: días ESPN en hora de Nueva York, `limit=1000`, TTL de 30 s también con partidos en la próxima hora, despliegue en Workers (`@astrojs/cloudflare` 15, sin Pages).

## Verificación

- 64 tests, typecheck (`tsc`) y build pasan.
- censor: 1a aprobado (1 iteración); 1b aprobado (2 iteraciones).
- minos: sin bloqueantes.
- `tsc` no revisa `.astro` (`astro check` no admite TS 7).

## Pendientes de la revisión final (inicio del corte 2)

- (a) `src/cliente/app.ts:112-113`: una petición parcial correcta pone `fallo=false`/`ultimoOk` aunque Hoy siga sin actualizar (criterio 9).
- (b) `src/cliente/app.ts:78`: el cliente ignora `zona`/`zonaCorregida` de la respuesta.
- (c) `src/lib/servicio.ts:37`: la clave de caché no normaliza la zona.
- (d) `src/lib/portada.ts:157`: un partido de hoy con estado desconocido no impide el respaldo 3.
- (e) `fallo` no se reinicia al cambiar de pestaña; `analizarEscudo` acepta un valor guardado corrupto.
- Decisión de diseño pendiente con Piero: suavizar los azules muy saturados de ESPN (Alavés, Getafe, Brighton, Schalke; el escudo de Schalke apenas se ve).
- Falta favicon e identidad propia.

## Siguiente paso

1. Decidir si se fusiona `corte-1-portada` en `main`.
2. Corte 2 («Mis ligas» y «Mis equipos») con `/minerva`, empezando por los pendientes (a) y (b).
