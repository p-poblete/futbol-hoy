# Diseño — Futbol-hoy

Versión 1.0 · 2026-12-20 · Aprobado por Piero. Referencia visual viva: `docs/diseno/cartel.html` (variante **B1**). Historial de decisiones: `docs/diseno/decisiones.md`.

## 1. Principios

1. **Lo relevante primero.** Lo que se puede ver ahora abre la pantalla; lo terminado se encoge.
2. **El escudo antes que el nombre.** El aficionado reconoce al equipo por su escudo y su color.
3. **Cada partido es un cartel.** Dos mitades con el color de cada club y una placa central con la hora o el marcador.
4. **Manda la hora.** En la placa, la hora (o el marcador en vivo) es lo más grande.
5. **Aireado, no denso.** Unos 3 carteles por pantalla en «Para ver ahora».

## 2. Tema

Sigue `prefers-color-scheme`. Mismas formas en los dos modos; cambian solo el suelo, la tinta y la placa.

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--suelo` | `#ffffff` | `#191918` | Fondo de la página |
| `--tinta` | `#111111` | `#efefea` | Texto principal y títulos |
| `--suave` | `#5d5d57` | `#a3a39b` | Liga, notas, «Ver más» |
| `--placa` | `#111111` | `#efefea` | Placa central del cartel, pestaña activa |
| `--placa-tx` | `#efefea` | `#111111` | Texto sobre la placa |
| `--tab` | `#dcdcd5` | `#262624` | Pestañas inactivas |
| `--vivo` | `#ff2d2d` | `#ff2d2d` | Etiqueta «En vivo» / «Descanso» (texto blanco) |

El único acento de la interfaz es `--vivo`. Los demás colores vienen de los clubes.

## 3. Colores de los clubes

> Las reglas 1–4 de esta sección quedaron sustituidas el 2026-12-20: ver `docs/spec-rediseno.md` §3.8 (ΔE OKLab, blanco por croma, escudo con contorno).

Fuente: `team.color` y `team.alternateColor` de ESPN (hex sin `#`). Reglas, en este orden:

1. **Blanco:** si la luminancia del color es > 0,85, el fondo es `#f2f2f2`.
   - **Azules saturados:** un azul (tono 200–260°) con saturación HSL > 0,8 y luminosidad ≤ 0,55 baja a saturación 0,68 (`#0000ff` → `#2929d6`). Los celestes no se tocan.
2. **Choque entre los dos clubes:** si la distancia RGB entre local y visitante es < 110, el visitante usa su `alternateColor` (aplicando también la regla 1). Si el alternativo también choca, pasa a `#141414` (o a `#f2f2f2` si el local tiene luminancia < 0,15).
3. **Contraste del escudo, sin medallón:** si más del 20 % de los píxeles opacos del escudo están a menos de 90 de distancia RGB del fondo, se prueba, en orden, oscurecer el fondo un 20 %, 32 % y 45 % y aclararlo un 25 % y 40 % (para un fondo blanco: `#dcdcd6`, `#c4c4bc` y `#141414`). Se elige el primero que baje del 20 % o, si ninguno, el de menor choque. Contraste justo, no máximo.
4. **Repaso final:** si tras el ajuste las dos mitades quedan a menos de 90 de distancia, el visitante pasa a `#141414` (o `#f2f2f2`).
5. **Texto sobre la mitad:** `#111` si la luminancia del fondo es > 0,6; si no, `#fff`.

Luminancia: `(0,299 R + 0,587 G + 0,114 B) / 255`. La regla 3 necesita leer los píxeles del escudo (ESPN sirve los logos con `Access-Control-Allow-Origin: *`). Se calcula una vez por equipo y se guarda en caché (servidor o `localStorage`), nunca en cada render.

**Sin escudo** (algunos equipos menores): siglas (`abbreviation`) en la letra de la interfaz, peso 900, sobre el color del club, en el mismo tamaño que el escudo.

## 4. Tipografía

