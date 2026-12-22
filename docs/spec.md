# Especificación — Futbol-hoy

> Fase 1 (Elefante) del Método de trabajo con IA. Lo que no esté aquí no existe para el pez dorado.

Versión: 0.8 · Fecha: 2026-12-20 · Estado: cortes 1–3 hechos; revisada (pez dorado 2, operación), lista para el corte 3b

## 1. Encuadre

- **Objetivo:** una web que, al abrirla, enseña primero lo que se puede ver ya (en vivo o a punto de empezar) y después los partidos de fútbol de hoy de las mejores ligas y competiciones del mundo, con su hora local y su estado. Un asistente en lenguaje natural responde preguntas con datos reales y vigentes (resultados en vivo y recientes, próximos partidos, tablas). Otros deportes quedan para después de la v1.
- **Flujo básico (prioridad):** el usuario abre la página y ve al momento los partidos de hoy con la hora de su zona, sin escribir nada. Puede cambiar a ayer o mañana. El chat complementa este flujo, no lo sustituye.
- **Usuario:** aficionados al fútbol internacional que consultan desde el móvil «¿qué partidos hay hoy y a qué hora?». No está centrado en ningún país. Segundo público: reclutadores que revisan el portafolio de desarrollador de IA.
- **Métrica de éxito:** la portada no muestra nunca en «Hoy» un partido de otro día sin etiquetarlo. Las únicas excepciones son los respaldos etiquetados «Mañana a las HH:MM» y «Empezó ayer». En un conjunto de evaluación de 30 preguntas al chat, al menos el 90 % de las respuestas acierta fecha, equipos y hora, y ninguna confunde «hoy» con «ayer».
- **Fecha límite y horas disponibles:** sin fecha fija; se avanza por cortes.

## 2. Problema

Al buscar en Google «partidos de hoy», aparecen los partidos finalizados de ayer en lugar de los de hoy. Los buscadores y asistentes generales mezclan fechas y zonas horarias y no distinguen entre partidos por jugar, en vivo y terminados. La información sale desordenada y sin la hora local.

## 3. Alcance

