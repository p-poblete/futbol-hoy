/** Competición del catálogo; puede agrupar varios slugs de ESPN (spec §3). */
export type Region = "Europa" | "Sudamérica" | "Norteamérica" | "Selecciones";
export const REGIONES: Region[] = ["Europa", "Sudamérica", "Norteamérica", "Selecciones"];

export interface Competicion {
  id: string;
  nombre: string;
  slugs: string[];
  region: Region;
}

/** El orden de esta tabla es el «orden del catálogo» (desempate del respaldo 2). */
export const CATALOGO: Competicion[] = [
  { id: "champions", nombre: "Champions League", slugs: ["uefa.champions"], region: "Europa" },
  { id: "premier", nombre: "Premier League", slugs: ["eng.1"], region: "Europa" },
  { id: "laliga", nombre: "LaLiga", slugs: ["esp.1"], region: "Europa" },
  { id: "serie-a", nombre: "Serie A", slugs: ["ita.1"], region: "Europa" },
  { id: "bundesliga", nombre: "Bundesliga", slugs: ["ger.1"], region: "Europa" },
  { id: "ligue-1", nombre: "Ligue 1", slugs: ["fra.1"], region: "Europa" },
  { id: "europa", nombre: "Europa League", slugs: ["uefa.europa"], region: "Europa" },
  { id: "libertadores", nombre: "Copa Libertadores", slugs: ["conmebol.libertadores"], region: "Sudamérica" },
  {
    id: "selecciones",
    nombre: "Selecciones",
    slugs: [
      "fifa.world",
      "fifa.worldq.conmebol",
      "fifa.worldq.uefa",
      "fifa.worldq.concacaf",
      "fifa.worldq.caf",
      "fifa.worldq.afc",
      "fifa.worldq.ofc",
      "conmebol.america",
      "uefa.euro",
      "uefa.nations",
      "fifa.friendly",
    ],
    region: "Selecciones",
  },
  { id: "liga-1-peru", nombre: "Liga 1 Perú", slugs: ["per.1"], region: "Sudamérica" },
  { id: "brasileirao", nombre: "Brasileirão", slugs: ["bra.1"], region: "Sudamérica" },
  { id: "liga-argentina", nombre: "Liga Profesional Argentina", slugs: ["arg.1"], region: "Sudamérica" },
  { id: "sudamericana", nombre: "Copa Sudamericana", slugs: ["conmebol.sudamericana"], region: "Sudamérica" },
  { id: "mls", nombre: "MLS", slugs: ["usa.1"], region: "Norteamérica" },
  { id: "eredivisie", nombre: "Eredivisie", slugs: ["ned.1"], region: "Europa" },
  { id: "primeira", nombre: "Primeira Liga", slugs: ["por.1"], region: "Europa" },
  { id: "liga-mx", nombre: "Liga MX", slugs: ["mex.1"], region: "Norteamérica" },
  { id: "championship", nombre: "Championship", slugs: ["eng.2"], region: "Europa" },
];

/** Lista inicial de «Mis ligas» (ids del catálogo, en orden). */
export const LISTA_INICIAL: string[] = [
  "champions",
  "premier",
  "laliga",
  "serie-a",
  "bundesliga",
  "ligue-1",
  "europa",
  "libertadores",
  "selecciones",
];

/**
 * `soccer/all/scoreboard` no trae el slug de la liga en el evento, solo el id numérico en
 * `uid` ("s:600~l:700~e:…"). Mapa id → slug obtenido de `leagues[0]` de cada scoreboard
 * por liga (verificado 2026-12-20). Ligas fuera de esta tabla usan el slug `espn.<id>`.
 */
export const LIGA_ID_A_SLUG: Record<string, string> = {
  "775": "uefa.champions",
  "700": "eng.1",
  "740": "esp.1",
  "730": "ita.1",
  "720": "ger.1",
  "710": "fra.1",
  "776": "uefa.europa",
  "783": "conmebol.libertadores",
  "5454": "conmebol.sudamericana",
  "670": "per.1",
  "630": "bra.1",
  "745": "arg.1",
  "770": "usa.1",
  "725": "ned.1",
  "715": "por.1",
  "760": "mex.1",
  "3914": "eng.2",
  "606": "fifa.world",
  "787": "fifa.worldq.conmebol",
  "786": "fifa.worldq.uefa",
  "788": "fifa.worldq.concacaf",
  "790": "fifa.worldq.caf",
  "789": "fifa.worldq.afc",
  "792": "fifa.worldq.ofc",
  "780": "conmebol.america",
  "781": "uefa.euro",
  "2395": "uefa.nations",
  "3922": "fifa.friendly",
};

const POR_SLUG = new Map<string, Competicion>(
  CATALOGO.flatMap((c) => c.slugs.map((s) => [s, c] as const)),
);

export function competicionDeSlug(slug: string): Competicion | undefined {
  return POR_SLUG.get(slug);
}

/** Posición en el catálogo; las ligas fuera de él van al final. */
export function posicionCatalogo(slug: string): number {
  const c = POR_SLUG.get(slug);
  return c ? CATALOGO.indexOf(c) : CATALOGO.length;
}

/** Id del logo en el CDN de ESPN por slug (no coincide con el id de liga; verificado 2026-12-20). */
const LOGO_DE_SLUG: Record<string, number> = {
  "uefa.champions": 2,
  "eng.1": 23,
  "esp.1": 15,
  "ita.1": 12,
  "ger.1": 10,
  "fra.1": 9,
  "uefa.europa": 2310,
  "conmebol.libertadores": 58,
  "fifa.world": 4,
  "fifa.worldq.conmebol": 65,
  "fifa.worldq.uefa": 67,
  "conmebol.america": 83,
  "uefa.euro": 74,
  "uefa.nations": 2395,
  "fifa.friendly": 53,
  "per.1": 1813,
  "bra.1": 85,
  "arg.1": 1,
  "conmebol.sudamericana": 1208,
  "usa.1": 19,
  "ned.1": 11,
  "por.1": 14,
  "mex.1": 22,
  "eng.2": 24,
};

/** URL del logo de una liga a `px` (el combinador de ESPN lo reduce); `oscuro` usa la variante para fondo oscuro. */
export function logoLiga(slug: string, px: number, oscuro = false): string | null {
  const n = LOGO_DE_SLUG[slug];
  if (n === undefined) return null;
  return `https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500${oscuro ? "-dark" : ""}/${n}.png&w=${px}&h=${px}`;
}
