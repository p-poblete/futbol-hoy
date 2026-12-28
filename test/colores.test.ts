import { describe, expect, it } from "vitest";
import { colorContorno, colorDominante, colorearCartel, sinColorEspn, contraste, deltaE, fondosBase, mitadContraPlaca, necesitaContorno, suavizar, textoSobre, rgb, type Rgb } from "../src/lib/colores";
import { CLUBES } from "./fixtures/clubes-espn";

describe("suavizar", () => {
  it("baja la saturación de los azules puros de ESPN", () => {
    expect(suavizar("#0000ff")).toBe("#2929d6");
    expect(suavizar("#0000dd")).toBe("#2323ba");
  });
  it("no toca colores fuera del azul ni azules ya moderados", () => {
    expect(suavizar("#e20520")).toBe("#e20520");
    expect(suavizar("#3366cc")).toBe("#3366cc");
    expect(suavizar("#111111")).toBe("#111111");
  });
});

describe("textoSobre (contraste WCAG)", () => {
  it("elige el texto con más contraste, también en tonos medios", () => {
    for (const fondo of ["#7f7fe6", "#288a00", "#c56666", "#0a5c36", "#ffd700", "#ffffff", "#000000"]) {
      const t = textoSobre(fondo);
      const otro = t === "#111" ? "#ffffff" : "#111111";
      expect(contraste(fondo, t === "#111" ? "#111111" : "#ffffff")).toBeGreaterThanOrEqual(contraste(fondo, otro));
    }
    expect(textoSobre("#7f7fe6")).toBe("#111");
    expect(textoSobre("#000000")).toBe("#fff");
  });
});

