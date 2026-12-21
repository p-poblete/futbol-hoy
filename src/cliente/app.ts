import { cambioDeDia, fechasAPedir, proximaPeticion } from "../lib/actualizar";
import { CATALOGO, LISTA_INICIAL, REGIONES, logoLiga } from "../lib/catalogo";
import { elegirTuEquipo, repartirDia, repartirPortada, type TuEquipo, type Capa, type Capas, type Otras } from "../lib/capas";
import { atenuado, colorearCartel, fondosBase, mitadContraPlaca, textoSobre } from "../lib/colores";
import { fechaLocal, horaLocal, resolverZona, sumarDias } from "../lib/dia";
import { placa } from "../lib/formato";
import { agruparDia, calcularPortada, type Item } from "../lib/portada";
import { buscarEquipos, type EquipoLista } from "../lib/equipos";
import { CLAVE_EQUIPOS, CLAVE_LIGAS, equiposConocidos, escribirEquipos, escribirLigas, leerEquipos, leerLigas, moverA } from "../lib/preferencias";
import type { Partido } from "../lib/tipos";
import { ajusteGuardado, analizarEscudo } from "./escudos";

type Pestana = "ayer" | "hoy" | "manana";
interface Dia {
  partidos: Partido[];
  actualizado: number;
}

function cargarLigas(): string[] {
  try {
    return leerLigas(localStorage.getItem(CLAVE_LIGAS));
  } catch {
    return [...LISTA_INICIAL];
  }
}
let MIS_LIGAS = cargarLigas();
function cargarEquipos(): string[] {
  try {
    return leerEquipos(localStorage.getItem(CLAVE_EQUIPOS));
  } catch {
    return [];
  }
}
let MIS_EQUIPOS = cargarEquipos();

let zona = resolverZona(Intl.DateTimeFormat().resolvedOptions().timeZone).zona;
const dias = new Map<string, Dia>();
const abiertos = new Set<string>();
/** Días cuyo «Otras ligas» ya se abrió solo por estar vacío (spec §3.7): después manda el usuario. */
const vacioAbierto = new Set<string>();
const porId = new Map<string, Partido>();
let pestana: Pestana = "hoy";
let hoy = fechaLocal(Date.now(), zona);
let ultimaPeticion = 0;
/** Fechas con datos previos cuya última recarga falló (el aviso depende del día visible). */
const fallidas = new Set<string>();
/** Fechas (clave de `necesarias()`) cuya última carga falló sin datos previos. */
let errorClave: string | null = null;
let enCurso = false;
let pendiente = false;
let temporizador: ReturnType<typeof setTimeout> | undefined;
let htmlPrevio = "";

const panel = document.getElementById("panel")!;
const pie = document.getElementById("pie")!;
const botones = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
const marca = document.getElementById("marca")!;

