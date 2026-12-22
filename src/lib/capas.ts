import { bloqueDeSlug, type Bloque } from "./catalogo";
import { fechaLocal, horaLocal } from "./dia";
import type { Item, Portada, Seccion } from "./portada";

/** Una capa visible de la portada (spec §3.3). */
export interface Capa {
  titulo: string;
  /** Texto de la derecha: «3 partidos de tus ligas», «2 partidos hoy»... */
  contador: string;
  items: Item[];
}

export interface Otras {
  enVivo: Item[];
  proximos: Item[];
  resultados: Item[];
  /** «N en vivo · M próximos · K resultados», sin ceros. */
  resumen: string;
}

export interface Capas {
  enVivo: Capa | null;
  proximos: Capa | null;
  resultados: Capa | null;
  /** Mensaje del nivel 4 (va en lugar de En vivo y Próximos, que solo se pintan si traen partidos propios). */
  mensaje: string | null;
  otras: Otras | null;
  /** Sin nada propio (ni «Tu equipo», ni capas) y fuera del nivel 4: «No hay partidos de tus ligas este día». */
  vacio: boolean;
}

export interface OpcionesCapas {
  /** Ids que ya subieron a «Tu equipo»: se quitan antes de contar (corte 4). */
  excluir?: ReadonlySet<string>;
  /** Hay cartel en «Tu equipo»: el día no está vacío (corte 4). */
  hayTuEquipo?: boolean;
}

/**
 * Separa una capa en Ligas, Copas y Selecciones sin cambiar el orden dentro de cada una. Va primero el bloque
 * del partido más relevante (lo que se juega antes sigue arriba); «Resto del mundo», siempre al final.
 */
export function separarPorBloque(lista: Item[]): { bloque: Bloque; items: Item[] }[] {
  const m = new Map<Bloque, Item[]>();
  for (const i of lista) {
    const b = bloqueDeSlug(i.partido.ligaSlug);
    const previos = m.get(b);
    if (previos) previos.push(i);
    else m.set(b, [i]);
  }
  return [...m]
    .map(([bloque, items]) => ({ bloque, items }))
    .sort((a, b) => Number(a.bloque === "Resto del mundo") - Number(b.bloque === "Resto del mundo"));
}

const partidos = (n: number) => `${n} partido${n === 1 ? "" : "s"}`;
const apartadoDe = (i: Item) => i.partido.estado.apartado;

/** Quita duplicados y excluidos, sin cambiar el orden; `vistos` se comparte entre capas. */
function depurar(lista: Item[], vistos: Set<string>, excluir: ReadonlySet<string>): Item[] {
  return lista.filter((i) => {
    const id = i.partido.id;
    if (excluir.has(id) || vistos.has(id)) return false;
    vistos.add(id);
    return true;
  });
}

