/** Colores de clubes (docs/spec-rediseno.md §3.8). Funciones puras; el cliente aporta los píxeles del escudo. */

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

/** Regla 1: «blanco» = luminancia > 0,85 y croma RGB ≤ 20 (la crema y el celeste no lo son). */
function esBlanco(hex: string): boolean {
  const c = rgb(hex);
  return luminancia(hex) > 0.85 && Math.max(...c) - Math.min(...c) <= 20;
}

/** Regla 6: «negro» = luminancia WCAG < 0,08 y croma RGB ≤ 20 (1a1a1a lo es; 282846 no). */
function esNegro(hex: string): boolean {
  const c = rgb(hex);
  return luminanciaWcag(hex) < 0.08 && Math.max(...c) - Math.min(...c) <= 20;
}

const esNeutro = (hex: string) => esBlanco(hex) || esNegro(hex);

/** Colores 1 y 6: el blanco o el negro ceden al alterno si es «de color»; si no, el blanco pasa a #f2f2f2 y el negro se queda. */
function resolver(color: string | null, alterno: string | null): string {
  const c = normalizarHex(color) ?? NEUTRO;
  if (!esNeutro(c)) return suavizar(c);
  const alt = normalizarHex(alterno);
  if (alt && !esNeutro(alt)) return suavizar(alt);
  return esBlanco(c) ? CLARO : c;
}

const croma = (hex: string) => Math.max(...rgb(hex)) - Math.min(...rgb(hex));

/** Punto 8 de §3.8: ESPN no da color si manda dos negros, dos blancos, o blanco y gris (gris = sin croma, ni blanco ni negro). */
export function sinColorEspn(color: string | null | undefined, alterno: string | null | undefined): boolean {
  const a = normalizarHex(color);
  const b = normalizarHex(alterno);
  if (!a || !b) return false;
  const gris = (h: string) => croma(h) <= 20 && !esBlanco(h) && !esNegro(h);
  return (esNegro(a) && esNegro(b)) || (esBlanco(a) && esBlanco(b)) || (esBlanco(a) && gris(b)) || (gris(a) && esBlanco(b));
}

/**
 * Color dominante del escudo: entre los píxeles con croma ≥ 40, el cubo de 32 por canal más poblado (se devuelve la media de sus píxeles),
 * siempre que esos píxeles sean ≥ 15 % del escudo. Si no, null.
 */
export function colorDominante(px: Pixeles): string | null {
  const vivos = px.filter((p) => Math.max(...p) - Math.min(...p) >= 40);
  if (px.length === 0 || vivos.length / px.length < 0.15) return null;
  const cubos = new Map<number, Rgb[]>();
  for (const p of vivos) {
    const k = ((p[0] >> 5) << 6) | ((p[1] >> 5) << 3) | (p[2] >> 5);
    cubos.set(k, [...(cubos.get(k) ?? []), p]);
  }
  const mayor = [...cubos.values()].sort((a, b) => b.length - a.length)[0]!;
  return aHex([0, 1, 2].map((i) => mayor.reduce((t, p) => t + p[i]!, 0) / mayor.length) as Rgb);
}

type Lab = [number, number, number];

