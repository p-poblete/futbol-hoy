import { cambioDeDia, fechasAPedir, proximaPeticion } from "../lib/actualizar";
import { CATALOGO, LISTA_INICIAL } from "../lib/catalogo";
import { colorearCartel, fondosBase } from "../lib/colores";
import { fechaLocal, horaLocal, resolverZona, sumarDias } from "../lib/dia";
import { placa } from "../lib/formato";
import { agruparDia, calcularPortada, type Grupo, type Item, type Seccion } from "../lib/portada";
import { buscarEquipos, type EquipoLista } from "../lib/equipos";
import { CLAVE_EQUIPOS, CLAVE_LIGAS, equiposConocidos, escribirEquipos, escribirLigas, leerEquipos, leerLigas } from "../lib/preferencias";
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
    (minimo !== null && necesarias().some((f) => fallidas.has(f))
      ? `<span class="sinact" role="status">Sin actualizar desde ${hora(minimo)}</span>`
      : "");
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

// ---------- Mis ligas ----------

const ajustes = document.getElementById("ajustes")!;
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

function htmlResultados(): string {
  if (!listaEquipos) return "";
  const q = consulta.trim();
  if (!q) return "";
  const r = buscarEquipos(listaEquipos, q).filter((e) => !MIS_EQUIPOS.includes(e.id));
  if (!r.length) return `<p class="aviso">Sin resultados.</p>`;
  const items = r
    .slice(0, MAX_RESULTADOS)
    .map((e) => `<li><span class="ln">${esc(e.nombre)}<small>${esc(e.liga)}</small></span><button type="button" data-a="eq-anade" data-id="${esc(e.id)}" aria-label="Añadir ${esc(e.nombre)}">+</button></li>`)
    .join("");
  return `<ul class="ligas" aria-label="Resultados">${items}</ul>` + (r.length > MAX_RESULTADOS ? `<p class="aviso">Hay más: escribe más letras.</p>` : "");
}

function renderEquipos(): void {
  const cont = ajustes.querySelector("#mis-equipos");
  if (!cont) return;
  const favs = listaEquipos ? equiposConocidos(MIS_EQUIPOS, listaEquipos) : [];
  let html = `<h2 class="apartado" id="t-equipos">Mis equipos</h2>`;
  if (listaEquipos) {
    html += favs.length
      ? `<ul class="ligas" aria-label="Mis equipos">${favs.map((e) => `<li><span class="ln">${esc(e.nombre)}<small>${esc(e.liga)}</small></span><button type="button" data-a="eq-quita" data-id="${esc(e.id)}" aria-label="Quitar ${esc(e.nombre)}">✕</button></li>`).join("")}</ul>`
      : `<p class="aviso">Aún no tienes equipos favoritos.</p>`;
  } else {
    html += `<p class="aviso">${MIS_EQUIPOS.length ? `Tienes ${MIS_EQUIPOS.length} equipo(s) guardado(s). Abre el buscador para verlos y editarlos.` : "Aún no tienes equipos favoritos."}</p>`;
  }
  if (estadoEquipos === "cerrado" || estadoEquipos === "error") {
    html += `<div class="acc"><button type="button" data-a="eq-abre" class="sec">Buscar equipos</button></div>`;
    if (estadoEquipos === "error") html += `<p class="aviso" role="alert">No se pudo cargar la lista de equipos. Inténtalo de nuevo.</p>`;
  } else if (estadoEquipos === "cargando") {
    html += `<p class="aviso" role="status">Cargando equipos…</p>`;
  } else {
    html +=
      `<div class="busca"><label for="q-equipo" class="sub">Buscar equipo</label><input id="q-equipo" type="search" autocomplete="off" value="${esc(consulta)}" aria-controls="res-equipos" placeholder="Nombre del equipo"></div>` +
      `<div id="res-equipos" aria-live="polite">${htmlResultados()}</div>` +
      (ligasFallidas.length ? `<p class="aviso">Faltan equipos de: ${esc(ligasFallidas.join(", "))}.</p>` : "");
  }
  cont.innerHTML = html;
}

