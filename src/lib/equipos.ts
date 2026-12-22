import { CATALOGO } from "./catalogo";
import type { CacheTexto } from "./cache";
import { ErrorProveedor } from "./tipos";

const BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
export const TTL_EQUIPOS = 86_400;

export interface EquipoLista {
  id: string;
  nombre: string;
  escudo?: string;
  liga: string;
}

export interface RespuestaEquipos {
  equipos: EquipoLista[];
  /** Nombres de las competiciones cuya carga falló (el resto sigue siendo válido). */
  ligasFallidas: string[];
}

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const cadena = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

/** Normaliza la respuesta `teams` de ESPN. Estructura inesperada → ErrorProveedor; entradas sueltas inválidas se omiten. */
export function parsearEquipos(json: unknown, liga: string): EquipoLista[] {
  const sports = esObj(json) ? json.sports : undefined;
  const ligas = Array.isArray(sports) && esObj(sports[0]) ? sports[0].leagues : undefined;
  const teams = Array.isArray(ligas) && esObj(ligas[0]) ? ligas[0].teams : undefined;
  if (!Array.isArray(teams)) throw new ErrorProveedor("Formato inesperado de ESPN: teams");
  const salida: EquipoLista[] = [];
  for (const t of teams) {
    const e = esObj(t) && esObj(t.team) ? t.team : null;
    const id = e && cadena(e.id);
    const nombre = e && cadena(e.displayName ?? e.shortDisplayName);
    if (!e || !id || !nombre) continue;
    const logos = Array.isArray(e.logos) ? e.logos : [];
    const l = logos.find((x) => esObj(x) && Array.isArray(x.rel) && x.rel.includes("default")) ?? logos[0];
    const href = esObj(l) ? cadena(l.href) : null;
    salida.push({ id, nombre, ...(href?.startsWith("https://") ? { escudo: href } : {}), liga });
  }
  return salida;
}

export async function obtenerEquipos(fetchFn: typeof fetch, cache: CacheTexto): Promise<RespuestaEquipos> {
  const clave = "equipos/v1";
  const guardado = await cache.get(clave);
  if (guardado) {
    try {
      const r = JSON.parse(guardado) as RespuestaEquipos;
      if (Array.isArray(r?.equipos) && Array.isArray(r?.ligasFallidas)) return r;
    } catch {
      /* entrada corrupta: se recarga */
    }
  }
  const pedir = async (slug: string) => {
    try {
      const res = await fetchFn(`${BASE}/${slug}/teams?limit=500`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new ErrorProveedor(`ESPN respondió ${res.status}`);
      return parsearEquipos(await res.json(), "");
    } catch {
      return null;
    }
  };
  // Las copas nacionales no se piden: sus equipos ya salen de las ligas y Workers limita las subpeticiones.
  // Todos los slugs de cada competición; solo falla si fallan todos («Selecciones» agrupa varios torneos).
  const resultados = await Promise.all(
    CATALOGO.filter((c) => c.grupo !== "Copas nacionales").map(async (c) => {
      const listas = (await Promise.all(c.slugs.map(pedir))).filter((l) => l !== null);
      const equipos = listas.length ? listas.flat().map((e) => ({ ...e, liga: c.nombre })) : null;
      return { c, equipos };
    }),
  );
  const mapa = new Map<string, { e: EquipoLista; continental: boolean }>();
  const ligasFallidas: string[] = [];
  for (const r of resultados) {
    if (!r.equipos) {
      ligasFallidas.push(r.c.nombre);
      continue;
    }
    const esCont = r.c.grupo === "Copas internacionales";
    for (const e of r.equipos) {
      const previo = mapa.get(e.id);
      // Un equipo en varias competiciones se etiqueta con la doméstica, no la continental.
      if (!previo || (previo.continental && !esCont)) mapa.set(e.id, { e, continental: esCont });
    }
  }
  const equipos = [...mapa.values()].map((v) => v.e);
  if (equipos.length === 0) throw new ErrorProveedor("No se pudo obtener la lista de equipos");
  const respuesta: RespuestaEquipos = { equipos, ligasFallidas };
  // Con fallos, caché de 1 h: reintenta sin recargar el catálogo entero cada pocos minutos.
  await cache.put(clave, JSON.stringify(respuesta), ligasFallidas.length ? 3_600 : TTL_EQUIPOS);
  return respuesta;
}

/** Minúsculas y sin tildes, para buscar por nombre. */
export const normalizarBusqueda = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function buscarEquipos(lista: EquipoLista[], consulta: string): EquipoLista[] {
  const q = normalizarBusqueda(consulta);
  if (!q) return [];
  return lista.filter((e) => normalizarBusqueda(e.nombre).includes(q));
}
