import { competicionDeSlug, posicionCatalogo } from "./catalogo";
import { fechaLocal, horaLocal, intervaloDia, offsetMs, sumarDias } from "./dia";
import type { Partido } from "./tipos";

const FRANJA_MS = 15 * 60_000;
const VENTANA_MS = 3 * 3_600_000;

export interface Item {
  partido: Partido;
  /** Algún equipo del partido es favorito (★). */
  favorito: boolean;
  /** De «Mis ligas» o con favorito: nunca va a «Ver más». */
  propio: boolean;
  /** En vivo y empezó antes de hoy (etiqueta «Empezó ayer»). */
  empezoAyer: boolean;
}

export interface Grupo {
  id: string;
  nombre: string;
  items: Item[];
}

export interface Seccion {
  grupos: Grupo[];
  /** Lo que no es de «Mis ligas» ni tiene favorito, agrupado por competición. */
  verMas: Grupo[];
}

export type NivelRespaldo = 0 | 1 | 2 | 3 | 4;

export interface ParaVerAhora {
  /** 0 = bloque normal; 1–4 = respaldo escalonado (spec §3). */
  nivel: NivelRespaldo;
  /** «Lo próximo», «En otras ligas», «Mañana a las HH:MM» o null en el nivel 0. */
  etiqueta: string | null;
  /** Solo en el nivel 4. */
  mensaje: string | null;
  items: Item[];
  /** Otras ligas en vivo o dentro de 3 h, plegadas (niveles 0 y 1). */
  verMas: Item[];
}

export interface Portada {
  /** Hoy en la zona (AAAA-MM-DD). */
  fecha: string;
  paraVerAhora: ParaVerAhora;
  masTarde: Seccion;
  finalizados: Seccion;
}

type Cmp = (a: Item, b: Item) => number;

/**
 * Función pura de la portada (spec §6).
 * `partidos` puede mezclar ayer, hoy y mañana; `ahora` en ms UTC; `misLigas` son ids del catálogo.
 */
export function calcularPortada(
  partidos: Partido[],
  misLigas: string[],
  misEquipos: string[],
  ahora: number,
  zona: string,
): Portada {
  const fecha = fechaLocal(ahora, zona);
  const hoy = intervaloDia(fecha, zona);
  const manana = intervaloDia(sumarDias(fecha, 1), zona);
  const favs = new Set(misEquipos);
  const enMis = new Set(misLigas);
  const posMis = (i: Item) => {
    const idx = misLigas.indexOf(competicionDeSlug(i.partido.ligaSlug)?.id ?? "");
    return idx < 0 ? misLigas.length : idx;
  };
  const t = (i: Item) => Date.parse(i.partido.inicio);
  const franja = (i: Item) => Math.floor((t(i) + offsetMs(t(i), zona)) / FRANJA_MS);
  const crear = (p: Partido): Item => {
    const favorito = favs.has(p.local.id) || favs.has(p.visitante.id);
    const comp = competicionDeSlug(p.ligaSlug);
    return {
      partido: p,
      favorito,
      propio: favorito || (comp !== undefined && enMis.has(comp.id)),
      empezoAyer: p.estado.apartado === "vivo" && Date.parse(p.inicio) < hoy.inicio,
    };
  };
  const ord = (...cmps: Cmp[]): Cmp => (a, b) => {
    for (const c of cmps) {
      const d = c(a, b);
      if (d !== 0) return d;
    }
    return 0;
  };
  const porFavorito: Cmp = (a, b) => Number(b.favorito) - Number(a.favorito);
  const porLiga: Cmp = (a, b) => posMis(a) - posMis(b);
  const porHora: Cmp = (a, b) => t(a) - t(b);
  const porFranja: Cmp = (a, b) => franja(a) - franja(b);
  const porCatalogo: Cmp = (a, b) => posicionCatalogo(a.partido.ligaSlug) - posicionCatalogo(b.partido.ligaSlug);
  const cmpVivos = ord(porFavorito, porLiga, porHora);
  const cmpProximos = ord(porFranja, porFavorito, porLiga, porHora);
  const cmpOtras = ord(porFranja, porCatalogo, porHora);

  const hoyItems: Item[] = [];
  const mananaItems: Item[] = [];
  const vistos = new Set<string>();
  for (const p of partidos) {
    if (vistos.has(p.id)) continue;
    vistos.add(p.id);
    const inicio = Date.parse(p.inicio);
    if (inicio >= hoy.inicio && inicio < hoy.fin) hoyItems.push(crear(p));
    else if (inicio < hoy.inicio && p.estado.apartado === "vivo") hoyItems.push(crear(p));
    else if (inicio >= manana.inicio && inicio < manana.fin && p.estado.apartado === "porJugar") {
      mananaItems.push(crear(p));
    }
  }

  const vivos = hoyItems.filter((i) => i.partido.estado.apartado === "vivo");
  const porJugar = hoyItems.filter((i) => i.partido.estado.apartado === "porJugar");
  const enVentana = (i: Item) => t(i) <= ahora + VENTANA_MS;
  const activos = (lista: Item[]) => lista.filter((i) => i.partido.estado.apartado === "vivo" || enVentana(i));
  const primeraFranja = (lista: Item[], cmp: Cmp) => {
    const menor = Math.min(...lista.map(franja));
    return lista.filter((i) => franja(i) === menor).sort(cmp);
  };

  const propiosActivos = activos([...vivos, ...porJugar].filter((i) => i.propio));
  const otrosActivos = activos([...vivos, ...porJugar].filter((i) => !i.propio));
  const propiosPendientes = porJugar.filter((i) => i.propio);
  const otrosPendientes = porJugar.filter((i) => !i.propio);
  const ordenar = (lista: Item[]) => [
    ...lista.filter((i) => i.partido.estado.apartado === "vivo").sort(cmpVivos),
    ...lista.filter((i) => i.partido.estado.apartado !== "vivo").sort(cmpProximos),
  ];

  let bloque: ParaVerAhora;
  if (propiosActivos.length > 0) {
    bloque = { nivel: 0, etiqueta: null, mensaje: null, items: ordenar(propiosActivos), verMas: ordenar(otrosActivos) };
  } else if (propiosPendientes.length > 0) {
    bloque = {
      nivel: 1,
      etiqueta: "Lo próximo",
      mensaje: null,
      items: primeraFranja(propiosPendientes, cmpProximos),
      verMas: ordenar(otrosActivos),
    };
  } else if (otrosActivos.length > 0) {
    const vivosOtros = otrosActivos.filter((i) => i.partido.estado.apartado === "vivo").sort(ord(porCatalogo, porHora));
    const proxOtros = otrosActivos.filter((i) => i.partido.estado.apartado !== "vivo").sort(cmpOtras);
    bloque = { nivel: 2, etiqueta: "En otras ligas", mensaje: null, items: [...vivosOtros, ...proxOtros], verMas: [] };
  } else if (otrosPendientes.length > 0) {
    bloque = {
      nivel: 2,
      etiqueta: "En otras ligas",
      mensaje: null,
      items: primeraFranja(otrosPendientes, cmpOtras),
      verMas: [],
    };
  } else if (hoyItems.some((i) => i.partido.estado.apartado === "desconocido" && t(i) > ahora - VENTANA_MS)) {
    // Un estado sin confirmar que empezó hace menos de 3 h (o aún no empieza) podría estar en juego: no se salta a mañana.
    bloque = { nivel: 4, etiqueta: null, mensaje: "Estado sin confirmar: mira «Más tarde»", items: [], verMas: [] };
  } else if (mananaItems.length > 0) {
    const propiosManana = mananaItems.filter((i) => i.propio);
    const items = primeraFranja(propiosManana.length > 0 ? propiosManana : mananaItems, cmpProximos);
    bloque = {
      nivel: 3,
      etiqueta: `Mañana a las ${horaLocal(Math.min(...items.map(t)), zona)}`,
      mensaje: null,
      items,
      verMas: [],
    };
  } else {
    bloque = { nivel: 4, etiqueta: null, mensaje: "No quedan partidos hoy ni mañana", items: [], verMas: [] };
  }

  const usados = new Set([...bloque.items, ...bloque.verMas].map((i) => i.partido.id));
  const masTarde = hoyItems.filter(
    (i) => ["porJugar", "desconocido"].includes(i.partido.estado.apartado) && !usados.has(i.partido.id),
  );
  const finalizados = hoyItems.filter((i) => i.partido.estado.apartado === "finalizado");

  return {
    fecha,
    paraVerAhora: bloque,
    masTarde: agrupar(masTarde, misLigas),
    finalizados: agrupar(finalizados, misLigas),
  };
}

