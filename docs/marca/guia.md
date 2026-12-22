# Marca «Fútbol hoy» — guía de uso

**Idea:** la O de HOY es el balón. Sus paneles son verdes en reposo y rojos cuando hay partidos en vivo. Muestra: `elegida.png`; las alternativas descartadas, en `propuestas.png`.

## Qué archivo usar

| Uso | Archivo |
|---|---|
| Cabeceras y espacios bajos | `logo-linea-*` |
| Portadas, compartir, piezas grandes | `logo-bloque-*` |
| Icono de 48 px o más | `balon-*` |
| Balón de 20 a 47 px | `balon-peq-*` |
| Balón de menos de 20 px | `balon-mini-*` |
| Favicon e iconos de app | `public/` (ya enlazados) |

Sufijos: `negro` (una tinta), `claro` (sobre blanco), `oscuro` (sobre césped o negro; paneles calados), `-vivo` (paneles rojos).

## Colores

| Color | HEX | Uso |
|---|---|---|
| Césped | `#185235` (raya `#1c5a3b`) | Fondo, logo sobre blanco |
| Blanco | `#f2f7f2` | Logo sobre césped |
| Negro | `#111111` | Una tinta |
| Rojo | `#d41d18` | Solo los paneles del balón, y solo como señal de «en vivo» o en el icono |

## Reglas

- Aire alrededor: medio balón por cada lado.
- Altura mínima de las mayúsculas: 16 px en línea. Por debajo, solo el balón.
- Nada de rojo directamente sobre verde (contraste aproximado 1,7:1): siempre dentro del balón blanco.
- No deformar, inclinar, añadir sombras ni cambiar el balón por un punto o un emoji.
- Puede botar con los goles; al latir cambian los paneles, no el balón entero, para que HOY se siga leyendo.

## Regenerar

`python generar.py BarlowCondensed-ExtraBold.ttf` (requiere `fonttools`). Rehace los SVG y `public/favicon.svg`, e imprime la marca incrustada en `src/pages/index.astro`. Los PNG y el `.ico` de `public/` salen de `icono-*.svg`.

Letra: Barlow Condensed ExtraBold (licencia OFL), convertida a trazados. No se ha hecho búsqueda de marcas registradas.
