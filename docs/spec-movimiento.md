# Especificación — Futbol-hoy · Movimiento

> Fase 1 (Elefante) del Método de trabajo con IA. Complementa `docs/spec.md` y `docs/spec-rediseno.md`, que siguen vigentes salvo en lo que aquí se cambia. Debe permitir construir **sin preguntar**. La referencia visual y de tiempos es la maqueta aprobada `docs/diseno/movimiento.html` (enfoque «Expresivo»); si esta especificación y la maqueta difieren, manda la especificación.

Versión: 0.1 · Fecha: 2026-12-20 · Estado: aprobada tras dos revisiones (pendiente del visto bueno de Piero)

## 1. Encuadre

- **Objetivo:** que la portada se mueva con carácter deportivo: las transiciones explican de dónde viene cada cosa y los momentos del partido (gol, inicio, final) se celebran.
- **Usuario:** quien abre Fútbol hoy en el móvil para seguir los partidos del día, a menudo con la app abierta mientras se juegan.
- **Métrica de éxito:** Piero reconoce en la app lo aprobado en la maqueta; CLS ≤ 0,05 e INP ≤ 200 ms en la portada; ningún error de consola.
- **Fecha límite y horas disponibles:** sin fecha; por cortes.

## 2. Problema

Hoy casi nada se mueve: un fundido de 150 ms al cambiar de día y una hoja que sube. Los cambios de datos (un gol, un partido que empieza o termina) ocurren de golpe, porque `render()` sustituye todo `#panel` con `innerHTML`; no hay forma de saber qué cambió ni de animarlo.

## 3. Alcance

### 3.1 Tokens de movimiento

- Curvas: `STD = cubic-bezier(.2,0,0,1)`, `DEC = cubic-bezier(.05,.7,.1,1)` (entrar), `ACC = cubic-bezier(.3,0,.8,.15)` (salir).
- Muelles como `linear()` generados con la función `muelle(k, c)` de la maqueta (integración de un muelle amortiguado de masa 1, 50 muestras, se detiene cuando |x−1| < 0,001 y |v| < 0,01). Dos muelles: `SUAVE = muelle(260, 26)` y `REBOTE = muelle(380, 18)`; cada uno da su curva y su duración natural. Se calculan una vez al cargar. `--rebote` queda como propiedad CSS en `:root` para las transiciones CSS.
- Solo se animan `transform`, `opacity`, `clip-path`, `stroke-dashoffset` y `background-position`. Excepciones: `color` del texto de las pestañas (§3.3.2) y `height` del despliegue de «Otras ligas» (§3.3.7), que solo empuja lo que hay debajo mientras el usuario lo abre o lo cierra.
- Animaciones con Web Animations API (`element.animate`). Ninguna animación cambia el tamaño reservado de un elemento (CLS).

### 3.2 Movimiento reducido

Con `prefers-reduced-motion: reduce`: sin desplazamientos, escalas, giros, muelles, confeti, temblores ni bucles (el latido de «En vivo» y del reloj se quedan fijos). Cada cambio visible se marca con un fundido de 75–150 ms. Las bandas de gol, inicio y final no aparecen; el número cambia con un fundido. El aviso de gol fuera de vista aparece y se va con un fundido, y tocarlo solo lleva hasta el cartel (desplazamiento instantáneo) sin banda. Tirar para actualizar sigue activo pero sin mover `.app` ni el balón: pasado el umbral, un balón estático aparece con un fundido en la cabecera y se actualiza al soltar. **Sustituye a C19 de `spec-rediseno.md`** (que pedía cero animaciones). El sonido y la vibración dependen solo del ajuste «Sonido y vibración», no del movimiento reducido: con movimiento reducido y el ajuste activo, el silbato suena y el gol de tu equipo vibra.

### 3.3 Navegación e interfaz

