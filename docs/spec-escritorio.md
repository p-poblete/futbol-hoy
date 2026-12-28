# Especificación — Futbol-hoy · Escritorio

Versión: 0.2 · Fecha: 2026-12-21 · Estado: aprobada tras pez dorado

Referencia visual: `docs/diseno/escritorio.html`, opción **4 · Escaparate** (elegida por Piero el 2026-12-21). Esta spec manda sobre la maqueta donde difieran.

## 1. Encuadre

- **Objetivo:** a partir de 1024 px de ancho, la portada aprovecha la pantalla con la disposición «Escaparate»: arriba, a todo el ancho, Tu equipo y En vivo en rejilla; debajo, Próximos y Resultados en paralelo. Por debajo de 1024 px se ve igual que hoy.
- **Usuario:** Piero y cualquier aficionado con la app abierta en una pestaña del ordenador, que la mira de reojo mientras trabaja o planifica qué ver.
- **Métrica de éxito:** criterio E17 (Tu equipo, 3 en vivo y 2 próximos caben sin desplazarse a 1280 × 800).
- **Fecha límite y horas disponibles:** sin fecha; dos cortes.

## 2. Problema

Hoy, en escritorio, la app es una columna de 480 px centrada (`docs/diseno.md`): dos tercios de la pantalla quedan vacíos y hay que desplazarse para ver lo que en móvil cabe en dos pantallas. Ajustes sale como hoja inferior, un gesto de móvil que en escritorio no tiene sentido, y «Actualizar» está escondido en el pie.

## 3. Alcance

Todo lo de esta sección aplica solo con `@media (min-width: 1024px)` salvo que se diga otra cosa. Debajo de 1024 px, el aspecto queda idéntico al actual (los cambios de marcado no deben verse allí).

### 3.1 Contenedor y cabecera

- `.app` pasa de 480 px a **1280 px** de ancho máximo, centrada. La banda de césped sigue a sangre completa.
- La cabecera es **una sola fila**: marca a la izquierda; selector de día (Ayer/Hoy/Mañana) en el centro con ancho máximo de 440 px; a la derecha, «Actualizar» y «Ajustes». Relleno horizontal de 32 px.
- **Orden del DOM de la cabecera** (para que foco y vista coincidan en escritorio): marca → selector de día (`.tabs`) → «Actualizar» de cabecera → «Ajustes», dentro de un mismo contenedor. Por debajo de 1024 px, CSS (rejilla con áreas) los coloca como hoy: fila 1 marca y «Ajustes», fila 2 el selector; «Actualizar» de cabecera oculto. Consecuencia aceptada: en móvil el foco pasa por los días antes que por «Ajustes».
- **«Actualizar» de cabecera**: `<button id="actualizar-cab">` estático (no se regenera), con el mismo manejador que el del pie (`pedir(true)`, ver la delegación en `src/cliente/app.ts`). No hay estado de carga propio: el panel ya expone `aria-busy`. En escritorio el botón `#actualizar` del pie se oculta; el texto «ESPN · actualizado HH:MM» se queda.
- La píldora del selector de día (`.ind`) se coloca bien tras cambiar el ancho de la ventana a través del corte de 1024 px, sin recargar.

### 3.2 Panel: zonas y rejillas

El orden del DOM de las capas no cambia salvo un punto: el aviso «No hay partidos de tus ligas este día» pasa a ir **antes** de `.bajo` (en móvil no se nota: cuando sale, Próximos y Resultados de tus ligas están vacíos). Orden: Tu equipo, mensaje, En vivo, aviso de vacío, `.bajo` (Próximos, Resultados), Otras ligas.

**Zonas** y su número de columnas `C`:

| Zona | Ancho | C a 1024–1199 px | C a ≥ 1200 px |
|---|---|---|---|
| Tu equipo (carteles `.grande`) | todo | 2 | 2 |
| En vivo | todo | 2 | 3 |
| Próximos dentro de `.bajo` (3fr) | 3/5 | 1 | 2 |
| Resultados dentro de `.bajo` (2fr) | 2/5 | 1 | 1 |
| Próximos o Resultados solos (ver abajo) | todo | 2 | 3 |
| Otras ligas abierto (cada subcapa) | todo | 2 | 3 |

