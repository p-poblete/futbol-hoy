import { cambioDeDia, fechasAPedir, proximaPeticion } from "../lib/actualizar";
import { LISTA_INICIAL } from "../lib/catalogo";
import { colorearCartel, fondosBase } from "../lib/colores";
import { fechaLocal, horaLocal, resolverZona, sumarDias } from "../lib/dia";
import { placa } from "../lib/formato";
import { agruparDia, calcularPortada, type Grupo, type Item, type Seccion } from "../lib/portada";
import type { Partido } from "../lib/tipos";
import { ajusteGuardado, analizarEscudo } from "./escudos";

type Pestana = "ayer" | "hoy" | "manana";
interface Dia {
  partidos: Partido[];
  actualizado: number;
}

// «Mis ligas» y «Mis equipos» editables llegan en el corte 2.
const MIS_LIGAS = LISTA_INICIAL;
const MIS_EQUIPOS: string[] = [];

const zona = resolverZona(Intl.DateTimeFormat().resolvedOptions().timeZone).zona;
const dias = new Map<string, Dia>();
const abiertos = new Set<string>();
const porId = new Map<string, Partido>();
let pestana: Pestana = "hoy";
let hoy = fechaLocal(Date.now(), zona);
let ultimaPeticion = 0;
let ultimoOk: number | null = null;
let fallo = false;
/** Fechas (clave de `necesarias()`) cuya última carga falló sin datos previos. */
let errorClave: string | null = null;
let enCurso = false;
let pendiente = false;
let temporizador: ReturnType<typeof setTimeout> | undefined;
let htmlPrevio = "";

const panel = document.getElementById("panel")!;
const pie = document.getElementById("pie")!;
const botones = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function fechaDe(p: Pestana): string {
  return p === "ayer" ? sumarDias(hoy, -1) : p === "manana" ? sumarDias(hoy, 1) : hoy;
}
function necesarias(): string[] {
  return pestana === "hoy" ? [sumarDias(hoy, -1), hoy, sumarDias(hoy, 1)] : [fechaDe(pestana)];
}
const claveActual = () => necesarias().join(",");
const hayError = () => errorClave === claveActual();
const todos = () => [...dias.values()].flatMap((d) => d.partidos);
const aPedir = () => fechasAPedir(necesarias(), (f) => dias.get(f)?.actualizado, Date.now());

// ---------- Datos ----------

const textoNoVacio = (v: unknown) => typeof v === "string" && v !== "";
function equipoValido(e: any): boolean {
  return !!e && textoNoVacio(e.id) && textoNoVacio(e.nombre);
}
function partidoValido(p: any): boolean {
  return (
    !!p &&
    textoNoVacio(p.id) &&
    typeof p.inicio === "string" &&
    !Number.isNaN(Date.parse(p.inicio)) &&
    !!p.estado &&
    typeof p.estado.apartado === "string" &&
    equipoValido(p.local) &&
    equipoValido(p.visitante)
  );
}