- Incluye:
  - **Portada con pestañas Ayer / Hoy / Mañana** (abre en «Hoy»). Al cargar, muestra los partidos del día sin que haya que escribir nada.
    - **Principio: siempre hay algo que ver.** La pestaña «Hoy» abre con el bloque **«Para ver ahora»**, que reúne los partidos de «Mis ligas» en vivo y los que empiezan en las próximas 3 horas. Los partidos en vivo o próximos de otras ligas van plegados en el «Ver más» de este bloque, salvo en el respaldo 2.
      - Los partidos que empezaron ayer (D−1) y siguen en vivo entran en el bloque con la etiqueta «Empezó ayer». También aparecen en la pestaña «Ayer».
      - Orden del bloque: primero los partidos en vivo, por posición de su liga en «Mis ligas» y después por hora de inicio. Luego los que empiezan pronto: **manda la hora**, agrupada en franjas de 15 minutos de hora local alineadas al reloj (:00, :15, :30 y :45). Dentro de una franja, **desempata la liga** (posición en «Mis ligas»), y después la hora exacta.
      - **Respaldo escalonado**, para que el bloque nunca quede vacío:
        1. Si no hay nada de «Mis ligas» en vivo ni en las próximas 3 horas, muestra «Lo próximo»: la siguiente franja de 15 minutos con partidos de «Mis ligas» de hoy, aunque falten más de 3 horas.
        2. Si a «Mis ligas» no le queda nada por jugar ni en vivo hoy, muestra «En otras ligas»: lo que esté en vivo o empiece en las próximas 3 horas en competiciones fuera de la lista. Si no hay nada en esa ventana, muestra la siguiente franja de hoy de cualquier liga. El orden es por hora y, en caso de empate, por el orden del catálogo (las ligas que no están en el catálogo van al final).
        3. Si hoy no queda nada por jugar ni en vivo en ninguna liga, muestra «Mañana a las HH:MM»: la primera franja de 15 minutos de mañana con partidos, primero de «Mis ligas» y, si no hay, de cualquier liga. Excepción: si hoy hay un partido con estado desconocido que aún no empieza o empezó hace menos de 3 horas (podría estar en juego), no se salta a mañana; el bloque dice «Estado sin confirmar: mira «Más tarde»» (decisión del 2026-12-20).
        4. Si no hay partidos por jugar ni en vivo hoy ni mañana, el bloque dice «No quedan partidos hoy ni mañana». Los finalizados de hoy siguen visibles debajo.
      - Cada respaldo lleva su etiqueta visible («Lo próximo», «En otras ligas», «Mañana a las HH:MM»), para que no parezca que es un partido en vivo o de hoy.
    - Debajo del bloque: **«Más tarde»** (el resto de los partidos por jugar de hoy) y **«Finalizados»**. En los dos, los partidos se agrupan en bloques por competición en el orden de «Mis ligas» y, dentro de cada bloque, por hora de inicio. Un partido aparece en un solo apartado. Un apartado vacío no se muestra.
    - Las pestañas «Ayer» y «Mañana» no tienen bloque destacado: muestran los partidos de ese día agrupados por competición (en el orden de «Mis ligas») y, dentro, por hora.
    - Cada partido muestra los equipos, la hora local, el estado y el marcador. Los partidos en vivo muestran además el minuto.
    - **Estados de ESPN → apartado:** en juego, descanso, prórroga y penales → en vivo. Programado y retrasado → por jugar; el retrasado lleva la etiqueta «Retrasado». Finalizado → «Finalizados». Aplazado, suspendido y cancelado → «Finalizados», con su etiqueta, y nunca entran en «Para ver ahora». Un estado desconocido → «Más tarde», con la descripción que da ESPN. Esta tabla tiene un test.
    - **Actualización con la página abierta:**
      - El cliente recalcula el bloque cada minuto con el reloj local, sin pedir datos (es una función pura de `ahora`).
      - Pide datos nuevos cada 60 s mientras haya partidos en vivo o que empiecen en la próxima hora.
      - Además, programa una petición en el próximo inicio de partido y en la medianoche local.
      - Al volver a la pestaña (`visibilitychange`), comprueba si cambió el día.
      - Si falla una actualización, conserva los últimos datos y muestra el aviso «Sin actualizar desde HH:MM».
  - **Zona horaria del navegador:** «hoy», «ayer», «mañana», «este fin de semana» y todas las horas se resuelven en la zona IANA del navegador (`Intl.DateTimeFormat().resolvedOptions().timeZone`), que el cliente envía al servidor. Si el navegador no la da, se usa `America/Lima`.
  - **«Mis ligas»: la selección y el orden los decide el usuario.** Es una lista ordenada que se guarda en `localStorage`, sin cuentas. El usuario puede añadir y quitar competiciones de un catálogo y reordenarlas (subir y bajar). La portada muestra solo las competiciones de la lista y en ese orden.
    - **Lista inicial**, para quien aún no ha configurado nada: Champions League, Premier League, LaLiga, Serie A, Bundesliga, Ligue 1, Europa League, las copas nacionales de esos cinco países (FA Cup, Carabao Cup, Copa del Rey, Coppa Italia, Copa de Alemania, Copa de Francia y las supercopas de España e Italia), Copa Libertadores y Selecciones.
    - **Una entrada del catálogo puede agrupar varios slugs.** Ocupa un solo puesto y se añade o se quita entera. «Selecciones» agrupa las selecciones absolutas masculinas: `fifa.world`, `fifa.worldq.*` de todas las confederaciones, `conmebol.america`, `uefa.euro`, `uefa.nations` y `fifa.friendly`. Los slugs se verifican en el corte 1.
    - **Catálogo** (lo que se puede añadir): la lista inicial más Conference League, Mundial de Clubes, Liga 1 Perú, Brasileirão, Liga Profesional Argentina, Copa Sudamericana, MLS, Eredivisie, Primeira Liga, Liga MX y Championship.
    - Los partidos de competiciones que no están en la lista aparecen plegados en «Ver más» al final de cada apartado.
    - El usuario puede restablecer la lista inicial.
    - **Entradas inválidas:**
      - Los slugs que ya no están en el catálogo se ignoran.
      - Si el JSON de `localStorage` no es válido, se usa la lista inicial.
      - Una lista vacía está permitida: todos los partidos van a «Ver más», y el bloque pasa directamente al respaldo 2.
  - **«Mis equipos»: equipos favoritos sin cuentas.** Se guardan en `localStorage` como identificadores de equipo de ESPN.
    - Selector con búsqueda por nombre entre los equipos de las competiciones del catálogo (endpoint `teams` de cada liga). Se pueden añadir y quitar equipos.
    - Un partido con un equipo favorito lleva una marca (★). Nunca queda plegado en «Ver más», aunque su liga no esté en «Mis ligas».
    - En los desempates de «Para ver ahora», «Más tarde» y «Finalizados», un partido con un favorito va antes que cualquier liga. La hora sigue mandando: un favorito que empieza a las 21:00 no adelanta a un partido de las 18:00.
    - Para el respaldo, un partido de un favorito cuenta como de «Mis ligas».
    - Se aplican las mismas reglas de entradas inválidas que en «Mis ligas»: se ignoran los identificadores desconocidos, y un JSON inválido deja la lista vacía.
  - Chat web: pregunta libre → respuesta breve + tarjetas de partidos con el mismo formato que la portada. El cliente envía «Mis ligas» y la zona horaria. Si la pregunta no nombra una liga, se usan las de «Mis ligas». Se muestran como máximo 10 tarjetas, con un enlace a la portada para ver el resto.
  - Agente con herramientas: `partidos_por_fecha`, `partido_en_vivo`, `tabla_posiciones`, `proximos_de_equipo`. El modelo nunca inventa datos: solo responde con lo que devuelven las herramientas y cita la hora de actualización.
  - Caché de respuestas de la fuente de datos.
  - Todo se ejecuta en local hasta el último corte. La publicación es una decisión aparte, que se toma después. Excepción: desde el corte 3b el chat usa Workers AI en remoto también en local, así que el desarrollo necesita la cuenta de Cloudflare con sesión iniciada y gasta la misma cuota diaria que el chat publicado.
  - Conjunto de evaluación automatizado (preguntas + respuesta esperada contra datos congelados).

