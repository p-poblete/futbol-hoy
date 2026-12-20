import { CATALOGO, competicionDeSlug } from "./catalogo";
import type { CacheTexto } from "./cache";
import { fechaLocal, horaLocal, sumarDias } from "./dia";
import { buscarEquipos, normalizarBusqueda, obtenerEquipos } from "./equipos";
import { obtenerDia } from "./servicio";
import { ErrorProveedor, type Partido, type Proveedor } from "./tipos";

export const MODELO = "@cf/zai-org/glm-4.7-flash";
export const MAX_VUELTAS = 5;
/** Llamadas a herramientas que se ejecutan por vuelta; el resto se ignora. */
export const MAX_LLAMADAS_VUELTA = 3;
export const MAX_TARJETAS = 10;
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
    "Eres el asistente de Futbol-hoy, una web de partidos de fútbol. Responde en español, en pocas líneas.",
    "Responde SOLO con datos devueltos por las herramientas. Nunca inventes partidos, horas, marcadores ni equipos.",
    "Si la pregunta no se puede responder con las herramientas (pronósticos, quién ganará, noticias, fichajes, estadísticas, otros deportes), dilo claramente y no des datos.",
    "No predigas resultados ni opines sobre quién es favorito.",
    "Las tarjetas de partidos las muestra la aplicación a partir de las herramientas: no repitas la lista completa en el texto; resume y da las horas clave. Las horas ya vienen en la zona del usuario.",
    "Si el resultado indica que hay más partidos de los mostrados, di cuántos son en total y que el resto está en la portada.",
    "Menciona la hora de actualización (campo `actualizado`) al final de tu respuesta cuando uses datos.",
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
        description: "Indica si un equipo juega hoy y cuáles son sus próximos partidos (hasta 7 días adelante).",
        parameters: {
          type: "object",
          properties: { equipo: { type: "string", description: "Nombre del equipo, p. ej. «Real Madrid»" } },
          required: ["equipo"],
          additionalProperties: false,
        },
      },
    },
  ];
}

const marcador = (p: Partido) =>
  p.local.goles !== null || p.visitante.goles !== null ? `${p.local.goles ?? 0}-${p.visitante.goles ?? 0}` : null;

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

const error = (texto: string): Resultado => ({ texto, partidos: [], total: 0, actualizado: null, esError: true });

