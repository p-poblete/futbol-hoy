# Especificación — Futbol-hoy · Rediseño v2

> Fase 1 (Elefante) del Método de trabajo con IA. Complementa `docs/spec.md` (producto y datos), que sigue vigente salvo en lo que aquí se cambia. Debe permitir construir **sin preguntar**.

Versión: 0.1 · Fecha: 2026-12-20 · Estado: aprobada tras revisión (pendiente del visto bueno de Piero)

## 1. Encuadre

- **Objetivo:** que la portada responda en menos de 3 segundos a «¿qué puedo ver ahora?» y que la app parezca un producto profesional con identidad propia, no una plantilla generada por IA.
- **Usuario:** un aficionado hispanohablante (Perú) que mira el móvil de pie o en el sofá, con una mano, unos segundos.
- **Métrica de éxito:**
  - Una nueva crítica Impeccable (dos revisores aislados) da una media de Nielsen ≥ 3,3 y sin hallazgos P0.
  - Ningún texto de la interfaz queda por debajo del contraste WCAG AA.
  - El CLS del build es < 0,1.
- **Fecha límite y horas:** sin fecha; por cortes.

## 2. Problema

La crítica Impeccable del 2026-12-20 (dos revisores) concluyó que la app no es publicable:
- **Jerarquía plana:** todo va en mayúsculas y en peso 800–900.
- **Orden equivocado:** 78 finalizados con el mismo tamaño que lo que está en vivo.
- **Ajustes:** se lee como una lista genérica.
- **Contraste y estabilidad:** contraste insuficiente en nombres de equipo y CLS de 0,84.

El cartel de partido (dos mitades con el color de cada club y una placa central) es lo único con identidad, y Piero quiere conservarlo.

## 3. Alcance

Decisiones de Piero (maquetas `docs/diseno/opciones-v2.html` y configurador `docs/diseno/configurador.html`, registradas en `docs/diseno/decisiones.md`).

### 3.1 Identidad y tokens

- **Nombre:** «Fútbol hoy», con tilde, en `<title>` y en la marca.
- **Marca** «FÚTBOL ● HOY»:
  - Mayúsculas, fuente de titulares, 22 px y peso 800.
  - > Marca, punto y favicon sustituidos el 2026-12-22 (también en C1): ver `docs/marca/guia.md`.
  - Entre las dos palabras va un punto circular de 10 px en `--acento`.
  - El punto late (opacidad 1 → 0,25 → 1, 2 s) solo si hay algún partido en vivo en los datos cargados, salvo con `prefers-reduced-motion: reduce`, que lo deja fijo.
  - Favicon SVG: el mismo punto rojo sobre un cuadrado `#185235` con esquinas de 10 px.
- **Fuentes** (Google Fonts, `display=swap`, con `preconnect` como ahora):
  - Titulares: **Barlow Condensed** (pesos 600, 700 y 800). Se usa en la marca, los títulos de capa, las horas, los marcadores y los números de las pestañas.
  - Texto: **Schibsted Grotesk** (500, 600 y 700). Se usa en todo lo demás.
  - Cifras tabulares en toda la interfaz.
  - Se retira Archivo.
- **Escala de tres pesos.** Mayúsculas solo en la marca, en los títulos de capa y en las etiquetas de estado («En vivo», «Descanso», «Final», «Retrasado»…). Los nombres de equipo y de liga van en caja normal.

| Rol | Fuente | Tamaño / peso |
|---|---|---|
| Título de capa | Barlow Condensed | 28 px / 800, mayúsculas, interlineado 1 |
| Hora o marcador grande en la placa | Barlow Condensed | 36 px / 800 |
| Marcador del mini cartel | Barlow Condensed | 18 px / 800 |
| Nombre de equipo (cartel) | Schibsted Grotesk | 15,5 px / 700, `text-wrap: balance` |
| Nombre de equipo (mini cartel) | Schibsted Grotesk | 14 px / 600; el ganador, 700 |
| Encabezado de liga | Schibsted Grotesk | 13 px / 700 |
| Etiquetas de estado | Schibsted Grotesk | 12 px / 700, mayúsculas |
| Apoyo (contadores, pie, ayudas) | Schibsted Grotesk | 13 px / 500, `--suave` |

