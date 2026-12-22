import { CATALOGO, competicionDeSlug } from "./catalogo";
import type { CacheTexto } from "./cache";
import { fechaLocal, horaLocal, sumarDias } from "./dia";
import { buscarEquipos, normalizarBusqueda, obtenerEquipos, type RespuestaEquipos } from "./equipos";
import { obtenerDia } from "./servicio";
import { ErrorProveedor, type Partido, type Proveedor } from "./tipos";

export const MODELO = "@cf/zai-org/glm-4.7-flash";
export const MAX_VUELTAS = 5;
/** Llamadas a herramientas que se ejecutan por vuelta; el resto se ignora. */
export const MAX_LLAMADAS_VUELTA = 3;
export const MAX_TARJETAS = 10;
/** Caracteres de la pregunta y de cada turno del historial. */
export const MAX_PREGUNTA = 300;
/** Días futuros que recorre `proximos_de_equipo` (obtenerDia admite ±7 días). */
const DIAS_PROXIMOS = 7;

interface LlamadaIA {
  id?: string;
  function: { name: string; arguments: string | Record<string, unknown> };
}

type MensajeIA =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: (LlamadaIA & { type: "function" })[] }
  | { role: "tool"; tool_call_id: string; content: string };

interface HerramientaIA {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface EntradaIA {
  messages: MensajeIA[];
  tools: HerramientaIA[];
  max_tokens: number;
}

export interface SalidaIA {
  choices?: { message?: { content?: string | null; tool_calls?: LlamadaIA[] }; finish_reason?: string }[];
}

/** Lo único que el agente necesita de `env.AI`: así se inyecta un cliente falso en los tests. */
export interface ClienteIA {
  run(modelo: string, entrada: EntradaIA): Promise<SalidaIA>;
}

export interface Contexto {
  proveedor: Proveedor;
  cache: CacheTexto;
  fetchFn: typeof fetch;
  zona: string;
  /** ms UTC. */
  ahora: number;
  /** Ids del catálogo enviados por el cliente. */
  misLigas: string[];
  /** false si la pregunta no pide todas las ligas: «todas» se trata como «Mis ligas». */
  permitirTodas?: boolean;
  /** Lista de equipos ya memorizada (ver `memorizar`). */
  equipos?: () => Promise<RespuestaEquipos>;
}

/** El historial solo lleva turnos del usuario: lo que dijo el asistente no se acepta del cliente. */
export interface MensajeHistorial {
  rol: "user";
  texto: string;
}

export interface RespuestaChat {
  texto: string;
  /** Tarjetas a mostrar: las decide el código con lo que devolvieron las herramientas. */
  partidos: Partido[];
  /** Partidos encontrados (puede superar los mostrados). */
  total: number;
  /** ms UTC del dato más antiguo usado; null si no se consultó ESPN. */
  actualizado: number | null;
}

/** Fallo del agente con mensaje apto para el usuario (negativa, tope de tokens o de vueltas). */
export class ErrorAgente extends Error {
  override name = "ErrorAgente";
}

/** Cuota diaria de Workers AI agotada (código 3036 de Workers AI). */
export class ErrorCuota extends Error {
  override name = "ErrorCuota";
}

/** `env.AI.run` agotado el día: error 3036 «You have used up your daily free allocation…». */
export function esErrorCuota(e: unknown): boolean {
  return e instanceof Error && /\b3036\b|daily free allocation/i.test(e.message);
}

interface Resultado {
  texto: string;
  partidos: Partido[];
  total: number;
  actualizado: number | null;
  esError?: boolean;
}

// ---------- Fechas (se resuelven en código, nunca en el modelo) ----------

/** Ayer, hoy y los 6 días siguientes en la zona del usuario. */
export function fechasDisponibles(ahora: number, zona: string): { fecha: string; etiqueta: string }[] {
  const hoy = fechaLocal(ahora, zona);
  const nombres: Record<number, string> = { [-1]: "ayer", 0: "hoy", 1: "mañana" };
  return Array.from({ length: DIAS_PROXIMOS + 1 }, (_, i) => {
    const fecha = sumarDias(hoy, i - 1);
    const dia = new Intl.DateTimeFormat("es", { weekday: "long", timeZone: "UTC" }).format(Date.parse(`${fecha}T12:00:00Z`));
    return { fecha, etiqueta: `${fecha} (${nombres[i - 1] ?? "pasado mañana o después"}, ${dia})` };
  });
}

export function construirSystem(ahora: number, zona: string): string {
  return [
    "Eres el asistente de Futbol-hoy, una web de partidos de fútbol. Responde en español, en 1 o 2 frases, en texto plano: sin markdown, sin negritas y sin listas.",
    "Responde SOLO con datos devueltos por las herramientas. Nunca inventes partidos, horas, marcadores ni equipos.",
    "Si la pregunta no se puede responder con las herramientas (pronósticos, quién ganará, noticias, fichajes, estadísticas, otros deportes), dilo claramente y no des datos.",
    "No predigas resultados ni opines sobre quién es favorito.",
    "Las tarjetas de partidos las muestra la aplicación a partir de las herramientas: no enumeres los partidos en el texto; resume y da solo las horas clave. Las horas ya vienen en la zona del usuario y en formato de 24 h (HH:MM): úsalas tal cual, sin AM/PM.",
    "Al hablar de hoy, empieza por lo que está en vivo o por jugar; un partido con estado finalizado ya se jugó y nunca es «próximo».",
    "Si el resultado de una herramienta trae `resumen`, cuéntalo con tus palabras, como lo diría un amigo aficionado, sin quitar ni añadir datos. No copies etiquetas como «Último resultado:».",
    "Para el próximo partido de una liga o competición usa `proximos_de_liga`; para el de un equipo, `proximos_de_equipo`.",
    "Si el resultado indica que hay más partidos de los mostrados, di cuántos son en total y que el resto está en la portada.",
    "Termina con la hora de actualización (campo `actualizado`) así: «(datos de las HH:MM)». No empieces la respuesta con la zona horaria ni con la hora de actualización.",
    `Zona horaria del usuario: ${zona}. Ahora son las ${horaLocal(ahora, zona)} del ${fechaLocal(ahora, zona)}.`,
    `Fechas válidas para consultar:\n${fechasDisponibles(ahora, zona).map((f) => `- ${f.etiqueta}`).join("\n")}`,
    "Usa siempre la fecha exacta de esa lista; si piden una fecha fuera de ella, di que solo puedes consultar de ayer a 6 días adelante.",
  ].join("\n");
}

// ---------- Herramientas ----------

export function definirHerramientas(ahora: number, zona: string): HerramientaIA[] {
  const ligas = CATALOGO.map((c) => `${c.id} = ${c.nombre}`).join("; ");
  return [
    {
      type: "function",
      function: {
        name: "partidos_por_fecha",
        description:
          "Partidos de fútbol de un día (en la zona del usuario), ordenados por hora, con estado y marcador. Si no indicas `liga`, usa las ligas de «Mis ligas» del usuario. " +
          `Ligas: ${ligas}; «todas» = sin filtrar.`,
        parameters: {
          type: "object",
          properties: {
            fecha: { type: "string", enum: fechasDisponibles(ahora, zona).map((f) => f.fecha), description: "Día local AAAA-MM-DD" },
            liga: { type: "string", enum: [...CATALOGO.map((c) => c.id), "todas"], description: "Solo si la pregunta nombra una liga o pide todas" },
          },
          required: ["fecha"],
          additionalProperties: false,
        },
      },
    },
    {
      type: "function",
      function: {
        name: "proximos_de_equipo",
        description: "Último resultado de un equipo (ayer u hoy), si juega hoy y sus próximos partidos (hasta 7 días adelante).",
        parameters: {
          type: "object",
          properties: { equipo: { type: "string", description: "Nombre completo del equipo, sin siglas: «Real Madrid», «Paris Saint-Germain» (no «PSG»)" } },
          required: ["equipo"],
          additionalProperties: false,
        },
      },
    },
    {
      type: "function",
      function: {
        name: "proximos_de_liga",
        description: `Próximos partidos (en vivo o por jugar) de una liga o competición, hasta 7 días adelante. Ligas: ${ligas}.`,
        parameters: {
          type: "object",
          properties: { liga: { type: "string", enum: CATALOGO.map((c) => c.id) } },
          required: ["liga"],
          additionalProperties: false,
        },
      },
    },
  ];
}

const marcador = (p: Partido) =>
  p.estado.apartado === "porJugar" ? null : p.local.goles !== null || p.visitante.goles !== null ? `${p.local.goles ?? 0}-${p.visitante.goles ?? 0}` : null;

/** Resumen del partido para el modelo, en la zona del usuario. */
function resumir(p: Partido, zona: string) {
  const { apartado, etiqueta } = p.estado;
  const estado =
    apartado === "vivo" ? `en vivo${p.minuto ? ` ${p.minuto}` : ""}`
    : apartado === "finalizado" ? (etiqueta ?? "finalizado")
    : apartado === "porJugar" ? (etiqueta ?? "por jugar")
    : (etiqueta ?? "estado sin confirmar");
  const ms = Date.parse(p.inicio);
  return { liga: p.ligaNombre, local: p.local.nombre, visitante: p.visitante.nombre, fecha: fechaLocal(ms, zona), hora: horaLocal(ms, zona), estado, marcador: marcador(p) };
}

/** «hoy», «mañana», «ayer» o «el lunes 21». */
export function diaHumano(fecha: string, hoy: string): string {
  if (fecha === hoy) return "hoy";
  if (fecha === sumarDias(hoy, 1)) return "mañana";
  if (fecha === sumarDias(hoy, -1)) return "ayer";
  const dia = new Intl.DateTimeFormat("es", { weekday: "long", timeZone: "UTC" }).format(Date.parse(`${fecha}T12:00:00Z`));
  return `el ${dia} ${Number(fecha.slice(8))}`;
}

/** «Arsenal vs Man Utd mañana a las 14:00 (Premier League)», con marcador o minuto si ya empezó. */
function frasePartido(p: Partido, ctx: Contexto, conLiga = true): string {
  const r = resumir(p, ctx.zona);
  const liga = conLiga ? ` (${r.liga})` : "";
  if (p.estado.apartado === "vivo") return `${r.local} ${r.marcador ?? "0-0"} ${r.visitante}, en vivo${p.minuto ? ` (${p.minuto})` : ""}${liga}`;
  if (p.estado.etiqueta && p.estado.apartado === "finalizado")
    return `${r.local} vs ${r.visitante}, ${diaHumano(r.fecha, fechaLocal(ctx.ahora, ctx.zona))}: ${p.estado.etiqueta.toLowerCase()}${liga}`;
  if (p.estado.apartado === "finalizado")
    return `${r.local} ${r.marcador ?? ""} ${r.visitante}, ${diaHumano(r.fecha, fechaLocal(ctx.ahora, ctx.zona))}, finalizado${liga}`;
  return `${r.local} vs ${r.visitante} ${diaHumano(r.fecha, fechaLocal(ctx.ahora, ctx.zona))} a las ${r.hora}${liga}`;
}

const error = (texto: string): Resultado => ({ texto, partidos: [], total: 0, actualizado: null, esError: true });

async function partidosPorFecha(input: Record<string, unknown>, ctx: Contexto): Promise<Resultado> {
  const fecha = typeof input.fecha === "string" ? input.fecha : "";
  if (!fechasDisponibles(ctx.ahora, ctx.zona).some((f) => f.fecha === fecha)) return error("Fecha fuera de las fechas válidas.");
  const pedida = typeof input.liga === "string" ? input.liga : undefined;
  const liga = pedida === "todas" && ctx.permitirTodas === false ? undefined : pedida;
  if (liga !== undefined && liga !== "todas" && !CATALOGO.some((c) => c.id === liga)) return error("Liga desconocida.");
  const dia = await obtenerDia(fecha, ctx.zona, ctx.proveedor, ctx.cache, ctx.ahora);
  const permitidas = liga === "todas" ? null : liga ? [liga] : ctx.misLigas.length ? ctx.misLigas : null;
  const todos = permitidas ? dia.partidos.filter((p) => permitidas.includes(competicionDeSlug(p.ligaSlug)?.id ?? "")) : dia.partidos;
  const mostrados = todos.slice(0, MAX_TARJETAS);
  const alcance = !permitidas ? "todas las ligas" : liga ? `liga ${liga}` : "ligas de «Mis ligas» del usuario";
  const actualizado = Date.parse(dia.actualizado);
  const hoy = fechaLocal(ctx.ahora, ctx.zona);
  const vivos = todos.filter((p) => p.estado.apartado === "vivo");
  const porJugar = todos.filter((p) => p.estado.apartado === "porJugar");
  const fin = todos.filter((p) => p.estado.apartado === "finalizado").length;
  const partes = [`${diaHumano(fecha, hoy)} hay ${todos.length} partidos (${alcance})`];
  if (vivos.length) partes.push(`en vivo: ${vivos.slice(0, 3).map((p) => frasePartido(p, ctx)).join("; ")}`);
  if (porJugar.length) partes.push(`el siguiente en empezar: ${frasePartido(porJugar[0]!, ctx)}`);
  if (fin) partes.push(`${fin} ya terminaron`);
  const cuerpo = {
    resumen: todos.length ? `${partes.join("; ")}.` : `${diaHumano(fecha, hoy)} no hay partidos (${alcance}).`,
    fecha,
    alcance,
    total: todos.length,
    mostrados: mostrados.length,
    actualizado: horaLocal(actualizado, ctx.zona),
    partidos: mostrados.map((p) => resumir(p, ctx.zona)),
  };
  return { texto: JSON.stringify(cuerpo), partidos: mostrados, total: todos.length, actualizado };
}

async function proximosDeEquipo(input: Record<string, unknown>, ctx: Contexto): Promise<Resultado> {
  const nombre = resolverApodo(typeof input.equipo === "string" ? input.equipo : "");
  const { equipos } = await (ctx.equipos?.() ?? obtenerEquipos(ctx.fetchFn, ctx.cache));
  // Un equipo aparece una vez por competición (Premier y Champions): se deduplica por id.
  const ligasDe = new Map<string, Set<string>>();
  const porId = new Map<string, (typeof equipos)[number]>();
  for (const e of buscarEquipos(equipos, nombre)) {
    porId.set(e.id, porId.get(e.id) ?? e);
    ligasDe.set(e.id, (ligasDe.get(e.id) ?? new Set()).add(e.liga));
  }
  const candidatos = [...porId.values()];
  const exactos = candidatos.filter((e) => normalizarBusqueda(e.nombre) === normalizarBusqueda(nombre));
  const mias = new Set(CATALOGO.filter((c) => ctx.misLigas.includes(c.id)).map((c) => c.nombre));
  const exactosMios = exactos.filter((e) => [...ligasDe.get(e.id)!].some((l) => mias.has(l)));
  const elegidos = exactos.length === 1 ? exactos : exactosMios.length === 1 ? exactosMios : candidatos;
  if (elegidos.length === 0) return error(`No encuentro ningún equipo llamado «${nombre}» en las competiciones del catálogo.`);
  if (elegidos.length > 1)
  {
    const opciones = elegidos.slice(0, 8).map((e) => `${e.nombre} (${e.liga})`);
    const resumen = `Hay varios equipos que encajan con «${nombre}»: ${opciones.join(", ")}. ¿Cuál de ellos?`;
    return { texto: JSON.stringify({ ambiguo: true, resumen, candidatos: elegidos.slice(0, 8).map((e) => e.nombre) }), partidos: [], total: 0, actualizado: null };
  }
  const equipo = elegidos[0]!;
  const hoy = fechaLocal(ctx.ahora, ctx.zona);
  const dias = await proximosDias(ctx, -1);
  const suyos = dias
    .flatMap((d) => d.partidos)
    .filter((p) => p.local.id === equipo.id || p.visitante.id === equipo.id)
    .sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio));
  const juegaHoy = suyos.some((p) => fechaLocal(Date.parse(p.inicio), ctx.zona) === hoy);
  // Aplazados, suspendidos y cancelados no son un resultado.
  const ultimo = suyos.filter((p) => p.estado.apartado === "finalizado" && !p.estado.etiqueta).at(-1);
  const proximos = suyos.filter((p) => p.estado.apartado !== "finalizado").slice(0, 3);
  const actualizado = Math.min(...dias.map((d) => Date.parse(d.actualizado)));
  const siguiente = proximos[0];
  const frases = [
    ultimo ? `Último resultado: ${frasePartido(ultimo, ctx)}.` : "",
    !juegaHoy ? `${equipo.nombre} no juega hoy.` : "",
    siguiente?.estado.apartado === "vivo" ? `Ahora mismo: ${frasePartido(siguiente, ctx)}.`
    : siguiente ? `Su próximo partido: ${frasePartido(siguiente, ctx)}.`
    : `No tiene más partidos en los próximos ${DIAS_PROXIMOS} días.`,
  ];
  const resumen = frases.filter(Boolean).join(" ");
  const cuerpo = {
    resumen,
    equipo: equipo.nombre,
    hoy,
    juegaHoy,
    actualizado: horaLocal(actualizado, ctx.zona),
    ventana: `${DIAS_PROXIMOS} días desde hoy`,
    ultimo: ultimo ? resumir(ultimo, ctx.zona) : null,
    proximos: proximos.map((p) => resumir(p, ctx.zona)),
  };
  const tarjetas = ultimo ? [ultimo, ...proximos] : proximos;
  return { texto: JSON.stringify(cuerpo), partidos: tarjetas, total: tarjetas.length, actualizado };
}

