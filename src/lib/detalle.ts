import type { CacheTexto } from "./cache";
import { pedirEspn } from "./espn";
import { clasificarEstado } from "./estados";
import { TTL_COPIA, TTL_EN_VIVO, TTL_NORMAL } from "./servicio";
import { ErrorProveedor } from "./tipos";

const URL_DETALLE = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event=";
const HORA_MS = 3_600_000;

export type Lado = "l" | "v";
export interface Incidencia {
  tipo: "gol" | "penalFallado" | "amarilla" | "roja" | "cambio";
  minuto: string;
  /** En los goles, el equipo que suma (también en propia puerta). */
  lado: Lado;
  jugador: string;
  /** Asistente en el gol; quien sale en el cambio. */
  otro: string | null;
  nota: "penal" | "propia" | null;
}
export interface Jugador {
  dorsal: string;
  nombre: string;
  cambio: boolean;
}
export interface Alineacion {
  formacion: string | null;
  titulares: Jugador[];
  suplentes: Jugador[];
}
export interface FilaTabla {
  id: string;
  equipo: string;
  pos: string;
  pj: string;
  dg: string;
  pts: string;
}
export interface Detalle {
  id: string;
  actualizado: string;
  copia?: true;
  sede: string | null;
  publico: number | null;
  penales: [number, number] | null;
  incidencias: Incidencia[];
  estadisticas: { nombre: string; l: number; v: number; pct: boolean }[];
  alineaciones: { l: Alineacion; v: Alineacion } | null;
  tabla: { nombre: string | null; filas: FilaTabla[] }[];
}

const ESTADISTICAS: [string, string][] = [
  ["possessionPct", "Posesión"],
  ["totalShots", "Remates"],
  ["shotsOnTarget", "Remates al arco"],
  ["wonCorners", "Córners"],
  ["totalPasses", "Pases"],
  ["foulsCommitted", "Faltas"],
  ["offsides", "Fueras de juego"],
  ["saves", "Atajadas"],
];

// ESPN omite campos según la liga: todo lo que falte se queda vacío, sin tumbar el resto del detalle.
const lista = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const texto = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v) : "");

function incidencia(k: any, lados: Map<string, Lado>): Incidencia[] {
  const lado = lados.get(texto(k?.team?.id));
  const t = texto(k?.type?.type);
  const [jugador = "", otro = ""] = lista(k?.participants).map((p) => texto(p?.athlete?.displayName));
  if (!lado || !jugador || k.shootout === true) return [];
  const tipo = k.scoringPlay === true ? "gol" : t === "penalty---missed" ? "penalFallado" : t === "yellow-card" ? "amarilla" : t.includes("red-card") ? "roja" : t === "substitution" ? "cambio" : null;
  if (!tipo) return [];
  return [
    {
      tipo,
      minuto: texto(k.clock?.displayValue),
      lado,
      jugador,
      otro: (tipo === "gol" && t !== "own-goal") || tipo === "cambio" ? otro || null : null,
      nota: t === "own-goal" ? "propia" : t === "penalty---scored" ? "penal" : null,
    },
  ];
}

function alineacion(r: any): Alineacion {
  const js = lista(r?.roster).filter((j) => texto(j?.athlete?.displayName));
  const jugador = (j: any): Jugador => ({
    dorsal: texto(j.jersey),
    nombre: texto(j.athlete.shortName) || texto(j.athlete.displayName),
    cambio: j.subbedIn === true || j.subbedOut === true,
  });
  return {
    formacion: texto(r?.formation) || null,
    titulares: js.filter((j) => j.starter === true).map(jugador),
    suplentes: js.filter((j) => j.starter !== true).map(jugador),
  };
}

