import { describe, expect, it } from "vitest";
import { escribirSonido, leerSonido } from "../src/lib/preferencias";
import { PITO_EMPIEZA, PITO_FINAL, duracionPitos, puedeVibrar } from "../src/lib/sonido";

describe("sonido", () => {
  it("activado por defecto y se recuerda", () => {
    expect(leerSonido(null)).toBe(true);
    expect(leerSonido(escribirSonido(false))).toBe(false);
    expect(leerSonido(escribirSonido(true))).toBe(true);
  });
  it("vibra solo con ajuste y gesto previo", () => {
    expect(puedeVibrar(true, true)).toBe(true);
    expect(puedeVibrar(false, true)).toBe(false);
    expect(puedeVibrar(true, false)).toBe(false);
    expect(puedeVibrar(true, undefined)).toBe(false);
  });
  it("un pitido al empezar y tres al terminar", () => {
    expect(PITO_EMPIEZA).toHaveLength(1);
    expect(PITO_FINAL).toHaveLength(3);
    expect(duracionPitos(PITO_FINAL)).toBeCloseTo(1.39);
  });
});
