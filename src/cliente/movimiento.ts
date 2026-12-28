import { REBOTE, SUAVE } from "../lib/muelle";
import { esTiron, pasaUmbral, resistencia, UMBRAL } from "../lib/tiron";
import { duracionPitos, puedeVibrar, type Pitos } from "../lib/sonido";
import { pitar, sonidoActivo } from "./silbato";

/** Efectos de movimiento sobre el DOM (spec de movimiento §3). Solo transform, opacity y clip-path (más el height de «Otras ligas»). */

const STD = "cubic-bezier(.2,0,0,1)";
const DEC = "cubic-bezier(.05,.7,.1,1)";
const ACC = "cubic-bezier(.3,0,.8,.15)";
const FADE: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];
const FADE_OUT: Keyframe[] = [{ opacity: 1 }, { opacity: 0 }];

document.documentElement.style.setProperty("--rebote", REBOTE.easing);

const rm = matchMedia("(prefers-reduced-motion: reduce)");
export const reducido = () => rm.matches;

const an = (el: Element, kf: Keyframe[], ms: number, easing: string, o: KeyframeAnimationOptions = {}) =>
  el.animate(kf, { duration: ms, easing, ...o });
/** Espera a que acabe; una animación cancelada también cuenta como terminada. */
const fin = (a: Animation) => a.finished.then(() => undefined, () => undefined);
const limpiar = (el: Element) => el.getAnimations().forEach((a) => a.cancel());

/** Marca un cambio con un fundido corto (movimiento reducido). */
export const fundido = (el: Element, ms = 100) => void an(el, FADE, ms, STD);

// ---------- Cambio de día ----------

