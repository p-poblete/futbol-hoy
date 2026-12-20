/** Competición del catálogo; puede agrupar varios slugs de ESPN (spec §3). */
export interface Competicion {
  id: string;
  nombre: string;
  slugs: string[];
}

/** El orden de esta tabla es el «orden del catálogo» (desempate del respaldo 2). */
export const CATALOGO: Competicion[] = [
  { id: "champions", nombre: "Champions League", slugs: ["uefa.champions"] },
  { id: "premier", nombre: "Premier League", slugs: ["eng.1"] },
  { id: "laliga", nombre: "LaLiga", slugs: ["esp.1"] },
  { id: "serie-a", nombre: "Serie A", slugs: ["ita.1"] },
  { id: "bundesliga", nombre: "Bundesliga", slugs: ["ger.1"] },
  { id: "ligue-1", nombre: "Ligue 1", slugs: ["fra.1"] },
  { id: "europa", nombre: "Europa League", slugs: ["uefa.europa"] },
  { id: "libertadores", nombre: "Copa Libertadores", slugs: ["conmebol.libertadores"] },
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
  },
  { id: "liga-1-peru", nombre: "Liga 1 Perú", slugs: ["per.1"] },
  { id: "brasileirao", nombre: "Brasileirão", slugs: ["bra.1"] },
  { id: "liga-argentina", nombre: "Liga Profesional Argentina", slugs: ["arg.1"] },
  { id: "sudamericana", nombre: "Copa Sudamericana", slugs: ["conmebol.sudamericana"] },
  { id: "mls", nombre: "MLS", slugs: ["usa.1"] },
  { id: "eredivisie", nombre: "Eredivisie", slugs: ["ned.1"] },
  { id: "primeira", nombre: "Primeira Liga", slugs: ["por.1"] },
  { id: "liga-mx", nombre: "Liga MX", slugs: ["mex.1"] },
  { id: "championship", nombre: "Championship", slugs: ["eng.2"] },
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