1. **Cambio de día** (Ayer / Hoy / Mañana): el contenido sale 60 px hacia el lado contrario con `scale(.98)` y opacidad 0 en 140 ms `ACC`, y entra desde 90 px del lado del día elegido con `SUAVE` (opacidad en 160 ms lineal). Dirección: hacia un día posterior, el contenido nuevo entra desde la derecha. Sustituye el fundido `.fade` actual.
2. **Píldora del selector:** un elemento indicador absoluto (`.ind`) bajo los botones. Al cambiar, se estira hasta abarcar origen y destino (35 % del tiempo, `ACC`) y se recoge en el destino con `REBOTE`; total 650 ms. El texto de la pestaña cambia de color en 200 ms. Lo mismo en las pestañas de Ajustes.
3. **Césped:** al cambiar de día, el fondo de `.banda` se desplaza `112 px × dirección` y vuelve a 0 con `SUAVE × 1,3` (la cámara recorre el campo).
4. **Primera carga:** al sustituir los esqueletos por el contenido, cada título de capa, encabezado de liga, cartel y el resumen de «Otras ligas» visibles en pantalla (máximo 12) suben 28 px con `scale(.97)` → reposo con `SUAVE`, escalonados 45 ms, con opacidad en 180 ms. Solo en la primera carga de la sesión, no en cada actualización.
5. **Punto de la marca:** en la primera carga cae desde −46 px y bota dos veces aplastándose (900 ms, fotogramas de la maqueta, `botaPunto("cae")`). Con cada gol animado da un salto de 11 px (480 ms, `botaPunto("salta")`).
6. **Cuenta atrás:** cuando cambia la cifra grande de la placa («45 min» → «44 min»), la cifra nueva entra rodando desde arriba con `REBOTE` dentro de una ventana de 1 em de alto. Si el texto pasa de cifra a palabra («Ya empieza»), la placa gira en X (sale 90° en 130 ms `ACC`, entra desde −90° con `REBOTE`).
7. **«Otras ligas» y «Ver más»:** se despliegan animando la altura de 0 a su valor con `SUAVE` y se recogen en 200 ms `ACC`; la flecha gira con `--rebote` en 600 ms. El estado abierto sigue guardándose como hoy (`abiertos`).
8. **Hoja de Ajustes:** al abrir, sube desde `translateY(100%)` con `SUAVE × 1,1` y el velo se funde en 250 ms. Al cerrar («Listo», Escape o un toque en el velo) toma impulso 14 px hacia arriba y cae en 360 ms; el `<dialog>` se cierra con `close()` al terminar. Escape: se intercepta en `keydown` sobre el `<dialog>` con `preventDefault()` (no se confía en `cancel`, que Chrome no deja cancelar dos veces seguidas sin un gesto); si hay una liga «tomada» con teclado (variables `tomada` o `escapeDeMovimiento` de `app.ts`), Escape cancela ese movimiento como hoy y la hoja no se cierra; si no, se lanza el cierre animado. Mientras la hoja se está cerrando, otro Escape, «Listo» o toque en el velo no hacen nada. Si el navegador cierra el `<dialog>` por su cuenta, el evento `close` cancela la animación y limpia el estado (`aria-expanded`, foco).
9. **Favorito ★:** al marcar, la estrella aparece desde `scale(0) rotate(-40deg)` con `REBOTE` y suelta 7 chispas de 6 px en color acento que se alejan 20 px en 480 ms. Al desmarcar, solo el rebote.
10. **Al tocar:** botones, pestañas, resúmenes y carteles se hunden (`scale .92`; carteles `.97`) mientras se pulsan y vuelven con `--rebote` en 500 ms.
11. **Reloj del partido:** cada cartel en vivo lleva una línea de 3 px en color acento pegada al borde inferior de la caja, que se llena de izquierda a derecha según el minuto (`scaleX(minuto / 90)`, tope 1; «90'+4'» cuenta como 90). En prórroga (`STATUS_OVERTIME`, `STATUS_EXTRA_TIME`, `STATUS_FIRST_HALF_EXTRA_TIME`, `STATUS_SECOND_HALF_EXTRA_TIME`, `STATUS_HALFTIME_ET`, `STATUS_END_OF_EXTRATIME`) es `minuto / 120`, tope 1; en `STATUS_END_OF_REGULATION` y `STATUS_SHOOTOUT`, la línea está llena. Valores fijos por estado, antes que el número: descanso (`STATUS_HALFTIME`) = 45/90; descanso de la prórroga (`STATUS_HALFTIME_ET`) = 105/120; `STATUS_END_OF_REGULATION` y `STATUS_SHOOTOUT` = llena. En el resto, el minuto sale del número inicial de `Partido.minuto`; si no hay número, la línea no se pinta. Cambia con transición de 700 ms `--rebote`. En el descanso (`STATUS_HALFTIME`, `STATUS_HALFTIME_ET`) late (opacidad, 2,4 s). Ocupa espacio dentro de la caja sin cambiar su altura.