function renderAjustes(foco?: string): void {
  const n = MIS_LIGAS.length;
  const lista = MIS_LIGAS.map((id, i) => {
    const nom = esc(nombreLiga(id));
    return `<li><span class="ln">${nom}</span><button type="button" data-a="sube" data-id="${id}" aria-label="Subir ${nom}"${i === 0 ? " disabled" : ""}>↑</button><button type="button" data-a="baja" data-id="${id}" aria-label="Bajar ${nom}"${i === n - 1 ? " disabled" : ""}>↓</button><button type="button" data-a="quita" data-id="${id}" aria-label="Quitar ${nom}">✕</button></li>`;
  }).join("");
  const faltan = CATALOGO.filter((c) => !MIS_LIGAS.includes(c.id));
  const resto = faltan
    .map((c) => `<li><span class="ln">${esc(c.nombre)}</span><button type="button" data-a="anade" data-id="${c.id}" aria-label="Añadir ${esc(c.nombre)}">+</button></li>`)
    .join("");
  ajustes.innerHTML =
    `<h2 class="apartado" id="t-ajustes">Mis ligas</h2>` +
    (n ? `<ol class="ligas" aria-label="Mis ligas, en orden">${lista}</ol>` : `<p class="aviso">No tienes ligas: todo aparece en «Ver más».</p>`) +
    (faltan.length ? `<h3 class="sub">Añadir</h3><ul class="ligas" aria-label="Ligas disponibles">${resto}</ul>` : "") +
    `<div class="acc"><button type="button" data-a="reset" class="sec">Restablecer lista inicial</button><button type="button" data-a="cerrar" class="sec">Cerrar</button></div>` +
    `<section id="mis-equipos" aria-labelledby="t-equipos"></section>`;
  renderEquipos();
  if (foco) {
    const el = ajustes.querySelector<HTMLElement>(foco);
    (el && !(el as HTMLButtonElement).disabled ? el : ajustes.querySelector<HTMLElement>("button:not(:disabled)"))?.focus();
  }
}

function cambiarAjustes(abierto: boolean): void {
  ajustes.hidden = !abierto;
  abrirAjustes.setAttribute("aria-expanded", String(abierto));
  if (abierto) renderAjustes();
}

abrirAjustes.addEventListener("click", () => {
  cambiarAjustes(!!ajustes.hidden);
  if (!ajustes.hidden) ajustes.querySelector<HTMLElement>("button")?.focus();
});

ajustes.addEventListener("input", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id !== "q-equipo") return;
  consulta = t.value;
  const res = ajustes.querySelector("#res-equipos");
  if (res) res.innerHTML = htmlResultados();
});

ajustes.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-a]");
  if (!b) return;
  const id = b.dataset.id ?? "";
  const i = MIS_LIGAS.indexOf(id);
  const l = [...MIS_LIGAS];
  const sel = (a: string, x: string) => `button[data-a="${a}"][data-id="${x}"]`;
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
    case "sube":
    case "baja": {
      const j = b.dataset.a === "sube" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= l.length) return;
      [l[i], l[j]] = [l[j]!, l[i]!];
      guardarLigas(l);
      renderAjustes(sel(b.dataset.a, id));
      return;
    }
    case "quita":
      if (i < 0) return;
      l.splice(i, 1);
      guardarLigas(l);
      renderAjustes(`li:nth-child(${Math.min(i + 1, l.length)}) button`);
      return;
    case "anade":
      if (i >= 0) return;
      l.push(id);
      guardarLigas(l);
      renderAjustes(sel("sube", id));
      return;
    case "reset":
      guardarLigas([...LISTA_INICIAL]);
      renderAjustes('button[data-a="reset"]');
      return;
    case "cerrar":
      cambiarAjustes(false);
      abrirAjustes.focus();
  }
});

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
