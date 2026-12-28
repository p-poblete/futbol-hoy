import type { Alineacion, Detalle, Incidencia } from "../lib/detalle";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export type PestanaDetalle = "resumen" | "estadisticas" | "alineaciones" | "tabla";
const NOMBRES: Record<PestanaDetalle, string> = { resumen: "Resumen", estadisticas: "Datos", alineaciones: "Equipos", tabla: "Tabla" };

/** Solo las pestañas con contenido; Resumen está siempre. */
export function pestanasDe(d: Detalle): PestanaDetalle[] {
  return ["resumen", ...(d.estadisticas.length ? ["estadisticas" as const] : []), ...(d.alineaciones ? ["alineaciones" as const] : []), ...(d.tabla.length ? ["tabla" as const] : [])];
}

const ic = (cuerpo: string) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">${cuerpo}</svg>`;
const tarjeta = (clase: string) => ic(`<rect class="${clase}" x="6" y="3" width="12" height="18" rx="2"/>`);
const BALON = '<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><path fill="currentColor" d="m12 7.5 4.3 3.1-1.6 5H9.3l-1.6-5z"/>';
const TIPOS: Record<Incidencia["tipo"], { icono: string; nombre: string }> = {
  gol: { icono: ic(BALON), nombre: "Gol" },
  penalFallado: { icono: ic(`${BALON}<path d="M3 3l18 18" stroke="var(--acento)" stroke-width="3"/>`), nombre: "Penal fallado" },
  amarilla: { icono: tarjeta("amarilla"), nombre: "Tarjeta amarilla" },
  roja: { icono: tarjeta("roja"), nombre: "Tarjeta roja" },
  cambio: { icono: ic('<path fill="none" stroke="currentColor" stroke-width="2.5" d="M8 20V5M4 9l4-4 4 4M16 4v15m-4-4 4 4 4-4"/>'), nombre: "Cambio" },
};

/** Rótulo de lados sobre la línea de tiempo y las barras, con la franja del color de cada club. */
const lados = (e: [string, string]) => `<div class="lados" aria-hidden="true"><span>${esc(e[0])}</span><span>${esc(e[1])}</span></div>`;

function filaIncidencia(i: Incidencia, equipos: [string, string], parcial: string): string {
  const t = TIPOS[i.tipo];
  const nota = i.nota === "penal" ? "De penal" : i.nota === "propia" ? "En propia puerta" : i.tipo === "penalFallado" ? "Penal fallado" : i.otro ? (i.tipo === "cambio" ? `Sale ${i.otro}` : `Asistencia: ${i.otro}`) : "";
  return `<li class="inc ${i.lado} ${i.tipo}"><span class="min">${esc(i.minuto)}</span><div class="quien">${t.icono}<span class="sr">${t.nombre}, ${esc(equipos[i.lado === "l" ? 0 : 1])}: </span><span><b>${esc(i.jugador)}${parcial ? ` <span class="parcial">${parcial}</span>` : ""}</b>${nota ? `<small>${esc(nota)}</small>` : ""}</span></div></li>`;
}