### 3.4 Eventos del partido

**Detección.** Un módulo puro `src/lib/eventos.ts` compara la instantánea anterior y la actual (`{id, golesLocal, golesVisitante, apartado, etiqueta}` por partido) y devuelve una lista de eventos. `apartado` vale `vivo`, `porJugar`, `finalizado` o `desconocido` (`src/lib/tipos.ts`); el descanso es `vivo`. Solo estas transiciones generan evento:
- `gol` (con lado): los goles de un lado suben, con el partido `vivo` en ambas instantáneas o al pasar de `vivo` a `finalizado`. Un evento por lado aunque suba más de uno.
- `correccion`: los goles de un lado bajan.
- `empieza`: `porJugar` → `vivo`.
- `termina`: `vivo` → `finalizado` **sin etiqueta** (no «Aplazado», «Suspendido» ni «Cancelado»).
- Cualquier otra transición (porJugar → finalizado, vivo → porJugar, a o desde `desconocido`, finalizado con etiqueta) y cualquier id que aparece o desaparece no generan evento. La primera instantánea (vacía) no genera eventos.

**Cuándo se animan.** Solo si la instantánea anterior es de la misma pestaña y la misma fecha, el documento está visible y el partido ya estaba en esa instantánea (aunque su cartel esté dentro de «Otras ligas» cerrado, porque sigue en el DOM). Nunca en la primera carga, al cambiar de día ni en el primer render tras volver de segundo plano: en esos casos se pinta el estado nuevo sin celebración y sin FLIP.

**Una celebración por render, por prioridad.** Si un render trae varios eventos, se elige **uno solo entre todos**, en este orden: gol de tu equipo > gol > termina > empieza (a igualdad, el primero en el orden de la portada). Solo ese puede celebrarse, y solo si su cartel tiene al menos la mitad a la vista; si no lo está, un gol pasa al aviso (punto 4) y un inicio o final se aplica sin banda ni aviso, y en ningún caso se pasa al siguiente evento. Los demás eventos del render se aplican sin banda: los números ruedan y los carteles viajan. No hay cola: lo que no se celebra se aplica sin banda.

**Orden respecto a `render()`.** `render()` se llama tras cada respuesta de ESPN (cada `REFRESCO_MS` = 60 s mientras hay partidos en vivo), en cada minuto y tras acciones del usuario. Cuando un render trae un evento que se va a celebrar:
1. Se calculan los eventos y **en ese momento la instantánea actual pasa a ser la «anterior»**; **no** se sustituye todavía `#panel`: la banda se monta sobre el cartel que ya está pintado, con su marcador, placa y posición viejos.
2. Mientras dura la celebración (`celebrando = true`), las demás llamadas a `render()` solo marcan `renderPendiente`.
3. Al terminar la banda, se hace el render con los datos más recientes, con FLIP; en el cartel celebrado, la cifra del gol se vuelve a poner con el valor viejo y rueda al nuevo con el salto (`scale 1.7`). Si había `renderPendiente`, ese mismo render lo cubre. Este render compara contra la instantánea fijada en el paso 1, así que el evento ya celebrado no se repite; los eventos nuevos que traiga (llegados durante el bloqueo) se aplican sin banda.
4. Si el usuario cambia de día o abre Ajustes durante la celebración, la banda se quita al momento y se renderiza sin celebración ni FLIP; la transición de día (§3.3.1) se mantiene.

La cuenta atrás (§3.3.6) y los números que ruedan sin banda guardan el texto viejo de cada placa por `id` antes de sustituir `#panel`, y animan del viejo al nuevo después.