**Grupos de liga como piezas de la rejilla.** Cada zona es una rejilla de `C` columnas iguales con 0 px entre columnas en carteles (el margen de 16 px de `.p` ya separa) y 16 px en minis. Cada `.grupo` de liga (encabezado + sus partidos, como hoy en `carteles()`) es **una pieza** que ocupa `min(n, C)` columnas, siendo `n` su número de partidos; por dentro, el grupo es a su vez una rejilla de esas columnas con el encabezado `.liga` en la primera fila a todo su ancho. Ejemplos a ≥ 1200 px en En vivo: 3 partidos de 3 ligas → 3 grupos de 1 columna en una fila; 3 de la misma liga → 1 grupo de 3 columnas; 4 de la misma liga → 1 grupo de 3 columnas con 2 filas. `.grupo` lleva el atributo `data-n` (1, 2 o 3, donde 3 significa «3 o más») que pone `carteles()`; el CSS traduce `data-n` y `C` a `grid-column: span …`. Sin `grid-auto-flow: dense` (el orden visual debe seguir al DOM); se aceptan huecos al final de una fila.

El encabezado `.liga` sigue pegado arriba (sticky) al desplazar, dentro de su grupo como hoy.

**`.bajo`.** Contenedor nuevo que envuelve las secciones de Próximos y Resultados: dos columnas `3fr 2fr`, 32 px de separación, alineadas arriba. Si solo existe una de las dos, `capas()` añade la clase `.solo` y la sección ocupa todo el ancho con la `C` de la fila «solos». Si no existe ninguna, `.bajo` no se pinta. En móvil `.bajo` no altera nada (bloque normal).

Tu equipo con un solo cartel ocupa una columna (media anchura), no se estira.

Las vistas Ayer y Mañana usan las mismas reglas (no tienen Tu equipo).

### 3.3 Esqueleto

El esqueleto de carga lleva bloques extra con una clase que los oculta por debajo de 1024 px, de modo que en móvil se ve como hoy. En escritorio imita la disposición: una fila de 3 bloques de cartel a todo el ancho y debajo `.bajo` con 2 bloques de cartel (izquierda) y 3 minis (derecha). Objetivo: CLS ≤ 0,1 en la carga a 1280 × 800.

### 3.4 Ajustes como diálogo centrado

- El mismo `<dialog id="ajustes">` con el mismo contenido y pestañas. En escritorio se muestra centrado: ancho `min(640px, 100vw − 64px)`, alto máximo `min(760px, 100dvh − 96px)`, esquinas de 14 px en los cuatro lados, desplazamiento interno. Se oculta el asa (`.asa`). El `<dialog>` mantiene **relleno 0**; el relleno va en `.hoja-in`, para que el cierre por clic en el velo (`e.target === ajustes`) no se dispare al pulsar dentro.
- Movimiento (en `subirHoja`/`bajarHoja`, decidiendo con `matchMedia("(min-width: 1024px)")`): entrada con fundido + `translateY(24px) → 0` con el token SUAVE; salida con fundido + `translateY(0 → 16px)` en 160 ms con ACC. El velo (`::backdrop`) se funde igual que hoy. Con movimiento reducido, solo fundidos (como hoy).
- Se cierra con Escape, con el botón de cerrar y con un clic en el velo, como hoy. El foco vuelve a «Ajustes» al cerrar. Reordenar ligas arrastrando la agarradera sigue funcionando con ratón.

### 3.5 Puntero y foco

- Con `@media (hover: hover)`: «Ajustes», «Actualizar», las pestañas de día no seleccionadas, el `summary` de Otras ligas y los botones de Ajustes muestran un estado hover visible (subrayado o fondo `--hueco`/`--tab`, coherente con cada control). Los carteles tienen relieve al pasar el puntero desde el 2026-12-28 (petición de Piero), sin cursor de enlace mientras no abran nada.
- Los controles nuevos o recolocados conservan el `:focus-visible` actual (contorno de 3 px; en la banda, color `--fg`).

### 3.6 Lo que debe seguir funcionando igual

Movimiento de `docs/spec-movimiento.md` (FLIP al reordenar, banda de gol, «Empieza»/«Final», cuenta atrás que rueda, reloj del partido, aviso de gol), colores de club, favoritos ★, Ajustes > Ligas/Equipos/General, caché y avisos de error. El FLIP debe animar también los saltos entre filas, columnas y zonas.