/** Sale 60 px hacia el lado contrario. `dir`: +1 hacia un día posterior. */
export async function salirPanel(el: HTMLElement, dir: number): Promise<void> {
  if (reducido()) return;
  await fin(an(el, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${-60 * dir}px) scale(.98)` }], 140, ACC, { fill: "forwards" }));
}

export function entrarPanel(el: HTMLElement, dir: number): void {
  limpiar(el);
  if (reducido()) return fundido(el);
  an(el, [{ transform: `translateX(${90 * dir}px)` }, { transform: "none" }], SUAVE.ms, SUAVE.easing);
  an(el, FADE, 160, "linear");
}

/** La cámara recorre el campo: el césped se desplaza 2 franjas y vuelve. */
export function cesped(banda: HTMLElement, dir: number): void {
  if (reducido()) return;
  an(banda, [{ backgroundPosition: `${112 * dir}px 0` }, { backgroundPosition: "0 0" }], SUAVE.ms * 1.3, SUAVE.easing);
}

// ---------- Píldora del selector ----------

export interface Rango {
  l: number;
  r: number;
}
const recorte = (x: Rango) => `inset(0 ${x.r}px 0 ${x.l}px round 999px)`;

/** Coloca la píldora (`.ind`, a todo el ancho y recortada con clip-path) bajo `btn`; null si aún no hay layout. */
export function posicionarInd(cont: HTMLElement, btn: HTMLElement): Rango | null {
  const ind = cont.querySelector<HTMLElement>(".ind");
  if (!ind || !ind.offsetWidth) return null;
  const l = btn.offsetLeft - ind.offsetLeft;
  const r = ind.offsetWidth - l - btn.offsetWidth;
  ind.style.clipPath = recorte({ l, r });
  return { l, r };
}

/** Se estira hasta abarcar origen y destino (35 %, ACC) y se recoge con REBOTE; 650 ms. */
export function moverInd(cont: HTMLElement, desde: Rango, hasta: Rango): void {
  const ind = cont.querySelector<HTMLElement>(".ind");
  if (!ind) return;
  if (reducido()) return fundido(ind);
  const union = { l: Math.min(desde.l, hasta.l), r: Math.min(desde.r, hasta.r) };
  an(ind, [{ clipPath: recorte(desde), easing: ACC }, { clipPath: recorte(union), offset: 0.35, easing: REBOTE.easing }, { clipPath: recorte(hasta) }], 650, "linear");
}

// ---------- Primera carga y marca ----------

/** Título de capa, liga, cartel y resumen de «Otras ligas» visibles (máx. 12) suben escalonados. */
export function entradaInicial(panel: HTMLElement): void {
  if (reducido()) return fundido(panel);
  const vh = innerHeight;
  const vistos = [...panel.querySelectorAll<HTMLElement>(".apartado,.liga,article.p,.otras summary")]
    .filter((e) => {
      const r = e.getBoundingClientRect();
      return r.bottom > 0 && r.top < vh;
    })
    .slice(0, 12);
  vistos.forEach((e, i) => {
    const o: KeyframeAnimationOptions = { delay: i * 45, fill: "backwards" };
    an(e, [{ transform: "translateY(28px) scale(.97)" }, { transform: "none" }], SUAVE.ms, SUAVE.easing, o);
    an(e, FADE, 180, "linear", o);
  });
}

/** El balón de la marca (la O de «hoy»): «cae» al cargar, «salta» con cada gol. */
export function botaPunto(tipo: "cae" | "salta"): void {
  const punto = document.querySelector(".marca .balon-o");
  if (!punto || reducido()) return;
  const kf: Keyframe[] =
    tipo === "cae"
      ? [
          { transform: "translateY(-46px)", easing: "cubic-bezier(.5,0,1,.5)" },
          { transform: "translateY(0) scale(1.35,.65)", offset: 0.42, easing: "cubic-bezier(0,.5,.5,1)" },
          { transform: "translateY(-14px)", offset: 0.62, easing: "cubic-bezier(.5,0,1,.5)" },
          { transform: "translateY(0) scale(1.15,.85)", offset: 0.8, easing: "cubic-bezier(0,.5,.5,1)" },
          { transform: "translateY(-4px)", offset: 0.9 },
          { transform: "none" },
        ]
      : [
          { transform: "none", easing: "cubic-bezier(0,.5,.5,1)" },
          { transform: "translateY(-11px)", offset: 0.4, easing: "cubic-bezier(.5,0,1,.5)" },
          { transform: "translateY(0) scale(1.25,.75)", offset: 0.75 },
          { transform: "none" },
        ];
  an(punto, kf, tipo === "cae" ? 900 : 480, "linear");
}

// ---------- Cambios entre renders: FLIP, marcador, cuenta atrás y reloj ----------

export type Lado = "l" | "v";
export interface Instantanea {
  cuentas: Map<string, string>;
  relojes: Map<string, string>;
  marcadores: Map<string, string>;
  /** Posiciones de carteles, títulos de capa y encabezados de liga (FLIP). */
  rects: Map<string, DOMRect>;
}
const idDe = (e: Element) => e.closest<HTMLElement>("[data-id]")?.dataset.id ?? "";
const claveFlip = (e: HTMLElement) =>
  e.dataset.id ? `p:${e.dataset.id}` : e.id ? `a:${e.id}` : `l:${e.closest("section")?.getAttribute("aria-labelledby") ?? e.closest<HTMLElement>("details")?.dataset.clave ?? ""}:${e.textContent}`;
const FLIP = "[data-id],.apartado,.liga";

export function capturar(panel: HTMLElement): Instantanea {
  const cuentas = new Map<string, string>();
  const relojes = new Map<string, string>();
  const marcadores = new Map<string, string>();
  const rects = new Map<string, DOMRect>();
  for (const e of panel.querySelectorAll<HTMLElement>("[data-cuenta]")) cuentas.set(idDe(e), e.dataset.cuenta!);
  for (const e of panel.querySelectorAll<HTMLElement>(".reloj")) relojes.set(idDe(e), e.style.getPropertyValue("--min"));
  for (const e of panel.querySelectorAll<HTMLElement>(".marcador")) marcadores.set(idDe(e), e.textContent ?? "");
  for (const e of panel.querySelectorAll<HTMLElement>(FLIP)) rects.set(claveFlip(e), e.getBoundingClientRect());
  return { cuentas, relojes, marcadores, rects };
}

/** Anima lo que cambió respecto a la instantánea previa: FLIP, marcador, cifra de la cuenta atrás (o giro de la placa) y reloj. `celebrado`: el evento que acaba de celebrarse (gol o inicio/final). */
export function aplicarCambios(panel: HTMLElement, antes: Instantanea, celebrado?: { id: string; lado?: Lado; fin?: "empieza" | "termina" }): void {
  flip(panel, antes.rects, celebrado?.id);
  if (celebrado?.fin) {
    const c = [...panel.querySelectorAll<HTMLElement>("[data-id]")].find((x) => x.dataset.id === celebrado.id);
    if (c) empiezaOFinal(c, celebrado.fin);
  }
  for (const e of panel.querySelectorAll<HTMLElement>("[data-cuenta]")) {
    const viejo = antes.cuentas.get(idDe(e));
    if (viejo !== undefined && viejo !== e.dataset.cuenta) void cambiarCuenta(e, viejo, e.dataset.cuenta!);
  }
  for (const e of panel.querySelectorAll<HTMLElement>(".marcador")) {
    const id = idDe(e);
    const viejo = antes.marcadores.get(id);
    if (viejo !== undefined && viejo !== e.textContent) rodarMarcador(e, viejo, e.textContent ?? "", celebrado?.id === id ? celebrado.lado : undefined);
  }
  for (const r of panel.querySelectorAll<HTMLElement>(".reloj")) {
    const viejo = antes.relojes.get(idDe(r));
    const nuevo = r.style.getPropertyValue("--min");
    if (viejo === undefined || viejo === nuevo) continue;
    if (reducido()) fundido(r);
    else {
      r.style.setProperty("--min", viejo);
      void r.offsetWidth;
      r.style.setProperty("--min", nuevo);
    }
  }
}

/** Disposición de escritorio; el corte coincide con el del CSS de `index.astro`. */
const escritorio = () => matchMedia("(min-width: 1024px)").matches;

/** Lo que cambió de sitio viaja desde su posición vieja (SUAVE); lo nuevo se funde en 220 ms. */
function flip(panel: HTMLElement, antes: Map<string, DOMRect>, protagonista?: string): void {
  if (!antes.size) return;
  const vh = innerHeight;
  const fuera = (r: DOMRect) => r.bottom < 0 || r.top > vh;
  for (const el of panel.querySelectorAll<HTMLElement>(FLIP)) {
    const r = antes.get(claveFlip(el));
    const n = el.getBoundingClientRect();
    if (!r) {
      if (!fuera(n)) an(el, FADE, reducido() ? 100 : 220, STD);
      continue;
    }
    const dx = r.left - n.left;
    const dy = r.top - n.top;
    if ((Math.abs(dx) < 1 && Math.abs(dy) < 1) || (fuera(r) && fuera(n))) continue;
    if (reducido()) {
      fundido(el);
      continue;
    }
    const arriba = !!protagonista && el.dataset.id === protagonista;
    // Al cambiar de columna cruza encabezados de liga pegados (z-index 1): viaja por encima.
    const cruza = !!el.dataset.id && Math.abs(dx) >= 1;
    if (arriba || cruza) el.style.zIndex = arriba ? "5" : "2";
    const a = an(el, [{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], SUAVE.ms, SUAVE.easing);
    if (arriba || cruza) void fin(a).then(() => (el.style.zIndex = ""));
  }
}

const MARCADOR = /^(\d+)–(\d+)$/;

/** Los dígitos que cambiaron ruedan (hacia arriba si suben, hacia abajo si es una corrección); el del gol celebrado salta (1,7 → 1). */
export function rodarMarcador(el: HTMLElement, viejo: string, nuevo: string, salto?: Lado): void {
  const a = MARCADOR.exec(viejo);
  const b = MARCADOR.exec(nuevo);
  if (reducido() || !a || !b) return fundido(el);
  const fines: Promise<void>[] = [];
  el.textContent = "";
  (["l", "v"] as const).forEach((lado, i) => {
    if (i) el.append("–");
    const v = a[i + 1]!;
    const n = b[i + 1]!;
    const g = Object.assign(document.createElement("span"), { className: "g" });
    el.append(g);
    if (v === n) {
      g.textContent = n;
      return;
    }
    const sube = Number(n) > Number(v);
    const ventana = Object.assign(document.createElement("span"), { className: "ventana" });
    const caja = Object.assign(document.createElement("span"), { className: "rueda" });
    for (const t of sube ? [v, n] : [n, v]) caja.append(Object.assign(document.createElement("span"), { textContent: t }));
    ventana.append(caja);
    g.append(ventana);
    fines.push(fin(an(caja, sube ? [{ transform: "translateY(0)" }, { transform: "translateY(-50%)" }] : [{ transform: "translateY(-50%)" }, { transform: "translateY(0)" }], REBOTE.ms, REBOTE.easing)));
    if (salto === lado) {
      an(g, [{ transform: "scale(1.7)" }, { transform: "none" }], REBOTE.ms, REBOTE.easing);
      destello(el.closest(".p")?.querySelector(`.eq.${lado}`), 0.35, 500);
    }
  });
  void Promise.all(fines).then(() => {
    if (el.isConnected) el.textContent = nuevo;
  });
}

/** La mitad del equipo destella. */
function destello(eq: Element | null | undefined, op: number, ms: number): void {
  if (!eq) return;
  const d = Object.assign(document.createElement("span"), { className: "destello" });
  eq.append(d);
  void fin(an(d, [{ opacity: 0 }, { opacity: op, offset: 0.25 }, { opacity: 0 }], ms, "ease-out")).then(() => d.remove());
}

/** §3.4.5/6: tras la banda, la placa nueva gira para mostrar «En vivo»; en el mini cartel, la franja del ganador crece. Reducido: fundido. */
function empiezaOFinal(c: HTMLElement, fin: "empieza" | "termina"): void {
  const objetivo = fin === "empieza" ? c.querySelector<HTMLElement>(".centro") : c.classList.contains("mini") ? c : null;
  if (!objetivo) return;
  // El FLIP ya pudo fundir el mini cartel: no superponer otro fundido.
  if (reducido()) return void (objetivo.getAnimations().length || fundido(objetivo));
  if (fin === "empieza") an(objetivo, [{ transform: "perspective(320px) rotateX(-90deg)" }, { transform: "perspective(320px) rotateX(0)" }], REBOTE.ms, REBOTE.easing);
  else if (c.matches(".gana-l,.gana-v")) an(c, [{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], REBOTE.ms, REBOTE.easing, { pseudoElement: "::before" });
}

async function cambiarCuenta(el: HTMLElement, viejo: string, nuevo: string): Promise<void> {
  if (reducido()) return fundido(el);
  if (/^\d/.test(viejo) && /^\d/.test(nuevo)) {
    // La cifra nueva entra rodando desde arriba dentro de una ventana de 1 em.
    const caja = document.createElement("span");
    caja.className = "rueda";
    for (const t of [nuevo, viejo]) caja.append(Object.assign(document.createElement("span"), { textContent: t }));
    el.classList.add("ventana");
    el.replaceChildren(caja);
    await fin(an(caja, [{ transform: "translateY(-50%)" }, { transform: "translateY(0)" }], REBOTE.ms, REBOTE.easing));
    el.textContent = nuevo;
    el.classList.remove("ventana");
    return;
  }
  // Cifra ↔ palabra: la placa gira en X.
  const placa = el.closest<HTMLElement>(".centro") ?? el;
  const finalTP = el.classList.contains("texto-placa");
  el.textContent = viejo;
  el.classList.toggle("texto-placa", !/^\d/.test(viejo));
  await fin(an(placa, [{ transform: "perspective(320px) rotateX(0)" }, { transform: "perspective(320px) rotateX(90deg)" }], 130, ACC, { fill: "forwards" }));
  el.textContent = nuevo;
  el.classList.toggle("texto-placa", finalTP);
  limpiar(placa);
  an(placa, [{ transform: "perspective(320px) rotateX(-90deg)" }, { transform: "perspective(320px) rotateX(0)" }], REBOTE.ms, REBOTE.easing);
}

// ---------- «Otras ligas» ----------

/** Despliega (SUAVE) o recoge (200 ms ACC) la altura de `.cont`; `open` se cambia al empezar o al acabar. */
export async function desplegar(d: HTMLDetailsElement, abrir: boolean): Promise<void> {
  const c = d.querySelector<HTMLElement>(":scope > .cont");
  if (!c || reducido()) {
    d.open = abrir;
    if (c && abrir) fundido(c);
    return;
  }
  c.style.overflow = "hidden";
  if (abrir) {
    d.open = true;
    const h = c.offsetHeight;
    await fin(an(c, [{ height: "0px" }, { height: `${h}px` }], SUAVE.ms, SUAVE.easing));
  } else {
    d.dataset.cerrando = "";
    const h = c.offsetHeight;
    await fin(an(c, [{ height: `${h}px` }, { height: "0px" }], 200, ACC, { fill: "forwards" }));
    d.open = false;
    delete d.dataset.cerrando;
    limpiar(c);
  }
  c.style.overflow = "";
}

// ---------- Hoja de Ajustes ----------

/** El velo (`::backdrop`) se anima desde el propio `<dialog>`. */
const velo = (hoja: HTMLElement, kf: Keyframe[], ms: number, o: KeyframeAnimationOptions = {}) =>
  an(hoja, kf, ms, STD, { pseudoElement: "::backdrop", ...o });

export function subirHoja(hoja: HTMLDialogElement): void {
  if (reducido()) {
    fundido(hoja);
    velo(hoja, FADE, 100);
    return;
  }
  if (escritorio()) an(hoja, [{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], SUAVE.ms, SUAVE.easing);
  else an(hoja, [{ transform: "translateY(100%)" }, { transform: "none" }], SUAVE.ms * 1.1, SUAVE.easing);
  velo(hoja, FADE, 250);
}

/** Toma impulso 14 px hacia arriba y cae en 360 ms (en escritorio, se funde bajando 16 px); la animación se queda hasta que `close` la limpie. */
export async function bajarHoja(hoja: HTMLDialogElement): Promise<void> {
  const f = { fill: "forwards" as FillMode };
  const ps = reducido()
    ? [an(hoja, FADE_OUT, 100, STD, f), velo(hoja, FADE_OUT, 100, f)]
    : [
        escritorio()
          ? an(hoja, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(16px)" }], 160, ACC, f)
          : an(hoja, [{ transform: "none" }, { transform: "translateY(-14px)", offset: 0.3, easing: ACC }, { transform: "translateY(100%)" }], 360, "cubic-bezier(.4,0,1,1)", f),
        velo(hoja, FADE_OUT, 300, f),
      ];
  await Promise.all(ps.map(fin));
}

/** Cancela las animaciones de la hoja y de su velo. */
export const limpiarHoja = (hoja: HTMLElement) => hoja.getAnimations({ subtree: true }).forEach((a) => a.cancel());

// ---------- Favorito ----------

/** La estrella aparece con rebote; al marcar suelta 7 chispas. `est` es su contenedor (position: relative). */
export function estrella(est: HTMLElement, chispas: boolean): void {
  const s = est.firstElementChild;
  if (!s) return;
  if (reducido()) return fundido(s, 120);
  an(s, [{ transform: "scale(0) rotate(-40deg)" }, { transform: "none" }], REBOTE.ms, REBOTE.easing);
  if (!chispas) return;
  for (let i = 0; i < 7; i++) {
    const c = document.createElement("span");
    c.className = "chispa";
    est.append(c);
    const ang = (i / 7) * Math.PI * 2 - Math.PI / 2;
    void fin(an(c, [{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: `translate(${Math.cos(ang) * 20}px,${Math.sin(ang) * 20}px) scale(.3)`, opacity: 0 }], 480, DEC)).then(() => c.remove());
  }
}

// ---------- Gol ----------

/** Balón «sports_soccer» de Material Symbols (Apache 2.0). */
/** Flecha hacia arriba en el mismo trazo que los iconos de Ajustes; `.abajo` la gira. */
const FLECHA = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" focusable="false" stroke-width="2.5"><path d="M12 19V5M6 11l6-6 6 6"/></svg>`;
const BALON = `<svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 3.3 1.35-.95c1.82.56 3.37 1.76 4.38 3.34l-.39 1.34-1.35.46L13 6.7V5.3zm-3.35-.95L11 5.3v1.4L7.01 9.49l-1.35-.46-.39-1.34c1.01-1.57 2.56-2.77 4.38-3.34zM7.08 17.11l-1.14.1C4.73 15.81 4 13.99 4 12c0-.12.01-.23.02-.35l1-.73 1.38.48 1.46 4.34-.78 1.37zm7.42 2.48c-.79.26-1.63.41-2.5.41s-1.71-.15-2.5-.41l-.69-1.49.64-1.1h5.11l.64 1.11-.7 1.48zM14.27 15H9.73l-1.35-4.02L12 8.44l3.63 2.54L14.27 15zm3.79 2.21-1.14-.1-.79-1.37 1.46-4.34 1.39-.47 1 .73c.01.11.02.22.02.34 0 1.99-.73 3.81-1.94 5.21z"/></svg>`;

/** Único punto de vibración: solo con «Sonido y vibración» activo y tras un gesto previo (sin él Chrome la bloquea y avisa en consola). */
export function vibrar(patron: number[]): void {
  if (puedeVibrar(sonidoActivo(), navigator.userActivation?.hasBeenActive)) navigator.vibrate?.(patron);
}

const esperar = (ms: number, lista: (() => void)[]) =>
  new Promise<void>((r) => {
    const t = setTimeout(r, ms);
    lista.push(() => {
      clearTimeout(t);
      r();
    });
  });

/** Confeti desde el centro del cartel hasta el fondo de la pantalla. Devuelve cómo quitarlo. */
function confeti(card: HTMLElement, colores: string[]): () => void {
  const cont = Object.assign(document.createElement("div"), { className: "confeti" });
  document.body.append(cont);
  const r = card.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const suelo = innerHeight - cy + 40;
  for (let i = 0; i < 56; i++) {
    const pz = document.createElement("i");
    pz.style.cssText = `left:${cx}px;top:${cy}px;width:${6 + Math.random() * 5}px;height:${9 + Math.random() * 7}px;background:${colores[i % colores.length]}`;
    cont.append(pz);
    const ang = ((-160 + Math.random() * 140) * Math.PI) / 180;
    const v = 160 + Math.random() * 230;
    const dx = Math.cos(ang) * v;
    const pico = Math.sin(ang) * v * 0.9;
    const giro = (Math.random() - 0.5) * 900;
    an(
      pz,
      [
        { transform: "translate(0,0) rotate(0)", opacity: 1, easing: "cubic-bezier(.15,.7,.4,1)" },
        { transform: `translate(${dx * 0.7}px,${pico}px) rotate(${giro * 0.4}deg)`, offset: 0.3, easing: "cubic-bezier(.5,0,.9,.6)" },
        { transform: `translate(${dx}px,${suelo}px) rotate(${giro}deg)`, opacity: 1, offset: 0.92 },
        { transform: `translate(${dx}px,${suelo}px) rotate(${giro}deg)`, opacity: 0 },
      ],
      1700 + Math.random() * 700,
      "linear",
      { fill: "forwards" },
    );
  }
  const t = setTimeout(() => cont.remove(), 2600);
  return () => {
    clearTimeout(t);
    cont.remove();
  };
}

/**
 * Banda «¡Gol!» sobre la caja del cartel, con el balón que cruza hacia la portería rival.
 * `fin` resuelve a true si terminó y a false si se canceló. `tuyo`: «¡Goool!», confeti y vibración.
 */
export function bandaGol(card: HTMLElement, lado: Lado, tuyo: boolean): { fin: Promise<boolean>; cancelar: () => void } {
  const esperas: (() => void)[] = [];
  const quitar: (() => void)[] = [];
  let cancelado = false;
  const cancelar = () => {
    cancelado = true;
    esperas.forEach((f) => f());
    quitar.forEach((f) => f());
  };
  const ejecutar = async (): Promise<boolean> => {
    const caja = card.querySelector<HTMLElement>(".caja");
    if (!caja) return true;
    const cs = getComputedStyle(card);
    if (tuyo) {
      vibrar([70, 50, 170]);
      const col = cs.getPropertyValue(`--c${lado}`).trim();
      quitar.push(confeti(card, [col, cs.getPropertyValue(`--t${lado}`).trim(), col]));
    }
    const b = document.createElement("div");
    b.className = "gol-banda";
    b.style.setProperty("--fondo", `var(--c${lado})`);
    b.style.background = "var(--fondo)";
    b.style.color = `var(--t${lado})`;
    b.append(Object.assign(document.createElement("span"), { className: "gol-txt", textContent: tuyo ? "¡Goool!" : "¡Gol!" }));
    caja.append(b);
    quitar.push(() => b.remove());
    await fin(an(b, [{ clipPath: `inset(0 ${lado === "l" ? "100% 0 0" : "0 0 100%"})` }, { clipPath: "inset(0 0 0 0)" }], 240, DEC, { fill: "forwards" }));
    if (cancelado) return false;
    an(b, [{ letterSpacing: ".02em" }, { letterSpacing: ".12em" }], 900, "ease-out", { fill: "forwards" });
    // El centro del balón recorre la diagonal, prolongada hasta que entra y sale entero.
    const sg = lado === "l" ? 1 : -1;
    const W = b.offsetWidth;
    const H = b.offsetHeight;
    const t = 48;
    const dur = 950;
    const e = t / (1.6 * H);
    const C = (u: number) => [(sg > 0 ? 0 : W) + (sg > 0 ? W : -W) * u, H - H * u] as const;
    const [x0, y0] = C(-e);
    const [x1, y1] = C(1 + e);
    const P = (u: number) => `translate(${x0 + (x1 - x0) * u - t / 2}px,${y0 + (y1 - y0) * u - t / 2}px)`;
    const ang = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
    const balon = document.createElement("span");
    balon.className = "balon";
    balon.innerHTML = `<span class="estela" style="transform:rotate(${ang}deg)"><i style="top:-13px;width:44px"></i><i style="top:-2px;width:70px"></i><i style="top:9px;width:38px"></i></span>${BALON}`;
    b.append(balon);
    an(balon, [{ transform: P(0) }, { transform: P(0.42), offset: 0.3 }, { transform: P(0.58), offset: 0.7 }, { transform: P(1) }], dur, "linear", { fill: "forwards" });
    an(balon.firstElementChild!, [{ opacity: 1 }, { opacity: 1, offset: 0.28 }, { opacity: 0.2, offset: 0.45 }, { opacity: 0.2, offset: 0.62 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], dur, "linear", { fill: "forwards" });
    an(b.firstElementChild!, [{ transform: "none" }, { transform: "scale(1.14)", offset: 0.35 }, { transform: "none" }], 420, "ease-out", { delay: dur * 0.36 });
    await esperar(dur * 0.9, esperas);
    if (cancelado) return false;
    for (let i = 0; i < 7; i++) {
      const r = Object.assign(document.createElement("i"), { className: "golpe" });
      r.style.left = `${sg > 0 ? W - 16 : 16}px`;
      r.style.top = "16px";
      r.style.rotate = `${ang - 75 + i * 25}deg`;
      b.append(r);
      void fin(an(r, [{ transform: "translateX(4px) scaleX(.2)", opacity: 1 }, { transform: "translateX(18px) scaleX(1)", opacity: 0 }], 360, DEC)).then(() => r.remove());
    }
    an(b, [{ transform: "none" }, { transform: `translate(${3 * sg}px,-2px)` }, { transform: `translate(${-2 * sg}px,1px)` }, { transform: "none" }], 180, "linear");
    await esperar(380, esperas);
    if (cancelado) return false;
    await fin(an(b, [{ clipPath: "inset(0 0 0 0)" }, { clipPath: `inset(0 ${lado === "l" ? "0 0 100%" : "100% 0 0"})` }], 220, ACC, { fill: "forwards" }));
    b.remove();
    return !cancelado;
  };
  return { fin: ejecutar(), cancelar };
}

// ---------- Empieza / Final ----------

const SILBATO = `<svg class="silbato" viewBox="0 0 56 36" width="104" height="67" aria-hidden="true"><circle cx="7" cy="10" r="4" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M10 12.5 14 15" stroke="currentColor" stroke-width="2.4"/><circle cx="21" cy="22" r="12" fill="currentColor"/><path d="M21 10h21a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H30z" fill="currentColor"/><circle cx="21" cy="22" r="4.5" fill="var(--fondo)"/><g class="ondas" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M48 9q3 6 0 12"/><path d="M52 5q5 10 0 20"/></g></svg>`;

/** Banda «Empieza» / «Final» en el color de la placa, con un silbato de fondo que pita. `fin` resuelve a false si se canceló. */
export function bandaSilbato(card: HTMLElement, texto: string, pitos: Pitos): { fin: Promise<boolean>; cancelar: () => void } {
  const esperas: (() => void)[] = [];
  const quitar: (() => void)[] = [];
  let cancelado = false;
  const cancelar = () => {
    cancelado = true;
    esperas.forEach((f) => f());
    quitar.forEach((f) => f());
  };
  const ejecutar = async (): Promise<boolean> => {
    const caja = card.querySelector<HTMLElement>(".caja");
    if (!caja) return true;
    const b = document.createElement("div");
    b.className = "gol-banda";
    b.style.setProperty("--fondo", "var(--placa)");
    b.style.background = "var(--fondo)";
    b.style.color = "var(--placa-tx)";
    b.append(Object.assign(document.createElement("span"), { className: "gol-txt", textContent: texto }));
    caja.append(b);
    quitar.push(() => b.remove());
    await fin(an(b, [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], 240, DEC, { fill: "forwards" }));
    if (cancelado) return false;
    const entra = 0.26;
    quitar.push(pitar(pitos, entra));
    const H = b.offsetHeight;
    const th = 67;
    const sx = 4;
    const sy = H / 2 - th / 2 + 6;
    const s = document.createElement("span");
    s.className = "balon silbato-vuela";
    s.style.left = `${sx}px`;
    s.style.top = `${sy}px`;
    s.innerHTML = SILBATO;
    b.append(s);
    an(s, [{ transform: "scale(0) rotate(-25deg)" }, { transform: "none" }], REBOTE.ms, REBOTE.easing);
    const sil = s.querySelector<SVGElement>(".silbato")!;
    const ondas = s.querySelector<SVGElement>(".ondas")!;
    const txt = b.firstElementChild!;
    const bx = sx + 104 * 0.86;
    const by = sy + th * 0.42;
    for (const [t, d] of pitos) {
      const o = { delay: (entra + t) * 1000 };
      an(sil, [{ transform: "none" }, { transform: "translate(-4px,-3px) rotate(-12deg)" }, { transform: "translate(3px,2px) rotate(8deg)" }, { transform: "translate(-2px,0) rotate(-5deg)" }, { transform: "none" }], d * 1000, "linear", o);
      an(ondas, [{ opacity: 0, transform: "translateX(-4px) scale(.7)" }, { opacity: 1, transform: "none", offset: 0.3 }, { opacity: 0, transform: "translateX(8px) scale(1.25)" }], d * 1000 + 140, "ease-out", o);
      an(txt, [{ transform: "none" }, { transform: "scale(1.12)", offset: 0.3 }, { transform: "none" }], d * 1000 + 60, "ease-out", o);
      for (let k = 0; k < 5; k++) {
        const r = Object.assign(document.createElement("i"), { className: "golpe" });
        r.style.cssText = `left:${bx}px;top:${by}px;rotate:${-50 + k * 25}deg;opacity:0`;
        b.append(r);
        void fin(an(r, [{ transform: "translateX(6px) scaleX(.2)", opacity: 1 }, { transform: `translateX(${22 + d * 20}px) scaleX(1)`, opacity: 0 }], 260 + d * 300, DEC, o)).then(() => r.remove());
      }
    }
    await esperar((entra + duracionPitos(pitos) + 0.25) * 1000, esperas);
    if (cancelado) return false;
    an(s, [{ transform: "none", opacity: 1 }, { transform: "scale(.6)", opacity: 0 }], 160, ACC, { fill: "forwards" });
    await fin(an(b, [{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(0 0 0 100%)" }], 220, ACC, { fill: "forwards" }));
    b.remove();
    return !cancelado;
  };
  return { fin: ejecutar(), cancelar };
}

// ---------- Aviso de gol fuera de vista ----------

let avisoActual: { el: HTMLElement; cerrar: () => void } | null = null;

/** Pastilla fija arriba: baja con SUAVE, se va a los 5 s y un aviso nuevo sustituye al anterior. `texto` va como texto, nunca como HTML. */
export function avisoGol(texto: string, arriba: boolean, alTocar: () => void): void {
  avisoActual?.cerrar();
  const el = document.createElement("button");
  el.type = "button";
  el.className = "aviso-gol";
  const ico = Object.assign(document.createElement("span"), { className: "mini-balon", innerHTML: BALON });
  el.append(ico, Object.assign(document.createElement("span"), { textContent: texto }), Object.assign(document.createElement("b"), { innerHTML: FLECHA }));
  if (!arriba) el.lastElementChild!.classList.add("abajo");
  // Arriba de todo tapa el logo y «Ajustes»: si la cabecera se ve, baja bajo ella.
  // En móvil solo cuenta la fila de la marca: el selector de día va debajo, dentro de `.cab`.
  const ancho = escritorio();
  const cab = document.querySelector(ancho ? ".cab" : ".cab-acc")?.getBoundingClientRect().bottom ?? 0;
  if (cab > 0) el.style.top = `${cab + (ancho ? 8 : 12)}px`;
  document.body.append(el);
  if (reducido()) fundido(el, 120);
  else an(el, [{ transform: "translate(-50%,-90px)" }, { transform: "translate(-50%,0)" }], SUAVE.ms, SUAVE.easing);
  let hecho = false;
  let tm: ReturnType<typeof setTimeout>;
  const cerrar = () => {
    if (hecho) return;
    hecho = true;
    clearTimeout(tm);
    if (avisoActual?.el === el) avisoActual = null;
    const salida = reducido() ? an(el, FADE_OUT, 120, STD, { fill: "forwards" }) : an(el, [{ transform: "translate(-50%,0)" }, { transform: "translate(-50%,-90px)" }], 220, ACC, { fill: "forwards" });
    void fin(salida).then(() => el.remove());
  };
  tm = setTimeout(cerrar, 5000);
  el.addEventListener("click", () => {
    cerrar();
    alTocar();
  });
  avisoActual = { el, cerrar };
}

// ---------- Tirar para actualizar ----------

/** Hueco (px) que queda abierto mientras se actualiza. */
const ESPERA_PX = 64;

/**
 * Gesto de tirar hacia abajo con la página arriba del todo (§3.5): táctil desde cualquier punto; ratón, desde la cabecera.
 * `touchmove` es no pasivo y solo se cancela mientras se tira. El balón gira hasta que `alActualizar` termina.
 */
export function tiron(alActualizar: () => Promise<void>): void {
  const app = document.querySelector<HTMLElement>(".app");
  const banda = document.querySelector<HTMLElement>(".banda");
  if (!app || !banda) return;
  const ptr = Object.assign(document.createElement("span"), { className: "ptr", innerHTML: BALON });
  document.body.append(ptr);
  let g: { x: number; y: number; dy: number; tira: boolean } | null = null;
  let ocupado = false;
  let visible = false;
  /** Vuelta de `.app` en curso; un tirón nuevo la cancela. */
  let vuelta: Animation | null = null;

  const poner = (dy: number) => {
    const r = resistencia(dy);
    if (reducido()) {
      // Balón estático: solo un fundido al cruzar el umbral.
      const ya = pasaUmbral(dy);
      if (ya !== visible) {
        visible = ya;
        ptr.style.transform = "translate(-50%, 24px)";
        limpiar(ptr);
        an(ptr, ya ? FADE : FADE_OUT, 100, STD, { fill: "forwards" });
      }
      return;
    }
    vuelta?.cancel();
    vuelta = null;
    document.body.classList.add("tirando");
    app.style.transform = `translateY(${r}px)`;
    ptr.style.opacity = String(Math.min(1, r / 45));
    ptr.style.transform = `translate(-50%, ${r - 50}px) scale(${0.6 + (Math.min(r, UMBRAL) / UMBRAL) * 0.4})`;
  };

  const soltar = async (dy: number) => {
    const listo = pasaUmbral(dy);
    const lim = () => {
      limpiar(ptr);
      ptr.style.opacity = "0";
      ptr.style.transform = "";
      visible = false;
    };
    if (reducido()) {
      if (listo) void alActualizar();
      lim();
      return;
    }
    ocupado = true;
    let r = resistencia(dy);
    if (listo) {
      // La página espera abierta, con el balón girando, hasta que llegan los datos (mín. 500 ms, máx. 8 s).
      an(app, [{ transform: `translateY(${r}px)` }, { transform: `translateY(${ESPERA_PX}px)` }], 180, DEC);
      r = ESPERA_PX;
      app.style.transform = `translateY(${r}px)`;
      ptr.style.opacity = "1";
      ptr.style.transform = `translate(-50%, ${r - 50}px)`;
      const giro = ptr.querySelector("svg")!.animate([{ rotate: "0deg" }, { rotate: "360deg" }], { duration: 700, iterations: Infinity });
      const pausa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
      await Promise.all([Promise.race([alActualizar().catch(() => {}), pausa(8000)]), pausa(500)]);
      giro.cancel();
    }
    app.style.transform = "";
    // El césped de detrás se quita cuando `.app` ha vuelto, no antes (si no, asoma el fondo).
    const a = (vuelta = an(app, [{ transform: `translateY(${r}px)` }, { transform: "none" }], SUAVE.ms, SUAVE.easing));
    void fin(a).then(() => {
      if (vuelta !== a) return;
      vuelta = null;
      document.body.classList.remove("tirando");
    });
    if (!listo) {
      await fin(an(ptr, FADE_OUT, 150, STD));
      lim();
      ocupado = false;
      return;
    }
    // Chute como un gol: estela detrás, golpe en el borde superior, la cabecera tiembla y el punto salta.
    const t0 = ptr.style.transform;
    const est = Object.assign(document.createElement("span"), {
      className: "estela",
      innerHTML: '<i style="top:-13px;width:44px"></i><i style="top:-2px;width:70px"></i><i style="top:9px;width:38px"></i>',
    });
    est.style.transform = "rotate(-90deg)";
    ptr.prepend(est);
    an(est, FADE, 120, "linear");
    await fin(an(ptr, [{ transform: t0 }, { transform: "translate(-50%,-70px) scale(.9)" }], 240, ACC, { fill: "forwards" }));
    est.remove();
    lim();
    for (let i = 0; i < 7; i++) {
      const s = Object.assign(document.createElement("i"), { className: "golpe" });
      s.style.cssText = `position:fixed;z-index:5;left:50%;top:8px;color:#f2f7f2;rotate:${-165 + i * 25}deg`;
      document.body.append(s);
      void fin(an(s, [{ transform: "translateX(4px) scaleX(.2)", opacity: 1 }, { transform: "translateX(26px) scaleX(1)", opacity: 0 }], 380, DEC)).then(() => s.remove());
    }
    an(banda, [{ transform: "none" }, { transform: "translate(3px,-3px)" }, { transform: "translate(-3px,2px)" }, { transform: "translate(2px,-1px)" }, { transform: "none" }], 220, "linear");
    botaPunto("salta");
    ocupado = false;
  };

  const empezar = (x: number, y: number) => {
    if (ocupado || scrollY > 1) return;
    g = { x, y, dy: 0, tira: false };
  };
  const mover = (x: number, y: number): boolean => {
    if (!g || scrollY > 1) return false;
    const dx = x - g.x;
    const dy = y - g.y;
    if (!g.tira) {
      // Se cancela desde el primer píxel hacia abajo: si no, iOS se queda el gesto y ya no lo suelta.
      if (Math.abs(dx) + Math.abs(dy) < 6) return esTiron(dx, dy);
      if (!esTiron(dx, dy)) {
        g = null;
        return false;
      }
      g.tira = true;
    }
    g.dy = Math.max(0, dy);
    poner(g.dy);
    return true;
  };
  const terminar = (cancelado: boolean) => {
    const e = g;
    g = null;
    if (e?.tira) void soltar(cancelado ? 0 : e.dy);
  };

  // En `document`: con pocos partidos, `.app` no llega al final de la pantalla. Los diálogos se quedan su gesto.
  document.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length > 1) return terminar(true); // pellizco
      if (!document.querySelector("dialog[open]")) empezar(e.touches[0]!.clientX, e.touches[0]!.clientY);
    },
    { passive: true },
  );
  document.addEventListener(
    "touchmove",
    (e) => {
      if (mover(e.touches[0]!.clientX, e.touches[0]!.clientY) && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener("touchend", () => terminar(false));
  document.addEventListener("touchcancel", () => terminar(true));

  banda.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    // En escritorio «Actualizar» está en la cabecera: con ratón no se tira (spec-escritorio §3.6).
    if (escritorio()) return;
    empezar(e.clientX, e.clientY);
    if (!g) return;
    e.preventDefault(); // Sin selección de texto al arrastrar con el ratón.
    banda.setPointerCapture(e.pointerId);
  });
  banda.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") mover(e.clientX, e.clientY);
  });
  banda.addEventListener("pointerup", (e) => e.pointerType === "mouse" && terminar(false));
  banda.addEventListener("pointercancel", (e) => e.pointerType === "mouse" && terminar(true));
}