### Fuera de alcance

- No incluye: canal de TV o plataforma donde ver cada partido (la fuente solo trae canales de EE. UU.; queda como idea futura), apuestas ni cuotas, notificaciones push, cuentas de usuario, selector de fecha libre, otros deportes en la v1, estadísticas de jugadores en detalle, fútbol femenino y juvenil en el ranking por defecto.

## 4. Criterios de aceptación

1. [ ] Dado que hoy es D en la zona del navegador, cuando abro la página, entonces veo sin escribir nada solo partidos de D en esa zona, salvo los respaldos etiquetados «Mañana a las HH:MM» y «Empezó ayer»: primero «Para ver ahora», luego «Más tarde» y luego «Finalizados». Cada partido aparece una sola vez.
2. [ ] Dado que a las 18:00 hay un partido de la Bundesliga en vivo, uno de la Premier a las 18:40, uno de la Serie A a las 18:35 y uno de LaLiga a las 20:30, con la lista inicial de «Mis ligas», entonces «Para ver ahora» muestra: Bundesliga (en vivo), Premier 18:40 y Serie A 18:35 (misma franja de 15 min, así que desempata la liga) y LaLiga 20:30. Este caso, y uno por cada nivel del respaldo, se cubre con tests de una función pura con datos fijos.
3. [ ] Dado que «Mis ligas» no tiene partidos en vivo ni en las próximas 3 horas, entonces el bloque muestra el respaldo que toca según el orden escalonado, con su etiqueta. Si no hay partidos por jugar ni en vivo hoy ni mañana, muestra «No quedan partidos hoy ni mañana». Hay casos de test para: otras ligas solo dentro de 5 h, un partido en vivo que empezó ayer, un aplazado dentro de la ventana de 3 h, «Mis ligas» vacía y franjas en el límite (18:44 y 18:46).
4. [ ] Dadas las pestañas Ayer y Mañana, cuando pulso una, entonces veo los partidos de D−1 o D+1 agrupados por competición y hora, sin bloque destacado.
5. [ ] Dado un navegador en `Europe/Madrid` y otro en `America/Lima`, a la misma hora UTC, entonces cada uno ve las horas en su zona. Un partido cerca de la medianoche puede caer en días distintos en cada zona.
6. [ ] Dado que añado la Liga 1 a «Mis ligas», la subo al primer puesto y quito la Bundesliga, cuando recargo la página, entonces los cambios se conservan: la Liga 1 gana los desempates y abre cada apartado, y la Bundesliga solo aparece en «Ver más». Al restablecer, vuelve la lista inicial.
7. [ ] Dado un partido en juego, entonces la portada muestra «En vivo», el minuto y el marcador, y el dato mostrado nunca tiene más de 90 s de antigüedad (60 s de refresco más 30 s de caché). Dado un partido que empieza más tarde con la página abierta, entra en el bloque y pasa a «en vivo» sin recargar. A la medianoche local, «Hoy» cambia de día sin recargar.
8. [ ] La portada y cada respuesta del chat muestran la fuente y la hora de la última actualización.
9. [ ] Si falla cualquiera de las llamadas a la fuente necesarias para un día, o una responde con un formato inesperado, ese día se muestra como error visible, nunca como una lista incompleta o vacía. Si falla una actualización, se conservan los datos anteriores con el aviso «Sin actualizar desde HH:MM».
10. [ ] Dado que hoy es D, cuando pregunto al chat «¿qué partidos hay hoy?», entonces solo aparecen partidos de D en la zona del usuario, ordenados por hora, con las ligas de «Mis ligas» que envía el cliente y como máximo 10 tarjetas.
11. [ ] Dado que pregunto por un equipo sin partido hoy, entonces responde que no juega hoy e indica su próximo partido.
12. [ ] Dada una pregunta fuera de las herramientas (p. ej. «¿quién ganará?»), entonces lo dice y no inventa datos.
13. [ ] Dado un partido en juego, cuando pregunto por él al chat, entonces responde con «en vivo», el minuto y el marcador actual.
14. [ ] La suite de evaluación (30 preguntas) se ejecuta con un comando y reporta el porcentaje de aciertos. Supera el umbral si acierta al menos el 90 % y ninguna respuesta confunde «hoy» con «ayer». Cada pregunta fija su `ahora`, su zona y su «Mis ligas» junto a los datos congelados.
15. [ ] Sin claves de API en el repositorio ni en el cliente.
16. [ ] Dado que marco como favorito un equipo de la Liga 1 sin tener la Liga 1 en «Mis ligas», cuando ese equipo juega hoy, entonces su partido aparece con ★ fuera de «Ver más». Si empieza en la misma franja de 15 min que un partido de la Champions, va antes. Al recargar, el favorito se conserva.
17. [ ] Dado que el cliente de IA (inyectado en los tests) responde con error de cuota, o que el límite por IP rechaza la pregunta, entonces el chat muestra «El chat ha llegado a su límite de hoy» o «Demasiadas preguntas seguidas, espera un momento», sin tarjetas ni datos inventados, y la portada sigue funcionando. El error de cuota se reconoce por el código o la forma que devuelve `env.AI.run`, que se averigua con una llamada real en el corte 3b. Corte 3b: sin sesión de Cloudflare no hubo llamada real; se reconoce según la documentación de errores de Workers AI (código 3036, «daily free allocation», HTTP 429; el 3040 de capacidad no cuenta como cuota), pendiente de confirmar con una llamada real. Si no se puede distinguir, se muestra «El chat no está disponible ahora» y se anota aquí.