**Tirar para actualizar:** a ≥ 1024 px se desactiva el gesto con **ratón** (`pointerType === "mouse"` en `tiron()`, `src/cliente/movimiento.ts`), porque «Actualizar» ya está en la cabecera y el arrastre chocaría con el selector de día. El gesto táctil se mantiene en todos los anchos (tabletas en horizontal).

### Fuera de alcance

- Rediseñar el cartel, los colores o la tipografía.
- Panel lateral fijo de Ajustes (descartado: diálogo centrado).
- Disposición intermedia para 768–1023 px (descartada: columna móvil hasta 1023).
- Atajos de teclado globales (p. ej. ←/→ para cambiar de día).
- Volver a mostrar el chat.
- Columna «Ahora» fija al desplazar (opción 1, no elegida).

## 4. Criterios de aceptación

Salvo indicación, a 1280 × 800 con datos reales y tema claro y oscuro.

Comprobados el 2026-12-22 con partidos simulados; faltan datos reales y un dispositivo táctil físico.

- [x] **E1** · A 1023 px la portada se ve igual que la actual (columna de 480 px); a 1024 px aplica la disposición de 3.2. Al cruzar el corte cambiando el ancho de la ventana no hace falta recargar y la píldora del día queda en su sitio.
- [x] **E2** · La cabecera ocupa una sola fila con marca, selector de día (≤ 440 px), «Actualizar» y «Ajustes»; el `.app` mide como máximo 1280 px.
- [x] **E3** · `#actualizar-cab` recarga los partidos igual que `#actualizar`; en escritorio el del pie no se ve y el texto de la fuente sí; por debajo de 1024 px el de la cabecera no se ve. No hay ids duplicados.
- [x] **E4** · Con 3 partidos en vivo de 3 ligas distintas salen en una fila de 3 a ≥ 1200 px (y en 2 filas de 2+1 a 1100 px); con 3 de la misma liga, una fila de 3 bajo un solo encabezado.
- [x] **E5** · Próximos (3/5) y Resultados (2/5) van lado a lado; si falta una de las dos, la otra ocupa todo el ancho con la `C` de «solos»; sin ninguna, no hay `.bajo`.
- [x] **E6** · Cada encabezado de liga ocupa el ancho de su grupo, encima de sus partidos, y sigue pegado arriba al desplazar.
- [x] **E7** · Orden de tabulación en escritorio: días → «Actualizar» → «Ajustes» → Tu equipo → En vivo → Próximos → Resultados → Otras ligas; coincide con el orden visual.
- [x] **E8** · Ayer y Mañana siguen las mismas reglas.
- [x] **E9** · Otras ligas abierto usa las rejillas de la tabla de 3.2.
- [x] **E10** · El esqueleto imita la disposición en escritorio y se ve como hoy en móvil; CLS de la carga ≤ 0,1 a 1280 × 800.
- [x] **E11** · Ajustes se abre centrado con el tamaño de 3.4, sin asa, con la entrada y salida descritas; se cierra con Escape, botón y clic en el velo; un clic dentro del diálogo (incluidos sus bordes interiores) no lo cierra; el foco vuelve a «Ajustes». Por debajo de 1024 px sigue siendo hoja inferior.
- [x] **E12** · Con movimiento reducido, en escritorio solo hay fundidos (panel, Ajustes, celebraciones), igual que en móvil.
- [x] **E13** · Un gol en un partido en vivo hace la celebración y el FLIP sin saltos visibles; un partido que pasa de Próximos a En vivo viaja desde su posición en `.bajo` hasta su sitio en En vivo.
- [x] **E14** · Estados hover de 3.5 visibles solo con `hover: hover`; foco visible en todos los controles de la cabecera.
- [x] **E15** · Sin desbordes horizontales a 1024, 1280 y 1920 px; nombres largos se recortan o parten como hoy.
- [x] **E16** · Typecheck, tests y build pasan; consola sin errores.
- [x] **E17** · A 1280 × 800, con Tu equipo (1 cartel), 3 partidos en vivo y al menos 2 próximos, se ven sin desplazarse Tu equipo, los 3 en vivo y los 2 primeros próximos (medido con partidos simulados).
- [x] **E18** · A ≥ 1024 px, arrastrar con el ratón la cabecera no inicia tirar para actualizar; con tacto sí.