async function pedirDia(fecha: string): Promise<Dia> {
  const r = await fetch(`/api/partidos?fecha=${fecha}&zona=${encodeURIComponent(zona)}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = (await r.json()) as { partidos?: unknown; actualizado?: unknown };
  const actualizado = Date.parse(String(j.actualizado));
  if (!Array.isArray(j.partidos) || Number.isNaN(actualizado) || !j.partidos.every(partidoValido))
    throw new Error("respuesta inesperada");
  return { partidos: j.partidos as Partido[], actualizado };
}

/** Si cambió el día local, actualiza `hoy` y descarta días viejos. */
function comprobarDia(): boolean {
  const ahora = Date.now();
  if (!cambioDeDia(hoy, ahora, zona)) return false;
  hoy = fechaLocal(ahora, zona);
  const minimo = sumarDias(hoy, -1);
  for (const f of dias.keys()) if (f < minimo) dias.delete(f);
  return true;
}

/** `forzar`: pide todas las fechas necesarias (sondeo); si no, solo las ausentes o de más de 60 s. */
async function pedir(forzar = false): Promise<void> {
  if (enCurso) {
    pendiente = true;
    return;
  }
  enCurso = true;
  comprobarDia();
  const necesitadas = necesarias();
  const clave = necesitadas.join(",");
  const fechas = forzar ? necesitadas : aPedir();
  // Solo una petición completa reinicia el reloj del sondeo; una parcial (p. ej. al cambiar
  // de pestaña) no debe retrasar el refresco de los días en vivo.
  if (fechas.length === necesitadas.length) ultimaPeticion = Date.now();
  try {
    const res = await Promise.all(fechas.map(pedirDia));
    fechas.forEach((f, i) => dias.set(f, res[i]!));
    ultimoOk = Date.now();
    fallo = false;
    if (errorClave === clave) errorClave = null;
  } catch {
    if (necesitadas.every((f) => dias.has(f))) fallo = true;
    else errorClave = clave;
  } finally {
    enCurso = false;
  }
  programar();
  try {
    render();
  } finally {
    if (pendiente) {
      pendiente = false;
      void pedir();
    }
  }
}

function programar(): void {
  clearTimeout(temporizador);
  const ahora = Date.now();
  const en = hayError() ? ultimaPeticion + 30_000 : proximaPeticion(todos(), ahora, ultimaPeticion, zona);
  temporizador = setTimeout(() => void pedir(true), Math.min(Math.max(en - ahora, 0), 2 ** 31 - 1));
}

// ---------- Vista ----------

function escudo(e: Partido["local"]): string {
  const siglas = `<span class="esc siglas">${esc(e.abreviatura)}</span>`;
  if (!e.logo) return siglas;
  return `<img class="esc" crossorigin="anonymous" width="72" height="72" src="${esc(e.logo)}" alt="" data-siglas="${esc(e.abreviatura)}">`;
}

function estilo(p: Partido, base = fondosBase(p.local, p.visitante)): string {
  const c = colorearCartel(
    p.local,
    p.visitante,
    ajusteGuardado(p.local.id, base.l),
    ajusteGuardado(p.visitante.id, base.v),
  );
  return `--cl:${c.l};--cv:${c.v};--tl:${c.tl};--tv:${c.tv}`;
}

function mitad(e: Partido["local"], lado: "l" | "v", base: string, favorito: boolean): string {
  const pend = e.logo && !ajusteGuardado(e.id, base) ? ` data-base="${base}" data-eq="${esc(e.id)}"` : "";
  return `<div class="eq ${lado}"${pend}>${escudo(e)}<span class="nom">${esc(e.nombre)}${favorito ? " ★" : ""}</span></div>`;
}

function cartel(i: Item, ahora: number): string {
  const p = i.partido;
  porId.set(p.id, p);
  const base = fondosBase(p.local, p.visitante);
  const pl = placa(p, ahora, zona);
  const fin = p.estado.apartado === "finalizado" ? " fin" : "";
  const nota = i.empezoAyer ? " · Empezó ayer" : "";
  const etiqueta = pl.etiqueta
    ? `<span class="${pl.vivo ? "vivo-tag" : "falta"}">${esc(pl.etiqueta)}</span>`
    : "";
  const favL = MIS_EQUIPOS.includes(p.local.id);
  const favV = MIS_EQUIPOS.includes(p.visitante.id);
  return `<article class="p${fin}" data-id="${esc(p.id)}" style="${estilo(p, base)}"><span class="liga">${esc(p.ligaNombre)}${nota}</span><div class="caja">${mitad(p.local, "l", base.l, favL)}<div class="centro"><span class="${pl.marcador ? "marcador" : "hora"}">${esc(pl.principal)}</span>${etiqueta}</div>${mitad(p.visitante, "v", base.v, favV)}</div></article>`;
}

const items = (gs: Grupo[]) => gs.flatMap((g) => g.items);

function verMas(clave: string, lista: Item[], ahora: number): string {
  if (lista.length === 0) return "";
  const n = lista.length;
  return `<details class="mas" data-clave="${clave}"${abiertos.has(clave) ? " open" : ""}><summary>Ver ${n} partido${n === 1 ? "" : "s"} más de otras ligas</summary>${lista.map((i) => cartel(i, ahora)).join("")}</details>`;
}

function apartado(clave: string, titulo: string, lista: Item[], mas: Item[], ahora: number): string {
  if (lista.length === 0 && mas.length === 0) return "";
  return `<section aria-labelledby="t-${clave}"><h2 class="apartado" id="t-${clave}">${esc(titulo)}</h2>${lista.map((i) => cartel(i, ahora)).join("")}${verMas(clave, mas, ahora)}</section>`;
}

function seccion(clave: string, titulo: string, s: Seccion, ahora: number): string {
  return apartado(clave, titulo, items(s.grupos), items(s.verMas), ahora);
}

function vistaHoy(ahora: number): string {
  const portada = calcularPortada(todos(), MIS_LIGAS, MIS_EQUIPOS, ahora, zona);
  const b = portada.paraVerAhora;
  const titulo = b.etiqueta ?? "Para ver ahora";
  const ahoraHtml =
    b.nivel === 4
      ? `<section aria-labelledby="t-ahora"><h2 class="apartado" id="t-ahora">${titulo}</h2><p class="aviso">${esc(b.mensaje ?? "")}</p></section>`
      : apartado("ahora", titulo, b.items, b.verMas, ahora);
  return ahoraHtml + seccion("tarde", "Más tarde", portada.masTarde, ahora) + seccion("fin", "Finalizados", portada.finalizados, ahora);
}

function vistaOtroDia(ahora: number): string {
  const s = agruparDia(todos(), fechaDe(pestana), MIS_LIGAS, MIS_EQUIPOS, zona);
  const lista = items(s.grupos);
  const mas = items(s.verMas);
  if (lista.length === 0 && mas.length === 0) return `<h2 class="sr">${pestana === "ayer" ? "Ayer" : "Mañana"}</h2><p class="aviso">No hay partidos este día.</p>`;
  return `<h2 class="sr">${pestana === "ayer" ? "Ayer" : "Mañana"}</h2>${lista.map((i) => cartel(i, ahora)).join("")}${verMas("dia", mas, ahora)}`;
}

const esqueleto = `<div class="esq titulo"></div>${'<div class="esq"></div>'.repeat(3)}`;

function render(): void {
  const ahora = Date.now();
  porId.clear();
  const listo = necesarias().every((f) => dias.has(f));
  const error = !listo && hayError();
  let html: string;
  if (listo) html = pestana === "hoy" ? vistaHoy(ahora) : vistaOtroDia(ahora);
  else if (error)
    html = `<div class="error" role="alert"><p>No se pudieron cargar los partidos.</p><button type="button" id="reintentar">Reintentar</button></div>`;
  else html = esqueleto;
  panel.setAttribute("aria-busy", String(!listo && !error));
  const hora = (ms: number) => horaLocal(ms, zona);
  const datos = necesarias().map((f) => dias.get(f)?.actualizado);
  const minimo = datos.every((d) => d !== undefined) ? Math.min(...(datos as number[])) : null;
  pie.innerHTML =
    `<span>Fuente: ESPN${minimo !== null ? ` · actualizado ${hora(minimo)}` : ""}</span>` +
    (fallo && ultimoOk !== null ? `<span class="sinact" role="status">Sin actualizar desde ${hora(ultimoOk)}</span>` : "");
  if (html !== htmlPrevio) {
    htmlPrevio = html;
    panel.innerHTML = html;
    document.getElementById("reintentar")?.addEventListener("click", () => {
      errorClave = null;
      render();
      void pedir();
    });
    revisarEscudos();
  }
}

// ---------- Escudos ----------

function cambiarASiglas(img: HTMLImageElement): void {
  const s = document.createElement("span");
  s.className = "esc siglas";
  s.textContent = img.dataset.siglas ?? "";
  img.replaceWith(s);
}

function revisarEscudos(): void {
  for (const img of panel.querySelectorAll<HTMLImageElement>("img.esc")) {
    if (img.complete && !img.naturalWidth) cambiarASiglas(img);
    else img.addEventListener("error", () => cambiarASiglas(img), { once: true });
  }
  for (const eq of panel.querySelectorAll<HTMLElement>(".eq[data-eq]")) {
    const img = eq.querySelector<HTMLImageElement>("img.esc");
    const id = eq.dataset.eq!;
    const base = eq.dataset.base!;
    const art = eq.closest<HTMLElement>(".p")!.dataset.id!;
    if (!img) continue;
    void analizarEscudo(img, id, base).then((nuevo) => {
      const p = porId.get(art);
      const el = panel.querySelector<HTMLElement>(`.p[data-id="${CSS.escape(art)}"]`);
      if (nuevo && p && el) el.setAttribute("style", estilo(p));
    });
  }
}

// ---------- Pestañas y eventos ----------

function seleccionar(p: Pestana, enfocar = false): void {
  pestana = p;
  botones.forEach((b) => {
    const activa = b.dataset.tab === p;
    b.setAttribute("aria-selected", String(activa));
    b.tabIndex = activa ? 0 : -1;
    if (activa && enfocar) b.focus();
  });
  panel.setAttribute("aria-labelledby", `tab-${p}`);
  panel.classList.remove("fade");
  void panel.offsetWidth;
  panel.classList.add("fade");
  htmlPrevio = "";
  const hayQuePedir = aPedir().length > 0;
  if (hayQuePedir) void pedir();
  else programar();
  render();
}

botones.forEach((b, i) => {
  b.addEventListener("click", () => seleccionar(b.dataset.tab as Pestana));
  b.addEventListener("keydown", (e) => {
    const k = e.key;
    const dest = k === "ArrowRight" ? (i + 1) % 3 : k === "ArrowLeft" ? (i + 2) % 3 : k === "Home" ? 0 : k === "End" ? 2 : -1;
    if (dest < 0) return;
    e.preventDefault();
    seleccionar(botones[dest]!.dataset.tab as Pestana, true);
  });
});

panel.addEventListener(
  "toggle",
  (e) => {
    const d = e.target as HTMLDetailsElement;
    const clave = d.dataset.clave;
    if (!clave) return;
    if (d.open) abiertos.add(clave);
    else abiertos.delete(clave);
  },
  true,
);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  const ahora = Date.now();
  const cambio = comprobarDia();
  if (cambio || proximaPeticion(todos(), ahora, ultimaPeticion, zona) <= ahora) void pedir(true);
  else if (aPedir().length > 0) void pedir();
  render();
});

function tick(): void {
  setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
  if (comprobarDia()) void pedir(true);
  programar();
  render();
}

render();
void pedir(true);
setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