## 5. Cortes verticales

| Corte | Qué se puede usar o enseñar al terminarlo | Criterios que cubre |
|---|---|---|
| 1 | Portada sin IA: «Para ver ahora» con su respaldo, «Más tarde» y «Finalizados», pestañas Ayer/Hoy/Mañana, zona del navegador, en vivo con minuto y actualización automática, caché y errores visibles. Usa la lista inicial | 1, 2, 3, 4, 5, 7, 8, 9, 15 |
| 2 | «Mis ligas»: elegir, quitar y reordenar competiciones (`localStorage`) y plegado «Ver más»; «Mis equipos» con selector de favoritos | 6, 16 |
| 3 | Chat con agente y herramientas `partidos_por_fecha` y `proximos_de_equipo` | 8, 10, 11, 12 |
| 3b | Cambio del chat a Workers AI: `cloudflare.config.ts` (paquete `cf`) con `bindings.ai({ dev: { remote: true } })` y `bindings.rateLimit` (10 preguntas/min por IP); `agente.ts` con `env.AI.run` y cliente inyectable; fuera `@anthropic-ai/sdk` y `ANTHROPIC_API_KEY`. Arreglos de la revisión del corte 3: el historial solo admite turnos del usuario, se exige `Content-Type: application/json` y origen propio, tope de herramientas por vuelta y sin `RangeError` en zonas UTC+12 o más. Mensajes visibles para límite por IP («Demasiadas preguntas seguidas») y cuota agotada («El chat ha llegado a su límite de hoy») | 8, 10, 11, 12, 15, 17 |
| 4 | Herramientas `partido_en_vivo` y `tabla_posiciones` en el chat | 13 |
| 5 | Suite de evaluación + página «Cómo funciona» para el portafolio | 14 |