**Viaje de las tarjetas (FLIP).** En cada render de la misma pestaña, antes de sustituir `#panel`, se guardan las posiciones de los carteles (`[data-id]`), los títulos de capa y los encabezados de liga; después, lo que cambió de sitio se anima desde su posición vieja con `SUAVE`, y lo nuevo se funde en 220 ms. El cartel protagonista del evento va por encima del resto mientras viaja.

1. **Gol.** Sobre la caja del cartel aparece una banda del color de la mitad del equipo que marca (`--cl` o `--cv`), que entra con `clip-path` desde su lado en 240 ms `DEC`, con la palabra «¡Gol!» (Barlow 800 cursiva, 46 px, mayúsculas, contorno de 7 px del color de la banda con `paint-order: stroke fill`) que se separa de `.02em` a `.12em` en 900 ms. Por detrás de la palabra cruza un balón:
   - Icono «sports_soccer» de Material Symbols (Apache 2.0), 48 px, de un solo color: `color-mix(in oklab, currentColor 45%, var(--fondo))`. Sin giro.
   - Trayectoria: el centro del balón recorre la diagonal de la banda, prolongada hasta que entra y sale entero. Gol local: de la esquina inferior izquierda a la superior derecha; gol visitante, en espejo.
   - Rampa de velocidad en 950 ms: 0–42 % del recorrido en el 30 % del tiempo, 42–58 % en el 40 % siguiente (pasa lento tras la palabra), resto en el último 30 %.
   - Estela: tres líneas de 4 px en degradado hacia atrás; opacidad 1 en los tramos rápidos y 0,2 en el lento.
   - La palabra crece a 1,14 cuando el balón pasa por detrás.
   - Al salir: 7 rayas en abanico en la esquina de salida y la banda tiembla 180 ms.
   - La banda sale por el lado contrario en 220 ms `ACC`. Después, la mitad del equipo destella y el número salta (`scale 1.7` → 1 con `REBOTE`) mientras rueda hacia arriba del valor viejo al nuevo.
2. **Gol de tu equipo** (el equipo que marca está en `MIS_EQUIPOS`): la palabra es «¡Goool!», salen 56 piezas de confeti con los colores de esa mitad (color y texto) desde el centro del cartel, que caen hasta el fondo de la pantalla en 1,7–2,4 s, y si «Sonido y vibración» está activo, `navigator.vibrate([70, 50, 170])`, solo si `navigator.userActivation?.hasBeenActive` (sin gesto previo, Chrome bloquea la vibración y avisa en consola). El gol del rival de tu equipo se anima como cualquier otro.
3. **Corrección (VAR):** el número rueda hacia abajo; sin banda.
4. **Gol fuera de vista:** si el cartel del gol tiene menos de la mitad a la vista (o está dentro de «Otras ligas» cerrado), en lugar de celebrar baja desde arriba un aviso fijo (pastilla con el color de la placa, `top: 14px`, centrada, con `SUAVE`; mientras hay una celebración en curso, tocarlo solo lleva hasta el cartel, sin banda): balón de 22 px + «Gol · Local 1–0 Visitante» + flecha ↑ o ↓ según dónde esté el cartel. Es un `<button>` y además se anuncia en la región `aria-live` existente. El aviso guarda el marcador anterior; el render se aplica normalmente (el cartel ya muestra el valor nuevo). Al tocarlo: se cierra, abre «Otras ligas» si hacía falta, desplaza el cartel al centro (suave salvo movimiento reducido) y celebra el gol (la cifra vuelve al valor guardado y rueda al nuevo al final de la banda). Mientras dura esa celebración rige el mismo bloqueo de renders. Si no se toca, se va a los 5 s. Un aviso nuevo sustituye al anterior.
5. **Empieza:** banda en el color de la placa (`--placa` / `--placa-tx`) que entra desde la izquierda, con la palabra «Empieza» y, de fondo, un silbato de 104 × 67 px a la izquierda que asoma tras la primera letra (mismo color mezclado que el balón). Aparece desde `scale(0) rotate(-25deg)` con `REBOTE` y da **un** pitido de 0,7 s. En cada pitido el silbato se agita, suelta ondas por la boquilla y 5 rayas de sonido en abanico, y la palabra late a 1,12. Después la banda sale y la placa gira para mostrar «En vivo»; el cartel viaja a «En vivo» (FLIP).
6. **Final:** igual que «Empieza», con la palabra «Final» y **tres** pitidos (0,18 s, 0,18 s, 0,75 s, separados 0,32 s). Después el cartel viaja a «Resultados» convertido en mini cartel y la franja verde del ganador crece (`scaleY 0 → 1`) con `REBOTE`.
7. **Silbato sonoro:** Web Audio, sin archivos. Los navegadores no dejan sonar audio sin un gesto previo del usuario: si el `AudioContext` está suspendido y no se puede reanudar, el pitido se omite en silencio. Oscilador de 2500 → 2950 Hz en 50 ms con trino (LFO de 26 Hz, profundidad 170 Hz) más ruido filtrado en paso banda (3000 Hz, Q 1,5, ganancia 0,35); envolvente con subida de 20 ms y bajada de 60 ms; ganancia 0,16. Solo suena si «Sonido y vibración» está activo. El `AudioContext` se crea (o se reanuda) en el primer gesto del usuario en la página.