/** sRGB → OKLab (Ottosson). */
function oklab(hex: string): Lab {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** OKLab → «#rrggbb» (recorta lo que quede fuera de gamut). */
function deOklab([L, a, b]: Lab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return aHex(
    lin.map((v) => {
      const c = Math.min(1, Math.max(0, v));
      return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
    }) as Rgb,
  );
}

/** Diferencia perceptiva ΔE en OKLab × 100. */
export function deltaE(a: string, b: string): number {
  const x = oklab(a);
  const y = oklab(b);
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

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
export function textoSobre(fondo: string): string {
  const blanco = contraste(fondo, "#ffffff");
  const tinta = contraste(fondo, "#111111");
  if (blanco >= tinta && blanco >= 4.5) return "#fff";
  if (tinta >= 4.5) return "#111";
  // Tonos medios: ni #111 ni #fff llegan a 4,5; el mayor de blanco y negro puro siempre llega (≥ 4,58).
  return blanco >= contraste(fondo, "#000000") ? "#fff" : "#000";
}

/** Placa del tema: #111 (claro) o #efefea (oscuro). Si la mitad se le parece (contraste < 1,6), sube o baja la L de OKLab (tono y croma conservados) en pasos de 0,05, máx. 10. */
export function mitadContraPlaca(fondo: string, placa: string): string {
  const signo = luminanciaWcag(placa) < 0.5 ? 1 : -1;
  const [L, a, b] = oklab(fondo);
  let c = fondo;
  for (let i = 1; i <= 10 && contraste(c, placa) < 1.6; i++) c = deOklab([Math.min(1, Math.max(0, L + signo * 0.05 * i)), a, b]);
  return c;
}

export interface ColoresClub {
  color: string | null;
  colorAlterno: string | null;
  /** Color sacado del escudo (solo se usa si ESPN no da color; punto 8 de §3.8). */
  derivado?: string | null;
}

/** Color base del club: el derivado del escudo si ESPN no da color, y si no, las reglas 1 y 6. */
function resolverClub(c: ColoresClub): string {
  const d = normalizarHex(c.derivado);
  return d && sinColorEspn(c.color, c.colorAlterno) ? suavizar(d) : resolver(c.color, c.colorAlterno);
}

/** Distancia mínima (ΔE × 100) entre las dos mitades. */
const SEPARACION = 20;

/**
 * Regla 2: el visitante cede, el local no. Prueba en orden su color, su alterno (si no es blanco ni negro), su luminosidad OKLab ±0,15 y ±0,28 (primero el
 * sentido que más se aleja del local) y, al final, #141414 o #f2f2f2. `ajuste` es lo que se le hará a la mitad antes de medir.
 */
function elegirVisitante(l: string, v: string, alterno: string | null, ajuste: (c: string) => string): string {
  const Ll = oklab(l)[0];
  const [Lv, av, bv] = oklab(v);
  const lejos = Math.abs(Lv + 0.15 - Ll) >= Math.abs(Lv - 0.15 - Ll) ? 1 : -1;
  const variantes = [0.15, 0.28].flatMap((d) => [lejos * d, -lejos * d]).map((d) => deOklab([Math.min(1, Math.max(0, Lv + d)), av, bv]));
  const alt = normalizarHex(alterno);
  const candidatos = [v, ...(alt && !esNeutro(alt) ? [suavizar(alt)] : []), ...variantes].map(ajuste);
  const ok = candidatos.find((c) => deltaE(l, c) >= SEPARACION);
  if (ok) return ok;
  return [OSCURO, CLARO].map(ajuste).sort((a, b) => deltaE(l, b) - deltaE(l, a))[0]!;
}

/** Reglas 1 y 2: fondos base de local y visitante. */
export function fondosBase(local: ColoresClub, visitante: ColoresClub): { l: string; v: string } {
  const l = resolverClub(local);
  return { l, v: elegirVisitante(l, resolverClub(visitante), visitante.colorAlterno, (c) => c) };
}

export interface FondosFinales {
  l: string;
  v: string;
  tl: string;
  tv: string;
}

/** Regla 4: fondos y textos finales con la placa del tema (#111111 claro, #efefea oscuro): mitadContraPlaca y, si ya no se separan, regla 2 de nuevo. */
export function colorearCartel(local: ColoresClub, visitante: ColoresClub, placa: string): FondosFinales {
  const base = fondosBase(local, visitante);
  const l = mitadContraPlaca(base.l, placa);
  let v = mitadContraPlaca(base.v, placa);
  if (deltaE(l, v) < SEPARACION) v = elegirVisitante(l, resolverClub(visitante), visitante.colorAlterno, (c) => mitadContraPlaca(c, placa));
  return { l, v, tl: textoSobre(l), tv: textoSobre(v) };
}

/** Regla 3: ¿se funde el escudo con el fondo? (> 20 % de los píxeles opacos a ΔE < 12). */
export function necesitaContorno(px: Pixeles, fondo: string): boolean {
  if (px.length === 0) return false;
  const f = oklab(fondo);
  let n = 0;
  for (const p of px) {
    const o = oklab(aHex(p));
    if (100 * Math.hypot(o[0] - f[0], o[1] - f[1], o[2] - f[2]) < 12) n++;
  }
  return n / px.length > 0.2;
}

/** Color del contorno: blanco o #111, el de más contraste con el fondo. */
export function colorContorno(fondo: string): "blanco" | "oscuro" {
  return contraste(fondo, "#ffffff") >= contraste(fondo, "#111111") ? "blanco" : "oscuro";
}
