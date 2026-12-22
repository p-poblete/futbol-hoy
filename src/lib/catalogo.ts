/** Grupos de competiciones, en el orden en que se muestran: primero las grandes ligas (como FotMob y ESPN). */
export type GrupoComp = "Grandes ligas" | "Copas internacionales" | "Copas nacionales" | "Selecciones" | "Más ligas";
export const GRUPOS: GrupoComp[] = ["Grandes ligas", "Copas internacionales", "Copas nacionales", "Selecciones", "Más ligas"];

/** Competición del catálogo; puede agrupar varios slugs de ESPN (spec §3). */
export interface Competicion {
  id: string;
  nombre: string;
  slugs: string[];
  grupo: GrupoComp;
  /** País o confederación: distingue «Serie A» o «Primeira Liga» en las listas. */
  ambito: string;
}

/** El orden de esta tabla es el «orden del catálogo» (desempate del respaldo 2). */
export const CATALOGO: Competicion[] = [
  { id: "champions", nombre: "Champions League", slugs: ["uefa.champions"], grupo: "Copas internacionales", ambito: "Europa" },
  { id: "premier", nombre: "Premier League", slugs: ["eng.1"], grupo: "Grandes ligas", ambito: "Inglaterra" },
  { id: "laliga", nombre: "LaLiga", slugs: ["esp.1"], grupo: "Grandes ligas", ambito: "España" },
  { id: "serie-a", nombre: "Serie A", slugs: ["ita.1"], grupo: "Grandes ligas", ambito: "Italia" },
  { id: "bundesliga", nombre: "Bundesliga", slugs: ["ger.1"], grupo: "Grandes ligas", ambito: "Alemania" },
  { id: "ligue-1", nombre: "Ligue 1", slugs: ["fra.1"], grupo: "Grandes ligas", ambito: "Francia" },
  { id: "europa", nombre: "Europa League", slugs: ["uefa.europa"], grupo: "Copas internacionales", ambito: "Europa" },
  { id: "libertadores", nombre: "Copa Libertadores", slugs: ["conmebol.libertadores"], grupo: "Copas internacionales", ambito: "Sudamérica" },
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
    grupo: "Selecciones",
    ambito: "Mundial, Eurocopa, Copa América y más",
  },
  { id: "mundial-clubes", nombre: "Mundial de Clubes", slugs: ["fifa.cwc"], grupo: "Copas internacionales", ambito: "Mundo" },
  { id: "conference", nombre: "Conference League", slugs: ["uefa.europa.conf"], grupo: "Copas internacionales", ambito: "Europa" },
  { id: "fa-cup", nombre: "FA Cup", slugs: ["eng.fa"], grupo: "Copas nacionales", ambito: "Inglaterra" },
  { id: "copa-del-rey", nombre: "Copa del Rey", slugs: ["esp.copa_del_rey"], grupo: "Copas nacionales", ambito: "España" },
  { id: "supercopa-espana", nombre: "Supercopa de España", slugs: ["esp.super_cup"], grupo: "Copas nacionales", ambito: "España" },
  { id: "coppa-italia", nombre: "Coppa Italia", slugs: ["ita.coppa_italia"], grupo: "Copas nacionales", ambito: "Italia" },
  { id: "supercopa-italia", nombre: "Supercopa de Italia", slugs: ["ita.super_cup"], grupo: "Copas nacionales", ambito: "Italia" },
  { id: "dfb-pokal", nombre: "Copa de Alemania", slugs: ["ger.dfb_pokal"], grupo: "Copas nacionales", ambito: "Alemania" },
  { id: "coupe-de-france", nombre: "Copa de Francia", slugs: ["fra.coupe_de_france"], grupo: "Copas nacionales", ambito: "Francia" },
  { id: "carabao-cup", nombre: "Carabao Cup", slugs: ["eng.league_cup"], grupo: "Copas nacionales", ambito: "Inglaterra" },
  { id: "liga-1-peru", nombre: "Liga 1 Perú", slugs: ["per.1"], grupo: "Más ligas", ambito: "Perú" },
  { id: "brasileirao", nombre: "Brasileirão", slugs: ["bra.1"], grupo: "Más ligas", ambito: "Brasil" },
  { id: "liga-argentina", nombre: "Liga Profesional Argentina", slugs: ["arg.1"], grupo: "Más ligas", ambito: "Argentina" },
  { id: "sudamericana", nombre: "Copa Sudamericana", slugs: ["conmebol.sudamericana"], grupo: "Copas internacionales", ambito: "Sudamérica" },
  { id: "mls", nombre: "MLS", slugs: ["usa.1"], grupo: "Más ligas", ambito: "Estados Unidos y Canadá" },
  { id: "eredivisie", nombre: "Eredivisie", slugs: ["ned.1"], grupo: "Más ligas", ambito: "Países Bajos" },
  { id: "primeira", nombre: "Primeira Liga", slugs: ["por.1"], grupo: "Más ligas", ambito: "Portugal" },
  { id: "liga-mx", nombre: "Liga MX", slugs: ["mex.1"], grupo: "Más ligas", ambito: "México" },
  { id: "championship", nombre: "Championship", slugs: ["eng.2"], grupo: "Más ligas", ambito: "Inglaterra, 2.ª división" },
];