/** Fecha corta («vie 19») de cada pestaña, en la zona del usuario; solo toca el DOM si cambia. */
let fechasPintadas = "";
function pintarFechas(): void {
  const clave = `${zona}|${hoy}`;
  if (clave === fechasPintadas) return;
  fechasPintadas = clave;
  const fmt = new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", timeZone: "UTC" });
  for (const b of botones) {
    const f = sumarDias(hoy, b.dataset.tab === "ayer" ? -1 : b.dataset.tab === "manana" ? 1 : 0);
    const el = b.querySelector(".fecha");
    if (el) el.textContent = fmt.format(new Date(`${f}T12:00:00Z`)).replace(".", "");
  }
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const svg = (cuerpo: string, extra = "") =>
  `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.5"${extra}>${cuerpo}</svg>`;
const ICONO = {
  mover: svg('<g fill="currentColor" stroke="none"><rect x="7" y="4" width="4" height="4"/><rect x="13" y="4" width="4" height="4"/><rect x="7" y="10" width="4" height="4"/><rect x="13" y="10" width="4" height="4"/><rect x="7" y="16" width="4" height="4"/><rect x="13" y="16" width="4" height="4"/></g>'),
  quitar: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  anadir: svg('<path d="M12 4v16M4 12h16"/>'),
  estrella: svg('<path d="m12 2.5 2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" fill="currentColor" stroke="none"/>', ' class="fav"'),
};

/** Logos del CDN de ESPN a tamaño de pantalla (×2) con el combinador; otras URL quedan igual. */
function reducido(url: string, px: number): string {
  const m = /^https:\/\/a\.espncdn\.com(\/i\/[^?]+\.png)$/.exec(url);
  return m ? `https://a.espncdn.com/combiner/i?img=${m[1]}&w=${px * 2}&h=${px * 2}` : url;
}

/** `fondoClaro`: el logo va sobre una teja clara (ajustes), así que no se cambia a la variante oscura. */
function logoDeLiga(slug: string, px: number, fondoClaro = false): string {
  const claro = logoLiga(slug, px * 2);
  if (!claro) return "";
  if (fondoClaro) return `<img class="lg" src="${esc(claro)}" width="${px}" height="${px}" alt="" loading="lazy">`;
  return `<picture class="lg"><source media="(prefers-color-scheme: dark)" srcset="${esc(logoLiga(slug, px * 2, true)!)}"><img src="${esc(claro)}" width="${px}" height="${px}" alt="" loading="lazy"></picture>`;
}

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

async function pedirDia(fecha: string): Promise<Dia & { zona?: string }> {
  const r = await fetch(`/api/partidos?fecha=${fecha}&zona=${encodeURIComponent(zona)}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = (await r.json()) as { partidos?: unknown; actualizado?: unknown; zona?: unknown };
  const actualizado = Date.parse(String(j.actualizado));
  if (!Array.isArray(j.partidos) || Number.isNaN(actualizado) || !j.partidos.every(partidoValido))
    throw new Error("respuesta inesperada");
  return { partidos: j.partidos as Partido[], actualizado, zona: textoNoVacio(j.zona) ? (j.zona as string) : undefined };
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
  const res = await Promise.allSettled(fechas.map(pedirDia));
  const zonaServidor = res.flatMap((r) => (r.status === "fulfilled" && r.value.zona ? [r.value.zona] : []))[0];
  if (zonaServidor && zonaServidor !== zona) {
    // El servidor corrigió/normalizó la zona: se usa para días y horas y se recarga todo.
    zona = zonaServidor;
    hoy = fechaLocal(Date.now(), zona);
    dias.clear();
    fallidas.clear();
    pendiente = true;
  } else {
    fechas.forEach((f, i) => {
      const r = res[i]!;
      if (r.status === "fulfilled") {
        dias.set(f, { partidos: r.value.partidos, actualizado: r.value.actualizado });
        fallidas.delete(f);
      } else if (dias.has(f)) fallidas.add(f);
    });
    if (necesitadas.every((f) => dias.has(f))) {
      if (errorClave === clave) errorClave = null;
    } else if (res.some((r) => r.status === "rejected")) errorClave = clave;
  }
  enCurso = false;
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
  return `<img class="esc" crossorigin="anonymous" width="56" height="56" loading="lazy" src="${esc(reducido(e.logo, 56))}" alt="" data-siglas="${esc(e.abreviatura)}">`;
}

const oscuro = matchMedia("(prefers-color-scheme: dark)");

function colores(p: Partido, base = fondosBase(p.local, p.visitante)) {
  const c = colorearCartel(
    p.local,
    p.visitante,
    ajusteGuardado(p.local.id, base.l),
    ajusteGuardado(p.visitante.id, base.v),
  );
  // La placa es fija; si una mitad se le parece, se cambia la mitad (spec §3.2).
  const pl = oscuro.matches ? "#efefea" : "#111111";
  const l = mitadContraPlaca(c.l, pl);
  const v = mitadContraPlaca(c.v, pl);
  return { l, v, tl: l === c.l ? c.tl : textoSobre(l), tv: v === c.v ? c.tv : textoSobre(v) };
}

function estilo(p: Partido, base = fondosBase(p.local, p.visitante)): string {
  const c = colores(p, base);
  return `--cl:${c.l};--cv:${c.v};--tl:${c.tl};--tv:${c.tv}`;
}

/** Resultado: «l», «v», «e» (empate) o null si el partido no se jugó (aplazado, suspendido, cancelado). */
function ganadorDe(p: Partido): "l" | "v" | "e" | null {
  if (p.estado.etiqueta || p.local.goles === null || p.visitante.goles === null) return null;
  return p.local.goles === p.visitante.goles ? "e" : p.local.goles > p.visitante.goles ? "l" : "v";
}

/** Mini cartel: la mitad perdedora se atenúa solo en el fondo (spec §3.6); el texto se recalcula. */
function estiloMini(p: Partido, base = fondosBase(p.local, p.visitante)): string {
  const c = colores(p, base);
  const g = ganadorDe(p);
  const suelo = oscuro.matches ? "#0f0f0e" : "#efefea";
  const mitad = (lado: "l" | "v") => {
    if (g === "e" || g === lado) return `--c${lado}:${c[lado]};--t${lado}:${c[lado === "l" ? "tl" : "tv"]}`;
    const a = atenuado(c[lado], suelo);
    return `--c${lado}:${a};--t${lado}:${textoSobre(a)}`;
  };
  return `${mitad("l")};${mitad("v")}`;
}

function mitad(e: Partido["local"], lado: "l" | "v", base: string, favorito: boolean, clase = ""): string {
  const pend = e.logo && !ajusteGuardado(e.id, base) ? ` data-base="${base}" data-eq="${esc(e.id)}"` : "";
  return `<div class="eq ${lado}${clase}"${pend}>${escudo(e)}<span class="nom">${esc(e.nombre)}${favorito ? `${ICONO.estrella}<span class="sr">(favorito)</span>` : ""}</span></div>`;
}

export function cartel(i: Item, ahora: number, grande?: { apoyo: string }): string {
  const p = i.partido;
  porId.set(p.id, p);
  const base = fondosBase(p.local, p.visitante);
  const pl = placa(p, ahora, zona);
  const fin = p.estado.apartado === "finalizado" ? " fin" : "";
  const nota = i.empezoAyer ? `<span class="nota">Empezó ayer</span>` : "";
  const etiqueta = pl.etiqueta
    ? `<span class="${pl.vivo ? "vivo-tag" : "falta"}">${esc(pl.etiqueta)}</span>`
    : "";
  const favL = MIS_EQUIPOS.includes(p.local.id);
  const favV = MIS_EQUIPOS.includes(p.visitante.id);
  const apoyo = grande ? `<p class="apoyo">${esc(grande.apoyo)}</p>` : "";
  return `<article class="p${fin}${grande ? " grande" : ""}" data-id="${esc(p.id)}" style="${estilo(p, base)}">${nota}<div class="caja">${mitad(p.local, "l", base.l, favL)}<div class="centro"><span class="${pl.marcador ? "marcador" : "hora"}${/^\d/.test(pl.principal) ? "" : " texto-placa"}">${esc(pl.principal)}</span>${etiqueta}</div>${mitad(p.visitante, "v", base.v, favV)}</div>${apoyo}</article>`;
}

/** «Tu equipo» (spec §3.5): carteles grandes con «Liga · estado» y, si hay, «Después: HH:MM». */
function tuEquipo(t: TuEquipo | null, ahora: number): string {
  if (!t) return "";
  const carteles = t.carteles
    .map(({ item, despues }) => {
      const p = item.partido;
      const pl = placa(p, ahora, zona);
      const estado = p.estado.apartado === "vivo" ? (pl.etiqueta ?? "En vivo") : p.estado.apartado === "finalizado" ? (pl.etiqueta ?? "Final") : horaLocal(Date.parse(p.inicio), zona);
      return cartel(item, ahora, { apoyo: `${p.ligaNombre} · ${estado}${despues ? ` · Después: ${despues}` : ""}` });
    })
    .join("");
  return `<section aria-labelledby="t-tu"><div class="capa-t"><h2 class="apartado" id="t-tu">${esc(t.titulo)}</h2></div>${carteles}</section>`;
}

/** Resultado en 44 px (spec §3.6): ganador a 700, perdedor atenuado; anunciado como una sola frase. */
function miniCartel(i: Item): string {
  const p = i.partido;
  porId.set(p.id, p);
  const base = fondosBase(p.local, p.visitante);
  const g = ganadorDe(p);
  const cl = (lado: "l" | "v") => (g === lado ? " gan" : g === "e" ? "" : " perd");
  const centro = g === null ? `<span class="falta">${esc(p.estado.etiqueta ?? "")}</span>` : `<span class="marcador">${p.local.goles}–${p.visitante.goles}</span>`;
  const aria =
    g === null
      ? `${p.local.nombre} contra ${p.visitante.nombre}, ${(p.estado.etiqueta ?? "sin resultado").toLowerCase()}`
      : `${p.local.nombre} ${p.local.goles}, ${p.visitante.nombre} ${p.visitante.goles}, final`;
  return `<article class="p mini" role="img" aria-label="${esc(aria)}" data-id="${esc(p.id)}" style="${estiloMini(p, base)}"><div class="caja">${mitad(p.local, "l", base.l, false, cl("l"))}<div class="centro">${centro}</div>${mitad(p.visitante, "v", base.v, false, cl("v"))}</div></article>`;
}

/** Carteles con un solo encabezado por liga: agrupa los partidos seguidos de la misma liga, sin cambiar el orden. */
function carteles(lista: Item[], ahora: number, mini = false): string {
  const tramos: Item[][] = [];
  for (const i of lista) {
    const t = tramos.at(-1);
    if (t && t[0]!.partido.ligaNombre === i.partido.ligaNombre) t.push(i);
    else tramos.push([i]);
  }
  return tramos
    .map((t) => {
      const p = t[0]!.partido;
      return `<div class="grupo"><h3 class="liga">${logoDeLiga(p.ligaSlug, 20)}${esc(p.ligaNombre)}</h3>${t.map((i) => (mini ? miniCartel(i) : cartel(i, ahora))).join("")}</div>`;
    })
    .join("");
}

function capa(clave: string, c: Capa | null, ahora: number, opciones: { mini?: boolean; punto?: boolean } = {}): string {
  if (!c) return "";
  const punto = opciones.punto ? `<i class="punto" aria-hidden="true"></i>` : "";
  return `<section aria-labelledby="t-${clave}"><div class="capa-t"><h2 class="apartado" id="t-${clave}">${punto}${esc(c.titulo)}</h2><span class="cuenta">${esc(c.contador)}</span></div>${carteles(c.items, ahora, opciones.mini)}</section>`;
}

function otras(o: Otras | null, clave: string, abrir: boolean, ahora: number): string {
  if (!o) return "";
  const sub = (t: string, lista: Item[], mini = false) => (lista.length ? `<p class="subcapa">${t}</p>${carteles(lista, ahora, mini)}` : "");
  return `<details class="mas otras" data-clave="${clave}"${abrir ? " open" : ""}><summary><span>Otras ligas</span><span class="res">${esc(o.resumen)}</span></summary>${sub("En vivo", o.enVivo)}${sub("Próximos", o.proximos)}${sub("Resultados", o.resultados, true)}</details>`;
}

/** Pinta las tres capas y «Otras ligas»; en día vacío, abre Otras ligas la primera vez. */
function capas(c: Capas, fecha: string, ahora: number, tu: TuEquipo | null = null): string {
  const clave = `otras-${fecha}`;
  if (c.vacio && c.otras && !vacioAbierto.has(fecha)) {
    vacioAbierto.add(fecha);
    abiertos.add(clave);
  }
  const arriba =
    (c.mensaje !== null ? `<p class="mensaje">${esc(c.mensaje)}</p>` : "") + capa("vivo", c.enVivo, ahora, { punto: true }) + capa("prox", c.proximos, ahora);
  const vacio = c.vacio ? `<p class="aviso vacio">No hay partidos de tus ligas este día</p>` : "";
  return tuEquipo(tu, ahora) + arriba + vacio + capa("res", c.resultados, ahora, { mini: true }) + otras(c.otras, clave, abiertos.has(clave), ahora);
}

function vistaHoy(ahora: number): string {
  const portada = calcularPortada(todos(), MIS_LIGAS, MIS_EQUIPOS, ahora, zona);
  const tu = elegirTuEquipo(portada, MIS_EQUIPOS, zona);
  return capas(repartirPortada(portada, { excluir: tu?.ids, hayTuEquipo: !!tu }), portada.fecha, ahora, tu);
}

function vistaOtroDia(ahora: number): string {
  const fecha = fechaDe(pestana);
  const s = agruparDia(todos(), fecha, MIS_LIGAS, MIS_EQUIPOS, zona);
  return `<h2 class="sr">${pestana === "ayer" ? "Ayer" : "Mañana"}</h2>${capas(repartirDia(s, pestana === "manana" ? "mañana" : ""), fecha, ahora)}`;
}

const esqueleto = `<div class="esq titulo"></div>${'<div class="esq"></div>'.repeat(2)}${'<div class="esq mini"></div>'.repeat(3)}`;

function render(): void {
  const ahora = Date.now();
  porId.clear();
  const listo = necesarias().every((f) => dias.has(f));
  const error = !listo && hayError();
  let html: string;
  if (listo) html = pestana === "hoy" ? vistaHoy(ahora) : vistaOtroDia(ahora);
  else if (error)
    html = `<div class="error" role="alert"><p>No se pudieron cargar los partidos. Comprueba la conexión.</p><button type="button" id="reintentar">Reintentar</button></div>`;
  else html = esqueleto;
  panel.setAttribute("aria-busy", String(!listo && !error));
  pintarFechas();
  marca.classList.toggle("hay-vivo", todos().some((p) => p.estado.apartado === "vivo"));
  const hora = (ms: number) => horaLocal(ms, zona);
  const datos = necesarias().map((f) => dias.get(f)?.actualizado);
  const minimo = datos.every((d) => d !== undefined) ? Math.min(...(datos as number[])) : null;
  const focoAct = document.activeElement?.id === "actualizar";
  pie.innerHTML =
    `<span>ESPN${minimo !== null ? ` · actualizado ${hora(minimo)}` : ""}</span>` +
    (minimo !== null && necesarias().some((f) => fallidas.has(f))
      ? `<span class="sinact" role="status">Sin actualizar desde ${hora(minimo)}</span>`
      : "") +
    `<button type="button" class="act" id="actualizar">Actualizar</button>`;
  if (focoAct) document.getElementById("actualizar")?.focus();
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

/** Logos pequeños (ligas, filas de ajustes): si fallan, se quitan sin dejar hueco roto. */
function quitarLogosRotos(raiz: ParentNode): void {
  for (const img of raiz.querySelectorAll<HTMLImageElement>(".lg img, img.lg")) {
    const quitar = () => (img.closest(".lg") ?? img).classList.add("roto");
    if (img.complete && !img.naturalWidth && img.src) quitar();
    else img.addEventListener("error", quitar, { once: true });
  }
}

export function revisarEscudos(raiz: ParentNode = panel): void {
  quitarLogosRotos(raiz);
  for (const img of raiz.querySelectorAll<HTMLImageElement>("img.esc")) {
    if (img.complete && !img.naturalWidth) cambiarASiglas(img);
    else img.addEventListener("error", () => cambiarASiglas(img), { once: true });
  }
  for (const eq of raiz.querySelectorAll<HTMLElement>(".eq[data-eq]")) {
    const img = eq.querySelector<HTMLImageElement>("img.esc");
    const id = eq.dataset.eq!;
    const base = eq.dataset.base!;
    const el = eq.closest<HTMLElement>(".p")!;
    const art = el.dataset.id!;
    if (!img) continue;
    void analizarEscudo(img, id, base).then((nuevo) => {
      const p = porId.get(art);
      if (nuevo && p && el) el.setAttribute("style", el.classList.contains("mini") ? estiloMini(p) : estilo(p));
    });
  }
}

// ---------- Mis ligas ----------

const ajustes = document.getElementById("ajustes") as HTMLDialogElement;
const abrirAjustes = document.getElementById("abrir-ajustes") as HTMLButtonElement;
const nombreLiga = (id: string) => CATALOGO.find((c) => c.id === id)?.nombre ?? id;

function guardarLigas(nuevas: string[]): void {
  MIS_LIGAS = nuevas;
  try {
    localStorage.setItem(CLAVE_LIGAS, escribirLigas(nuevas));
  } catch {
    /* sin almacenamiento: el cambio vale solo en esta sesión */
  }
  htmlPrevio = "";
  renderAjustes();
  render();
}

// ---------- Mis equipos ----------

let listaEquipos: EquipoLista[] | null = null;
let ligasFallidas: string[] = [];
let estadoEquipos: "cerrado" | "cargando" | "listo" | "error" = "cerrado";
let consulta = "";

function guardarEquipos(nuevos: string[]): void {
  MIS_EQUIPOS = nuevos;
  try {
    localStorage.setItem(CLAVE_EQUIPOS, escribirEquipos(nuevos));
  } catch {
    /* sin almacenamiento: el cambio vale solo en esta sesión */
  }
  htmlPrevio = "";
  render();
}

async function abrirBuscador(): Promise<void> {
  if (estadoEquipos === "cargando") return;
  if (listaEquipos) {
    estadoEquipos = "listo";
    renderEquipos();
    return;
  }
  estadoEquipos = "cargando";
  renderEquipos();
  try {
    const r = await fetch("/api/equipos");
    const j = await r.json();
    if (!r.ok || !Array.isArray(j?.equipos)) throw new Error();
    listaEquipos = (j.equipos as EquipoLista[]).filter((e) => typeof e?.id === "string" && typeof e?.nombre === "string");
    ligasFallidas = Array.isArray(j.ligasFallidas) ? j.ligasFallidas.filter((x: unknown): x is string => typeof x === "string") : [];
    estadoEquipos = "listo";
  } catch {
    estadoEquipos = "error";
  }
  renderEquipos();
  ajustes.querySelector<HTMLElement>(estadoEquipos === "listo" ? "#q-equipo" : "button[data-a='eq-abre']")?.focus();
}

const MAX_RESULTADOS = 30;

const boton = (a: string, id: string, etiqueta: string, icono: string, extra = "") =>
  `<button type="button" class="ico" data-a="${a}" data-id="${esc(id)}" aria-label="${esc(etiqueta)}"${extra}>${icono}</button>`;
const fila = (logo: string, nombre: string, sub: string, botones: string, extra = "") =>
  `<li${extra}>${logo}<span class="ln">${esc(nombre)}${sub ? `<small>${esc(sub)}</small>` : ""}</span>${botones}</li>`;
const escudoFila = (url?: string) =>
  url ? `<img class="lg" src="${esc(reducido(url, 28))}" width="28" height="28" alt="" loading="lazy">` : `<span class="lg"></span>`;

function htmlResultados(): string {
  if (!listaEquipos) return "";
  const q = consulta.trim();
  if (!q) return "";
  const r = buscarEquipos(listaEquipos, q).filter((e) => !MIS_EQUIPOS.includes(e.id));
  if (!r.length) return `<p class="aviso">Sin resultados para «${esc(q)}».</p>`;
  const items = r
    .slice(0, MAX_RESULTADOS)
    .map((e) => fila(escudoFila(e.escudo), e.nombre, e.liga, boton("eq-anade", e.id, `Añadir ${e.nombre}`, ICONO.anadir)))
    .join("");
  return `<ul class="filas" aria-label="Resultados">${items}</ul>` + (r.length > MAX_RESULTADOS ? `<p class="aviso">Hay más: escribe más letras.</p>` : "");
}

function renderEquipos(): void {
  const cont = ajustes.querySelector("#mis-equipos");
  if (!cont) return;
  const favs = listaEquipos ? equiposConocidos(MIS_EQUIPOS, listaEquipos) : [];
  let html = `<h3 class="bloque" id="t-equipos">Mis equipos</h3><p class="ayuda">Sus partidos salen primero, marcados con ${ICONO.estrella}.</p>`;
  if (listaEquipos) {
    html += favs.length
      ? `<ul class="filas" aria-label="Mis equipos">${favs.map((e) => fila(escudoFila(e.escudo), e.nombre, e.liga, boton("eq-quita", e.id, `Quitar ${e.nombre}`, ICONO.quitar))).join("")}</ul>`
      : `<p class="aviso">Aún no tienes equipos favoritos.</p>`;
  } else if (MIS_EQUIPOS.length) {
    html += `<p class="aviso">Tienes ${MIS_EQUIPOS.length} equipo(s) guardado(s). Abre el buscador para verlos y editarlos.</p>`;
  }
  if (estadoEquipos === "cerrado" || estadoEquipos === "error") {
    html += `<div class="acc"><button type="button" data-a="eq-abre" class="sec">Buscar equipos</button></div>`;
    if (estadoEquipos === "error") html += `<p class="aviso" role="alert">No se pudo cargar la lista de equipos. Inténtalo de nuevo.</p>`;
  } else if (estadoEquipos === "cargando") {
    html += `<p class="aviso" role="status">Cargando equipos…</p>`;
  } else {
    html +=
      `<div class="busca"><label for="q-equipo" class="sr">Buscar equipo</label><input id="q-equipo" type="search" autocomplete="off" value="${esc(consulta)}" aria-controls="res-equipos" placeholder="Busca un equipo"></div>` +
      `<div id="res-equipos" aria-live="polite">${htmlResultados()}</div>` +
      (ligasFallidas.length ? `<p class="aviso">Faltan equipos de: ${esc(ligasFallidas.join(", "))}.</p>` : "");
  }
  cont.innerHTML = html;
  quitarLogosRotos(cont);
}

const anuncio = document.getElementById("anuncio")!;
const anunciar = (t: string) => (anuncio.textContent = t);
/** Liga tomada con el teclado (Espacio) y el orden previo, para Escape. */
let tomada: { id: string; previo: string[] } | null = null;

type PestanaAj = "ligas" | "equipos";
let pestanaAj: PestanaAj = "ligas";

function renderAjustes(foco?: string): void {
  const n = MIS_LIGAS.length;
  const lista = MIS_LIGAS.map((id) => {
    const nom = nombreLiga(id);
    const c = CATALOGO.find((x) => x.id === id)!;
    const t = tomada?.id === id;
    return fila(
      boton("mueve", id, `Mover ${nom}`, ICONO.mover, ` aria-describedby="ayuda-orden" aria-pressed="${t}"`) + (logoDeLiga(c.slugs[0]!, 28, true) || `<span class="lg"></span>`),
      nom,
      "",
      boton("quita", id, `Quitar ${nom}`, ICONO.quitar),
      ` data-id="${id}"${t ? " data-tomada" : ""}`,
    );
  }).join("");
  const filaAnade = (c: (typeof CATALOGO)[number]) =>
    fila(logoDeLiga(c.slugs[0]!, 28, true) || `<span class="lg"></span>`, c.nombre, "", boton("anade", c.id, `Añadir ${c.nombre}`, ICONO.anadir));
  const faltan = CATALOGO.filter((c) => !MIS_LIGAS.includes(c.id));
  const resto = REGIONES.map((r) => ({ r, cs: faltan.filter((c) => c.region === r) }))
    .filter((g) => g.cs.length)
    .map((g) => `<h4 class="sub">${g.r}</h4><ul class="filas" aria-label="Añadir ligas: ${g.r}">${g.cs.map(filaAnade).join("")}</ul>`)
    .join("");
  const tab = (id: PestanaAj, txt: string) =>
    `<button type="button" role="tab" id="tab-aj-${id}" data-aj="${id}" aria-controls="panel-aj" aria-selected="${pestanaAj === id}"${pestanaAj === id ? "" : ' tabindex="-1"'}>${txt}</button>`;
  const ligas =
    `<h3 class="bloque">Mis ligas</h3><p class="ayuda" id="ayuda-orden">Arrastra <span class="ico-inline">${ICONO.mover}</span> para ordenar. Con teclado: Espacio para tomar, flechas para mover, Espacio para soltar.</p>` +
    (n ? `<ol class="filas orden" aria-label="Mis ligas, en orden">${lista}</ol>` : `<p class="aviso">No tienes ligas: todo aparece en «Otras ligas».</p>`) +
    (faltan.length ? `<h3 class="bloque">Añadir</h3>${resto}` : "") +
    `<div class="acc"><button type="button" data-a="reset" class="texto">Restablecer lista inicial</button></div>`;
  ajustes.innerHTML =
    `<div class="hoja-in"><div class="asa" aria-hidden="true"></div>` +
    `<div class="cab-aj"><h2 id="t-ajustes" tabindex="-1">Ajustes</h2><button type="button" data-a="cerrar" class="listo">Listo</button></div>` +
    `<div class="tabs-aj" role="tablist" aria-label="Ajustes">${tab("ligas", "Ligas")}${tab("equipos", "Equipos")}</div>` +
    `<div id="panel-aj" role="tabpanel" aria-labelledby="tab-aj-${pestanaAj}">` +
    (pestanaAj === "ligas" ? ligas : `<section id="mis-equipos" aria-labelledby="t-equipos"></section>`) +
    `</div></div>`;
  quitarLogosRotos(ajustes);
  renderEquipos();
  if (foco) {
    const el = ajustes.querySelector<HTMLElement>(foco);
    (el && !(el as HTMLButtonElement).disabled ? el : ajustes.querySelector<HTMLElement>("button:not(:disabled)"))?.focus();
  }
}

function abrirHoja(): void {
  if (ajustes.open) return;
  pestanaAj = "ligas";
  tomada = null;
  renderAjustes();
  ajustes.showModal();
  abrirAjustes.setAttribute("aria-expanded", "true");
  ajustes.querySelector<HTMLElement>("#tab-aj-ligas")?.focus();
}

abrirAjustes.addEventListener("click", abrirHoja);

// Escape durante el «tomar» con teclado cancela el movimiento, no cierra la hoja.
let escapeDeMovimiento = false;
ajustes.addEventListener("cancel", (e) => {
  if (tomada || escapeDeMovimiento) e.preventDefault();
  escapeDeMovimiento = false;
});

ajustes.addEventListener("close", () => {
  tomada = null;
  abrirAjustes.setAttribute("aria-expanded", "false");
  htmlPrevio = "";
  render();
  abrirAjustes.focus();
});

function cambiarPestanaAj(p: PestanaAj): void {
  if (p === pestanaAj) return;
  pestanaAj = p;
  tomada = null;
  renderAjustes();
  ajustes.querySelector<HTMLElement>(`#tab-aj-${p}`)?.focus();
}

ajustes.addEventListener("keydown", (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[role="tab"][data-aj]');
  if (!t || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
  e.preventDefault();
  cambiarPestanaAj(e.key === "ArrowLeft" || e.key === "Home" ? "ligas" : "equipos");
});

ajustes.addEventListener("input", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id !== "q-equipo") return;
  consulta = t.value;
  const res = ajustes.querySelector("#res-equipos");
  if (res) {
    res.innerHTML = htmlResultados();
    quitarLogosRotos(res);
  }
});

const selMover = (id: string) => `button[data-a="mueve"][data-id="${id}"]`;

ajustes.addEventListener("click", (e) => {
  if (e.target === ajustes) {
    ajustes.close();
    return;
  }
  const tabAj = (e.target as HTMLElement).closest<HTMLElement>('[role="tab"][data-aj]');
  if (tabAj) {
    cambiarPestanaAj(tabAj.dataset.aj as PestanaAj);
    return;
  }
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-a]");
  if (!b) return;
  const id = b.dataset.id ?? "";
  const i = MIS_LIGAS.indexOf(id);
  const l = [...MIS_LIGAS];
  switch (b.dataset.a) {
    case "eq-abre":
      void abrirBuscador();
      return;
    case "eq-anade":
      if (!MIS_EQUIPOS.includes(id)) guardarEquipos([...MIS_EQUIPOS, id]);
      renderEquipos();
      ajustes.querySelector<HTMLElement>("#q-equipo")?.focus();
      return;
    case "eq-quita": {
      const k = MIS_EQUIPOS.indexOf(id);
      if (k < 0) return;
      guardarEquipos(MIS_EQUIPOS.filter((x) => x !== id));
      renderEquipos();
      ajustes.querySelector<HTMLElement>("#mis-equipos ul button, #q-equipo, #mis-equipos button")?.focus();
      return;
    }
    case "quita":
      if (i < 0) return;
      l.splice(i, 1);
      guardarLigas(l);
      renderAjustes(l.length ? `.orden li:nth-child(${Math.min(i + 1, l.length)}) button[data-a="quita"]` : undefined);
      anunciar(`${nombreLiga(id)} quitada.`);
      return;
    case "anade":
      if (i >= 0) return;
      l.push(id);
      guardarLigas(l);
      renderAjustes(selMover(id));
      anunciar(`${nombreLiga(id)} añadida al final.`);
      return;
    case "reset":
      guardarLigas([...LISTA_INICIAL]);
      renderAjustes('button[data-a="reset"]');
      anunciar("Lista inicial restablecida.");
      return;
    case "cerrar":
      ajustes.close();
  }
});

