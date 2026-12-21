import { describe, expect, it } from "vitest";
import { clasificarEstado } from "../src/lib/estados";
import { relojPartido } from "../src/lib/formato";
import type { Partido } from "../src/lib/tipos";

const eq = (id: string) => ({ id, nombre: id, abreviatura: id, logo: null, color: null, colorAlterno: null, goles: 0 });
const p = (codigo: string, minuto: string | null) =>
  ({ id: "1", ligaSlug: "x", ligaNombre: "x", inicio: "2026-01-01T00:00:00Z", estado: clasificarEstado(codigo, ""), minuto, detalle: "", local: eq("a"), visitante: eq("b") }) as unknown as Partido;

describe("relojPartido", () => {
  it("minuto/90 con tope 1; «90'+4'» cuenta como 90", () => {
    expect(relojPartido(p("STATUS_SECOND_HALF", "45'"))?.fraccion).toBe(0.5);
    expect(relojPartido(p("STATUS_SECOND_HALF", "90'+4'"))?.fraccion).toBe(1);
    expect(relojPartido(p("STATUS_SECOND_HALF", "105'"))?.fraccion).toBe(1);
  });
  it("prórroga: minuto/120", () => {
    expect(relojPartido(p("STATUS_EXTRA_TIME", "105'"))?.fraccion).toBe(105 / 120);
  });
  it("valores fijos y latido en el descanso", () => {
    expect(relojPartido(p("STATUS_HALFTIME", null))).toEqual({ fraccion: 0.5, descanso: true });
    expect(relojPartido(p("STATUS_HALFTIME_ET", "x"))).toEqual({ fraccion: 105 / 120, descanso: true });
    expect(relojPartido(p("STATUS_SHOOTOUT", null))?.fraccion).toBe(1);
    expect(relojPartido(p("STATUS_END_OF_REGULATION", null))?.fraccion).toBe(1);
  });
  it("sin número o no en vivo, no hay línea", () => {
    expect(relojPartido(p("STATUS_IN_PROGRESS", null))).toBeNull();
    expect(relojPartido(p("STATUS_IN_PROGRESS", "En vivo"))).toBeNull();
    expect(relojPartido(p("STATUS_FULL_TIME", "90'"))).toBeNull();
  });
});