/** Los días de hoy+desde a hoy+6 en la zona del usuario. */
function proximosDias(ctx: Contexto, desde = 0) {
  const hoy = fechaLocal(ctx.ahora, ctx.zona);
  return Promise.all(
    Array.from({ length: DIAS_PROXIMOS - desde }, (_, i) => obtenerDia(sumarDias(hoy, i + desde), ctx.zona, ctx.proveedor, ctx.cache, ctx.ahora)),
  );
}

async function proximosDeLiga(input: Record<string, unknown>, ctx: Contexto): Promise<Resultado> {
  const comp = CATALOGO.find((c) => c.id === input.liga);
  if (!comp) return error("Liga desconocida.");
  // Desde ayer: un partido que empezó anoche puede seguir en vivo.
  const hoy = fechaLocal(ctx.ahora, ctx.zona);
  const dias = await proximosDias(ctx, -1);
  const proximos = dias
    .flatMap((d) => d.partidos)
    .filter((p) => competicionDeSlug(p.ligaSlug)?.id === comp.id && p.estado.apartado !== "finalizado")
    .filter((p) => p.estado.apartado === "vivo" || fechaLocal(Date.parse(p.inicio), ctx.zona) >= hoy)
    .sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio));
  const mostrados = proximos.slice(0, MAX_TARJETAS);
  const actualizado = Math.min(...dias.map((d) => Date.parse(d.actualizado)));
  const hasta = diaHumano(sumarDias(fechaLocal(ctx.ahora, ctx.zona), DIAS_PROXIMOS - 1), fechaLocal(ctx.ahora, ctx.zona));
  const cuerpo = {
    resumen: mostrados.length
      ? `${mostrados[0]!.estado.apartado === "vivo" ? "Ahora mismo en" : "Próximo partido de"} ${comp.nombre}: ${frasePartido(mostrados[0]!, ctx, false)}.${proximos.length > 1 ? ` Hay ${proximos.length} en los próximos ${DIAS_PROXIMOS} días.` : ""}`
      : `No hay partidos de ${comp.nombre} en los próximos ${DIAS_PROXIMOS} días (hasta ${hasta}).`,
    liga: comp.nombre,
    ventana: `${DIAS_PROXIMOS} días desde hoy`,
    total: proximos.length,
    actualizado: horaLocal(actualizado, ctx.zona),
    proximos: mostrados.map((p) => resumir(p, ctx.zona)),
  };
  return { texto: JSON.stringify(cuerpo), partidos: mostrados, total: proximos.length, actualizado };
}