- **Color** (tema claro y oscuro con `prefers-color-scheme`, como ahora):
  - Claro (2026-12-20, blanco neutro como Sofascore y OneFootball): `--suelo #ffffff`, `--tinta #111`, `--suave #5e5e5e`, `--linea #e6e6e6`, `--tab #f3f3f3` (valores de las apps de referencia de `design-taste-frontend`), `--placa #111`, `--placa-tx #efefea`. Los carteles llevan un filo `rgb(0 0 0 / .08)` de 1 px por dentro para que los clubes blancos no se pierdan en el fondo; en oscuro, sin filo.
  - Oscuro: `--suelo #0f0f0e`, `--tinta #efefea`, `--suave #a3a39b`, `--linea #262624`, `--placa #efefea`, `--placa-tx #111111`.
  - `--acento #d41d18` con texto `#fff` (5,27:1), en los dos temas. Sustituye a `#e8231e`, que solo daba 4,48:1. Es el único color de interfaz: marca, «en vivo» y el acento de «Tu equipo».
- **Cabecera «césped»:**
  - Franja a todo el ancho con rayas verticales de corte de césped: `repeating-linear-gradient(90deg, #1c5a3b 0 28px, #185235 28px 56px)`.
  - Texto `#f2f7f2` y huecos `rgb(242 247 242 / .14)`.
  - Igual en los dos temas.
  - Contiene la marca y el botón Ajustes en una fila, y debajo el selector de día.
  - Ya no es la vista de Ajustes (ver 3.4).
- **Selector de día:**
  - Segmentado en píldora: un contenedor redondeado (`--hueco`) con tres segmentos, y el activo en `#f2f7f2` con texto `#185235`.
  - Cada segmento lleva el día y la fecha corta debajo: «Ayer / vie 19», «Hoy / sáb 20», «Mañana / dom 21». La fecha se toma en la zona del usuario, con `Intl.DateTimeFormat('es', {weekday:'short', day:'numeric'})`.
  - Se mantienen el rol `tablist` y la navegación con flechas actuales.
- **Botones** (estilo texto subrayado):
  - Los secundarios son texto con subrayado de 2 px y `text-underline-offset: 4px`.
  - Los primarios («Listo», «Reintentar») son bloques `--placa` con esquinas de 10 px.
  - Diana mínima de 44 × 44 px.
  - Ajustes en la cabecera: icono de controles y la palabra «Ajustes», subrayada.
- **Esquinas:** 10 px en carteles, mini carteles, píldoras, botones primarios y la hoja.
- **Densidad compacta:** márgenes verticales al 70 % de los actuales, es decir:
  - 8 px entre carteles;
  - 17 px antes de un título de capa y 7 px después;
  - 4 px entre mini carteles.
  - Los márgenes laterales siguen en 16 px.
- **Escudos:** 56 px en el cartel, 24 px en el mini cartel y 28 px en las filas de Ajustes. Con `width` y `height` fijados y `loading="lazy"`. Las siglas siguen como respaldo.

### 3.2 Cartel y placa

- El cartel bicolor se conserva:
  - rejilla `minmax(0,1fr) 92px minmax(0,1fr)`;
  - filete de 3 px del color del suelo entre las mitades y la placa;
  - esquinas de 10 px con `overflow: hidden`.
- **Placa fija:** siempre `--placa` / `--placa-tx`. Si el fondo de una mitad tiene un contraste WCAG < 1,6 con `--placa` del tema activo, se cambia la mitad y no la placa:
  - Tema claro (placa `#111`): la mitad se aclara mezclándola con `#ffffff` en pasos del 10 %, hasta llegar a ≥ 1,6.
  - Tema oscuro (placa `#efefea`): se oscurece mezclándola con `#000000`.
  - Como máximo 10 pasos. El paso 10 es blanco o negro puro, que siempre cumple; aun así, si se agotan, se usa el último color.
  - La regla corre en el cliente; el tema se lee con `matchMedia('(prefers-color-scheme: dark)')` y se vuelve a pintar si cambia.
  - El texto de la mitad se recalcula con `textoSobre` (contraste WCAG, ya implementado).
