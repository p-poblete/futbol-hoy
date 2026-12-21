import type { Apartado, Partido } from "./tipos";

/** Estado de un partido en un instante (spec de movimiento §3.4). */
export interface Foto {
  id: string;
  golesLocal: number | null;
  golesVisitante: number | null;
  apartado: Apartado;
  etiqueta?: string;
}

export type Lado = "l" | "v";
export type Evento =
  | { tipo: "gol"; id: string; lado: Lado }
  | { tipo: "correccion"; id: string; lado: Lado }
  | { tipo: "empieza" | "termina"; id: string };

export const fotografiar = (partidos: Partido[]): Map<string, Foto> =>
  new Map(partidos.map((p) => [p.id, { id: p.id, golesLocal: p.local.goles, golesVisitante: p.visitante.goles, apartado: p.estado.apartado, etiqueta: p.estado.etiqueta }]));

/** Eventos entre dos instantáneas. Un id que aparece o desaparece no genera evento; la primera (vacía), tampoco. */
export function detectar(antes: Map<string, Foto>, ahora: Map<string, Foto>): Evento[] {
  const fuera: Evento[] = [];
  for (const [id, n] of ahora) {
    const a = antes.get(id);
    if (!a || a.apartado === "desconocido" || n.apartado === "desconocido") continue;
    const golVale = a.apartado === "vivo" && (n.apartado === "vivo" || (n.apartado === "finalizado" && !n.etiqueta));
    for (const [lado, x, y] of [["l", a.golesLocal, n.golesLocal], ["v", a.golesVisitante, n.golesVisitante]] as const) {
      if (x === null || y === null || x === y) continue;
      if (y < x) fuera.push({ tipo: "correccion", id, lado });
      else if (golVale) fuera.push({ tipo: "gol", id, lado });
    }
    if (a.apartado === "porJugar" && n.apartado === "vivo") fuera.push({ tipo: "empieza", id });
    else if (a.apartado === "vivo" && n.apartado === "finalizado" && !n.etiqueta) fuera.push({ tipo: "termina", id });
  }
  return fuera;
}

const PESO = { gol: 2, termina: 1, empieza: 0 } as const;

/**
 * Único evento que puede celebrarse en un render: gol de tu equipo > gol > termina > empieza.
 * `orden`: ids en el orden de la portada (desempate); `tuyo`: el equipo que marca es un favorito.
 */
export function elegir(eventos: Evento[], orden: string[], tuyo: (e: Evento) => boolean): Evento | null {
  let mejor: Evento | null = null;
  let pm = -1;
  let om = Infinity;
  for (const e of eventos) {
    if (e.tipo === "correccion") continue;
    const p = PESO[e.tipo] + (e.tipo === "gol" && tuyo(e) ? 1 : 0) * 2;
    const o = orden.indexOf(e.id);
    const oo = o < 0 ? Infinity : o;
    if (p > pm || (p === pm && oo < om)) [mejor, pm, om] = [e, p, oo];
  }
  return mejor;
}