/** Reduce el `summary` de ESPN (300–400 KB) a lo que se pinta. */
export function normalizarDetalle(json: any, id: string, ahora: number): { detalle: Detalle; ttl: number } {
  const comp = json?.header?.competitions?.[0];
  const rivales = lista(comp?.competitors);
  const l = rivales.find((c) => c?.homeAway === "home");
  const v = rivales.find((c) => c?.homeAway === "away");
  const idL = texto(l?.team?.id);
  const idV = texto(v?.team?.id);
  if (!idL || !idV) throw new ErrorProveedor("Formato inesperado de ESPN: header.competitors");
  const lados = new Map<string, Lado>([[idL, "l"], [idV, "v"]]);

  const stats = (idEq: string) =>
    new Map(lista(lista(json.boxscore?.teams).find((t) => texto(t?.team?.id) === idEq)?.statistics).map((s) => [texto(s?.name), Number.parseFloat(texto(s?.displayValue))]));
  const sl = stats(idL);
  const sv = stats(idV);
  const plantel = (idEq: string) => alineacion(lista(json.rosters).find((r) => texto(r?.team?.id) === idEq));
  const al = { l: plantel(idL), v: plantel(idV) };
  const pen = [l.shootoutScore, v.shootoutScore].map((x) => Number.parseInt(texto(x), 10));
  const lugar = json.gameInfo?.venue;
  const publico = json.gameInfo?.attendance;
  const grupos = lista(json.standings?.groups);

  const detalle: Detalle = {
    id,
    actualizado: new Date(ahora).toISOString(),
    sede: [texto(lugar?.fullName), texto(lugar?.address?.city)].filter(Boolean).join(", ") || null,
    publico: typeof publico === "number" && publico > 0 ? publico : null,
    penales: pen.every(Number.isFinite) ? [pen[0]!, pen[1]!] : null,
    incidencias: lista(json.keyEvents).flatMap((k) => incidencia(k, lados)),
    estadisticas: ESTADISTICAS.flatMap(([clave, nombre]) => {
      const a = sl.get(clave);
      const b = sv.get(clave);
      return a !== undefined && b !== undefined && Number.isFinite(a) && Number.isFinite(b) ? [{ nombre, l: a, v: b, pct: clave === "possessionPct" }] : [];
    }),
    alineaciones: al.l.titulares.length || al.v.titulares.length ? al : null,
    // Solo los grupos donde juega alguno de los dos.
    tabla: grupos
      .map((g) => ({
        nombre: grupos.length > 1 ? texto(g?.header) || texto(g?.standings?.header) || null : null,
        filas: lista(g?.standings?.entries).map((e): FilaTabla => {
          const s = (n: string) => texto(lista(e?.stats).find((x) => x?.name === n)?.displayValue);
          return { id: texto(e?.id), equipo: texto(e?.team), pos: s("rank"), pj: s("gamesPlayed"), dg: s("pointDifferential"), pts: s("points") };
        }),
      }))
      .filter((g) => g.filas.some((f) => lados.has(f.id))),
  };
  const tipo = comp.status?.type;
  const { apartado } = clasificarEstado(texto(tipo?.name), texto(tipo?.description));
  const activo = apartado === "vivo" || (apartado === "porJugar" && Date.parse(texto(comp.date)) <= ahora + HORA_MS);
  return { detalle, ttl: activo ? TTL_EN_VIVO : TTL_NORMAL };
}

export async function obtenerDetalle(id: string, fetchFn: typeof fetch, cache: CacheTexto, ahora: number = Date.now()): Promise<Detalle> {
  if (!/^\d{1,12}$/.test(id)) throw new RangeError("id inválido");
  const clave = `partido/${id}`;
  const guardado = await cache.get(clave);
  if (guardado) return JSON.parse(guardado) as Detalle;
  try {
    const { detalle, ttl } = normalizarDetalle(await pedirEspn(`${URL_DETALLE}${id}`, fetchFn), id, ahora);
    const texto = JSON.stringify(detalle);
    await Promise.all([cache.put(clave, texto, ttl), cache.put(`copia/${clave}`, texto, TTL_COPIA)]);
    return detalle;
  } catch (e) {
    const copia = e instanceof ErrorProveedor ? await cache.get(`copia/${clave}`) : undefined;
    if (!copia) throw e;
    console.warn("partido, se sirve la copia guardada:", (e as Error).message);
    return { ...(JSON.parse(copia) as Detalle), copia: true };
  }
}
