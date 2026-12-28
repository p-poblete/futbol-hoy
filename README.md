# Fútbol Hoy

Web que muestra los partidos de fútbol de hoy con la hora de tu zona, para saber qué ver sin buscar nada.

**Demo:** https://futbol-hoy.ppobletea.workers.dev · **Estado:** en desarrollo

## Capturas

![Portada de Fútbol Hoy en escritorio, con los partidos del día y la hora local](docs/capturas/escritorio.png)

<img src="docs/capturas/movil.png" alt="Portada de Fútbol Hoy en un móvil, con los partidos del día en una sola columna" width="390">

## Funciones

- Partidos de ayer, hoy y mañana, con hora local, marcador y minuto en vivo.
- La portada de hoy se ordena en En vivo, Próximos, Resultados y Otras ligas, y solo muestra partidos de hoy. Si no queda nada de tus ligas, propone los de otras.
- Detalle al pulsar un partido: goles, tarjetas y cambios, estadísticas, alineaciones y tabla, según lo que ofrezca ESPN.
- Actualización sola (cada 60 s si hay partidos en vivo o a menos de una hora), botón «Actualizar» y gesto de tirar para recargar.
- Ajustes: elegir y ordenar ligas, copas y selecciones; marcar equipos favoritos, que salen destacados en «Tu equipo».
- Avisos visuales de inicio, gol y final, con sonido y vibración que se pueden desactivar.
- Tema claro u oscuro según el sistema, colores de cada club y diseño para móvil y escritorio.
- Instalable como aplicación (manifest). No funciona sin conexión.
- Sin cuentas: las preferencias se guardan en el navegador (`localStorage`).

El backend incluye además un chat sobre partidos (`POST /api/chat`, con Workers AI), pero **la interfaz actual no lo muestra**.

## Tecnologías

TypeScript, [Astro](https://astro.build/) con `@astrojs/cloudflare`, Cloudflare Workers (Cache API, Rate Limiting y Workers AI), Vitest y la API de ESPN.

## Requisitos e instalación

Node.js 22.23.4 o posterior (el CI usa la 24) y npm.

```bash
git clone https://github.com/p-poblete/futbol-hoy.git
cd futbol-hoy
npm ci
npm run dev
```

`npm run dev` no necesita cuenta de Cloudflare: la portada funciona y el chat responde que no está disponible.

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run typecheck` | Comprobación de tipos |
| `npm test` | Tests |
| `npm run build` | Compilación (necesita sesión o token de Cloudflare) |

## Configuración

No hay archivo `.env` obligatorio ni clave de ESPN.

| Nombre | Tipo | Uso |
| --- | --- | --- |
| `CF_AI_REMOTO` | Variable de entorno | Con valor `1`, conecta Workers AI en `npm run dev` (necesita sesión y gasta cuota) |
| `CLOUDFLARE_API_TOKEN` | Variable de entorno | Alternativa a iniciar sesión para compilar o desplegar sin terminal interactiva |
| `AI` | Binding del Worker | Modelo del chat |
| `LIMITADOR` | Binding del Worker | 10 preguntas por minuto y por IP |

Los bindings se declaran en [`cloudflare.config.ts`](cloudflare.config.ts). No subas tokens al repositorio.

## Tests

```bash
npm run typecheck
npm test
```

Los tests usan datos de ejemplo y un cliente de IA simulado: no gastan cuota. El [CI](.github/workflows/ci.yml) ejecuta estos dos comandos en cada push y pull request; no compila ni despliega.

## Despliegue

El repositorio está conectado a Cloudflare Workers Builds: **cada push a `main` despliega**, sin esperar al CI.

Despliegue manual:

```bash
npx cf auth login --scopes account:read user:read ai:write workers_scripts:write
npx cf deploy
```

Para volver atrás, usa *Deployments* en el panel del Worker.

## Estructura

- `src/pages/`: la portada y las rutas `/api/partidos`, `/api/partido`, `/api/equipos` y `/api/chat`.
- `src/lib/`: fuente de datos, fechas, caché, ordenación, colores y chat.
- `src/cliente/`: código del navegador.
- `test/`: tests y datos de ejemplo.
- `public/`: iconos y manifest.
- `docs/`: [especificación](docs/spec.md), [diseño](docs/diseno.md), [marca](docs/marca/guia.md) y [estado del proyecto](docs/session-context.md).

## Limitaciones de la fuente de datos

- Se usa la API pública de ESPN (`site.api.espn.com`), no documentada y sin garantías: puede cambiar o dejar de responder sin aviso.
- Si ESPN responde 403 o 5xx, se reintenta una vez. Si sigue fallando, el navegador consulta a ESPN directamente y, si tampoco puede, se muestra la última copia buena de ese día (hasta 3 h) con el aviso «Sin actualizar desde»; sin copia, el día entero da error. El detalle de un partido sigue la misma regla. Nunca se muestra una lista parcial.
- Solo se admiten fechas a 7 días o menos de hoy.
- Los datos pueden ir con retraso: se guardan en caché 30 s cuando hay partidos en vivo o por empezar en la próxima hora y 10 min en otro caso. La lista de equipos, 24 h (1 h si falla alguna liga).
- El buscador de equipos no consulta las copas nacionales.
- El chat depende de la cuota diaria de Workers AI.

Los nombres, escudos y logotipos pertenecen a sus titulares. El proyecto no está afiliado a ESPN.

## Autoría y licencia

Mantiene [p-poblete](https://github.com/p-poblete). Código con licencia [MIT](LICENSE); no cubre los datos de ESPN ni los nombres, escudos y logotipos de terceros.
