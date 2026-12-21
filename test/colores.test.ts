import { describe, expect, it } from "vitest";
import { contraste, suavizar, textoSobre } from "../src/lib/colores";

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