/** Ejecuta una herramienta. Un fallo de ESPN o una entrada inválida vuelve al modelo como `is_error`. */
export async function ejecutarHerramienta(nombre: string, input: unknown, ctx: Contexto): Promise<Resultado> {
  const datos = typeof input === "object" && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  try {
    if (nombre === "partidos_por_fecha") return await partidosPorFecha(datos, ctx);
    if (nombre === "proximos_de_equipo") return await proximosDeEquipo(datos, ctx);
    if (nombre === "proximos_de_liga") return await proximosDeLiga(datos, ctx);
    return error(`Herramienta desconocida: ${nombre}`);
  } catch (e) {
    if (e instanceof ErrorProveedor || e instanceof RangeError) return error("No se pudo consultar ESPN ahora mismo.");
    throw e;
  }
}

// ---------- Bucle del agente ----------

/** Historial breve: solo turnos del usuario (los del asistente no se aceptan del cliente). */
export function limpiarHistorial(v: unknown): MensajeHistorial[] {
  if (!Array.isArray(v)) return [];
  const salida: MensajeHistorial[] = [];
  for (const m of v.slice(-6)) {
    const texto = typeof m?.texto === "string" ? m.texto.trim().slice(0, MAX_PREGUNTA) : "";
    if (m?.rol === "user" && texto) salida.push({ rol: "user", texto });
  }
  return salida;
}