### 3.5 Tirar para actualizar

- Solo con la página arriba del todo (`scrollY === 0`) y arrastrando hacia abajo desde la cabecera de césped. Táctil con `touchstart`/`touchmove`/`touchend`; `touchmove` es no pasivo y hace `preventDefault` solo mientras se tira hacia abajo, así que el desplazamiento normal no cambia. Ratón con eventos de puntero filtrando `pointerType === "mouse"` (para probar en escritorio); el táctil nunca pasa por los eventos de puntero. `overscroll-behavior-y: none` en `html` para que Chrome no lance su propio «tirar para recargar».
- Mientras se tira: `.app` entera baja con `transform: translateY(r)` con resistencia (`r = 130 × (1 − e^(−dy/170))` px), sin cambiar ninguna altura; en el hueco de arriba asoma el mismo césped (un pseudoelemento fijo de `body`, detrás de `.app`, solo visible mientras se tira) y aparece un balón blanco que baja y crece de 0,6 a 1. Sin texto ni cambio de color.
- Al soltar pasado el umbral (70 px): el balón sale disparado hacia arriba con la estela del gol (240 ms `ACC`); al tocar el borde superior, 7 rayas en abanico, la cabecera tiembla 220 ms, el punto de la marca salta y se llama a `pedir(true)`. Por debajo del umbral, todo vuelve con `SUAVE` y no se actualiza.

- **Cambios del 2026-12-28** (mandan sobre lo anterior; Piero: en el móvil no lo detectaba): en táctil el gesto vale desde cualquier punto de la página, no solo desde la cabecera; el umbral baja a 55 px (unos 94 px de dedo, antes 131), y tras soltar la página espera abierta 64 px con el balón girando hasta que llegan los datos (0,5–8 s) antes del chute.

### 3.6 Ajuste «Sonido y vibración»

- Nueva fila en Ajustes, al final de la pestaña «Ligas», bajo un título «General»: interruptor accesible (`<button role="switch" aria-checked>`) «Sonido y vibración». **Activado por defecto** (decisión de Piero, 2026-12-20). Se guarda en `localStorage` con una clave nueva en `src/lib/preferencias.ts`.
- Afecta al silbato y a la vibración; nada más.

### Fuera de alcance

- Tarjetas amarillas y rojas, sustituciones, penaltis tanda a tanda.
- Notificaciones del sistema o con la app cerrada.
- Sonido para el gol (solo el silbato).
- Animaciones en el chat (está fuera de la vista).
- Cambios en el diseño estático, en los datos o en el backend.

## 4. Criterios de aceptación