// Ordenar con el teclado: Espacio toma y suelta, flechas mueven, Escape deshace.
ajustes.addEventListener("keydown", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-a="mueve"]');
  if (!b) return;
  const id = b.dataset.id!;
  const nom = nombreLiga(id);
  const pos = () => `posición ${MIS_LIGAS.indexOf(id) + 1} de ${MIS_LIGAS.length}`;
  if (e.key === " " || e.key === "Enter") {
    e.preventDefault();
    if (tomada?.id === id) {
      tomada = null;
      anunciar(`${nom} soltada en la ${pos()}.`);
    } else {
      tomada = { id, previo: [...MIS_LIGAS] };
      anunciar(`${nom} tomada, ${pos()}. Flechas para mover, Espacio para soltar, Escape para cancelar.`);
    }
    renderAjustes(selMover(id));
  } else if (tomada?.id === id && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
    e.preventDefault();
    const j = MIS_LIGAS.indexOf(id) + (e.key === "ArrowUp" ? -1 : 1);
    if (j < 0 || j >= MIS_LIGAS.length) return;
    guardarLigas(moverA(MIS_LIGAS, id, j));
    renderAjustes(selMover(id));
    anunciar(pos());
  } else if (tomada?.id === id && e.key === "Escape") {
    e.preventDefault();
    escapeDeMovimiento = true;
    // Si el navegador no dispara «cancel» (keydown con preventDefault), el aviso no debe quedarse puesto.
    setTimeout(() => (escapeDeMovimiento = false));
    const previo = tomada.previo;
    tomada = null;
    guardarLigas(previo);
    renderAjustes(selMover(id));
    anunciar("Movimiento cancelado.");
  }
});