async function partidosPorFecha(input: Record<string, unknown>, ctx: Contexto): Promise<Resultado> {
  const fecha = typeof input.fecha === "string" ? input.fecha : "";
  if (!fechasDisponibles(ctx.ahora, ctx.zona).some((f) => f.fecha === fecha)) return error("Fecha fuera de las fechas válidas.");
  const liga = typeof input.liga === "string" ? input.liga : undefined;
  if (liga !== undefined && liga !== "todas" && !CATALOGO.some((c) => c.id === liga)) return error("Liga desconocida.");
  const dia = await obtenerDia(fecha, ctx.zona, ctx.proveedor, ctx.cache, ctx.ahora);
  const permitidas = liga === "todas" ? null : liga ? [liga] : ctx.misLigas.length ? ctx.misLigas : null;
  const todos = permitidas ? dia.partidos.filter((p) => permitidas.includes(competicionDeSlug(p.ligaSlug)?.id ?? "")) : dia.partidos;
  const mostrados = todos.slice(0, MAX_TARJETAS);
  const alcance = !permitidas ? "todas las ligas" : liga ? `liga ${liga}` : "ligas de «Mis ligas» del usuario";
  const actualizado = Date.parse(dia.actualizado);
  const cuerpo = {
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
  const nombre = typeof input.equipo === "string" ? input.equipo : "";
  const { equipos } = await obtenerEquipos(ctx.fetchFn, ctx.cache);
  const candidatos = buscarEquipos(equipos, nombre);
  const exactos = candidatos.filter((e) => normalizarBusqueda(e.nombre) === normalizarBusqueda(nombre));
  const elegidos = exactos.length === 1 ? exactos : candidatos;
  if (elegidos.length === 0) return error(`No encuentro ningún equipo llamado «${nombre}» en las competiciones del catálogo.`);
  if (elegidos.length > 1)
    return { texto: JSON.stringify({ ambiguo: true, candidatos: elegidos.slice(0, 8).map((e) => e.nombre), indicacion: "Pide al usuario que concrete el equipo." }), partidos: [], total: 0, actualizado: null };
  const equipo = elegidos[0]!;
  const hoy = fechaLocal(ctx.ahora, ctx.zona);
  const dias = await Promise.all(
    Array.from({ length: DIAS_PROXIMOS }, (_, i) => obtenerDia(sumarDias(hoy, i), ctx.zona, ctx.proveedor, ctx.cache, ctx.ahora)),
  );
  const suyos = dias
    .flatMap((d) => d.partidos)
    .filter((p) => p.local.id === equipo.id || p.visitante.id === equipo.id)
    .sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio));
  const juegaHoy = suyos.some((p) => fechaLocal(Date.parse(p.inicio), ctx.zona) === hoy);
  const proximos = suyos.filter((p) => p.estado.apartado !== "finalizado").slice(0, 3);
  const actualizado = Math.min(...dias.map((d) => Date.parse(d.actualizado)));
  const cuerpo = {
    equipo: equipo.nombre,
    hoy,
    juegaHoy,
    actualizado: horaLocal(actualizado, ctx.zona),
    ventana: `${DIAS_PROXIMOS} días desde hoy`,
    proximos: proximos.map((p) => resumir(p, ctx.zona)),
  };
  return { texto: JSON.stringify(cuerpo), partidos: proximos, total: proximos.length, actualizado };
}

/** Ejecuta una herramienta. Un fallo de ESPN o una entrada inválida vuelve al modelo como `is_error`. */
export async function ejecutarHerramienta(nombre: string, input: unknown, ctx: Contexto): Promise<Resultado> {
  const datos = typeof input === "object" && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  try {
    if (nombre === "partidos_por_fecha") return await partidosPorFecha(datos, ctx);
    if (nombre === "proximos_de_equipo") return await proximosDeEquipo(datos, ctx);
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
    const texto = typeof m?.texto === "string" ? m.texto.trim().slice(0, 1000) : "";
    if (m?.rol === "user" && texto) salida.push({ rol: "user", texto });
  }
  return salida;
}

export async function responder(
  pregunta: string,
  historial: MensajeHistorial[],
  ctx: Contexto,
  cliente: ClienteIA,
): Promise<RespuestaChat> {
  const tools = definirHerramientas(ctx.ahora, ctx.zona);
  const mensajes: MensajeIA[] = [
    { role: "system", content: construirSystem(ctx.ahora, ctx.zona) },
    ...historial.map((m): MensajeIA => ({ role: "user", content: m.texto })),
    { role: "user", content: pregunta },
  ];
  const tarjetas = new Map<string, Partido>();
  let total = 0;
  let actualizado: number | null = null;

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
        for (const p of h.partidos) tarjetas.set(p.id, p);
        total = Math.max(total, h.total);
        if (h.actualizado !== null) actualizado = Math.min(actualizado ?? Infinity, h.actualizado);
        mensajes.push({ role: "tool", tool_call_id: l.id, content: h.esError ? `Error: ${h.texto}` : h.texto });
      }
      continue;
    }

    const texto = (eleccion?.message?.content ?? "").trim();
    if (!texto) throw new ErrorAgente("El asistente no devolvió ninguna respuesta.");
    const partidos = [...tarjetas.values()].sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio)).slice(0, MAX_TARJETAS);
    return { texto, partidos, total: Math.max(total, partidos.length), actualizado };
  }
  throw new ErrorAgente("El asistente necesitó demasiados pasos. Prueba con una pregunta más concreta.");
}