- [ ] **M1** · Al cambiar de día, el contenido sale y entra en la dirección del día elegido, la píldora se estira y rebota, y el césped se desplaza en la misma dirección.
- [ ] **M2** · En la primera carga, los elementos visibles entran escalonados y el punto de la marca cae botando; en las actualizaciones siguientes, no.
- [ ] **M3** · La cifra de la cuenta atrás rueda al cambiar; al pasar a «Ya empieza», la placa gira.
- [ ] **M4** · «Otras ligas» se despliega y se recoge animando la altura; su estado abierto se conserva entre renders.
- [ ] **M5** · La hoja de Ajustes sube con muelle y se cierra animada desde «Listo», Escape y el velo; Escape con una liga «tomada» cancela el movimiento sin cerrar; repetir el cierre mientras se cierra no hace nada.
- [ ] **M6** · Marcar un favorito anima la estrella con chispas; desmarcarlo, solo con rebote.
- [ ] **M7** · Cada partido en vivo muestra la línea del reloj proporcional al minuto (tope 1; /120 en prórroga), que late en el descanso; sin minuto numérico, no hay línea.
- [ ] **M8** · `eventos.ts` detecta gol (uno por lado), corrección, empieza y termina; tiene tests, incluidos sin evento: porJugar → finalizado, vivo → finalizado con etiqueta («Aplazado», «Suspendido»), vivo → porJugar, `desconocido`, ids nuevos o ausentes y la primera instantánea vacía.
- [ ] **M9** · Un gol en un partido visible muestra la banda del color del equipo con el balón cruzando de esquina a esquina hacia la portería rival por detrás de «¡Gol!», y después el número rueda del valor viejo al nuevo.
- [ ] **M10** · Un gol de un equipo de `MIS_EQUIPOS` muestra «¡Goool!» y confeti; vibra solo con «Sonido y vibración» activo y tras un gesto previo del usuario, sin avisos en consola. El gol de su rival se anima como uno normal.
- [ ] **M11** · Un gol en un partido fuera de vista muestra el aviso con la flecha correcta; tocarlo lleva al cartel (abriendo «Otras ligas» si hace falta) y lo celebra; sin tocarlo, desaparece a los 5 s.
- [ ] **M12** · Al empezar un partido visible sale la banda «Empieza» con un pitido (tras un gesto previo del usuario en la página); al terminar, la banda «Final» con tres pitidos; en ambos, el cartel viaja a su nueva capa. Con el ajuste desactivado no suena nada.
- [ ] **M13** · Nunca hay dos celebraciones a la vez; con varios eventos en un render se celebra el de más prioridad y el resto se aplica sin banda; durante la banda el cartel conserva su estado viejo y los renders esperan; no hay celebración en la primera carga, al cambiar de día ni al volver de segundo plano.
- [ ] **M14** · Tirar de la cabecera hacia abajo estando arriba actualiza pasado el umbral, con el chute y sus efectos; por debajo, no actualiza; el desplazamiento normal y el de la página no se bloquean, y Chrome no lanza su recarga nativa.
- [ ] **M15** · «Sonido y vibración» está activado por defecto, se puede activar con teclado y lector de pantalla, y se recuerda al recargar.
- [ ] **M16** · Con `prefers-reduced-motion: reduce` solo hay fundidos de 75–150 ms: sin bandas, confeti, muelles, bucles ni desplazamientos. Sustituye C19.
- [ ] **M17** · CLS ≤ 0,05 e INP ≤ 200 ms en la portada (hoy CLS 0,018), sin errores ni avisos de consola, y typecheck, tests y build pasan.

## 5. Cortes verticales

| Corte | Qué se puede usar o enseñar al terminarlo | Criterios que cubre |
|---|---|---|
| 1 · Interfaz con muelles | Tokens, cambio de día con píldora y césped, primera carga y punto de la marca, cuenta atrás que rueda, «Otras ligas», hoja de Ajustes, favorito, toque, reloj del partido, movimiento reducido | M1–M7, M16 (parcial), M17 |
| 2 · Gol | `eventos.ts` con tests, FLIP en `render()`, banda «¡Gol!» con balón, gol de tu equipo, corrección, aviso de gol fuera de vista, una celebración a la vez | M8, M9, M10 (sin la parte del ajuste), M11, M13, M16, M17 |
| 3 · Silbato y ajuste | Bandas «Empieza» y «Final» con silbato, sonido Web Audio, ajuste «Sonido y vibración» (también para la vibración del corte 2) | M10 (parte del ajuste), M12, M15, M17 |
| 4 · Tirar para actualizar | Gesto en la cabecera con el chute y sus efectos | M14, M17 |

