# Especificación — Futbol-hoy · Detalle del partido

Fecha: 2026-12-28 · Pedido por Piero.

- **Objetivo:** al pulsar un cartel (o mini cartel) se abre el detalle del partido: hoja inferior en móvil, diálogo centrado en escritorio, con el mismo patrón que Ajustes.
- **Datos:** `GET /api/partido?id=N` lee `summary` de ESPN (competición `all`), lo reduce y lo guarda 30 s (en vivo o a menos de 1 h) o 10 min. Mismo reintento y copia de 3 h que la portada.
- **Pestañas** (solo las que tienen datos): Resumen (goles, tarjetas, cambios; liga, fecha, estadio y público), Estadísticas, Alineaciones y Tabla.
- **Reglas:** el gol en propia puerta cuenta para el campo `team` de ESPN, que es el equipo beneficiado. Los penales de la tanda no son incidencias: solo se muestra su resultado.
- **Fuera de alcance:** comentarios (en inglés), dibujo táctico, enlace propio por partido, fichas de jugador.

## Criterios

1. Abrir con toque, clic o teclado; cerrar con «Cerrar», Escape o clic en el velo; el foco vuelve al cartel.
2. El marcador de la cabecera sale de la portada y se actualiza con ella; en vivo, las incidencias se refrescan con cada sondeo sin perder pestaña ni desplazamiento.
3. Si ESPN falla: última copia con aviso o, si no hay, error con «Reintentar». El marcador sigue visible.
4. Partido sin datos (amistosos, cancelados): se dice, sin pestañas vacías.
5. Un `id` que no sea numérico responde 400 sin llamar a ESPN.