ajustes.addEventListener("focusout", (e) => {
  // Si el foco sale a otro control (no por re-render, que deja relatedTarget nulo), se suelta.
  const a = e.relatedTarget as HTMLElement | null;
  if (tomada && a && !a.matches(selMover(tomada.id))) {
    tomada = null;
    ajustes.querySelector(".orden [data-tomada]")?.removeAttribute("data-tomada");
    ajustes.querySelector('.orden [aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
  }
});

// Ordenar arrastrando la agarradera: la fila sigue al puntero y las demás le hacen hueco.
let arrastre: { id: string; li: HTMLElement; filas: HTMLElement[]; medios: number[]; desde: number; destino: number; y0: number; alto: number } | null = null;

ajustes.addEventListener("pointerdown", (e) => {
  const g = (e.target as HTMLElement).closest<HTMLElement>('button[data-a="mueve"]');
  if (!g || e.button > 0) return;
  e.preventDefault();
  g.setPointerCapture(e.pointerId);
  const li = g.closest("li")!;
  const filas = [...li.parentElement!.children] as HTMLElement[];
  const medios = filas.map((f) => {
    const r = f.getBoundingClientRect();
    return r.top + r.height / 2;
  });
  const desde = filas.indexOf(li);
  tomada = null;
  arrastre = { id: g.dataset.id!, li, filas, medios, desde, destino: desde, y0: e.clientY, alto: li.getBoundingClientRect().height };
  li.dataset.arrastre = "";
  ajustes.classList.add("ordenando");
});

ajustes.addEventListener("pointermove", (e) => {
  if (!arrastre) return;
  const { li, filas, medios, desde, y0, alto } = arrastre;
  const dy = e.clientY - y0;
  li.style.translate = `0 ${dy}px`;
  const centro = medios[desde]! + dy;
  const d = medios.filter((m, k) => k !== desde && m < centro).length;
  arrastre.destino = d;
  filas.forEach((f, k) => {
    if (f === li) return;
    const sube = desde < k && k <= d;
    const baja = d <= k && k < desde;
    f.style.translate = sube ? `0 ${-alto}px` : baja ? `0 ${alto}px` : "";
  });
});

function terminarArrastre(guardar: boolean): void {
  if (!arrastre) return;
  const { id, filas, desde, destino } = arrastre;
  arrastre = null;
  ajustes.classList.remove("ordenando");
  filas.forEach((f) => {
    f.style.translate = "";
    delete f.dataset.arrastre;
  });
  if (!guardar || destino === desde) return;
  guardarLigas(moverA(MIS_LIGAS, id, destino));
  renderAjustes(selMover(id));
  anunciar(`${nombreLiga(id)} en la posición ${destino + 1} de ${MIS_LIGAS.length}.`);
}
ajustes.addEventListener("pointerup", () => terminarArrastre(true));
ajustes.addEventListener("pointercancel", () => terminarArrastre(false));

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

pie.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).closest("#actualizar")) void pedir(true);
});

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

oscuro.addEventListener("change", () => render());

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
