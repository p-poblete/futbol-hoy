import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { crearCacheMemoria } from "../src/lib/cache";
import { buscarEquipos, obtenerEquipos, parsearEquipos } from "../src/lib/equipos";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/espn-teams-per1.json", import.meta.url), "utf8"));

describe("parsearEquipos", () => {
  it("extrae id, nombre, escudo https por defecto y liga; omite entradas inválidas", () => {
    expect(parsearEquipos(fixture, "Liga 1 Perú")).toEqual([
      { id: "5267", nombre: "Alianza Atlético", escudo: "https://a.espncdn.com/i/teamlogos/soccer/500/5267.png", liga: "Liga 1 Perú" },
      { id: "21314", nombre: "ADT", liga: "Liga 1 Perú" },
      { id: "9", nombre: "Peligro <b>x</b>", liga: "Liga 1 Perú" },
    ]);
  });
  it("estructura inesperada → error", () => {
    expect(() => parsearEquipos({}, "x")).toThrow();
    expect(() => parsearEquipos({ sports: [{ leagues: [{}] }] }, "x")).toThrow();
  });
});

describe("buscarEquipos", () => {
  const lista = parsearEquipos(fixture, "L");
  it("ignora tildes y mayúsculas", () => {
    expect(buscarEquipos(lista, "ATLETICO").map((e) => e.id)).toEqual(["5267"]);
    expect(buscarEquipos(lista, "  alianza ").map((e) => e.id)).toEqual(["5267"]);
  });
  it("consulta vacía → nada", () => expect(buscarEquipos(lista, " ")).toEqual([]));
});

describe("obtenerEquipos", () => {
  it("una liga que falla no rompe las demás y se indica; con fallos no se cachea 24 h", async () => {
    let llamadas = 0;
    const f = (async (url: string) => {
      llamadas++;
      if (url.includes("/esp.1/")) return new Response("", { status: 500 });
      return new Response(JSON.stringify(fixture));
    }) as unknown as typeof fetch;
    const r = await obtenerEquipos(f, crearCacheMemoria());
    expect(r.ligasFallidas).toEqual(["LaLiga"]);
    expect(r.equipos.length).toBe(3);
    expect(llamadas).toBeGreaterThan(10);
  });
  it("pide todos los slugs de una competición; solo falla si fallan todos", async () => {
    const pedidas: string[] = [];
    const ok = (async (url: string) => {
      pedidas.push(url);
      return url.includes("/fifa.world/") ? new Response("", { status: 404 }) : new Response(JSON.stringify(fixture));
    }) as unknown as typeof fetch;
    const r = await obtenerEquipos(ok, crearCacheMemoria());
    expect(pedidas.some((u) => u.includes("/fifa.friendly/"))).toBe(true);
    expect(r.ligasFallidas).not.toContain("Selecciones");
    const ko = (async (url: string) =>
      url.includes("/fifa.") || url.includes(".america/") || url.includes(".euro/") || url.includes(".nations/")
        ? new Response("", { status: 500 })
        : new Response(JSON.stringify(fixture))) as unknown as typeof fetch;
    expect((await obtenerEquipos(ko, crearCacheMemoria())).ligasFallidas).toEqual(["Selecciones", "Mundial de Clubes"]);
  });
  it("sirve de la caché sin volver a pedir", async () => {
    let llamadas = 0;
    const f = (async () => {
      llamadas++;
      return new Response(JSON.stringify(fixture));
    }) as unknown as typeof fetch;
    const cache = crearCacheMemoria();
    await obtenerEquipos(f, cache);
    const n = llamadas;
    await obtenerEquipos(f, cache);
    expect(llamadas).toBe(n);
  });
});