## 6. Decisiones técnicas

- **Stack:** Astro + TypeScript, CSS propio; API en Cloudflare Pages Functions / Workers.
- **Diseño:** la interfaz sigue `docs/diseno.md` (dirección «Cartel» B1, aprobada el 2026-12-20): tokens, reglas de color de los clubes y componentes. Referencia visual en `docs/diseno/cartel.html`.
- **Objetivo Baseline:** Widely available.
- **Modelo:** Workers AI de Cloudflare con el binding `AI` (sin clave externa), modelo `@cf/zai-org/glm-4.7-flash` con function calling (0,0605 $ / 0,40 $ por millón de tokens; 10 000 Neurons/día gratis; verificado el 2026-12-20). Si no alcanza el umbral del criterio 14, se prueba otro modelo de Workers AI. Decisión del 2026-12-20: sustituye a Claude Haiku 5.5 para que el chat público no dependa de una clave de pago. Consumo estimado (sin medir; se mide en el corte 3b): unos 75 Neurons por llamada al modelo (10k tokens de entrada y 500 de salida), y entre 150 y 220 por pregunta con 2–3 llamadas, así que la cuota gratuita da unas 45–65 preguntas al día. Una pasada real de la suite (30 preguntas) gasta unos 5000–6600 Neurons, más de media cuota.
- **Evaluación y cuota:** los tests usan siempre el cliente de IA inyectado y no gastan cuota. La suite del criterio 14 con el modelo real es un comando aparte, que se ejecuta a mano y no el mismo día que se quiera enseñar el chat publicado.
- **Registro de errores:** los errores del proveedor (ESPN) y de Workers AI (cuota, formato) se registran con `console.error`, sin datos del usuario, y se ven en los logs de Workers.
- **Origen y límite por IP:** el chat acepta la petición solo si la cabecera `Origin` coincide con el host de la propia petición, lo que vale en local, en la LAN y en producción sin configurar nada. La clave del límite por IP es `CF-Connecting-IP`; en local, el binding se simula.
- **Datos y dónde viven:** sin base de datos. Caché con la Cache API de Workers (`caches.default`): 30 s si el día tiene partidos en vivo o que empiezan en la próxima hora, y 10 min si no; detrás de una interfaz con respaldo en memoria (en local `caches.default` no está garantizado). No se usa KV: su TTL mínimo es de 60 s (verificado el 2026-12-20). Despliegue en Workers (`@astrojs/cloudflare` ya no admite Pages). Las preferencias se guardan solo en el `localStorage` del navegador.
- **Resolución del día:** el servidor recibe la fecha local y la zona IANA, valida la zona (si no es válida, usa `America/Lima` y lo indica en la respuesta), calcula el intervalo UTC de ese día local y pide a ESPN los días que lo cubren (uno o dos). Los «días» de ESPN siguen la hora de Nueva York (`America/New_York`), no UTC (verificado en el corte 1), con `soccer/all/scoreboard` o por liga. Después filtra por la hora de inicio convertida a la zona local. Esta lógica es una función pura con tests propios. La selección y el orden de «Para ver ahora» (con su respaldo) son otra función pura, con tests de datos fijos.
- **Favoritos en la ordenación:** la función pura del bloque recibe también los favoritos: `(partidos, misLigas, misEquipos, ahora, zona) → bloque`.
- **Catálogo y lista inicial:** una tabla en código que asocia cada competición con su slug de ESPN, y la lista inicial como orden por defecto. El orden del usuario guarda solo slugs. Los slugs verificados son `uefa.champions`, `eng.1`, `per.1`, `conmebol.libertadores` y `fifa.worldq.conmebol`; el resto se verifica en el corte 1.
- **Fuente de datos deportivos:** API JSON pública de ESPN (`site.api.espn.com`), sin clave. Se usa detrás de una interfaz `Proveedor` para poder cambiarla sin tocar el agente.
  - Verificado el 2026-12-20: `per.1` (Liga 1 2026, con tabla del Clausura y 18 equipos), `conmebol.libertadores`, `fifa.worldq.conmebol`, `uefa.champions` y `eng.1`. También funciona `soccer/all/scoreboard?dates=AAAAMMDD`, que devolvió 97 partidos de muchas ligas en una sola llamada. Los partidos en juego traen el estado y el minuto (`displayClock`).
  - Endpoints: `site/v2/sports/soccer/{liga}/scoreboard?dates=AAAAMMDD` (un día por llamada; los rangos devolvieron 0 eventos; sin `limit` corta a 100 eventos, así que se pide `limit=1000` y el día falla si llegan 1000), `v2/sports/soccer/{liga}/standings` y `site/v2/sports/soccer/{liga}/teams`. Las horas vienen en UTC. Si falla cualquier llamada de un día (por ejemplo, el segundo día UTC), falla el día completo.
  - Alternativa oficial: Highlightly. El plan gratis da 100 peticiones/día, temporada actual y unas 950 ligas, pero falta confirmar que incluye Liga 1. El plan Pro cuesta 9,49 $/mes por 7.500 peticiones/día.
  - Descartadas: API-Football gratis (solo da las temporadas 2022–2024; el plan Pro cuesta 19 $/mes), football-data.org (su plan gratis no tiene Liga 1 ni Libertadores y da marcadores con retraso), TheSportsDB (el «en vivo» solo está en el plan de pago de 9 $/mes) y Sportmonks (el plan gratis tiene 2 ligas; los de pago cuestan desde 29 €/mes).