/** Nombre comparable: sin tildes, mayúsculas, signos ni «de», «del», «FC», «CF» o «club». */
const limpiaNombre = (t: string) =>
  ` ${normalizarBusqueda(t).replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\b(de|del|fc|cf|club)\b/g, " ").replace(/\s+/g, " ").trim()} `;

/** Apodos frecuentes → nombre en ESPN (verificados en /api/equipos el 2026-12-20). */
const APODOS: Record<string, string> = Object.fromEntries(
  Object.entries({
    "Milan": "AC Milan", "AC Milan": "AC Milan",
    "Inter": "Internazionale", "Inter de Milán": "Internazionale", "Inter Milan": "Internazionale",
    "PSG": "Paris Saint-Germain", "París Saint-Germain": "Paris Saint-Germain",
    "Barça": "Barcelona", "Barca": "Barcelona", "Atleti": "Atlético Madrid",
    "Man United": "Manchester United", "Man Utd": "Manchester United", "Man City": "Manchester City",
    "Bayern": "Bayern Munich", "Bayern Múnich": "Bayern Munich", "Dortmund": "Borussia Dortmund",
    "Leverkusen": "Bayer Leverkusen", "Juve": "Juventus", "Roma": "AS Roma", "Betis": "Real Betis",
    "Boca": "Boca Juniors", "River": "River Plate", "Porto": "FC Porto", "Ajax": "Ajax Amsterdam", "PSV": "PSV Eindhoven",
  }).map(([apodo, nombre]) => [limpiaNombre(apodo), nombre]),
);