describe("textoSobre en tonos medios", () => {
  it("nunca baja de 4,5:1 (con #000 si #111 no llega)", () => {
    for (let r = 0; r < 256; r += 17) for (let g = 0; g < 256; g += 17) for (let b = 0; b < 256; b += 51) {
      const f = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
      const t = textoSobre(f);
      expect(contraste(f, t === "#fff" ? "#ffffff" : t === "#000" ? "#000000" : "#111111")).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("colores de clubes v2 (spec-rediseno §3.8)", () => {
  const club = (n: string) => CLUBES.find((c) => c.nombre === n)!;
  const TEMAS = { claro: "#111111", oscuro: "#efefea" };

  it("C21: Rayo rojo, Málaga celeste, Ipswich crema; ninguno gris", () => {
    const rm = fondosBase(club("Rayo"), club("Málaga"));
    expect(rm).toEqual({ l: "#cd0000", v: "#b9e8f0" });
    const bi = fondosBase(club("Brighton"), club("Ipswich"));
    expect(bi.v).toBe("#f5f2dc");
    expect(deltaE(bi.l, bi.v)).toBeGreaterThanOrEqual(20);
  });

  it("C21: Charlton rojo, Lyon blanco; Spurs y Cagliari conservan el tono OKLab (±15°) en ambos temas", () => {
    const tono = (hex: string) => {
      const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as Rgb;
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      return (Math.atan2(0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s) * 180) / Math.PI;
    };
    const dif = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
    const otro = club("Ipswich");
    for (const n of ["Charlton N", "Municipal", "Anápolis", "Aris"]) expect(fondosBase(club(n), otro).l, n).toBe("#c60000");
    expect(fondosBase(club("Lyon"), otro).l).toBe("#f2f2f2");
    for (const placa of Object.values(TEMAS)) {
      for (const [n, orig] of [["Spurs", "#052a87"], ["Cagliari", "#282846"]] as const) {
        const f = colorearCartel(club(n), otro, placa).l;
        expect(dif(tono(f), tono(orig)), `${n} ${placa} ${f}`).toBeLessThanOrEqual(15);
      }
      const ch = colorearCartel(club("Charlton N"), otro, placa).l;
      const [r, g, b] = rgb(ch);
      expect(r > g * 2 && r > b * 2, `Charlton ${placa} ${ch}`).toBe(true);
    }
  });

  it("blanco: solo con croma ≤ 20; la crema y el celeste se conservan", () => {
    expect(fondosBase({ color: "F5F2DC", colorAlterno: null }, { color: "000000", colorAlterno: null }).l).toBe("#f5f2dc");
    expect(fondosBase({ color: "ffffff", colorAlterno: null }, { color: "000000", colorAlterno: null }).l).toBe("#f2f2f2");
  });

  it("C22: todos los pares de clubes reales, en ambos temas, se separan y el texto llega a 4,5:1", () => {
    for (const placa of Object.values(TEMAS)) {
      for (const a of CLUBES) for (const b of CLUBES) {
        if (a === b) continue;
        const base = fondosBase(a, b);
        const f = colorearCartel(a, b, placa);
        const etiqueta = `${a.nombre}–${b.nombre} ${placa}`;
        expect(f.l, etiqueta).toBe(mitadContraPlaca(base.l, placa));
        expect(deltaE(f.l, f.v), etiqueta).toBeGreaterThanOrEqual(20);
        expect(contraste(f.l, f.tl === "#fff" ? "#ffffff" : f.tl === "#000" ? "#000000" : "#111111"), etiqueta).toBeGreaterThanOrEqual(4.5);
        expect(contraste(f.v, f.tv === "#fff" ? "#ffffff" : f.tv === "#000" ? "#000000" : "#111111"), etiqueta).toBeGreaterThanOrEqual(4.5);
      }
    }
  }, 30_000); // recorre todos los pares: en un CI cargado supera los 5 s por defecto

  it("C22: el local solo cambia por blanco con alterno o por la placa", () => {
    for (const a of CLUBES) {
      const l = fondosBase(a, CLUBES[0]!).l;
      const c = a.color ? `#${a.color.toLowerCase()}` : null;
      const alt = a.colorAlterno ? `#${a.colorAlterno.toLowerCase()}` : null;
      expect([c && suavizar(c), alt && suavizar(alt), "#f2f2f2"], a.nombre).toContain(l);
    }
  });

  it("C23: contorno solo si el escudo se funde con el fondo", () => {
    const px = (c: Rgb, n: number): Rgb[] => Array.from({ length: n }, () => c);
    expect(necesitaContorno([...px([255, 255, 255], 30), ...px([200, 0, 0], 70)], "#f2f2f2")).toBe(true);
    expect(necesitaContorno([...px([255, 255, 255], 10), ...px([200, 0, 0], 90)], "#f2f2f2")).toBe(false);
    expect(necesitaContorno([], "#f2f2f2")).toBe(false);
    expect(colorContorno("#f2f2f2")).toBe("oscuro");
    expect(colorContorno("#141414")).toBe("blanco");
  });
});

describe("color del escudo cuando ESPN no lo da (§3.8 punto 8)", () => {
  const rep = (c: Rgb, n: number): Rgb[] => Array.from({ length: n }, () => c);
  it("sinColorEspn: dos negros, dos blancos, blanco y gris", () => {
    for (const [a, b] of [["000000", "000000"], ["1a1a1a", "1a1a1a"], ["ffffff", "ffffff"], ["ffffff", "666666"], ["666666", "ffffff"]]) expect(sinColorEspn(a, b)).toBe(true);
  });
  it("sinColorEspn: con algún color de verdad, no", () => {
    for (const [a, b] of [["1a1a1a", "ffff00"], ["ffffff", "cd0000"], ["000000", "ffffff"], ["0000ff", "0000ff"]]) expect(sinColorEspn(a, b)).toBe(false);
    expect(sinColorEspn(null, "000000")).toBe(false);
  });
  it("colorDominante: escudo de color → su color; mezcla → el cubo más poblado", () => {
    expect(colorDominante([...rep([200, 20, 30], 50), ...rep([255, 255, 255], 50)])).toBe("#c8141e");
    expect(colorDominante([...rep([200, 20, 30], 30), ...rep([20, 30, 200], 20), ...rep([255, 255, 255], 50)])).toBe("#c8141e");
  });
  it("colorDominante: sin color (grises, <15 % con croma, vacío) → null", () => {
    expect(colorDominante(rep([120, 120, 120], 100))).toBeNull();
    expect(colorDominante([...rep([200, 20, 30], 10), ...rep([255, 255, 255], 90)])).toBeNull();
    expect(colorDominante([])).toBeNull();
  });
  it("club sin color de ESPN toma el derivado; sin derivado, el neutro; con color de ESPN, lo ignora", () => {
    const rival = { color: "ffff00", colorAlterno: null };
    const rojo = { color: "000000", colorAlterno: "000000", derivado: "#c8141e" };
    expect(fondosBase(rojo, rival).l).toBe("#c8141e");
    expect(fondosBase({ ...rojo, derivado: null }, rival).l).toBe("#000000");
    expect(fondosBase({ color: "1a1a1a", colorAlterno: "ffff00", derivado: "#c8141e" }, rival).l).toBe("#ffff00");
  });
  it("Dunfermline (1a1a1a/ffff00) sale amarillo en tema claro", () => {
    expect(colorearCartel({ color: "1a1a1a", colorAlterno: "ffff00" }, { color: "e20520", colorAlterno: null }, "#111111").l).toBe("#ffff00");
  });
});