## 5. Cortes verticales

| Corte | Qué se puede usar o enseñar al terminarlo | Criterios que cubre |
|---|---|---|
| 1 | Portada de escritorio: contenedor, cabecera en una fila con «Actualizar», zonas y grupos de 3.2, `.bajo`, Otras ligas, Ayer/Mañana, esqueleto y tirón sin ratón | E1–E10, E13, E15–E18 |
| 2 | Ajustes como diálogo centrado con su movimiento, hover y foco | E11, E12, E14, E16 |

## 6. Decisiones técnicas

- **Stack:** el actual (Astro + TypeScript, CSS propio en `src/pages/index.astro`, Cloudflare Workers).
- **Objetivo Baseline:** Widely available.
- **CSS primero:** todo lo posible con una media query `(min-width: 1024px)` (y `1200px` para `C`) en el CSS global. Cambios de marcado mínimos: cabecera reordenada con `#actualizar-cab` (`src/pages/index.astro`), `data-n` en `.grupo` y el contenedor `.bajo`/`.solo` con el aviso de vacío delante (`carteles()` y `capas()` en `src/cliente/app.ts`), bloques extra del esqueleto.
- **JS dependiente del ancho:** `subirHoja`/`bajarHoja` y `tiron()` (`src/cliente/movimiento.ts`) consultan `matchMedia("(min-width: 1024px)")` en el momento de usarse.
- **Datos y dónde viven:** sin cambios.
- **Dependencias externas y su coste:** ninguna nueva.

## 7. Datos, privacidad y seguridad

Sin datos nuevos. Las preferencias siguen en `localStorage`. Ningún texto nuevo se inserta como HTML.

## 8. Riesgos y supuestos

| Riesgo o supuesto | Probabilidad | Plan si ocurre |
|---|---|---|
| Lo que está en vivo sale de la vista al bajar (defecto conocido de la opción 4) | Alta | Se acepta; el aviso de gol ya cubre el gol fuera de la vista |
| El FLIP o las celebraciones se descuadran dentro de las rejillas | Media | Probar con partidos simulados (como en el corte de movimiento); arreglar en `flip()` antes de cerrar el corte 1 |
| Huecos al final de filas cuando los grupos no llenan `C` | Alta | Se acepta (sin `dense` para no romper el orden) |
| Columnas de `.bajo` de alturas muy distintas en días cargados | Alta | Se acepta (alineadas arriba); Resultados es denso |
| Escudo de Tu equipo borroso a 80 px (pedido a 56 px, pendiente conocido) | Alta | Fuera de alcance; se nota más en escritorio, anotar |

## 9. Preguntas abiertas

- [ ] Ninguna bloqueante.

## 10. Revisiones (pez dorado)

| Fecha | Enfoque | Veredicto | Aplicados | Descartados (motivo) |
|---|---|---|---|---|
| 2026-12-21 | interfaz | LISTO CON CAMBIOS | Rejilla frente a `.grupo` (grupos como piezas con `data-n`, E4/E6); orden de foco de la cabecera (DOM reordenado, E7); `#actualizar-cab` sin estado de carga (E3); tirón con ratón desactivado a ≥ 1024 (E18); aviso de vacío antes de `.bajo` y clase `.solo` (E5); métrica como E17; esqueleto con bloques ocultos en móvil (E10); relleno 0 en el diálogo (E11); foco visible (E14) | — |

## 11. Desviaciones aceptadas al construir (2026-12-22)

- El diálogo de Ajustes tiene **alto fijo** `min(760px, 100dvh − 96px)`, no solo máximo: así no salta al cambiar de pestaña ni al buscar equipos.
- `.grupo` es flex con salto de línea y no rejilla: en una rejilla el encabezado pegado no saldría de su fila.
- En Otras ligas los minis no llevan el hueco extra de 16 px, para cuadrar con los carteles de la misma rejilla.
- Un cartel que pasa de una zona a otra cambia de ancho antes de viajar (333 → 384 px a 1280).