function resumen(d: Detalle, equipos: [string, string], ficha: [string, string][], sinEmpezar: boolean): string {
  const datos: [string, string][] = [...ficha];
  if (d.sede) datos.push(["Estadio", d.sede]);
  if (d.publico) datos.push(["Público", d.publico.toLocaleString("es")]);
  const g = { l: 0, v: 0 };
  const parcial = (i: Incidencia) => (i.tipo === "gol" ? (g[i.lado]++, `${g.l}–${g.v}`) : "");
  const inc = d.incidencias.length
    ? `${lados(equipos)}<ol class="incidencias" aria-label="Goles, tarjetas y cambios">${d.incidencias.map((i) => filaIncidencia(i, equipos, parcial(i))).join("")}</ol>`
    : `<p class="aviso hueco">${sinEmpezar ? "Aquí verás los goles, las tarjetas y los cambios cuando empiece." : "ESPN no tiene incidencias de este partido."}</p>`;
  return `${d.penales ? `<p class="tanda">Penales: ${d.penales[0]}–${d.penales[1]}</p>` : ""}${inc}<dl class="ficha">${datos.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
}

function estadisticas(d: Detalle, equipos: [string, string]): string {
  return `${lados(equipos)}<dl class="stats">${d.estadisticas
    .map((s) => {
      const total = s.l + s.v;
      const pct = total ? (s.l / total) * 100 : 50;
      const u = s.pct ? "%" : "";
      const n = (x: number) => `${Math.round(x)}${u}`;
      return `<div class="stat"><dt>${s.nombre}</dt><dd class="${s.l > s.v ? "mas" : ""}">${n(s.l)}</dd><dd class="${s.v > s.l ? "mas" : ""}">${n(s.v)}</dd><i class="barra" aria-hidden="true" style="--p:${pct.toFixed(1)}%"></i></div>`;
    })
    .join("")}</dl>`;
}

function columna(a: Alineacion, equipo: string): string {
  const js = (l: Alineacion["titulares"], cambio: string) =>
    `<ul>${l.map((j) => `<li><span class="dor">${esc(j.dorsal)}</span><span>${esc(j.nombre)}</span>${j.cambio ? `<span class="cam">${cambio}</span>` : ""}</li>`).join("")}</ul>`;
  return `<section class="once"><h3>${esc(equipo)}${a.formacion ? `<small>${esc(a.formacion)}</small>` : ""}</h3>${js(a.titulares, "Sale")}${a.suplentes.length ? `<h4>Suplentes</h4>${js(a.suplentes, "Entra")}` : ""}</section>`;
}

function tabla(d: Detalle, ids: [string, string]): string {
  return d.tabla
    .map(
      (g) =>
        `<table class="tabla">${g.nombre ? `<caption>${esc(g.nombre)}</caption>` : ""}<thead><tr><th scope="col"><abbr title="Posición">#</abbr></th><th scope="col">Equipo</th><th scope="col"><abbr title="Partidos jugados">PJ</abbr></th><th scope="col"><abbr title="Diferencia de goles">DG</abbr></th><th scope="col"><abbr title="Puntos">Pts</abbr></th></tr></thead><tbody>${g.filas
          .map((f) => `<tr${ids.includes(f.id) ? ' class="juega"' : ""}><td>${esc(f.pos)}</td><th scope="row">${esc(f.equipo)}</th><td>${esc(f.pj)}</td><td>${esc(f.dg)}</td><td>${esc(f.pts)}</td></tr>`)
          .join("")}</tbody></table>`,
    )
    .join("");
}

export interface VistaDetalle {
  /** Nombre de la liga: título de la hoja. */
  liga: string;
  /** Marcador ya pintado por la portada (mismos colores y placa). */
  marcador: string;
  equipos: [string, string];
  ids: [string, string];
  /** Filas propias de la ficha: competición, fecha. */
  ficha: [string, string][];
  sinEmpezar: boolean;
  /** Variables CSS con los colores de los dos clubes. */
  estilo: string;
  /** `null` mientras carga. */
  datos: Detalle | null;
  error: boolean;
  /** «HH:MM» de la copia mostrada si ESPN falla. */
  sinActualizar: string | null;
  pestana: PestanaDetalle;
}

export function htmlDetalle(v: VistaDetalle): string {
  const d = v.datos;
  let cuerpo: string;
  if (!d)
    cuerpo = v.error
      ? `<div class="error" role="alert"><p>No se pudo cargar el detalle del partido.</p><button type="button" data-a="reintentar">Reintentar</button></div>`
      : `<div class="cargando" role="status"><span class="sr">Cargando el detalle…</span>${'<div class="esq mini"></div>'.repeat(5)}</div>`;
  else {
    const ps = pestanasDe(d);
    const p = ps.includes(v.pestana) ? v.pestana : "resumen";
    const tabs = ps.length > 1
      ? `<div class="tabs-aj" role="tablist" aria-label="Detalle del partido">${ps.map((x) => `<button type="button" role="tab" id="tab-det-${x}" data-det="${x}" aria-controls="det-panel" aria-selected="${x === p}" tabindex="${x === p ? 0 : -1}">${NOMBRES[x]}</button>`).join("")}</div>`
      : "";
    const html = p === "resumen" ? resumen(d, v.equipos, v.ficha, v.sinEmpezar) : p === "estadisticas" ? estadisticas(d, v.equipos) : p === "tabla" ? tabla(d, v.ids) : `<div class="onces">${columna(d.alineaciones!.l, v.equipos[0])}${columna(d.alineaciones!.v, v.equipos[1])}</div>`;
    cuerpo = `${tabs}<div id="det-panel"${tabs ? ` role="tabpanel" aria-labelledby="tab-det-${p}"` : ""}>${html}</div>`;
  }
  const viejo = v.sinActualizar ? `<p class="aviso sinact" role="status">Sin actualizar desde ${v.sinActualizar}</p>` : "";
  return `<div class="hoja-in" style="${esc(v.estilo)}"><div class="asa" aria-hidden="true"></div><div class="cab-aj"><h2 id="t-detalle">${esc(v.liga)}</h2><button type="button" data-a="cerrar" id="det-cerrar" class="listo">Cerrar</button></div>${v.marcador}${viejo}${cuerpo}</div>`;
}
