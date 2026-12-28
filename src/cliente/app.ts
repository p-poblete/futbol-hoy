import { cambioDeDia, fechasAPedir, proximaPeticion } from "../lib/actualizar";
import { bloqueDeSlug, CATALOGO, GRUPOS, type GrupoComp, LISTA_INICIAL, logoLiga } from "../lib/catalogo";
import { separarPorBloque, elegirTuEquipo, repartirDia, repartirPortada, type TuEquipo, type Capa, type Capas, type Otras } from "../lib/capas";
import { colorContorno, colorearCartel, sinColorEspn } from "../lib/colores";
import { fechaLocal, horaLocal, resolverZona, sumarDias } from "../lib/dia";
import { placa, relojPartido } from "../lib/formato";
import { agruparDia, calcularPortada, type Item } from "../lib/portada";
import { buscarEquipos, type EquipoLista } from "../lib/equipos";
import { CLAVE_EQUIPOS, CLAVE_LIGAS, equiposConocidos, escribirEquipos, escribirLigas, escribirSonido, leerEquipos, leerLigas, leerSonido, moverEnSublista, CLAVE_SONIDO } from "../lib/preferencias";
import type { Partido } from "../lib/tipos";
import { aplicarCambios, avisoGol, bandaGol, bandaSilbato, botaPunto, bajarHoja, capturar, cesped, desplegar, entradaInicial, entrarPanel, estrella, limpiarHoja, moverInd, posicionarInd, reducido as movimientoReducido, salirPanel, subirHoja, tiron, vibrar, type Rango } from "./movimiento";
import { detectar, elegir, fotografiar, type Evento, type Foto } from "../lib/eventos";
import { PITO_EMPIEZA, PITO_FINAL } from "../lib/sonido";
import type { Detalle } from "../lib/detalle";
import { htmlDetalle, type PestanaDetalle } from "./detalle";
import { ajustarSonido, pitar, sonidoActivo } from "./silbato";
import { analizarColor, analizarEscudo, colorGuardado, contornoGuardado } from "./escudos";

type Pestana = "ayer" | "hoy" | "manana";
interface Dia {
  partidos: Partido[];
  actualizado: number;
}

try {
  ajustarSonido(leerSonido(localStorage.getItem(CLAVE_SONIDO)));
} catch {
  /* sin almacenamiento: activado */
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
  trofeo: svg('<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.5 5M17 6h3c0 3-1 5-3.5 5M12 14v5M8 20h8"/>'),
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
  // Copa sin logo en ESPN (Supercopa de Italia): un trofeo ocupa su sitio.
  if (!claro) return bloqueDeSlug(slug) === "Copas" ? `<span class="lg">${ICONO.trofeo}</span>` : "";
  if (fondoClaro) return `<img class="lg" src="${esc(claro)}" width="${px}" height="${px}" alt="" loading="lazy">`;
  return `<picture class="lg"><source media="(prefers-color-scheme: dark)" srcset="${esc(logoLiga(slug, px * 2, true)!)}"><img src="${esc(claro)}" width="${px}" height="${px}" alt="" loading="lazy"></picture>`;
}