## 6. Decisiones técnicas

- **Stack:** el actual (Astro + TypeScript, CSS en `src/pages/index.astro`, cliente en `src/cliente/`). Sin dependencias nuevas.
- **Archivos:** `src/lib/eventos.ts` (puro, con tests), `src/lib/muelle.ts` (función `muelle`, pura, con un test de que empieza en 0, termina en 1 y `REBOTE` sobrepasa 1), `src/cliente/movimiento.ts` (efectos sobre el DOM), `src/cliente/silbato.ts` (Web Audio). `app.ts` solo llama a estos módulos; el CSS nuevo va con el resto en `index.astro`.
- **Iconos:** balón «sports_soccer» de Material Symbols (Apache 2.0) en línea como SVG; silbato propio en SVG (el de la maqueta).
- **Objetivo Baseline:** Widely available. `linear()`, `color-mix()` y `clip-path` animado lo son. `paint-order` sobre texto HTML es más reciente: si no se aplica, la palabra pierde el contorno pero sigue encima del balón (aceptable). `navigator.vibrate` no existe en iOS: se llama con `?.`.
- **Datos y dónde viven:** solo una preferencia nueva en `localStorage`.
- **Dependencias externas y su coste:** ninguna.

## 7. Datos, privacidad y seguridad

Sin datos personales nuevos. La preferencia de sonido es local. Los textos del aviso de gol llevan nombres de equipos de ESPN: se escapan con `esc()` como el resto.

## 8. Riesgos y supuestos

| Riesgo o supuesto | Probabilidad | Plan si ocurre |
|---|---|---|
| El FLIP choca con `content-visibility`, con el `sticky` de los encabezados de liga o con escudos que cargan tarde y mueven posiciones | Media | Excluir del FLIP lo que esté fuera de pantalla; medir rects después de que el render termine |
| ESPN actualiza varios goles de golpe o corrige un gol | Media | Un evento por gol, una celebración a la vez, la corrección sin banda |
| El gesto de tirar choca con el desplazamiento o con el «tirar para recargar» de Chrome y Safari | Media | `touchmove` no pasivo solo arriba y hacia abajo; `overscroll-behavior-y: none`; si Safari iOS da problemas, desactivar el gesto allí y dejar «Actualizar» |
| Las animaciones de muelle empeoran el INP en móviles modestos | Baja | Solo `transform` y `opacity`; menos elementos escalonados |
| El sonido molesta (está activado por defecto) | Media | El ajuste está a un toque en Ajustes; el silbato solo suena en inicios y finales de partidos visibles |

## 9. Preguntas abiertas

- [ ] ¿«Sonido y vibración» en la pestaña «Ligas» bajo «General», o una pestaña propia «General»? · Piero · antes del corte 3 (por defecto, bajo «General» en «Ligas»).

## 10. Revisiones (pez dorado)

| Fecha | Enfoque | Veredicto | Aplicados | Descartados (motivo) |
|---|---|---|---|---|
| 2026-12-20 | funcionalidad | NO LISTO | Los 10: orden de la celebración respecto a `render()` (bloqueante: banda sobre el DOM viejo, renders aplazados, valor viejo que rueda); prioridad sin cola; transiciones de `apartado` que generan evento; «pintado» = en la instantánea anterior; vibración solo tras gesto; estados de prórroga; sonido independiente del movimiento reducido; excepciones `color`/`height` y tirón con `transform`; táctil frente a puntero; Escape en `cancel` | Ninguno |
| 2026-12-20 | funcionalidad (2.ª, revisor nuevo) | LISTO CON CAMBIOS | Los 11: la instantánea se fija al calcular los eventos; prioridad elegida entre todos antes de mirar la visibilidad; Escape en `keydown` más `close` de respaldo; valores del reloj en descanso, fin del reglamentario y penaltis; movimiento reducido para el tirón y el aviso; gesto previo en M12; «sin animar» precisado; «una celebración a la vez» en los cortes; M10 repartido entre los cortes 2 y 3; INP en M17; aviso durante otra celebración | Ninguno |