function resumen(o: Pick<Otras, "enVivo" | "proximos" | "resultados">): string {
  return [
    o.enVivo.length ? `${o.enVivo.length} en vivo` : "",
    o.proximos.length ? `${o.proximos.length} ${o.proximos.length === 1 ? "próximo" : "próximos"}` : "",
    o.resultados.length ? `${o.resultados.length} ${o.resultados.length === 1 ? "resultado" : "resultados"}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function otras(enVivo: Item[], proximos: Item[], resultados: Item[]): Otras | null {
  if (enVivo.length + proximos.length + resultados.length === 0) return null;
  const o = { enVivo, proximos, resultados };
  return { ...o, resumen: resumen(o) };
}

const capa = (titulo: string, contador: string, items: Item[]): Capa | null =>
  items.length ? { titulo, contador, items } : null;

function armar(
  enVivo: Item[],
  proximos: Item[],
  tituloProximos: string,
  complementoProximos: string,
  resultados: Item[],
  mensaje: string | null,
  o: Otras | null,
  hayTuEquipo: boolean,
): Capas {
  const c = {
    enVivo: capa("En vivo", `${partidos(enVivo.length)} de tus ligas`, enVivo),
    proximos: capa(tituloProximos, `${partidos(proximos.length)} ${complementoProximos}`.trim(), proximos),
    resultados: capa("Resultados", `${partidos(resultados.length)} de tus ligas`, resultados),
  };
  const vacio = !hayTuEquipo && mensaje === null && !c.enVivo && !c.proximos && !c.resultados;
  return { ...c, mensaje, otras: o, vacio };
}

/** Reparte la portada «Hoy» en En vivo → Próximos → Resultados → Otras ligas (spec §3.3). */
export function repartirPortada(portada: Portada, op: OpcionesCapas = {}): Capas {
  const excluir = op.excluir ?? new Set<string>();
  const vistos = new Set<string>();
  const b = portada.paraVerAhora;
  const flat = (s: Seccion) => s.grupos.flatMap((g) => g.items);
  const flatMas = (s: Seccion) => s.verMas.flatMap((g) => g.items);

  const respaldo = b.nivel >= 1 && b.nivel <= 3;
  // Nivel 0: los vivos propios van a En vivo; el resto de «Para ver ahora» abre Próximos.
  // Niveles 1–3: nada propio en vivo, todo va a Próximos con la etiqueta del respaldo.
  const enVivo = depurar(respaldo ? [] : b.items.filter((i) => apartadoDe(i) === "vivo"), vistos, excluir);
  const proximos = depurar(
    [...(respaldo ? b.items : b.items.filter((i) => apartadoDe(i) !== "vivo")), ...flat(portada.masTarde)],
    vistos,
    excluir,
  );
  const resultados = depurar(flat(portada.finalizados), vistos, excluir);

  const otrasVivo = depurar(b.verMas.filter((i) => apartadoDe(i) === "vivo"), vistos, excluir);
  const otrasProx = depurar([...b.verMas.filter((i) => apartadoDe(i) !== "vivo"), ...flatMas(portada.masTarde)], vistos, excluir);
  const otrasRes = depurar(flatMas(portada.finalizados), vistos, excluir);

  const manana = b.nivel === 3 && flat(portada.masTarde).length === 0;
  return armar(
    enVivo,
    proximos,
    respaldo ? (b.etiqueta ?? "Próximos") : "Próximos",
    manana ? "mañana" : b.nivel === 3 ? "" : "hoy",
    resultados,
    b.nivel === 4 ? b.mensaje : null,
    otras(otrasVivo, otrasProx, otrasRes),
    op.hayTuEquipo ?? false,
  );
}

/** Reparte Ayer o Mañana por estado, sin respaldos ni «Tu equipo». `complemento`: «mañana» para Mañana. */
export function repartirDia(s: Seccion, complemento = "", op: OpcionesCapas = {}): Capas {
  const excluir = op.excluir ?? new Set<string>();
  const vistos = new Set<string>();
  const por = (gs: Seccion["grupos"], f: (i: Item) => boolean) => depurar(gs.flatMap((g) => g.items).filter(f), vistos, excluir);
  const vivo = (i: Item) => apartadoDe(i) === "vivo";
  const fin = (i: Item) => apartadoDe(i) === "finalizado";
  const prox = (i: Item) => !vivo(i) && !fin(i);
  return armar(
    por(s.grupos, vivo),
    por(s.grupos, prox),
    "Próximos",
    complemento,
    por(s.grupos, fin),
    null,
    otras(por(s.verMas, vivo), por(s.verMas, prox), por(s.verMas, fin)),
    op.hayTuEquipo ?? false,
  );
}

/** Un cartel de «Tu equipo»: el partido y, si existe, la hora del siguiente partido de ese equipo hoy. */
export interface CartelTuEquipo {
  item: Item;
  /** «HH:MM» del siguiente partido hoy de alguno de sus favoritos; null si no hay. */
  despues: string | null;
}

export interface TuEquipo {
  titulo: "Tu equipo" | "Tus equipos";
  carteles: CartelTuEquipo[];
  ids: Set<string>;
}

const rango = (i: Item) => {
  const a = apartadoDe(i);
  return a === "vivo" ? 0 : a === "finalizado" ? 2 : 1;
};

/** Spec §3.5: el partido más relevante de hoy de cada favorito (vivo > próximo > finalizado), sin duplicados, máx. 2. */
export function elegirTuEquipo(portada: Portada, favoritos: readonly string[], zona: string): TuEquipo | null {
  if (!favoritos.length) return null;
  const b = portada.paraVerAhora;
  const todos = new Map<string, Item>();
  const secc = (s: Seccion) => [...s.grupos, ...s.verMas].flatMap((g) => g.items);
  for (const i of [...b.items, ...b.verMas, ...secc(portada.masTarde), ...secc(portada.finalizados)]) todos.set(i.partido.id, i);
  const t = (i: Item) => Date.parse(i.partido.inicio);
  const hoy = [...todos.values()].filter((i) => apartadoDe(i) === "vivo" || fechaLocal(t(i), zona) === portada.fecha);
  const juega = (i: Item, id: string) => i.partido.local.id === id || i.partido.visitante.id === id;
  // Orden de relevancia: estado y, dentro de él, la hora (el finalizado más reciente primero).
  const orden = (a: Item, c: Item) => rango(a) - rango(c) || (rango(a) === 2 ? t(c) - t(a) : t(a) - t(c));

  const elegidos = new Map<string, Item>();
  for (const f of favoritos) {
    const mejor = hoy.filter((i) => juega(i, f)).sort(orden)[0];
    if (mejor) elegidos.set(mejor.partido.id, mejor);
  }
  const carteles = [...elegidos.values()]
    .sort((a, c) => rango(a) - rango(c) || t(a) - t(c))
    .slice(0, 2)
    .map((item) => {
      const equipos = [item.partido.local.id, item.partido.visitante.id].filter((id) => favoritos.includes(id));
      const siguiente = hoy
        .filter((i) => i.partido.id !== item.partido.id && rango(i) === 1 && t(i) > t(item) && equipos.some((e) => juega(i, e)))
        .sort((a, c) => t(a) - t(c))[0];
      return { item, despues: siguiente ? horaLocal(t(siguiente), zona) : null };
    });
  if (!carteles.length) return null;
  return {
    titulo: carteles.length === 1 ? "Tu equipo" : "Tus equipos",
    carteles,
    ids: new Set(carteles.map((c) => c.item.partido.id)),
  };
}