function fechaDe(p: Pestana): string {
  return p === "ayer" ? sumarDias(hoy, -1) : p === "manana" ? sumarDias(hoy, 1) : hoy;
}
function necesarias(): string[] {
  return pestana === "hoy" ? [sumarDias(hoy, -1), hoy] : [fechaDe(pestana)];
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

async function pedirDia(fecha: string): Promise<Dia & { zona?: string; copia: boolean }> {
  const r = await fetch(`/api/partidos?fecha=${fecha}&zona=${encodeURIComponent(zona)}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = (await r.json()) as { partidos?: unknown; actualizado?: unknown; zona?: unknown; copia?: unknown };
  const actualizado = Date.parse(String(j.actualizado));
  if (!Array.isArray(j.partidos) || Number.isNaN(actualizado) || !j.partidos.every(partidoValido))
    throw new Error("respuesta inesperada");
  return { partidos: j.partidos as Partido[], actualizado, zona: textoNoVacio(j.zona) ? (j.zona as string) : undefined, copia: j.copia === true };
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
        // Copia guardada porque ESPN falló: se pinta, con el aviso «Sin actualizar desde».
        if (r.value.copia) fallidas.add(f);
        else fallidas.delete(f);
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
    if (detalle.open) refrescarDetalle();
  } finally {
    // Tras volver de segundo plano, la última petición encadenada pinta sin celebrar; las siguientes sí.
    if (pendiente) {
      pendiente = false;
      void pedir();
    } else volviendo = false;
  }
}

function programar(): void {
  clearTimeout(temporizador);
  const ahora = Date.now();
  const en = hayError() ? ultimaPeticion + 30_000 : proximaPeticion(todos(), ahora, ultimaPeticion, zona);
  temporizador = setTimeout(() => void pedir(true), Math.min(Math.max(en - ahora, 0), 2 ** 31 - 1));
}

// ---------- Vista ----------

/** `fondo`: color de la mitad; con contorno guardado, el escudo lleva la clase del contorno (blanco o #111). */
function escudo(e: Partido["local"], fondo: string): string {
  const siglas = `<span class="esc siglas">${esc(e.abreviatura)}</span>`;
  if (!e.logo) return siglas;
  const borde = contornoGuardado(e.id, fondo) ? ` ${claseContorno(fondo)}` : "";
  return `<img class="esc${borde}" crossorigin="anonymous" width="56" height="56" loading="lazy" src="${esc(reducido(e.logo, 56))}" alt="" data-siglas="${esc(e.abreviatura)}">`;
}

const claseContorno = (fondo: string) => (colorContorno(fondo) === "blanco" ? "ctn-b" : "ctn-n");

const oscuro = matchMedia("(prefers-color-scheme: dark)");

function colores(p: Partido) {
  // La placa es fija; si una mitad se le parece, se cambia la mitad (spec §3.2 y §3.8).
  // Si ESPN no da color al club, se usa el sacado de su escudo (§3.8 punto 8) cuando ya está en la caché.
  const club = (e: Partido["local"]) => ({ ...e, derivado: colorGuardado(e.id) ?? null });
  return colorearCartel(club(p.local), club(p.visitante), oscuro.matches ? "#efefea" : "#111111");
}

function estilo(c: ReturnType<typeof colores>): string {
  return `--cl:${c.l};--cv:${c.v};--tl:${c.tl};--tv:${c.tv}`;
}

/** Resultado: «l», «v», «e» (empate) o null si el partido no se jugó (aplazado, suspendido, cancelado). */
function ganadorDe(p: Partido): "l" | "v" | "e" | null {
  if (p.estado.etiqueta || p.local.goles === null || p.visitante.goles === null) return null;
  return p.local.goles === p.visitante.goles ? "e" : p.local.goles > p.visitante.goles ? "l" : "v";
}

function mitad(e: Partido["local"], lado: "l" | "v", fondo: string, favorito: boolean, clase = ""): string {
  const pend = e.logo && contornoGuardado(e.id, fondo) === null ? ` data-fondo="${fondo}" data-eq="${esc(e.id)}"` : "";
  const col = e.logo && sinColorEspn(e.color, e.colorAlterno) && colorGuardado(e.id) === undefined ? ` data-col="${esc(e.id)}"` : "";
  return `<div class="eq ${lado}${clase}"${pend}${col}>${escudo(e, fondo)}<span class="nom">${esc(e.nombre)}${favorito ? `${ICONO.estrella}<span class="sr">(favorito)</span>` : ""}</span></div>`;
}

/** Las dos mitades y la placa, iguales en el cartel y en el detalle. */
function caja(p: Partido, ahora: number): string {
  const c = colores(p);
  const pl = placa(p, ahora, zona);
  const etiqueta = pl.etiqueta
    ? `<span class="${pl.vivo ? "vivo-tag" : "falta"}">${esc(pl.etiqueta)}</span>`
    : "";
  const favL = MIS_EQUIPOS.includes(p.local.id);
  const favV = MIS_EQUIPOS.includes(p.visitante.id);
  const cuenta = p.estado.apartado === "porJugar" && /^(\d+ (min|h)( \d\d)?|Ya empieza)$/.test(pl.principal) ? ` data-cuenta="${esc(pl.principal)}"` : "";
  const rl = relojPartido(p);
  const reloj = rl ? `<i class="reloj${rl.descanso ? " ht" : ""}" style="--min:${rl.fraccion}" aria-hidden="true"></i>` : "";
  return `<div class="caja">${mitad(p.local, "l", c.l, favL)}<div class="centro"><span class="${pl.marcador ? "marcador" : "hora"}${/^\d/.test(pl.principal) ? "" : " texto-placa"}"${cuenta}>${esc(pl.principal)}</span>${etiqueta}</div>${mitad(p.visitante, "v", c.v, favV)}${reloj}</div>`;
}

/** Botón invisible que cubre el cartel: abre el detalle con toque, clic o teclado. */
const abre = (etiqueta: string) => `<button type="button" class="abre" aria-haspopup="dialog" aria-label="${esc(etiqueta)}"></button>`;

export function cartel(i: Item, ahora: number, grande?: { apoyo: string }): string {
  const p = i.partido;
  const fin = p.estado.apartado === "finalizado" ? " fin" : "";
  const nota = i.empezoAyer ? `<span class="nota">Empezó ayer</span>` : "";
  const apoyo = grande ? `<p class="apoyo">${esc(grande.apoyo)}</p>` : "";
  return `<article class="p${fin}${grande ? " grande" : ""}" data-id="${esc(p.id)}" style="${estilo(colores(p))}">${nota}${caja(p, ahora)}${apoyo}${abre(`Ver detalle: ${p.local.nombre} contra ${p.visitante.nombre}`)}</article>`;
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

/** Resultado en 44 px (spec §3.6): ganador a 700 con franja verde exterior; anunciado como una sola frase. */
function miniCartel(i: Item): string {
  const p = i.partido;
  const c = colores(p);
  const g = ganadorDe(p);
  const cl = (lado: "l" | "v") => (g === lado ? " gan" : "");
  const centro = g === null ? `<span class="falta">${esc(p.estado.etiqueta ?? "")}</span>` : `<span class="marcador">${p.local.goles}–${p.visitante.goles}</span>`;
  const aria =
    g === null
      ? `${p.local.nombre} contra ${p.visitante.nombre}, ${(p.estado.etiqueta ?? "sin resultado").toLowerCase()}`
      : `${p.local.nombre} ${p.local.goles}, ${p.visitante.nombre} ${p.visitante.goles}, final`;
  return `<article class="p mini${g === "l" || g === "v" ? ` gana-${g}` : ""}" data-id="${esc(p.id)}" style="${estilo(c)}"><div class="caja" aria-hidden="true">${mitad(p.local, "l", c.l, false, cl("l"))}<div class="centro">${centro}</div>${mitad(p.visitante, "v", c.v, false, cl("v"))}</div>${abre(`${aria}. Ver detalle`)}</article>`;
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
      return `<div class="grupo" data-n="${Math.min(t.length, 3)}"><h3 class="liga">${logoDeLiga(p.ligaSlug, 20)}${esc(p.ligaNombre)}</h3>${t.map((i) => (mini ? miniCartel(i) : cartel(i, ahora))).join("")}</div>`;
    })
    .join("");
}

/** Carteles separados en Ligas, Copas y Selecciones; con un solo bloque no hace falta subtítulo, salvo el `prefijo`. */
function porBloques(lista: Item[], ahora: number, mini = false, prefijo = ""): string {
  const bs = separarPorBloque(lista);
  return bs
    .map((b) => {
      const t = [prefijo, bs.length > 1 ? b.bloque : ""].filter(Boolean).join(" · ");
      return (t && `<p class="subcapa">${t}</p>`) + carteles(b.items, ahora, mini);
    })
    .join("");
}

function capa(clave: string, c: Capa | null, ahora: number, opciones: { mini?: boolean; punto?: boolean } = {}): string {
  if (!c) return "";
  const punto = opciones.punto ? `<i class="punto" aria-hidden="true"></i>` : "";
  return `<section aria-labelledby="t-${clave}"><div class="capa-t"><h2 class="apartado" id="t-${clave}">${punto}${esc(c.titulo)}</h2><span class="cuenta">${esc(c.contador)}</span></div>${porBloques(c.items, ahora, opciones.mini)}</section>`;
}

function otras(o: Otras | null, clave: string, abrir: boolean, ahora: number): string {
  if (!o) return "";
  const sub = (t: string, lista: Item[], mini = false) => porBloques(lista, ahora, mini, t);
  return `<details class="mas otras" data-clave="${clave}"${abrir ? " open" : ""}><summary><span>Otras ligas</span><span class="res">${esc(o.resumen)}</span></summary><div class="cont">${sub("En vivo", o.enVivo)}${sub("Próximos", o.proximos)}${sub("Resultados", o.resultados, true)}</div></details>`;
}

/** Pinta las tres capas y «Otras ligas»; en día vacío, abre Otras ligas la primera vez. */
function capas(c: Capas, fecha: string, ahora: number, tu: TuEquipo | null = null): string {
  const clave = `otras-${fecha}`;
  if (c.vacio && c.otras && !vacioAbierto.has(fecha)) {
    vacioAbierto.add(fecha);
    abiertos.add(clave);
  }
  const arriba = (c.mensaje !== null ? `<p class="mensaje">${esc(c.mensaje)}</p>` : "") + capa("vivo", c.enVivo, ahora, { punto: true });
  const bajo = capa("prox", c.proximos, ahora) + capa("res", c.resultados, ahora, { mini: true });
  const solo = c.proximos && c.resultados ? "" : " solo";
  const vacio = c.vacio ? `<p class="aviso vacio">No hay partidos de tus ligas este día.</p>` : "";
  return tuEquipo(tu, ahora) + arriba + vacio + (bajo && `<div class="bajo${solo}">${bajo}</div>`) + otras(c.otras, clave, abiertos.has(clave), ahora);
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

// Los `.extra` solo se ven en escritorio; en móvil quedan título, 2 carteles y 3 minis.
const esqueleto = `<div class="esq titulo"></div><div class="esq-fila">${'<div class="esq"></div>'.repeat(2)}<div class="esq extra"></div></div><div class="bajo"><div>${'<div class="esq extra"></div>'.repeat(2)}</div><div>${'<div class="esq mini"></div>'.repeat(3)}</div></div>`;

let primeraCarga = true;
/** Mientras el contenido sale por un cambio de día, `render()` no toca el panel. */
let saliendo = false;

// Eventos del partido (spec de movimiento §3.4): una celebración a la vez; mientras dura, `render()` solo marca `renderPendiente`.
let fotoPrevia: Map<string, Foto> | null = null;
let fotoClave = "";
let volviendo = false;
let celebrando = false;
let renderPendiente = false;
let cancelarFiesta: (() => void) | null = null;

/** Quita la celebración en curso al momento (cambio de día, Ajustes). */
function detenerFiesta(): void {
  cancelarFiesta?.();
  cancelarFiesta = null;
  celebrando = false;
  renderPendiente = false;
}

/** A la vista si se ve al menos la mitad del cartel; dentro de «Otras ligas» cerrado no tiene altura. */
function visible(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.height > 0 && Math.min(r.bottom, innerHeight) - Math.max(r.top, 0) >= r.height / 2;
}

const cartelDe = (id: string) => panel.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);

/** Banda de gol sobre el cartel pintado; al acabar, render con los datos nuevos (FLIP y número que rueda desde el valor viejo). */
function celebrar(card: HTMLElement, id: string, lado: "l" | "v", tuyo: boolean): Promise<void> {
  return fiesta(bandaGol(card, lado, tuyo), { id, lado });
}

async function fiesta(b: { fin: Promise<boolean>; cancelar: () => void }, celebrado?: { id: string; lado?: "l" | "v"; fin?: "empieza" | "termina" }): Promise<void> {
  celebrando = true;
  cancelarFiesta = b.cancelar;
  botaPunto("salta");
  const completa = await b.fin;
  if (!completa) return;
  cancelarFiesta = null;
  celebrando = false;
  renderPendiente = false;
  htmlPrevio = "";
  render(false, celebrado);
}

/** Gol fuera de vista: aviso fijo; al tocarlo lleva al cartel y lo celebra con la cifra vieja. */
function avisarGol(e: Extract<Evento, { tipo: "gol" }>, card: HTMLElement, viejo: string): void {
  const p = todos().find((x) => x.id === e.id);
  if (!p) return;
  const texto = `Gol · ${p.local.nombre} ${p.local.goles ?? 0}–${p.visitante.goles ?? 0} ${p.visitante.nombre}`;
  const ref = card.closest("details:not([open])") ?? card;
  anunciar(texto);
  avisoGol(texto, ref.getBoundingClientRect().top < 0, async () => {
    const c0 = cartelDe(e.id);
    if (!c0) return;
    const d = c0.closest("details");
    if (d && !d.open) {
      d.open = true;
      if (d.dataset.clave) abiertos.add(d.dataset.clave);
    }
    const reduc = movimientoReducido();
    c0.scrollIntoView({ block: "center", behavior: reduc ? "auto" : "smooth" });
    if (reduc || celebrando) return;
    await new Promise((r) => setTimeout(r, 650));
    const c = cartelDe(e.id);
    const marc = c?.querySelector(".marcador");
    if (!c || !marc || celebrando) return;
    marc.textContent = viejo;
    void celebrar(c, e.id, e.lado, MIS_EQUIPOS.includes(p[e.lado === "l" ? "local" : "visitante"].id));
  });
}

/**
 * `sinAnimar`: el contenido es de otro día; no se comparan cifras, relojes ni eventos con el render anterior.
 * `celebrado`: el evento cuya banda acaba de terminar (gol con `lado`, o `fin` para «Empieza»/«Final»).
 */
function render(sinAnimar = false, celebrado?: { id: string; lado?: "l" | "v"; fin?: "empieza" | "termina" }): void {
  if (celebrando) {
    renderPendiente = true;
    return;
  }
  const ahora = Date.now();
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
  if (html !== htmlPrevio && !saliendo) {
    const antes = sinAnimar || primeraCarga || !listo ? null : capturar(panel);
    // Eventos: la instantánea actual pasa a ser la anterior en este mismo momento.
    const clave = `${pestana}|${hoy}`;
    const foto = listo ? fotografiar(todos()) : null;
    const comparar = !!foto && !!fotoPrevia && !!antes && fotoClave === clave && !volviendo && !ajustes.open && !detalle.open && document.visibilityState === "visible";
    const eventos = comparar ? detectar(fotoPrevia!, foto!).filter((e) => cartelDe(e.id)) : [];
    fotoPrevia = foto;
    fotoClave = clave;
    const orden = [...panel.querySelectorAll<HTMLElement>("[data-id]")].map((c) => c.dataset.id!);
    const elegido = elegir(eventos, orden, (e) => {
      const p = todos().find((x) => x.id === e.id);
      return !!p && e.tipo === "gol" && MIS_EQUIPOS.includes((e.lado === "l" ? p.local : p.visitante).id);
    });
    if (elegido?.tipo === "gol") {
      const card = cartelDe(elegido.id)!;
      const p = todos().find((x) => x.id === elegido.id)!;
      const tuyo = MIS_EQUIPOS.includes((elegido.lado === "l" ? p.local : p.visitante).id);
      if (!visible(card)) avisarGol(elegido, card, card.querySelector(".marcador")?.textContent ?? "");
      else if (!movimientoReducido()) {
        // La banda va sobre el cartel viejo; el panel se sustituye al terminar.
        void celebrar(card, elegido.id, elegido.lado, tuyo);
        return;
      } else if (tuyo) vibrar([70, 50, 170]); // §3.2: con movimiento reducido no hay banda, pero el gol de tu equipo vibra.
    }
    else if (elegido && (elegido.tipo === "empieza" || elegido.tipo === "termina") && visible(cartelDe(elegido.id)!)) {
      const [texto, pitos] = elegido.tipo === "empieza" ? (["Empieza", PITO_EMPIEZA] as const) : (["Final", PITO_FINAL] as const);
      if (!movimientoReducido()) {
        void fiesta(bandaSilbato(cartelDe(elegido.id)!, texto, pitos), { id: elegido.id, fin: elegido.tipo });
        return;
      }
      celebrado = { id: elegido.id, fin: elegido.tipo }; // fundido en lugar de giro/crecimiento
      pitar(pitos); // §3.2: con movimiento reducido no hay banda, pero el silbato suena si el ajuste está activo.
    }
    htmlPrevio = html;
    panel.innerHTML = html;
    document.getElementById("reintentar")?.addEventListener("click", () => {
      errorClave = null;
      render();
      void pedir();
    });
    revisarEscudos();
    if (antes) aplicarCambios(panel, antes, celebrado);
    if (listo && primeraCarga) {
      primeraCarga = false;
      entradaInicial(panel);
      botaPunto("cae");
    }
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
    const fondo = eq.dataset.fondo!;
    if (!img) continue;
    void analizarEscudo(img, id, fondo).then((borde) => {
      if (borde) img.classList.add(claseContorno(fondo));
    });
  }
  for (const eq of raiz.querySelectorAll<HTMLElement>(".eq[data-col]")) {
    const img = eq.querySelector<HTMLImageElement>("img.esc");
    if (!img) continue;
    // Con el color nuevo cambia el fondo del cartel: se repinta (una vez por tanda).
    void analizarColor(img, eq.dataset.col!).then((c) => {
      if (c && !repintando) {
        repintando = true;
        queueMicrotask(() => {
          repintando = false;
          htmlPrevio = "";
          render();
        });
      }
    });
  }
}

let repintando = false;

// ---------- Mis ligas ----------

const ajustes = document.getElementById("ajustes") as HTMLDialogElement;
const detalle = document.getElementById("detalle") as HTMLDialogElement;
const abrirAjustes = document.getElementById("abrir-ajustes") as HTMLButtonElement;
const nombreLiga = (id: string) => CATALOGO.find((c) => c.id === id)?.nombre ?? id;

/** Lo elegido por el usuario, por secciones; cada lista se ordena por separado. Las ligas van juntas para poder subir cualquiera al primer puesto. */
const MIAS: { titulo: string; listas: { sub: string; grupos: GrupoComp[] }[] }[] = [
  { titulo: "Mis ligas", listas: [{ sub: "", grupos: ["Grandes ligas", "Más ligas"] }] },
  {
    titulo: "Mis copas",
    listas: [
      { sub: "Internacionales", grupos: ["Copas internacionales"] },
      { sub: "Nacionales", grupos: ["Copas nacionales"] },
    ],
  },
  { titulo: "Mis selecciones", listas: [{ sub: "", grupos: ["Selecciones"] }] },
];
const misDe = (grupos: GrupoComp[]) => MIS_LIGAS.filter((id) => grupos.includes(CATALOGO.find((c) => c.id === id)!.grupo));
/** La lista de Ajustes en la que está `id`, en orden. */
const listaDe = (id: string): string[] =>
  MIAS.flatMap((s) => s.listas).map((l) => misDe(l.grupos)).find((l) => l.includes(id)) ?? [];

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

/** Carga la lista de equipos al abrir su pestaña; `enfocar` solo al reintentar con el botón. */
async function cargarListaEquipos(enfocar = false): Promise<void> {
  if (estadoEquipos === "cargando") return;
  if (listaEquipos) {
    estadoEquipos = "listo";
    renderEquipos();
    return;
  }
  estadoEquipos = "cargando";
  renderEquipos();
  try {
    const r = await fetch("/api/equipos", { signal: AbortSignal.timeout(30_000) });
    const j = await r.json();
    if (!r.ok || !Array.isArray(j?.equipos)) throw new Error();
    listaEquipos = (j.equipos as EquipoLista[]).filter((e) => typeof e?.id === "string" && typeof e?.nombre === "string");
    ligasFallidas = Array.isArray(j.ligasFallidas) ? j.ligasFallidas.filter((x: unknown): x is string => typeof x === "string") : [];
    estadoEquipos = "listo";
  } catch {
    estadoEquipos = "error";
  }
  renderEquipos();
  if (enfocar) ajustes.querySelector<HTMLElement>(estadoEquipos === "listo" ? "#q-equipo" : "button[data-a='eq-abre']")?.focus();
}

const MAX_RESULTADOS = 30;

const boton = (a: string, id: string, etiqueta: string, icono: string, extra = "") =>
  `<button type="button" class="ico" data-a="${a}" data-id="${esc(id)}" aria-label="${esc(etiqueta)}"${extra}>${icono}</button>`;
const fila = (logo: string, nombre: string, sub: string, botones: string, extra = "") =>
  `<li${extra}>${logo}<span class="ln">${esc(nombre)}${sub ? `<small>${esc(sub)}</small>` : ""}</span>${botones}</li>`;
const estrellaFila = `<span class="est" aria-hidden="true">${ICONO.estrella}</span>`;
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
      ? `<ul class="filas" aria-label="Mis equipos">${favs.map((e) => fila(escudoFila(e.escudo) + estrellaFila, e.nombre, e.liga, boton("eq-quita", e.id, `Quitar ${e.nombre}`, ICONO.quitar))).join("")}</ul>`
      : MIS_EQUIPOS.length
        ? ""
        : `<p class="aviso">Aún no tienes equipos favoritos.</p>`;
    const faltan = MIS_EQUIPOS.length - favs.length;
    if (faltan) html += `<p class="aviso">${faltan === 1 ? "Un equipo guardado no aparece" : `${faltan} equipos guardados no aparecen`} ahora en la lista de ESPN.</p>`;
  }
  if (estadoEquipos === "error") {
    html +=
      `<p class="aviso" role="alert">No se pudo cargar la lista de equipos.</p>` +
      `<div class="acc"><button type="button" data-a="eq-abre" class="sec">Reintentar</button></div>`;
  } else if (estadoEquipos !== "listo") {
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

let rangoAj: Rango | null = null;
/** Coloca la píldora bajo la pestaña activa de Ajustes (necesita la hoja abierta para medir). */
function indAj(): Rango | null {
  const c = ajustes.querySelector<HTMLElement>(".tabs-aj");
  const b = c?.querySelector<HTMLElement>('[aria-selected="true"]');
  return c && b && ajustes.open ? posicionarInd(c, b) : null;
}

function renderAjustes(foco?: string): void {
  const filaMia = (id: string, _i: number, lista: string[]) => {
    const nom = nombreLiga(id);
    const c = CATALOGO.find((x) => x.id === id)!;
    const t = tomada?.id === id;
    return fila(
      (lista.length > 1 ? boton("mueve", id, `Mover ${nom}`, ICONO.mover, ` aria-describedby="ayuda-orden" aria-pressed="${t}"`) : "") + (logoDeLiga(c.slugs[0]!, 28, true) || `<span class="lg"></span>`),
      nom,
      c.ambito,
      boton("quita", id, `Quitar ${nom}`, ICONO.quitar),
      ` data-id="${id}"${t ? " data-tomada" : ""}`,
    );
  };
  const mias = MIAS.map(({ titulo, listas }) => {
    const cuerpo = listas
      .map(({ sub, grupos }) => {
        const l = misDe(grupos);
        if (!l.length) return "";
        const nombre = sub ? `${titulo}, ${sub.toLowerCase()}` : titulo;
        return (sub && `<h4 class="sub">${sub}</h4>`) + `<ol class="filas orden" aria-label="${nombre}, en orden">${l.map(filaMia).join("")}</ol>`;
      })
      .join("");
    return cuerpo && `<h3 class="bloque">${titulo}</h3>${cuerpo}`;
  }).join("");
  const filaAnade = (c: (typeof CATALOGO)[number]) =>
    fila(logoDeLiga(c.slugs[0]!, 28, true) || `<span class="lg"></span>`, c.nombre, c.ambito, boton("anade", c.id, `Añadir ${c.nombre}`, ICONO.anadir));
  const faltan = CATALOGO.filter((c) => !MIS_LIGAS.includes(c.id));
  const resto = GRUPOS.map((r) => ({ r, cs: faltan.filter((c) => c.grupo === r) }))
    .filter((g) => g.cs.length)
    .map((g) => `<h4 class="sub">${g.r}</h4><ul class="filas" aria-label="Añadir: ${g.r}">${g.cs.map(filaAnade).join("")}</ul>`)
    .join("");
  const tab = (id: PestanaAj, txt: string) =>
    `<button type="button" role="tab" id="tab-aj-${id}" data-aj="${id}" aria-controls="panel-aj" aria-selected="${pestanaAj === id}"${pestanaAj === id ? "" : ' tabindex="-1"'}>${txt}</button>`;
  const ligas =
    `<p class="ayuda" id="ayuda-orden">Arrastra <span class="ico-inline">${ICONO.mover}</span> para ordenar. Con teclado: Espacio para tomar, flechas para mover, Espacio para soltar.</p>` +
    (mias || `<p class="aviso">No tienes ligas ni copas: todo aparece en «Otras ligas».</p>`) +
    (faltan.length ? `<h3 class="bloque">Añadir</h3>${resto}` : "") +
    `<div class="acc"><button type="button" data-a="reset" class="texto">Restablecer lista inicial</button></div>` +
    `<h3 class="bloque">General</h3><ul class="filas"><li><span class="ln" id="t-sonido">Sonido y vibración</span><button type="button" role="switch" class="sw" data-a="sonido" aria-labelledby="t-sonido" aria-checked="${sonidoActivo()}"></button></li></ul>` +
    `<p class="ayuda">Silbato al empezar y terminar un partido, y vibración en el gol de tu equipo.</p>`;
  ajustes.innerHTML =
    `<div class="hoja-in"><div class="asa" aria-hidden="true"></div>` +
    `<div class="cab-aj"><h2 id="t-ajustes" tabindex="-1">Ajustes</h2><button type="button" data-a="cerrar" class="listo">Listo</button></div>` +
    `<div class="tabs-aj" role="tablist" aria-label="Ajustes"><span class="ind" aria-hidden="true"></span>${tab("ligas", "Competiciones")}${tab("equipos", "Equipos")}</div>` +
    `<div id="panel-aj" role="tabpanel" aria-labelledby="tab-aj-${pestanaAj}">` +
    (pestanaAj === "ligas" ? ligas : `<section id="mis-equipos" aria-labelledby="t-equipos"></section>`) +
    `</div></div>`;
  quitarLogosRotos(ajustes);
  renderEquipos();
  rangoAj = indAj();
  if (foco) {
    const el = ajustes.querySelector<HTMLElement>(foco);
    (el && !(el as HTMLButtonElement).disabled ? el : ajustes.querySelector<HTMLElement>("button:not(:disabled)"))?.focus();
  }
}

function abrirHoja(): void {
  if (ajustes.open) return;
  if (celebrando) {
    detenerFiesta();
    htmlPrevio = "";
    render(true);
  }
  pestanaAj = "ligas";
  tomada = null;
  renderAjustes();
  ajustes.showModal();
  rangoAj = indAj();
  subirHoja(ajustes);
  abrirAjustes.setAttribute("aria-expanded", "true");
  ajustes.querySelector<HTMLElement>("#tab-aj-ligas")?.focus();
}

abrirAjustes.addEventListener("click", abrirHoja);

/** Cierre animado: impulso, caída y `close()` al terminar. Mientras cierra, repetirlo no hace nada. */
let cerrando = false;
async function cerrarHoja(): Promise<void> {
  if (cerrando || !ajustes.open) return;
  cerrando = true;
  await bajarHoja(ajustes);
  if (ajustes.open) ajustes.close();
  else cerrando = false;
}

// Escape durante el «tomar» con teclado cancela el movimiento, no cierra la hoja.
let escapeDeMovimiento = false;
ajustes.addEventListener("cancel", (e) => {
  e.preventDefault();
  if (!tomada && !escapeDeMovimiento) void cerrarHoja();
  escapeDeMovimiento = false;
});
// Chrome no deja cancelar «cancel» dos veces seguidas sin un gesto: Escape se intercepta en keydown.
ajustes.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  e.preventDefault();
  if (!tomada) void cerrarHoja();
});

ajustes.addEventListener("close", () => {
  limpiarHoja(ajustes);
  cerrando = false;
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
  const previo = rangoAj;
  renderAjustes();
  const cont = ajustes.querySelector<HTMLElement>(".tabs-aj");
  if (cont && previo && rangoAj) moverInd(cont, previo, rangoAj);
  ajustes.querySelector<HTMLElement>(`#tab-aj-${p}`)?.focus();
  if (p === "equipos" && !listaEquipos) void cargarListaEquipos();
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
const selQuitar = (id: string) => `button[data-a="quita"][data-id="${id}"]`;

// Seleccionar texto dentro y soltar en el velo da un clic cuyo destino es el diálogo: no debe cerrarlo.
let pulsadoVelo = false;
ajustes.addEventListener("pointerdown", (e) => {
  pulsadoVelo = e.target === ajustes;
});

ajustes.addEventListener("click", (e) => {
  if (e.target === ajustes) {
    if (!pulsadoVelo) return;
    void cerrarHoja();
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
    case "sonido": {
      const v = !sonidoActivo();
      ajustarSonido(v);
      b.setAttribute("aria-checked", String(v));
      try {
        localStorage.setItem(CLAVE_SONIDO, escribirSonido(v));
      } catch {
        /* sin almacenamiento */
      }
      return;
    }
    case "eq-abre":
      void cargarListaEquipos(true);
      return;
    case "eq-anade":
      if (!MIS_EQUIPOS.includes(id)) guardarEquipos([...MIS_EQUIPOS, id]);
      renderEquipos();
      for (const q of ajustes.querySelectorAll<HTMLElement>('#mis-equipos button[data-a="eq-quita"]'))
        if (q.dataset.id === id) estrella(q.closest("li")!.querySelector<HTMLElement>(".est")!, true);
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
    case "quita": {
      if (i < 0) return;
      const hermanas = listaDe(id);
      const k = hermanas.indexOf(id);
      const vecina = hermanas[k + 1] ?? hermanas[k - 1];
      l.splice(i, 1);
      guardarLigas(l);
      renderAjustes(vecina ? selQuitar(vecina) : `button[data-a="anade"][data-id="${id}"]`);
      anunciar(`${nombreLiga(id)} quitada.`);
      return;
    }
    case "anade":
      if (i >= 0) return;
      l.push(id);
      guardarLigas(l);
      renderAjustes(selQuitar(id));
      anunciar(`${nombreLiga(id)} añadida al final.`);
      return;
    case "reset":
      guardarLigas([...LISTA_INICIAL]);
      renderAjustes('button[data-a="reset"]');
      anunciar("Lista inicial restablecida.");
      return;
    case "cerrar":
      void cerrarHoja();
  }
});

// Ordenar con el teclado: Espacio toma y suelta, flechas mueven, Escape deshace.
ajustes.addEventListener("keydown", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-a="mueve"]');
  if (!b) return;
  const id = b.dataset.id!;
  const nom = nombreLiga(id);
  const pos = () => {
    const l = listaDe(id);
    return `posición ${l.indexOf(id) + 1} de ${l.length}`;
  };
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
    const l = listaDe(id);
    const j = l.indexOf(id) + (e.key === "ArrowUp" ? -1 : 1);
    if (j < 0 || j >= l.length) return;
    guardarLigas(moverEnSublista(MIS_LIGAS, l, id, j));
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
  guardarLigas(moverEnSublista(MIS_LIGAS, listaDe(id), id, destino));
  renderAjustes(selMover(id));
  anunciar(`${nombreLiga(id)} en la posición ${destino + 1} de ${filas.length}.`);
}
ajustes.addEventListener("pointerup", () => terminarArrastre(true));
ajustes.addEventListener("pointercancel", () => terminarArrastre(false));

// ---------- Pestañas y eventos ----------

const ORDEN: Pestana[] = ["ayer", "hoy", "manana"];
const tabsDia = document.querySelector<HTMLElement>(".tabs")!;
const banda = document.querySelector<HTMLElement>(".banda")!;
let rangoDia: Rango | null = null;
let ticket = 0;
const indDia = () => {
  const b = botones.find((x) => x.getAttribute("aria-selected") === "true");
  return b ? posicionarInd(tabsDia, b) : null;
};

async function seleccionar(p: Pestana, enfocar = false): Promise<void> {
  const dir = Math.sign(ORDEN.indexOf(p) - ORDEN.indexOf(pestana));
  const mio = ++ticket;
  if (celebrando) detenerFiesta();
  pestana = p;
  botones.forEach((b) => {
    const activa = b.dataset.tab === p;
    b.setAttribute("aria-selected", String(activa));
    b.tabIndex = activa ? 0 : -1;
    if (activa && enfocar) b.focus();
  });
  panel.setAttribute("aria-labelledby", `tab-${p}`);
  const previo = rangoDia;
  rangoDia = indDia();
  if (dir) {
    if (previo && rangoDia) moverInd(tabsDia, previo, rangoDia);
    cesped(banda, dir);
  }
  const hayQuePedir = aPedir().length > 0;
  if (hayQuePedir) void pedir();
  else programar();
  if (dir) {
    saliendo = true;
    await salirPanel(panel, dir);
    if (mio !== ticket) return;
  }
  saliendo = false;
  htmlPrevio = "";
  render(true);
  entrarPanel(panel, dir);
}

// ---------- Detalle del partido (docs/spec-detalle.md) ----------

let detPartido: Partido | null = null;
let detDatos: Detalle | null = null;
let detError = false;
let detPestana: PestanaDetalle = "resumen";
let detHtml = "";
let detCerrando = false;

function pintarDetalle(): void {
  if (!detPartido) return;
  // La portada refresca el marcador; si el partido ya no está cargado, se queda el último visto.
  const p = (detPartido = todos().find((x) => x.id === detPartido!.id) ?? detPartido);
  const inicio = Date.parse(p.inicio);
  const dia = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long", timeZone: zona }).format(inicio);
  const html = htmlDetalle({
    liga: p.ligaNombre,
    estilo: estilo(colores(p)),
    marcador: `<div class="p grande">${caja(p, Date.now())}</div>`,
    equipos: [p.local.nombre, p.visitante.nombre],
    ids: [p.local.id, p.visitante.id],
    ficha: [["Fecha", `${dia}, ${horaLocal(inicio, zona)}`]],
    sinEmpezar: p.estado.apartado === "porJugar",
    datos: detDatos,
    error: detError,
    sinActualizar: detDatos && (detDatos.copia || detError) ? horaLocal(Date.parse(detDatos.actualizado), zona) : null,
    pestana: detPestana,
  });
  if (html === detHtml) return;
  detHtml = html;
  // Al refrescar se conservan el foco y el desplazamiento.
  const foco = detalle.contains(document.activeElement) ? document.activeElement!.id : "";
  const y = detalle.scrollTop;
  detalle.innerHTML = html;
  detalle.scrollTop = y;
  if (foco) (document.getElementById(foco) ?? document.getElementById("det-cerrar"))?.focus({ preventScroll: true });
  revisarEscudos(detalle);
}

async function cargarDetalle(): Promise<void> {
  const id = detPartido?.id;
  if (!id) return;
  let datos: Detalle | null = null;
  try {
    const r = await fetch(`/api/partido?id=${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(15_000) });
    if (r.ok) datos = (await r.json()) as Detalle;
  } catch {
    // Sin red o sin respuesta a tiempo: se trata igual que un error de la API.
  }
  if (detPartido?.id !== id || !detalle.open) return; // se cerró o se abrió otro mientras cargaba
  detError = !datos;
  if (datos) detDatos = datos;
  pintarDetalle();
}

/** Tras cada sondeo de la portada: marcador siempre; incidencias si el partido se mueve o está a punto. */
function refrescarDetalle(): void {
  pintarDetalle();
  const p = detPartido!;
  if (p.estado.apartado === "vivo" || (p.estado.apartado === "porJugar" && Date.parse(p.inicio) <= Date.now() + 3_600_000) || detDatos?.copia) void cargarDetalle();
}

function abrirDetalle(id: string): void {
  const p = todos().find((x) => x.id === id);
  if (!p || detalle.open) return;
  if (celebrando) {
    detenerFiesta();
    htmlPrevio = "";
    render(true);
  }
  detPartido = p;
  detDatos = null;
  detError = false;
  detPestana = "resumen";
  detHtml = "";
  pintarDetalle();
  detalle.showModal();
  detalle.scrollTop = 0;
  subirHoja(detalle);
  document.getElementById("det-cerrar")?.focus();
  void cargarDetalle();
}

async function cerrarDetalle(): Promise<void> {
  if (detCerrando || !detalle.open) return;
  detCerrando = true;
  await bajarHoja(detalle);
  if (detalle.open) detalle.close();
  else detCerrando = false;
}

panel.addEventListener("click", (e) => {
  const id = (e.target as HTMLElement).closest(".abre")?.closest<HTMLElement>("[data-id]")?.dataset.id;
  if (id) abrirDetalle(id);
});
// «cancel» también llega con el gesto Atrás de Android; Escape se intercepta en keydown, como en Ajustes.
detalle.addEventListener("cancel", (e) => {
  e.preventDefault();
  void cerrarDetalle();
});
detalle.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.preventDefault();
    void cerrarDetalle();
    return;
  }
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-det]");
  const paso = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!t || !paso) return;
  e.preventDefault();
  const tabs = [...detalle.querySelectorAll<HTMLElement>("[data-det]")];
  elegirPestanaDetalle(tabs[(tabs.indexOf(t) + paso + tabs.length) % tabs.length]!);
});
function elegirPestanaDetalle(b: HTMLElement): void {
  detPestana = b.dataset.det as PestanaDetalle;
  b.focus();
  pintarDetalle();
}
let detVelo = false;
detalle.addEventListener("pointerdown", (e) => {
  detVelo = e.target === detalle;
});
detalle.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  if (t === detalle) return void (detVelo && cerrarDetalle());
  const tab = t.closest<HTMLElement>("[data-det]");
  if (tab) return elegirPestanaDetalle(tab);
  const a = t.closest<HTMLElement>("[data-a]")?.dataset.a;
  if (a === "cerrar") void cerrarDetalle();
  else if (a === "reintentar") {
    detError = false;
    pintarDetalle();
    void cargarDetalle();
  }
});
detalle.addEventListener("close", () => {
  limpiarHoja(detalle);
  detCerrando = false;
  const id = detPartido?.id;
  detPartido = null;
  detalle.innerHTML = "";
  htmlPrevio = "";
  render(true);
  panel.querySelector<HTMLElement>(`[data-id="${CSS.escape(id ?? "")}"] .abre`)?.focus({ preventScroll: true });
});

tiron(() => void pedir(true));

/** Botones «Actualizar»: muestran que están trabajando y, si todo llegó, «Al día» durante un momento. */
let vueltaActualizar = 0;
function rotularActualizar(texto: string, ocupado = false): void {
  for (const b of [document.querySelector("#actualizar-cab span"), document.getElementById("actualizar")]) {
    if (!b) continue;
    b.textContent = texto;
    b.closest("button")!.setAttribute("aria-busy", String(ocupado));
  }
}
async function actualizar(): Promise<void> {
  if (enCurso) return;
  clearTimeout(vueltaActualizar);
  rotularActualizar("Actualizando…", true);
  try {
    await pedir(true);
  } finally {
    const alDia = necesarias().every((f) => dias.has(f) && !fallidas.has(f));
    rotularActualizar(alDia ? "Al día" : "Actualizar");
    vueltaActualizar = window.setTimeout(() => rotularActualizar("Actualizar"), 1600);
  }
}

document.getElementById("actualizar-cab")!.addEventListener("click", () => void actualizar());

pie.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).closest("#actualizar")) void actualizar();
});

botones.forEach((b, i) => {
  b.addEventListener("click", () => void seleccionar(b.dataset.tab as Pestana));
  b.addEventListener("keydown", (e) => {
    const k = e.key;
    const dest = k === "ArrowRight" ? (i + 1) % 3 : k === "ArrowLeft" ? (i + 2) % 3 : k === "Home" ? 0 : k === "End" ? 2 : -1;
    if (dest < 0) return;
    e.preventDefault();
    void seleccionar(botones[dest]!.dataset.tab as Pestana, true);
  });
});

// «Otras ligas» se despliega y recoge animando la altura; el estado abierto sigue en `abiertos`.
const animando = new WeakSet<HTMLDetailsElement>();
panel.addEventListener("click", (e) => {
  const sm = (e.target as HTMLElement).closest("summary");
  const d = sm?.parentElement;
  if (!(d instanceof HTMLDetailsElement) || !d.dataset.clave) return;
  e.preventDefault();
  if (animando.has(d)) return;
  const abrir = !d.open;
  if (abrir) abiertos.add(d.dataset.clave);
  else abiertos.delete(d.dataset.clave);
  animando.add(d);
  void desplegar(d, abrir).finally(() => animando.delete(d));
});

oscuro.addEventListener("change", () => render());

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  const ahora = Date.now();
  const cambio = comprobarDia();
  const forzar = cambio || proximaPeticion(todos(), ahora, ultimaPeticion, zona) <= ahora;
  // Lo ocurrido en segundo plano se aplica sin celebrar (M13): `pedir()` lo desactiva al pintar.
  if (forzar || aPedir().length > 0) {
    volviendo = true;
    void pedir(forzar);
  }
  render();
});

function tick(): void {
  setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
  if (comprobarDia()) void pedir(true);
  programar();
  render();
}

render();
rangoDia = indDia();
const reposicionar = () => (rangoDia = indDia());
addEventListener("resize", reposicionar);
void document.fonts?.ready.then(reposicionar);
void pedir(true);
setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