- **Otras dependencias:** Workers AI (cuota gratuita diaria; después, pago por uso en la cuenta de Cloudflare).

## 7. Datos, privacidad y seguridad

No se tratan datos personales. Las preferencias de liga y la zona horaria no salen del navegador, salvo la zona, que se envía en cada consulta para resolver el día. El chat no necesita claves: usa el binding `AI` del Worker (ESPN tampoco necesita clave). Límite de peticiones por IP con el binding de Rate Limiting. Plan Workers Free (decisión del 2026-12-20): la cuota gratuita diaria de Workers AI hace de tope; al agotarse, el chat lo dice y la portada sigue funcionando. No hay tope diario propio. Antes de publicar, verificar que en el plan Free superar la cuota rechaza las peticiones y no genera cargos (pregunta abierta en §9). Riesgo aceptado: sin tope global, unas pocas IP pueden agotar la cuota y dejar el chat sin servicio hasta el reinicio diario (00:00 UTC).

## 8. Riesgos y supuestos

| Riesgo o supuesto | Probabilidad | Plan si ocurre |
|---|---|---|
| ESPN cambia o bloquea su API no oficial (no tiene SLA ni condiciones de uso para terceros) | Media | Interfaz `Proveedor` y datos congelados para los tests. Se cambia a Highlightly (oficial) si falla o antes de publicar. Su plan gratuito (100 peticiones/día) no sostiene el refresco en vivo cada 30–60 s: habría que alargar la caché y avisar de que los datos en vivo van con retraso, o pagar el plan Pro (decisión en §9) |
| ESPN cambia el formato de los datos | Media | El adaptador valida la respuesta y falla de forma visible, nunca con datos vacíos que parezcan reales |
| El modelo mezcla fechas | Media | La fecha se resuelve en código antes de llamar a la herramienta; el modelo recibe la fecha ya calculada |
| Abuso del chat público que agota la cuota gratuita | Media | Límite de 10 preguntas/min por IP. No hay tope global: el chat queda sin servicio hasta las 00:00 UTC y lo dice (criterio 17); la portada no se ve afectada. Plan Free: sin cargos (a verificar, §9) |
| Límites del plan Workers Free (tiempo de CPU y subpeticiones por invocación) | Media | Antes de publicar, medir `/api/equipos` (unos 30 slugs) y el día con más partidos; si se pasan, repartir la carga de equipos entre peticiones o cachearla más tiempo |
| La Cache API no tiene efecto en el dominio de despliegue (p. ej., un subdominio `workers.dev`) | Media | Antes de publicar, verificar que `caches.default` guarda en el dominio elegido; si no, usar un dominio propio o subir los TTL del respaldo en memoria |
| Un modelo abierto falla más con herramientas en español | Media | La suite de evaluación (criterio 14) lo mide; se cambia de modelo de Workers AI sin tocar las herramientas |