- Una sola familia: **Archivo** (Google Fonts, variable con ejes `wdth` 62–125 y `wght` 400–900), con `font-stretch: 75%` en toda la interfaz y cifras tabulares (`font-variant-numeric: tabular-nums`).
- Mayúsculas en logotipo, pestañas, títulos de apartado, nombres de equipo, liga y etiquetas.

| Rol | Tamaño | Peso | Notas |
|---|---|---|---|
| Logotipo | 23px de altura de mayúsculas | — | SVG en trazados |
| Título de apartado | 34px | 900 | interlineado 1, `letter-spacing: -.01em` |
| Hora / marcador en la placa | 38 / 40px | 900 | interlineado 1 |
| Marcador de finalizado | 28px | 900 | |
| Nombre de equipo | 17px (14px en finalizados) | 800 | centrado, interlineado 1,05 |
| Pestañas | 16px | 800 | |
| Liga, etiquetas, «En 3 min» | 13px | 700 | |
| Texto de apoyo («Ver más», avisos) | 14px | 600 | |

## 5. Espacio y forma

- Márgenes laterales de 16px. Entre carteles, 16px. Antes de cada título de apartado, 24px.
- Esquinas rectas en todo (carteles, pestañas, etiquetas). **Relieve (2026-12-28, sustituye a «sin sombras ni degradados»):** los carteles llevan sombra neutra (`--sombra`), luz y sombra suaves sobre el color del club y, con puntero, crecen un 3 % con `--sombra-alta`. Sin brillos de color.
- Ancho máximo del contenido en escritorio: 480px centrado (la app es de móvil; en escritorio se ve como columna).

## 6. Componentes

### Logotipo
Definitivo desde el 2026-12-22: FÚTBOL HOY con la O como balón; paneles verdes, rojos si hay partidos en vivo. Archivos y reglas en `docs/marca/guia.md`.

### Pestañas Ayer / Hoy / Mañana
Ocupan todo el ancho en tres partes iguales (separación 6px), fondo `--tab`, la activa en `--placa`. Son `<a>` o `<button>` con `aria-current` o `aria-selected`.

### Título de apartado
«Para ver ahora», «Más tarde», «Finalizados» y los respaldos («Lo próximo», «En otras ligas»). Los respaldos se escriben como título, para que nunca parezca «en vivo» o «hoy».

### Cartel de partido (B1)
- Encima, el nombre de la liga (13px, `--suave`).
- Rejilla `minmax(0,1fr) 104px minmax(0,1fr)`: mitad local · placa · mitad visitante.
- Cada mitad: escudo de 72px y nombre debajo, centrados, padding 18px 6px 16px.
- **Placa central** según el estado:
  - Por jugar: hora local (38px) y debajo «En N min» o «En N h M min».
  - En vivo: marcador (40px) y la etiqueta `--vivo` con «En vivo 67'» o «Descanso».
  - Finalizado: marcador y «Final». Aplazado, suspendido y cancelado llevan su etiqueta en lugar de «Final».
  - Retrasado: hora y la etiqueta «Retrasado».
- **Finalizados, cartel reducido:** escudo de 36px, nombre de 14px, padding 10px.
- **Favorito:** ★ junto al nombre del equipo (corte 2).
- El estado nunca se transmite solo con color: siempre hay texto.

### «Ver más»
Línea de texto 14px `--suave`, «Ver N partidos más de otras ligas», que despliega carteles con el mismo formato.

### Avisos y estados
- «Sin actualizar desde HH:MM» y la fuente con la hora de la última actualización: texto 13px `--suave` al pie de la portada.
- Error de un día: bloque con texto en `--tinta` que explica que no se pudieron cargar los partidos y un botón «Reintentar» (placa).
- Carga: carteles vacíos en `--tab` con la misma altura que los reales; sin animación de brillo.

## 7. Movimiento

Mínimo. Transición de opacidad de 150ms al cambiar de pestaña. La etiqueta «En vivo» puede tener un punto que late (opacidad, 2s). Todo se desactiva con `prefers-reduced-motion`.

## 8. Pendiente

- Selector de «Mis ligas» y «Mis equipos» (corte 2) y el chat (corte 3): se diseñan con estos tokens cuando lleguen.
