import { describe, expect, it } from "vitest";
import { detectar, elegir, fotografiar, type Evento, type Foto } from "../src/lib/eventos";
import type { Partido } from "../src/lib/tipos";

const f = (id: string, l: number | null, v: number | null, apartado: Foto["apartado"], etiqueta?: string): Foto => ({ id, golesLocal: l, golesVisitante: v, apartado, etiqueta });
const m = (...x: Foto[]) => new Map(x.map((y) => [y.id, y]));
const ev = (a: Foto[], b: Foto[]) => detectar(m(...a), m(...b));

describe("detectar", () => {
  it("gol por lado con el partido en vivo; uno por lado aunque suba más de uno", () => {
    expect(ev([f("a", 0, 0, "vivo")], [f("a", 1, 0, "vivo")])).toEqual([{ tipo: "gol", id: "a", lado: "l" }]);
    expect(ev([f("a", 0, 0, "vivo")], [f("a", 0, 3, "vivo")])).toEqual([{ tipo: "gol", id: "a", lado: "v" }]);
    expect(ev([f("a", 0, 0, "vivo")], [f("a", 2, 1, "vivo")])).toHaveLength(2);
  });
  it("gol al pasar de vivo a finalizado (más el evento termina)", () => {
    expect(ev([f("a", 0, 0, "vivo")], [f("a", 1, 0, "finalizado")]).map((e) => e.tipo)).toEqual(["gol", "termina"]);
  });
  it("corrección: los goles bajan", () => {
    expect(ev([f("a", 2, 1, "vivo")], [f("a", 1, 1, "vivo")])).toEqual([{ tipo: "correccion", id: "a", lado: "l" }]);
  });
  it("empieza y termina", () => {
    expect(ev([f("a", 0, 0, "porJugar")], [f("a", 0, 0, "vivo")])).toEqual([{ tipo: "empieza", id: "a" }]);
    expect(ev([f("a", 1, 1, "vivo")], [f("a", 1, 1, "finalizado")])).toEqual([{ tipo: "termina", id: "a" }]);
  });
  it("sin evento: transiciones de apartado no listadas", () => {
    expect(ev([f("a", 0, 0, "porJugar")], [f("a", 1, 0, "finalizado")])).toEqual([]);
    expect(ev([f("a", 1, 0, "vivo")], [f("a", 1, 0, "porJugar")])).toEqual([]);
    expect(ev([f("a", 1, 0, "vivo")], [f("a", 1, 0, "finalizado", "Aplazado")])).toEqual([]);
    expect(ev([f("a", 1, 0, "vivo")], [f("a", 1, 0, "finalizado", "Suspendido")])).toEqual([]);
    expect(ev([f("a", 1, 0, "vivo")], [f("a", 2, 0, "finalizado", "Suspendido")])).toEqual([]);
  });
  it("sin evento: desconocido, ids nuevos o ausentes y primera instantánea vacía", () => {
    expect(ev([f("a", 0, 0, "desconocido")], [f("a", 1, 0, "vivo")])).toEqual([]);
    expect(ev([f("a", 0, 0, "vivo")], [f("a", 1, 0, "desconocido")])).toEqual([]);
    expect(ev([f("a", 0, 0, "porJugar")], [f("a", 0, 0, "porJugar"), f("b", 1, 0, "vivo")])).toEqual([]);
    expect(ev([f("a", 0, 0, "vivo")], [])).toEqual([]);
    expect(ev([], [f("a", 1, 0, "vivo")])).toEqual([]);
  });
  it("un gol con el partido en porJugar o finalizado no es gol", () => {
    expect(ev([f("a", 0, 0, "finalizado")], [f("a", 1, 0, "finalizado")])).toEqual([]);
    expect(ev([f("a", 0, 0, "porJugar")], [f("a", 1, 0, "porJugar")])).toEqual([]);
  });
  it("goles nulos no generan gol", () => {
    expect(ev([f("a", null, null, "vivo")], [f("a", 1, 0, "vivo")])).toEqual([]);
  });
});

describe("fotografiar", () => {
  it("toma id, goles, apartado y etiqueta", () => {
    const p = { id: "x", estado: { apartado: "vivo", etiqueta: "Retrasado" }, local: { goles: 1 }, visitante: { goles: null } } as unknown as Partido;
    expect(fotografiar([p]).get("x")).toEqual({ id: "x", golesLocal: 1, golesVisitante: null, apartado: "vivo", etiqueta: "Retrasado" });
  });
});

describe("elegir", () => {
  const gol = (id: string, lado: "l" | "v" = "l"): Evento => ({ tipo: "gol", id, lado });
  const no = () => false;
  it("gol de tu equipo > gol > termina > empieza", () => {
    const evs: Evento[] = [{ tipo: "empieza", id: "e" }, { tipo: "termina", id: "t" }, gol("g"), gol("m")];
    expect(elegir(evs, ["e", "t", "g", "m"], (e) => e.id === "m")).toEqual(gol("m"));
    expect(elegir(evs, ["e", "t", "g", "m"], no)).toEqual(gol("g"));
    expect(elegir(evs.slice(0, 2), [], no)?.tipo).toBe("termina");
    expect(elegir(evs.slice(0, 1), [], no)?.tipo).toBe("empieza");
  });
  it("a igualdad, el primero en el orden de la portada", () => {
    expect(elegir([gol("b"), gol("a")], ["a", "b"], no)).toEqual(gol("a"));
  });
  it("la corrección nunca se celebra", () => {
    expect(elegir([{ tipo: "correccion", id: "a", lado: "l" }], ["a"], no)).toBeNull();
    expect(elegir([], [], no)).toBeNull();
  });
});
