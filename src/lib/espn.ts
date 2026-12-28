import { LIGA_ID_A_SLUG, competicionDeSlug } from "./catalogo";
import { clasificarEstado } from "./estados";
import { ErrorProveedor, type Equipo, type Partido, type Proveedor } from "./tipos";

const BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard";
/**
 * Sin `limit`, ESPN corta en silencio a 100 eventos (verificado: 100 vs 193 el 2026-02-14).
 * Si llegamos al tope el día falla: nunca una lista incompleta (criterio 9).
 */
const LIMITE = 1000;
const ESPERA_REINTENTO = 400;

type Obj = Record<string, unknown>;

function obj(v: unknown, donde: string): Obj {
  if (typeof v !== "object" || v === null || Array.isArray(v)) {
    throw new ErrorProveedor(`Formato inesperado de ESPN: ${donde}`);
  }
  return v as Obj;
}
function texto(v: unknown, donde: string): string {
  if (typeof v !== "string" || v === "") throw new ErrorProveedor(`Formato inesperado de ESPN: ${donde}`);
  return v;
}
function textoOpc(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

function equipo(c: Obj, donde: string): Equipo {
  const t = obj(c.team, `${donde}.team`);
  const score = typeof c.score === "string" || typeof c.score === "number" ? Number(c.score) : NaN;
  return {
    id: texto(t.id, `${donde}.team.id`),
    nombre: texto(t.shortDisplayName ?? t.displayName, `${donde}.team.nombre`),
    abreviatura: texto(t.abbreviation ?? t.shortDisplayName, `${donde}.team.abreviatura`),
    color: textoOpc(t.color),
    colorAlterno: textoOpc(t.alternateColor),
    logo: textoOpc(t.logo),
    goles: Number.isFinite(score) ? score : null,
  };
}

function normalizar(ev: unknown, i: number): Partido {
  const donde = `events[${i}]`;
  const e = obj(ev, donde);
  const id = texto(e.id, `${donde}.id`);
  const uid = texto(e.uid, `${donde}.uid`);
  const ligaId = /~l:(\d+)/.exec(uid)?.[1];
  if (!ligaId) throw new ErrorProveedor(`Formato inesperado de ESPN: ${donde}.uid`);
  const comps = e.competitions;
  if (!Array.isArray(comps) || comps.length === 0) throw new ErrorProveedor(`Formato inesperado de ESPN: ${donde}.competitions`);
  const c = obj(comps[0], `${donde}.competitions[0]`);
  const inicioMs = Date.parse(texto(c.date ?? e.date, `${donde}.date`));
  if (Number.isNaN(inicioMs)) throw new ErrorProveedor(`Formato inesperado de ESPN: ${donde}.date`);
  const status = obj(c.status, `${donde}.status`);
  const tipo = obj(status.type, `${donde}.status.type`);
  const estado = clasificarEstado(texto(tipo.name, `${donde}.status.type.name`), textoOpc(tipo.description) ?? "");
  const rivales = c.competitors;
  if (!Array.isArray(rivales) || rivales.length !== 2) throw new ErrorProveedor(`Formato inesperado de ESPN: ${donde}.competitors`);
  const porLado = new Map<string, Obj>();
  for (const r of rivales) {
    const o = obj(r, `${donde}.competitors`);
    porLado.set(texto(o.homeAway, `${donde}.homeAway`), o);
  }
  const local = porLado.get("home");
  const visitante = porLado.get("away");
  if (!local || !visitante) throw new ErrorProveedor(`Formato inesperado de ESPN: ${donde}.homeAway`);

  const ligaSlug = LIGA_ID_A_SLUG[ligaId] ?? `espn.${ligaId}`;
  // Nombre: el del catálogo si el slug es conocido; si no, `altGameNote` sin la ronda ("Liga, Round of 64").
  const ligaNombre =
    competicionDeSlug(ligaSlug)?.nombre ??
    textoOpc(c.altGameNote)?.split(",")[0]?.trim() ??
    textoOpc(obj(e.season ?? {}, `${donde}.season`).slug) ??
    ligaSlug;

  return {
    id,
    ligaSlug,
    ligaNombre,
    inicio: new Date(inicioMs).toISOString(),
    estado,
    minuto: estado.apartado === "vivo" ? textoOpc(status.displayClock) : null,
    detalle: textoOpc(tipo.detail) ?? "",
    local: equipo(local, `${donde}.local`),
    visitante: equipo(visitante, `${donde}.visitante`),
  };
}

export function normalizarRespuesta(json: unknown): Partido[] {
  const raiz = obj(json, "raíz");
  if (!Array.isArray(raiz.events)) throw new ErrorProveedor("Formato inesperado de ESPN: events");
  if (raiz.events.length >= LIMITE) throw new ErrorProveedor("ESPN devolvió el máximo de eventos: respuesta posiblemente incompleta");
  return raiz.events.map(normalizar);
}

/** Pide JSON a ESPN; cualquier fallo es un ErrorProveedor. */
export async function pedirEspn(url: string, fetchFn: typeof fetch): Promise<unknown> {
  let res: Response;
  try {
    const pedir = () => fetchFn(url, { signal: AbortSignal.timeout(6000) });
    res = await pedir();
    // ESPN responde 403 de forma intermitente a los servidores de Cloudflare: un solo reintento.
    if (res.status === 403 || res.status >= 500) {
      await res.body?.cancel();
      await new Promise((r) => setTimeout(r, ESPERA_REINTENTO));
      res = await pedir();
    }
  } catch (e) {
    throw new ErrorProveedor(`No se pudo contactar con ESPN: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!res.ok) throw new ErrorProveedor(`ESPN respondió ${res.status}`);
  try {
    return await res.json();
  } catch {
    throw new ErrorProveedor("ESPN no devolvió JSON válido");
  }
}

export function crearProveedorEspn(fetchFn: typeof fetch = fetch): Proveedor {
  return {
    async partidosDelDia(diaEspn) {
      if (!/^\d{8}$/.test(diaEspn)) throw new ErrorProveedor(`Día inválido: ${diaEspn}`);
      return normalizarRespuesta(await pedirEspn(`${BASE}?dates=${diaEspn}&limit=${LIMITE}`, fetchFn));
    },
  };
}
