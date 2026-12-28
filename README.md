# Fútbol Hoy

Los partidos de hoy, a tu hora. Abres la web y ya sabes qué ver.

**[Abrir la demo](https://futbol-hoy.ppobletea.workers.dev)** · en desarrollo

![Fútbol Hoy en escritorio y en móvil, con los partidos del día y su hora local](docs/capturas/portada.png)

## Qué hace

- **Lo que importa, primero:** en vivo, próximos, resultados y otras ligas.
- **Tu equipo destacado:** eliges ligas y favoritos sin crear cuenta.
- **El partido por dentro:** goles, tarjetas, estadísticas, alineaciones y tabla.
- **Se actualiza sola** y avisa de inicios, goles y finales.
- **Aguanta los fallos:** si el servidor no llega a la fuente de datos, la consulta tu navegador; si tampoco puede, ves la última copia buena, con aviso.

## Cómo está hecho

TypeScript, [Astro](https://astro.build/) y Cloudflare Workers, con datos de la API pública de ESPN y tests en Vitest.

## Pruébalo en local

Con Node.js 22.23.4 o posterior:

```bash
git clone https://github.com/p-poblete/futbol-hoy.git
cd futbol-hoy
npm ci
npm run dev
```

No necesita cuenta de Cloudflare ni claves. Los tests: `npm run typecheck && npm test`.

## Límites

Necesita conexión y depende de una API de ESPN no documentada, que puede cambiar sin aviso. El servidor incluye un chat sobre partidos que la interfaz todavía no muestra.

## Más detalle

[Configuración, despliegue y límites de la fuente](docs/OPERACION.md) · [Especificación](docs/spec.md) · [Diseño](docs/diseno.md)

## Licencia

Código de [p-poblete](https://github.com/p-poblete) bajo [MIT](LICENSE). No cubre los datos de ESPN ni los nombres, escudos y logotipos, que son de sus titulares. Proyecto sin relación con ESPN.
