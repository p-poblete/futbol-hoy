# Continuidad — Futbol-hoy

## Estado actual (2026-12-20)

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
- Acceso desde el móvil (pendiente, aplazado por Piero): el servidor de desarrollo escucha solo en localhost. Opción probada: `socat` hacia el puerto 4322 y regla de ufw con `pkexec`.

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

1. Piero inicia sesión en Cloudflare, prueba el build y el chat real.
2. Corte 4 (`partido_en_vivo` y `tabla_posiciones`) con `/minerva`.