- **Hora por jugar, «cuenta atrás grande»:**
  - Si el partido es de hoy y empieza en menos de 6 h, lo grande es lo que falta y, debajo, en pequeño, la hora local («21:45»). Formatos, con los minutos redondeados hacia arriba:
    - De 1 a 59 min: «45 min».
    - Horas exactas: «1 h», «2 h».
    - Horas y minutos: «1 h 05», «2 h 30».
    - Faltan ≤ 1 min, o ya pasó la hora y el estado sigue «por jugar»: «Ya empieza».
    - Faltan 6 h o más: hora grande.
  - El cálculo es puro, con `ahora` como argumento, y se repinta con el tic de 60 s que ya existe.
  - En los demás casos, y en las pestañas Ayer y Mañana, lo grande es la hora y debajo «En N h» (hoy) o nada (otros días).
  - «Retrasado» sigue sustituyendo a la línea pequeña. Si además falta 1 min o menos (o la hora ya pasó), «Retrasado» pasa a la línea grande y la hora local queda en la pequeña, en lugar de «Ya empieza».
- **En vivo** (caja de color):
  - Marcador grande y, debajo, la etiqueta `--acento` «En vivo 67'» o «Descanso», con el punto que late.
  - Las mitades no cambian.
- «Empezó ayer» sigue como línea pequeña encima del cartel.

### 3.3 Portada «Hoy» en tres capas

Se construye sobre la salida actual de `calcularPortada` (`src/lib/portada.ts`). La lógica de qué es «propio», los respaldos y el orden no cambian; cambia cómo se reparte y se pinta.

1. **Tu equipo**, protagonista: ver 3.5.
2. **En vivo:**
   - Contiene los `paraVerAhora.items` en vivo.
   - Título «En vivo», con un punto `--acento` delante del texto y, a la derecha, «N de tus ligas» (13 px, `--suave`).
   - **Contadores de todas las capas:** N es el número de partidos mostrados en la capa, después de quitar los que subieron a «Tu equipo». Se escribe «1 partido» o «N partidos» delante del complemento: «3 partidos de tus ligas», «2 partidos hoy».
   - Si no hay ninguno, la capa no aparece.
3. **Próximos:**
   - Contiene los `paraVerAhora.items` por jugar seguidos de `masTarde.grupos`, sin duplicados y en el orden en que llegan.
   - A la derecha, «N hoy».
   - **Respaldos:** si `paraVerAhora.nivel` es 1 o 2, no hay nada propio en vivo y los `paraVerAhora.items` van en la capa Próximos. El título de esa capa pasa a ser `paraVerAhora.etiqueta` («Lo próximo», «En otras ligas»). Nunca se cambia el título de «Tu equipo» ni de Resultados.
     - En el nivel 2, los partidos son de otras ligas, como ahora. Esos items no se repiten en Otras ligas.
     - El nivel 3 (partidos de mañana en «Hoy») se retiró el 2026-12-28.
     - En el nivel 4 se muestra su mensaje («No quedan partidos hoy») en lugar de En vivo y Próximos; si esas capas tienen partidos propios (p. ej. estado sin confirmar), se pintan bajo el mensaje. Resultados y Otras ligas siguen debajo si tienen partidos.
4. **Resultados:**
   - Contiene los `finalizados.grupos` (de mis ligas o con favorito), en mini cartel (3.6).
   - A la derecha, «N de tus ligas».
5. **Otras ligas:**
   - Un único botón plegable al final, con el texto «Otras ligas» y, a la derecha, el resumen «N en vivo · M próximos · K resultados». Se omiten las partes con 0.
   - Reúne todo lo que hoy va en los `verMas` de `paraVerAhora`, `masTarde` y `finalizados`.
   - Al abrirlo, aparecen las mismas subcapas (En vivo, Próximos, Resultados), con títulos de tamaño de encabezado de liga más 2 px.
   - Empieza plegada. La única excepción es el día vacío (3.7): ahí se abre la primera vez que se pinta ese día. Después manda siempre lo último que hizo el usuario, que se conserva entre repintados, como ahora.
   - Es un `<details>` con `<summary>`, o un botón con `aria-expanded`.

