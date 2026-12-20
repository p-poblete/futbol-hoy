# Dirección visual — decisiones

Estado: en exploración (2026-12-20). Sirve de base para `docs/diseno.md` cuando la dirección quede cerrada.

## Tomadas

- **Tema:** sigue la preferencia del sistema (`prefers-color-scheme`), con versión clara y oscura.
- **Nombre:** «Futbol-hoy», con una capa de identidad propia (logotipo o wordmark, pendiente).
- **Dirección:** B1 «Cartel clásico» (ronda 2), de la dirección B «Cartel de partido». Cada partido es un cartel con los colores reales de los dos clubes (ESPN da `color` y `alternateColor`) y escudos grandes (`team.logo`).
- **Duelos:** escudo grande · colores de los clubes · aireado · manda la hora · letra condensada (Archivo, eje `wdth`).
- **Pestañas Ayer/Hoy/Mañana:** ocupan todo el ancho, en tres partes iguales.
- **Colores de ESPN:** se usa `color`. Los clubes blancos se quedan en blanco (`#f2f2f2`).
- **Choque de colores:** si local y visitante se parecen, el visitante usa su `alternateColor` (Man Utd en celeste; Piero lo prefiere a pasar todo a negro). Solo si el alternativo también choca, negro (`#141414`) o blanco.
- **Contraste del escudo, sin medallón:** si más del 20 % de los píxeles del escudo se parecen al fondo, este se ajusta lo mínimo dentro de su tono (primero oscurecer 20 % → 32 % → 45 %; después aclarar 25 % → 40 %). Contraste justo, no máximo. En la app conviene calcularlo una vez por equipo (en el servidor o en caché), no en cada visita.

## Lo que no gustó de la competencia (feedback de Piero)

- FotMob: correcta pero aburrida.
- SofaScore: los datos no se entienden a primera vista.
- Flashscore: demasiado funcional.
- OneFootball: información inservible al principio y mal ordenada.
- LiveScore: lista de partidos que no interesan.
- 365Scores, ESPN, BBC, The Guardian: feas.
- Google: información útil, pero presentada como texto.

Conclusión: primero lo relevante (lo de «Mis ligas» y en vivo), legible al instante, con personalidad visual, y el escudo como primer reconocimiento del equipo.

## Archivos

- `esteticas.html`: las 6 direcciones de la primera ronda y los 5 duelos.
- `cartel.html`: las variantes B1, B2 y B3 del cartel, en claro y oscuro.
- `datos.js`: 12 partidos reales de ESPN del 2026-12-20, en hora de Lima.

## Pendiente

- Identidad: wordmark y favicon.
- Tokens (color, tipo, espacio) y el inventario de componentes en `docs/diseno.md`.
- Escudos ausentes: ESPN no trae logo para algunos equipos menores. Hace falta un respaldo (siglas sobre el color del club).

## 2026-12-20 · Rediseño v2 (maquetas y configurador)

Tras la crítica Impeccable, Piero eligió en `opciones-v2.html`:
- Portada en tres capas: En vivo → Próximos → Resultados.
- Finalizados como mini cartel.
- Tipografía con escala de tres pesos.
- Placa central fija.
- Ajustes en una hoja inferior.

Primera selección en `configurador.html` (pendiente de cerrar con los bloques nuevos):
- Marca y nombre: «Punto en vivo», con el nombre «Fútbol hoy».
- Fuentes: titulares Barlow Condensed y texto Familjen Grotesk.
- Color:
  - Fondo gris cálido y acento rojo vivo.
  - Cabecera de césped con textura.
- Controles:
  - Selector de día segmentado en píldora.
  - Botones de texto subrayado.
  - Esquinas suaves (10 px).
- Contenido:
  - Títulos de capa grandes y encabezado de liga con regla.
  - Indicador en vivo en caja de color.
  - Escudos medianos (56 px) y densidad compacta.