## 9. Preguntas abiertas

- [x] API deportiva → ESPN pública detrás de `Proveedor`, con Highlightly como alternativa (ver §6) · 2026-12-20
- [x] Despliegue → todo local hasta el último corte · 2026-12-20
- [x] Enfoque → internacional; la selección y el orden de las ligas los decide el usuario («Mis ligas»), y la Liga 1 se añade desde el catálogo, zona del navegador, pestañas Ayer/Hoy/Mañana, sin canal de TV en la v1 · 2026-12-20
- [x] Plazo → sin fecha fija · 2026-12-20
- [ ] Antes de publicar (después del último corte): decidir si se sigue con ESPN o se pasa a Highlightly o a otra fuente oficial, sabiendo que Highlightly gratis no sostiene el refresco en vivo · Piero
- [x] Plan de Cloudflare → Workers Free; sin tope diario propio · 2026-12-20
- [ ] Antes de publicar: confirmar que en el plan Free superar la cuota de Workers AI rechaza las peticiones y no cobra. Si cobrara, plan B: desactivar el chat con una variable de entorno y dejar solo la portada · Piero
- [ ] Al decidir la publicación: dominio (`workers.dev` o propio), comando de despliegue y vuelta a una versión anterior · Piero

## 10. Revisiones (pez dorado)

| Fecha | Enfoque | Veredicto | Aplicados | Descartados (motivo) |
|---|---|---|---|---|
| 2026-12-20 | funcionalidad | LISTO CON CAMBIOS, sin bloqueantes | Los 12 hallazgos: respaldo «Mañana a las HH:MM» como excepción en la métrica y el criterio 1; nivel 2 que cae a la siguiente franja de hoy; tabla de estado a apartado; recálculo y refrescos con la página abierta (próximo inicio, medianoche, `visibilitychange`); «Empezó ayer» en el bloque; fallo de una llamada = error del día y aviso «Sin actualizar»; Cache API en lugar de KV y dato ≤ 90 s; «Para ver ahora» solo con «Mis ligas»; entradas del catálogo con varios slugs; franjas alineadas al reloj; chat con «Mis ligas» y máximo 10 tarjetas; umbral del 90 % y `ahora` fijo en la evaluación; entradas inválidas | Ninguno |
| 2026-12-20 | operación (corte 3b y §6–§8) | LISTO CON CAMBIOS, sin bloqueantes | Los 11: contradicción del tope diario (riesgo aceptado, probabilidad Media); criterio 17 de cuota y límite por IP; la suite y el desarrollo gastan cuota (estimación en Neurons, suite real aparte, matiz en §3); cargos en Free como pregunta abierta con plan B; Highlightly gratis no sostiene el refresco en vivo; límites de CPU y subpeticiones del plan Free; Cache API según el dominio; registro con `console.error`; origen igual al host de la petición y clave `CF-Connecting-IP`; despliegue y vuelta atrás como pregunta abierta; cabecera de estado | Ninguno |
