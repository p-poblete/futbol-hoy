import { describe, expect, it } from "vitest";
import { contraste, mitadContraPlaca, textoSobre } from "../src/lib/colores";
import { placa } from "../src/lib/formato";
import type { Partido } from "../src/lib/tipos";

const ZONA = "America/Lima";
const AHORA = Date.parse("2026-12-20T20:00:00Z"); // 15:00 en Lima
const min = (n: number) => n * 60_000;
const eq = (id: string) => ({ id, nombre: id, abreviatura: id, logo: null, goles: null, color: null, colorAlterno: null });
const partido = (inicio: number): Partido =>
  ({ id: "1", inicio: new Date(inicio).toISOString(), estado: { codigo: "STATUS_SCHEDULED", apartado: "porJugar" }, local: eq("a"), visitante: eq("b") }) as unknown as Partido;
const g = (inicio: number) => placa(partido(inicio), AHORA, ZONA);

describe("mitadContraPlaca", () => {
  it("tema claro: una mitad casi negra se aclara hasta contraste >= 1,6", () => {
    const r = mitadContraPlaca("#141414", "#111111");
    expect(r).not.toBe("#141414");
    expect(contraste(r, "#111111")).toBeGreaterThanOrEqual(1.6);
  });
  it("tema oscuro: una mitad casi blanca se oscurece", () => {
    const r = mitadContraPlaca("#f2f2f2", "#efefea");
    expect(contraste(r, "#efefea")).toBeGreaterThanOrEqual(1.6);
    expect(r).not.toBe("#f2f2f2");
  });
  it("sin parecido no cambia", () => {
    expect(mitadContraPlaca("#c8102e", "#111111")).toBe("#c8102e");
    expect(mitadContraPlaca("#123456", "#efefea")).toBe("#123456");
  });
  it("tope de 10 pasos: negro puro sobre placa #111 acaba en blanco", () => {
    expect(mitadContraPlaca("#000000", "#111111")).not.toBe("#000000");
    expect(contraste(mitadContraPlaca("#000000", "#111111"), "#111111")).toBeGreaterThanOrEqual(1.6);
  });
  it("el texto se recalcula con textoSobre", () => {
    const r = mitadContraPlaca("#141414", "#111111");
    expect(textoSobre(r)).toBe(contraste(r, "#111111") >= contraste(r, "#ffffff") ? "#111" : "#fff");
    expect(textoSobre("#000000")).toBe("#fff");
    expect(textoSobre("#ffffff")).toBe("#111");
  });
});

describe("placa: cuenta atrás grande (C7)", () => {
  it("45 min: «45 min» y «15:45»", () => expect(g(AHORA + min(45))).toMatchObject({ principal: "45 min", etiqueta: "15:45" }));
  it("60 min: «1 h»", () => expect(g(AHORA + min(60)).principal).toBe("1 h"));
  it("65 min: «1 h 05»", () => expect(g(AHORA + min(65)).principal).toBe("1 h 05"));
  it("150 min: «2 h 30»", () => expect(g(AHORA + min(150)).principal).toBe("2 h 30"));
  it("30 s: «Ya empieza»", () => expect(g(AHORA + 30_000).principal).toBe("Ya empieza"));
  it("hora ya pasada y por jugar: «Ya empieza»", () => expect(g(AHORA - min(5)).principal).toBe("Ya empieza"));
  it("más de 15 min pasada y aún por jugar: hora y «Sin confirmar»", () =>
    expect(g(AHORA - min(16))).toMatchObject({ principal: "14:44", etiqueta: "Sin confirmar" }));
  it("6 h o más: hora grande", () => expect(g(AHORA + min(360))).toMatchObject({ principal: "21:00", etiqueta: "En 6 h" }));
  it("5 h 59: aún cuenta atrás", () => expect(g(AHORA + min(359)).principal).toBe("5 h 59"));
  it("mañana: hora grande, sin línea pequeña", () => expect(g(AHORA + min(60 * 20))).toMatchObject({ principal: "11:00", etiqueta: null }));
});

describe("placa retrasado", () => {
  it("retrasado con la hora pasada muestra el estado y la hora pequeña", () => {
    const p = { ...partido(AHORA - min(10)), estado: { codigo: "STATUS_DELAYED", apartado: "porJugar", etiqueta: "Retrasado" } } as unknown as Partido;
    expect(placa(p, AHORA, ZONA)).toMatchObject({ principal: "Retrasado", etiqueta: "14:50" });
  });
});