/** Lista inicial de «Mis ligas» (ids del catálogo, en orden): las 5 grandes ligas con todas sus copas, y lo internacional. */
export const LISTA_INICIAL: string[] = [
  "champions",
  "premier",
  "laliga",
  "serie-a",
  "bundesliga",
  "ligue-1",
  "europa",
  "fa-cup",
  "copa-del-rey",
  "coppa-italia",
  "dfb-pokal",
  "coupe-de-france",
  "carabao-cup",
  "supercopa-espana",
  "supercopa-italia",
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
  "5501": "fifa.cwc",
  "20296": "uefa.europa.conf",
  "3918": "eng.fa",
  "3951": "esp.copa_del_rey",
  "8102": "esp.super_cup",
  "3956": "ita.coppa_italia",
  "8103": "ita.super_cup",
  "3954": "ger.dfb_pokal",
  "3952": "fra.coupe_de_france",
  "3920": "eng.league_cup",
};

const POR_SLUG = new Map<string, Competicion>(
  CATALOGO.flatMap((c) => c.slugs.map((s) => [s, c] as const)),
);

export function competicionDeSlug(slug: string): Competicion | undefined {
  return POR_SLUG.get(slug);
}

export type Bloque = "Ligas" | "Copas" | "Selecciones" | "Resto del mundo";

/** Subtítulo de la portada para una liga. Fuera del catálogo ESPN no dice si es liga o copa: «Resto del mundo». */
export function bloqueDeSlug(slug: string): Bloque {
  const g = POR_SLUG.get(slug)?.grupo;
  if (!g) return "Resto del mundo";
  if (g === "Selecciones") return g;
  return g.startsWith("Copas") ? "Copas" : "Ligas";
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
  "fifa.cwc": 1932,
  "uefa.europa.conf": 20296,
  "eng.fa": 40,
  "esp.copa_del_rey": 80,
  "esp.super_cup": 431,
  "ita.coppa_italia": 2192,
  "ger.dfb_pokal": 2061,
  "fra.coupe_de_france": 182,
  "eng.league_cup": 41,
};

/** URL del logo de una liga a `px` (el combinador de ESPN lo reduce); `oscuro` usa la variante para fondo oscuro. */
export function logoLiga(slug: string, px: number, oscuro = false): string | null {
  const n = LOGO_DE_SLUG[slug];
  if (n === undefined) return null;
  return `https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500${oscuro ? "-dark" : ""}/${n}.png&w=${px}&h=${px}`;
}