const SOLO_HERRAMIENTA = new Set(["Boca", "River"].map(limpiaNombre));

/** El nombre de ESPN si `nombre` es un apodo conocido; si no, el mismo nombre. */
export const resolverApodo = (nombre: string): string => APODOS[limpiaNombre(nombre)] ?? nombre;

/** Equipo del catálogo nombrado en la pregunta (nombre completo o apodo; gana el más largo), o null. */
export async function equipoEnPregunta(pregunta: string, ctx: Contexto): Promise<string | null> {
  const q = limpiaNombre(pregunta);
  const { equipos } = await (ctx.equipos?.() ?? obtenerEquipos(ctx.fetchFn, ctx.cache));
  const existentes = new Set(equipos.map((e) => e.nombre));
  const opciones: [string, string][] = [
    ...equipos.map((e): [string, string] => [limpiaNombre(e.nombre), e.nombre]),
    // «boca» y «river» son palabras corrientes: en la pregunta solo cuentan con el nombre completo.
    ...Object.entries(APODOS).filter(([apodo, nombre]) => existentes.has(nombre) && !SOLO_HERRAMIENTA.has(apodo)),
  ];
  let mejor: [string, string] | null = null;
  for (const [n, nombre] of opciones) {
    if (n.trim().length >= 3 && q.includes(n) && (!mejor || n.length > mejor[0].length)) mejor = [n, nombre];
  }
  return mejor?.[1] ?? null;
}

