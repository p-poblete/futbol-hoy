/** Colores de clubes (docs/diseno.md §3). Funciones puras; el cliente aporta los píxeles del escudo. */

export type Rgb = [number, number, number];
/** Píxeles opacos del escudo, ya reducidos (r,g,b). */
export type Pixeles = Rgb[];

const NEUTRO = "#3a3a38";
const CLARO = "#f2f2f2";
const OSCURO = "#141414";

export function rgb(hex: string): Rgb {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function aHex(c: Rgb): string {
  return `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

export function luminancia(hex: string): number {
  const [r, g, b] = rgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function distancia(a: string, b: string): number {
  const x = rgb(a);
  const y = rgb(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** Mezcla `hex` con `con` en la proporción `f` (0..1). */
export function mezcla(hex: string, con: string, f: number): string {
  const a = rgb(hex);
  const b = rgb(con);
  return aHex(a.map((v, i) => v + (b[i]! - v) * f) as Rgb);
}

/** Color ESPN («rrggbb», sin #) → «#rrggbb»; null o inválido → null. */
export function normalizarHex(c: string | null | undefined): string | null {
  if (!c) return null;
  const s = c.replace("#", "");
  return /^[0-9a-fA-F]{6}$/.test(s) ? `#${s.toLowerCase()}` : null;
}

/** Regla 1b: los azules oscuros o medios muy saturados de ESPN (#0000ff y vecinos; los celestes no) bajan a saturación 0,68 en HSL. */
export function suavizar(hex: string): string {
  const [r, g, b] = rgb(hex).map((v) => v / 255) as Rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return hex;
  const sat = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const tono = (h * 60 + 360) % 360;
  if (sat <= 0.8 || l > 0.55 || tono < 200 || tono > 260) return hex;
  const c = (1 - Math.abs(2 * l - 1)) * 0.68;
  const x = c * (1 - Math.abs(((tono / 60) % 2) - 1));
  const m = l - c / 2;
  const [r1, g1, b1]: Rgb = tono < 240 ? [0, x, c] : [x, 0, c];
  return aHex([r1, g1, b1].map((v) => Math.round((v + m) * 255)) as Rgb);
}

/** Regla 1: un color casi blanco pasa a #f2f2f2; los azules muy saturados se suavizan. */
const sinBlanco = (c: string) => (luminancia(c) > 0.85 ? CLARO : suavizar(c));

/** Regla 5: texto sobre la mitad. */
/** Luminancia relativa WCAG 2.x (0..1). */
function luminanciaWcag(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste WCAG entre dos colores (1..21). */
export function contraste(a: string, b: string): number {
  const [x, y] = [luminanciaWcag(a), luminanciaWcag(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Texto sobre la mitad: el de mayor contraste WCAG entre #111 y #fff. */
export const textoSobre = (fondo: string) => (contraste(fondo, "#111111") >= contraste(fondo, "#ffffff") ? "#111" : "#fff");

export interface ColoresClub {
  color: string | null;
  colorAlterno: string | null;
}

/** Reglas 1 y 2: fondos base de local y visitante. */
export function fondosBase(local: ColoresClub, visitante: ColoresClub): { l: string; v: string } {
  const l = sinBlanco(normalizarHex(local.color) ?? NEUTRO);
  let v = sinBlanco(normalizarHex(visitante.color) ?? NEUTRO);
  if (distancia(l, v) < 110) {
    const alt = normalizarHex(visitante.colorAlterno);
    const alterno = alt ? sinBlanco(alt) : null;
    if (alterno && distancia(l, alterno) >= 110) v = alterno;
    else v = luminancia(l) < 0.15 ? CLARO : OSCURO;
  }
  return { l, v };
}

/** Fracción de píxeles del escudo a menos de 90 de distancia del fondo. */
export function choque(px: Pixeles, fondo: string): number {
  if (px.length === 0) return 0;
  const c = rgb(fondo);
  let n = 0;
  for (const p of px) if (Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) < 90) n++;
  return n / px.length;
}

/** Regla 3: ajusta el fondo lo justo para que el escudo se lea (sin medallón). */
export function ajustarPorEscudo(px: Pixeles, fondo: string): string {
  if (choque(px, fondo) < 0.2) return fondo;
  const candidatos =
    luminancia(fondo) > 0.85
      ? ["#dcdcd6", "#c4c4bc", OSCURO]
      : [
          mezcla(fondo, "#000000", 0.2),
          mezcla(fondo, "#000000", 0.32),
          mezcla(fondo, "#000000", 0.45),
          mezcla(fondo, "#ffffff", 0.25),
          mezcla(fondo, "#ffffff", 0.4),
        ];
  let mejor = candidatos[0]!;
  let min = 1;
  for (const c of candidatos) {
    const k = choque(px, c);
    if (k < 0.2) return c;
    if (k < min) {
      min = k;
      mejor = c;
    }
  }
  return mejor;
}

/** Regla 4: repaso final de las dos mitades. */
export function repaso(l: string, v: string): { l: string; v: string } {
  if (distancia(l, v) < 90) return { l, v: luminancia(l) < 0.15 ? CLARO : OSCURO };
  return { l, v };
}

export interface FondosFinales {
  l: string;
  v: string;
  tl: string;
  tv: string;
}

/** Fondos y textos finales; `ajusteL`/`ajusteV` son los fondos ya ajustados por la regla 3 (o null si no se conocen). */
export function colorearCartel(
  local: ColoresClub,
  visitante: ColoresClub,
  ajusteL: string | null,
  ajusteV: string | null,
): FondosFinales {
  const base = fondosBase(local, visitante);
  const { l, v } = repaso(ajusteL ?? base.l, ajusteV ?? base.v);
  return { l, v, tl: textoSobre(l), tv: textoSobre(v) };
}
