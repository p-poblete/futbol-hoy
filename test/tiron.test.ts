import { describe, expect, it } from "vitest";
import { esTiron, pasaUmbral, resistencia, UMBRAL } from "../src/lib/tiron";

describe("tirar para actualizar", () => {
  it("la resistencia empieza en 0, crece y no pasa de 130", () => {
    expect(resistencia(0)).toBe(0);
    expect(resistencia(-20)).toBe(0);
    expect(resistencia(100)).toBeGreaterThan(resistencia(50));
    expect(resistencia(5000)).toBeLessThan(130);
  });
  it("el umbral se cruza hacia los 131,4 px de dedo", () => {
    expect(resistencia(131)).toBeLessThan(UMBRAL);
    expect(resistencia(132)).toBeGreaterThan(UMBRAL);
    expect(pasaUmbral(120)).toBe(false);
    expect(pasaUmbral(135)).toBe(true);
  });
  it("solo es tirón bajando y más vertical que horizontal", () => {
    expect(esTiron(5, 20)).toBe(true);
    expect(esTiron(0, -20)).toBe(false);
    expect(esTiron(30, 20)).toBe(false);
  });
});