/**
 * Una sola consulta por día de ESPN y por clave de caché en cada pregunta, aunque el modelo repita
 * herramientas: acota las subpeticiones (límite del plan Free: 50).
 */
export function memorizar(ctx: Contexto): Contexto {
  const dias = new Map<string, Promise<Partido[]>>();
  const claves = new Map<string, Promise<string | undefined>>();
  const una = <T>(mapa: Map<string, Promise<T>>, k: string, f: () => Promise<T>): Promise<T> => {
    const v = mapa.get(k) ?? f();
    mapa.set(k, v);
    return v;
  };
  let equipos: Promise<RespuestaEquipos> | undefined;
  return {
    ...ctx,
    equipos: () => (equipos ??= obtenerEquipos(ctx.fetchFn, ctx.cache)),
    proveedor: { partidosDelDia: (d) => una(dias, d, () => ctx.proveedor.partidosDelDia(d)) },
    cache: {
      get: (k) => una(claves, k, () => ctx.cache.get(k)),
      put: (k, valor, ttl) => {
        claves.set(k, Promise.resolve(valor));
        return ctx.cache.put(k, valor, ttl);
      },
    },
  };
}

export async function responder(
  pregunta: string,
  historial: MensajeHistorial[],
  ctx: Contexto,
  cliente: ClienteIA,
): Promise<RespuestaChat> {
  ctx = { ...memorizar(ctx), permitirTodas: /\btodas\b|todos los partidos|todo el mundo|cualquier liga/i.test(pregunta) };
  const tools = definirHerramientas(ctx.ahora, ctx.zona);
  const mensajes: MensajeIA[] = [
    { role: "system", content: construirSystem(ctx.ahora, ctx.zona) },
    ...historial.map((m): MensajeIA => ({ role: "user", content: m.texto })),
    { role: "user", content: pregunta },
  ];
  const tarjetas = new Map<string, Partido>();
  let total = 0;
  let actualizado: number | null = null;
  let idsFecha: string[] = [];
  /** Última frase redactada por el código: respaldo si el modelo responde vacío. */
  let ultimoResumen = "";
  const guardarResumen = (texto: string) => {
    try {
      const r = (JSON.parse(texto) as { resumen?: unknown }).resumen;
      if (typeof r === "string") ultimoResumen = r;
    } catch {
      /* resultado sin JSON (error) */
    }
  };

  // Un modelo pequeño no siempre elige la herramienta: si la pregunta nombra un equipo, se consulta ya.
  const equipo = await equipoEnPregunta(pregunta, ctx).catch(() => null);
  if (equipo) {
    const h = await ejecutarHerramienta("proximos_de_equipo", { equipo }, ctx);
    for (const p of h.partidos) tarjetas.set(p.id, p);
    total = h.total;
    actualizado = h.actualizado;
    mensajes.push(
      { role: "assistant", content: null, tool_calls: [{ id: "previa-0", type: "function", function: { name: "proximos_de_equipo", arguments: JSON.stringify({ equipo }) } }] },
      { role: "tool", tool_call_id: "previa-0", content: h.esError ? `Error: ${h.texto}` : h.texto },
    );
    if (!h.esError) guardarResumen(h.texto);
  }

  for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
    let r: SalidaIA;
    try {
      r = await cliente.run(MODELO, { messages: mensajes, tools, max_tokens: 2000 });
    } catch (e) {
      if (esErrorCuota(e)) throw new ErrorCuota("El chat ha llegado a su límite de hoy");
      throw e;
    }
    const eleccion = r.choices?.[0];
    if (eleccion?.finish_reason === "length") throw new ErrorAgente("La respuesta salió demasiado larga. Prueba con una pregunta más concreta.");

    const llamadas = (eleccion?.message?.tool_calls ?? []).slice(0, MAX_LLAMADAS_VUELTA);
    if (llamadas.length > 0) {
      const conId = llamadas.map((l, i) => ({ ...l, id: l.id ?? `llamada-${vuelta}-${i}`, type: "function" as const }));
      mensajes.push({ role: "assistant", content: eleccion?.message?.content ?? null, tool_calls: conId });
      for (const l of conId) {
        let entrada: unknown = l.function.arguments;
        if (typeof entrada === "string") {
          try {
            entrada = JSON.parse(entrada);
          } catch {
            entrada = null;
          }
        }
        const h = await ejecutarHerramienta(l.function.name, entrada, ctx);
        // Con «¿y mañana?» el modelo consulta varias fechas: solo cuentan las tarjetas de la última.
        if (l.function.name === "partidos_por_fecha" && !h.esError) {
          for (const id of idsFecha) tarjetas.delete(id);
          idsFecha = h.partidos.map((p) => p.id);
          total = h.total;
        } else total = Math.max(total, h.total);
        for (const p of h.partidos) tarjetas.set(p.id, p);
        if (h.actualizado !== null) actualizado = Math.min(actualizado ?? Infinity, h.actualizado);
        mensajes.push({ role: "tool", tool_call_id: l.id, content: h.esError ? `Error: ${h.texto}` : h.texto });
        if (!h.esError) guardarResumen(h.texto);
      }
      continue;
    }

    const texto = (eleccion?.message?.content ?? "").trim() || ultimoResumen;
    if (!texto) throw new ErrorAgente("El asistente no devolvió ninguna respuesta.");
    const partidos = [...tarjetas.values()].sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio)).slice(0, MAX_TARJETAS);
    return { texto, partidos, total: Math.max(total, partidos.length), actualizado };
  }
  throw new ErrorAgente("El asistente necesitó demasiados pasos. Prueba con una pregunta más concreta.");
}
