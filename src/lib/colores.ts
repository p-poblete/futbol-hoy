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

/** Regla 1: un color casi blanco pasa a #f2f2f2. */
const sinBlanco = (c: string) => (luminancia(c) > 0.85 ? CLARO : c);

/** Regla 5: texto sobre la mitad. */
export const textoSobre = (fondo: string) => (luminancia(fondo) > 0.6 ? "#111" : "#fff");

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