- **Encabezado de liga** (todas las capas):
  - Logo de 20 px y nombre.
  - Agrupa los partidos seguidos de la misma liga (ya implementado con `carteles()`).
  - Es `position: sticky; top: 0`: se queda arriba mientras se recorren sus partidos, con el fondo `--suelo` y una línea inferior `--linea`.
- **Ayer y Mañana:**
  - Usan `agruparDia` del día seleccionado, como ahora: sin respaldos y sin «Tu equipo».
  - Sus `grupos` se reparten por estado en las capas En vivo, Próximos y Resultados (las vacías no aparecen). Sus `verMas` van a Otras ligas.
  - En la práctica, Mañana muestra Próximos, y Ayer muestra Resultados (y En vivo, si algo sigue en juego).
  - El reparto tiene un test con un caso de cada pestaña.
- **Pie:** «ESPN · actualizado HH:MM» (13 px / 500) y, si falla, «Sin actualizar desde HH:MM». Junto a ellos, un botón de texto «Actualizar» que fuerza la petición.

### 3.4 Ajustes en hoja inferior

- **Contenedor:**
  - Es un `<dialog>` modal (`showModal()`), presentado como hoja que sube desde abajo.
  - Ocupa todo el ancho de la columna (máximo 480 px, centrada), con `top` a 96 px del borde superior y esquinas superiores de 14 px.
  - Lleva un asa decorativa de 40 × 5 px.
  - El fondo (`::backdrop`) es `rgb(10 10 10 / .45)`.
  - La portada queda detrás y no se oculta.
- **Cierre:** «Listo» (primario, arriba a la derecha), Escape o un toque en el fondo. Al cerrar, el foco vuelve a «Ajustes».
- **Movimiento:** entrada por `translate` desde abajo en 220 ms con desaceleración (`cubic-bezier(.2,.8,.2,1)`). Se anula con `prefers-reduced-motion`.
- **Pestañas Ligas / Equipos:**
  - Control segmentado en píldora, con rol `tablist`. Abre en Ligas.
  - **Ligas:**
    - Título «Mis ligas».
    - Lista ordenable con agarradera (arrastre y teclado, ya implementado y con la ayuda actual), logo de 28 px y quitar.
    - Debajo, «Añadir», agrupado por región con subtítulos: **Europa**, **Sudamérica**, **Norteamérica** y **Selecciones**. Cada entrada de `CATALOGO` recibe un campo `region` con uno de esos cuatro valores.
    - Al final, «Restablecer lista inicial» como botón de texto.
  - **Equipos:** lo actual de «Mis equipos» (favoritos, buscador y resultados con escudo).
- **Estilo:** la hoja usa los tokens del suelo; no es verde. Las filas tienen 48 px de alto mínimo y línea `--linea`.
- **Desplazamiento:** la hoja tiene `max-height: calc(100dvh - 96px)` y `overflow: auto`. El scroll de la página queda bloqueado mientras está abierta.
- **Repintado:** cada cambio (añadir, quitar, ordenar o favorito) se guarda al momento, como ahora. La portada se repinta al cerrar la hoja.
- **El estado de vista propia actual desaparece:** se quitan la clase `en-ajustes` y la regla que ocultaba las pestañas y el panel.

### 3.5 Tu equipo, protagonista

- **Cuándo aparece:**
  - Solo en «Hoy» y con al menos un favorito (`MIS_EQUIPOS`).
  - Coge el partido más relevante de hoy de cada favorito: el que está en vivo; si no hay, el próximo por jugar; si no, el finalizado de hoy.
  - Quita los duplicados por id de partido (dos favoritos en el mismo partido dan un solo cartel).
  - Después aplica el máximo de 2 carteles, en orden en vivo → próximo → finalizado y, dentro de cada estado, por hora.