/** Pestañas Ayer y Mañana: todos los partidos del día local, agrupados por competición y hora. */
export function agruparDia(
  partidos: Partido[],
  fecha: string,
  misLigas: string[],
  misEquipos: string[],
  zona: string,
): Seccion {
  const { inicio, fin } = intervaloDia(fecha, zona);
  const favs = new Set(misEquipos);
  const items = partidos
    .filter((p) => {
      const t = Date.parse(p.inicio);
      return t >= inicio && t < fin;
    })
    .map((p): Item => {
      const favorito = favs.has(p.local.id) || favs.has(p.visitante.id);
      const comp = competicionDeSlug(p.ligaSlug);
      return { partido: p, favorito, propio: favorito || (comp !== undefined && misLigas.includes(comp.id)), empezoAyer: false };
    });
  return agrupar(items, misLigas);
}

function agrupar(items: Item[], misLigas: string[]): Seccion {
  const construir = (lista: Item[]): Grupo[] => {
    const mapa = new Map<string, Grupo & { orden: number }>();
    for (const i of lista) {
      const comp = competicionDeSlug(i.partido.ligaSlug);
      const id = comp?.id ?? i.partido.ligaSlug;
      let g = mapa.get(id);
      if (!g) {
        const idx = comp ? misLigas.indexOf(comp.id) : -1;
        g = {
          id,
          nombre: comp?.nombre ?? i.partido.ligaNombre,
          items: [],
          orden: idx >= 0 ? idx : misLigas.length + posicionCatalogo(i.partido.ligaSlug),
        };
        mapa.set(id, g);
      }
      g.items.push(i);
    }
    return [...mapa.values()]
      .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre))
      .map(({ orden: _orden, ...g }) => ({
        ...g,
        items: g.items.sort(
          (a, b) =>
            Date.parse(a.partido.inicio) - Date.parse(b.partido.inicio) || Number(b.favorito) - Number(a.favorito),
        ),
      }));
  };
  return { grupos: construir(items.filter((i) => i.propio)), verMas: construir(items.filter((i) => !i.propio)) };
}