- **Título:** «Tu equipo» con 1 cartel y «Tus equipos» con 2, con el estilo de capa.
- **Cartel grande:**
  - Escudos de 80 px, nombres de 19 px y placa con la cifra de 44 px.
  - Debajo, una línea de apoyo con la liga y el estado («Premier League · En vivo 67'» / «Premier League · 21:45»).
  - Si ese equipo juega otro partido después hoy, la línea añade su hora: «Después: 22:00».
- **Sin duplicados:** los partidos que aparecen aquí no se repiten en las capas siguientes.
- **Estrella:** la ★ de favorito junto al nombre se mantiene en el resto de la portada, como icono SVG del color del texto de la mitad (`currentColor`). No va en `--acento` porque sobre una mitad roja desaparecería; así hereda el contraste de `textoSobre`.

### 3.6 Resultados: mini cartel con ganador a color

- **Medidas:**
  - 44 px de alto y esquinas de 10 px.
  - Rejilla `minmax(0,1fr) 56px minmax(0,1fr)` con un filete de 2 px.
  - Escudo de 24 px y nombre con elipsis.
- **Placa:** con el marcador, en `--placa`.
- **Ganador y perdedor** (cambio de Piero, 2026-12-20: sin atenuado):
  - Las dos mitades conservan el color del club; el perdedor no se atenúa.
  - El ganador lleva una franja verde (`#1f9d55`, 4 px) fuera de la tarjeta, separada 4 px, en su lado exterior (izquierdo el local, derecho el visitante) y su nombre va en 700.
  - En empate, ninguna franja.
  - Aplazado, suspendido y cancelado: sin franja y la etiqueta en lugar del marcador.
- **Accesibilidad:** el mini cartel se anuncia como «Brentford 1, Wolves 2, final». Aplazado, suspendido o cancelado: «Brentford contra Wolves, aplazado».

### 3.7 Estados

- **Carga:**
  - Esqueletos con la forma de las capas: un título, dos carteles de 112 px y tres mini carteles de 44 px.
  - Las alturas reservadas coinciden con las reales, para que el CLS quede < 0,1.
- **Error sin datos:** mensaje en tinta («No se pudieron cargar los partidos.» y la causa: «ESPN, la fuente de los datos, no responde ahora.» o «No hay conexión a internet.») y «Reintentar» (primario).
- **Día vacío:**
  - Se da cuando, después del reparto, no hay Tu equipo, En vivo, Próximos ni Resultados propios, y el día no está en el nivel 4.
  - Texto único: «No hay partidos de tus ligas este día».
  - Si hay Otras ligas, debajo y abiertas la primera vez (3.3).
  - En «Hoy» con el nivel 4 manda el mensaje del nivel 4, no este.

### 3.8 Colores de los clubes v2 (2026-12-20, sustituye las reglas 1–4 de `docs/diseno.md` §3)

Motivo: con las reglas RGB, Rayo e Ipswich acababan en gris `#434343` y Málaga en rosa apagado (Rayo–Málaga, Brighton–Ipswich). Reglas tomadas de marcadores profesionales (Apple Sports y proyectos abiertos sobre datos de ESPN): el local no cede, el visitante sí; distancia perceptiva; antes que un neutro, el alterno y el mismo tono; el escudo se resuelve con contorno, no cambiando el color del club.

1. **Blanco:** un color es «blanco» solo si su luminancia es > 0,85 **y** su croma RGB (máx − mín) es ≤ 20. La crema (`#F5F2DC`) y el celeste (`#b9e8f0`) no son blancos y se conservan. Si el principal es blanco y el alterno existe y no es blanco, se usa el alterno (local o visitante); si no, `#f2f2f2`. Los azules saturados se suavizan como hasta ahora.
2. **Choque entre clubes:** se mide con ΔE en OKLab (× 100). Si es < 20, el visitante prueba, en orden: su alterno (con la regla 1), su color con la luminosidad OKLab ±0,15 y ±0,28 (el que se aleje más del local primero), y por último `#141414` o `#f2f2f2`. Se elige el primero con ΔE ≥ 20. El local nunca cambia por choque.
3. **Escudo:** ya no se cambia el fondo. Si más del 20 % de los píxeles opacos del escudo están a ΔE < 12 del fondo, el escudo lleva un contorno fino (`filter: drop-shadow` de 1 px a los cuatro lados) en blanco o en `#111`, el que más contraste tenga con el fondo. El resultado (sí/no) se guarda por equipo y fondo en `localStorage` con clave nueva (`fh:escudos:v2`); la clave `v1` se ignora.
4. **Repaso:** después de `mitadContraPlaca` (§3.2), si las dos mitades quedan a ΔE < 20, se repite la regla 2 sobre el visitante. El texto sigue con `textoSobre` (≥ 4,5:1).
5. **Ambos temas:** las reglas se evalúan con la placa del tema (claro y oscuro).
6. **Negro (iteración 2, tras linceo):** un color es «negro» si su luminancia es < 0,08 y su croma ≤ 20. Si el principal es negro y el alterno es «de color» (ni blanco ni negro), se usa el alterno (Charlton, Municipal, Anápolis y Aris pasan al rojo). Un alterno blanco o negro nunca sustituye a un principal blanco o negro: Lyon (`ffffff`/`1a1a1a`) se queda blanco. En la regla 2, un alterno negro o blanco se salta y se pasa al cambio de luminosidad del mismo tono (Feyenoord sigue rojo).
7. **Aclarar sin perder el tono:** `mitadContraPlaca` sube o baja la luminosidad L de OKLab conservando tono y croma (recortando a la gama sRGB), en lugar de mezclar con blanco o negro. Spurs (`052a87`) y Cagliari (`282846`) siguen azules. Solo los negros sin alterno de color (Venezia, Wealdstone) quedan en gris oscuro.
8. **Color del escudo cuando ESPN no lo da (decisión de Piero, 2026-12-20):** si el principal y el alterno son los dos negros, los dos blancos, o blanco y gris (p. ej. `000000/000000`, `1a1a1a/1a1a1a`, `FFFFFF/666666`), el color del club se toma del escudo: el color dominante entre los píxeles opacos con croma ≥ 40 (agrupados en cubos de 32 por canal), si esos píxeles son ≥ 15 % del escudo. Se calcula una vez por equipo en el cliente, junto al análisis del contorno, se guarda en la caché `fh:escudos:v2` y el cartel se repinta al tenerlo. Si el escudo no tiene color dominante, se queda el neutro. Después se aplican las reglas 1–7 como si ese fuera el color de ESPN.
9. **En modo oscuro** se mantiene el oscurecido de los colores claros frente a la placa (decisión de Piero).

### Fuera de alcance

- Chat: queda fuera de la vista (ya hecho; el backend sigue).
- Corte 4 de la spec original (`partido_en_vivo`, `tabla_posiciones`).
- Las demás opciones del configurador (marquesina, videomarcador, etc.).
- Publicar en workers.dev: es una decisión aparte.
- Cambios en la API (`/api/partidos`, `/api/equipos`).

## 4. Criterios de aceptación

- [ ] **C1** · Dada la portada, cuando carga, entonces el título del documento es «Fútbol hoy · Partidos de hoy». La marca dice «FÚTBOL ● HOY» con el punto en `--acento`, y el punto solo late si hay partidos en vivo.
- [ ] **C2** · Los únicos `font-family` de la interfaz son Barlow Condensed y Schibsted Grotesk (y `system-ui` de respaldo). No queda ninguna referencia a Archivo.
- [ ] **C3** · No hay más de 3 pesos tipográficos por familia en uso. Los nombres de equipo y de liga no tienen `text-transform: uppercase`.
- [ ] **C4** · La cabecera tiene la textura de césped a todo el ancho a 390 y a 1280 px, sin scroll horizontal.
- [ ] **C5** · El selector de día muestra la fecha corta en la zona del usuario. Mantiene `tablist`, `aria-selected` y la navegación con flechas, Inicio y Fin.
- [ ] **C6** · En los dos temas, ninguna mitad de cartel tiene un contraste < 1,6 con la placa. Ningún texto (nombres, horas, etiquetas, apoyo) baja de 4,5:1, o de 3:1 si mide ≥ 18,66 px en negrita o ≥ 24 px. Hay un test unitario de la regla de la mitad y de `textoSobre`.
- [ ] **C7** · Dado un partido de hoy que empieza en 45 min, la placa muestra «45 min» grande y «21:45» pequeño. Con 60 min muestra «1 h»; con 65 min, «1 h 05»; con 30 s o con la hora ya pasada y el estado por jugar, «Ya empieza». A 6 h o más, o en Mañana, muestra la hora grande. Hay un test con todos estos casos.
- [ ] **C8** · Dado un conjunto de datos con partidos de mis ligas en vivo, por jugar y finalizados, la portada «Hoy» muestra, en este orden, En vivo → Próximos → Resultados → Otras ligas. Ningún partido aparece dos veces, y Otras ligas empieza plegada.
- [ ] **C9** · Dado `paraVerAhora.nivel` 1 o 2, la capa Próximos lleva la etiqueta del respaldo como título. Dado el nivel 4, se muestra su mensaje, y Resultados y Otras ligas siguen visibles. Con un favorito jugando, «Tu equipo» conserva su título. Dado un día sin nada propio (y fuera del nivel 4), aparece «No hay partidos de tus ligas este día» con Otras ligas abiertas.
- [ ] **C10** · El resumen de Otras ligas cuenta bien los en vivo, próximos y resultados, y omite los ceros.
- [ ] **C11** · El encabezado de liga queda fijo arriba mientras se desplazan sus partidos y no tapa el primer cartel.
- [ ] **C12** · En un resultado, el ganador lleva la franja verde en su borde exterior y va en 700; ninguna mitad se atenúa. En empate, sin franja. El lector de pantalla anuncia «Equipo A N, Equipo B M, final».
- [ ] **C13** · Dado un favorito con un partido en vivo hoy, aparece arriba «Tu equipo» con el cartel grande y la línea de apoyo, y ese partido no se repite más abajo. Sin favoritos, la capa no existe. Con 3 favoritos que juegan hoy en partidos distintos, se muestran 2. Con dos favoritos en el mismo partido, se muestra 1 cartel con el título «Tu equipo».
- [ ] **C14** · «Ajustes» abre una hoja modal (`<dialog>`) sobre la portada. Se cierra con Listo, con Escape y con un toque en el fondo, y el foco vuelve al botón. Mientras está abierta, el foco no sale de ella.
- [ ] **C15** · En la hoja, la pestaña Ligas permite ordenar arrastrando y con el teclado (como ahora), quitar, y añadir desde los grupos Europa / Sudamérica / Norteamérica / Selecciones. Cada entrada del catálogo tiene `region` y hay un test de que todas la tienen.
- [ ] **C16** · La pestaña Equipos conserva el buscador y los favoritos actuales.
- [ ] **C17** · El CLS del build (`npm run build` + `astro preview`) es < 0,1 en la carga de «Hoy» a 390 × 844.
- [ ] **C18** · Los botones secundarios son de texto subrayado y los primarios son bloques. Toda diana mide ≥ 44 × 44 px.
- [ ] **C19** · Con `prefers-reduced-motion: reduce` no hay animaciones (ni el latido, ni la hoja, ni el fundido).
- [ ] **C20** · Typecheck y toda la suite de tests pasan. El detector `impeccable detect` sobre la URL a 390 × 844 no da hallazgos `low-contrast` atribuibles a la app. Una crítica Impeccable final (dos revisores aislados) da una media de Nielsen ≥ 3,3 y ningún hallazgo P0.

- [ ] **C21** · `fondosBase`/`colorearCartel`: Rayo (`ffffff`/`cd0000`) sale rojo; Málaga (`b9e8f0`) celeste frente a Rayo; Ipswich (`0000fa`/`F5F2DC`) crema frente a Brighton (`0606fa`). Ninguno de los tres en gris. Charlton (`000000`/`C60000`) sale rojo, Lyon blanco y Spurs (`ffffff`/`052a87`) azul en ambos temas (tono OKLab a ±15° del original).
- [ ] **C22** · Un test recorre todos los pares (local, visitante) de un conjunto de ≥ 40 colores reales de ESPN (incluye blancos, cremas, celestes, negros y azules parecidos) en los dos temas: las mitades finales quedan a ΔE ≥ 20, el local conserva su color (salvo blanco con alterno) y el texto cumple 4,5:1.
- [ ] **C25** · Un club con `000000/000000` y escudo de color dominante (test con píxeles simulados) toma ese color; con escudo sin color, queda el neutro. Dunfermline (`1a1a1a/ffff00`) sale amarillo.
- [ ] **C23** · Un escudo que se funde con su fondo lleva contorno y el fondo del club no cambia; un escudo que no choca no lleva contorno.
- [ ] **C24** · Typecheck y toda la suite pasan; linceo confirma en «Hoy» y «Ayer», claro y oscuro, que no quedan mitades grises en clubes con color propio.

## 5. Cortes verticales

| Corte | Qué se puede usar o enseñar al terminarlo | Criterios |
|---|---|---|
| 1 · Identidad | La portada actual con la marca, las fuentes, la escala, la cabecera de césped, el selector en píldora con fecha, los botones, las esquinas, la densidad y el favicon | C1–C5, C18, C19 (parcial) |
| 2 · Cartel y placa | La placa fija con la regla de la mitad, la cuenta atrás grande y la ★ en SVG | C6, C7 |
| 3 · Tres capas | Hoy en En vivo / Próximos / Resultados / Otras ligas, el mini cartel con ganador, el encabezado de liga fijo, Ayer y Mañana adaptados, y el pie con Actualizar | C8–C12 |
| 4 · Tu equipo | La capa protagonista | C13 |
| 5 · Ajustes en hoja | `<dialog>` con pestañas y Añadir por región; se retira la vista propia | C14–C16 |
| 6 · Estados y cierre | Esqueletos sin CLS, error, día vacío, movimiento reducido; crítica Impeccable final | C17, C19, C20 |

## 6. Decisiones técnicas

- **Stack:** el actual (Astro 7, TS vanilla, CSS global en `src/pages/index.astro`, render por cadenas en `src/cliente/app.ts`). Sin dependencias nuevas.
- **Objetivo Baseline:** Widely available. `<dialog>` y `showModal()` lo son; `position: sticky` también.
- **Datos:** sin cambios en la API. `region` es un campo nuevo en `src/lib/catalogo.ts`.
- **Lógica pura con tests:**
  - El reparto en capas, función nueva en `src/lib/portada.ts` o en un módulo cercano, a partir de `Portada`.
  - La selección de «Tu equipo».
  - El formato de la cuenta atrás (`src/lib/formato.ts`).
  - La regla de la mitad frente a la placa (`src/lib/colores.ts`).
- **Fuentes:** desde Google Fonts, como ahora (decisión previa; el autoalojamiento queda para la publicación).
- **Revisión del corte de interfaz:** `linceo`, a 390 × 844 y 1280 × 800, claro y oscuro.
- **Revisión final:** crítica Impeccable con los dos revisores.

## 7. Datos, privacidad y seguridad

Sin datos personales nuevos. Los favoritos y ligas siguen en `localStorage`. Los logos y escudos se piden al CDN de ESPN (el combinador), como ahora.

## 8. Riesgos y supuestos

| Riesgo o supuesto | Probabilidad | Plan si ocurre |
|---|---|---|
| `position: sticky` del encabezado de liga dentro de `<details>` o de las capas falla en algún navegador | Baja | Se queda estático; no bloquea |
| Barlow Condensed o Schibsted tardan en cargar y mueven el diseño (CLS) | Media | `size-adjust` o fuentes de respaldo métricamente cercanas; medir en el corte 6 |
| El combinador de ESPN falla con algún logo | Baja | Ya hay respaldo: se oculta el logo y quedan las siglas |
| La textura de césped reduce el contraste del texto de la cabecera | Baja | Medido: `#f2f7f2` sobre `#1c5a3b` ≈ 7,5:1 |
| El latido del punto distrae | Media | Solo late con partidos en vivo; se puede quitar con un ajuste |

## 9. Preguntas abiertas

- Ninguna bloqueante. Las decisiones visuales están cerradas en `docs/diseno/decisiones.md`.

## 10. Revisiones (pez dorado)

| Fecha | Enfoque | Veredicto | Aplicados | Descartados (motivo) |
|---|---|---|---|---|
| 2026-12-20 | funcionalidad | LISTO CON CAMBIOS | Los 12: acento a `#d41d18` (bloqueante); atenuado sin tocar el texto; formatos y cadencia de la cuenta atrás; tokens oscuros y tope del bucle; Otras ligas abierta solo la primera vez; nivel 4 frente a día vacío; capa de los respaldos; Ayer y Mañana con `agruparDia`; duplicados en Tu equipo; contadores; scroll y repintado de la hoja; movimiento reducido y Nielsen en C20 | Ninguno |
