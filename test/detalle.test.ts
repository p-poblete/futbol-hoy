import { describe, expect, it, vi } from "vitest";
import { htmlDetalle, pestanasDe } from "../src/cliente/detalle";
import { crearCacheMemoria } from "../src/lib/cache";
import { normalizarDetalle, obtenerDetalle } from "../src/lib/detalle";
import { ErrorProveedor } from "../src/lib/tipos";

const AHORA = Date.parse("2026-12-28T15:00:00Z");
const rivales = [
  { homeAway: "away", team: { id: "2" }, score: "2" },
  { homeAway: "home", team: { id: "1" }, score: "1" },
];
const base = (estado = "STATUS_FULL_TIME", extra: object = {}) => ({
  header: { competitions: [{ date: "2026-12-28T13:00Z", status: { type: { name: estado } }, competitors: rivales }] },
  ...extra,
});
const ev = (type: string, equipo: string, nombres: string[], extra: object = {}) => ({
  type: { type }, team: { id: equipo }, clock: { displayValue: "10'" }, participants: nombres.map((displayName) => ({ athlete: { displayName } })), scoringPlay: false, shootout: false, ...extra,
});
const gol = { scoringPlay: true };
const norm = (j: object) => normalizarDetalle(j, "9", AHORA).detalle;

describe("normalizarDetalle", () => {
  it("clasifica incidencias; la propia puerta suma al equipo que indica ESPN, y la tanda se omite", () => {
    const d = norm(base("STATUS_FULL_TIME", {
      keyEvents: [
        { type: { type: "kickoff" }, scoringPlay: false },
        ev("goal---header", "1", ["Ana", "Bea"], gol),
        ev("own-goal", "2", ["Ana"], gol),
        ev("penalty---scored", "2", ["Cris"], gol),
        ev("penalty---missed", "1", ["Dani"]),
        ev("yellow-card", "1", ["Eva"]),
        ev("red-card", "2", ["Fer"]),
        ev("substitution", "2", ["Entra", "Sale"]),
        ev("start-delay", "1", ["Gus"]),
        ev("penalty---scored", "1", ["Tanda"], { ...gol, shootout: true }),
      ],
    }));
    expect(d.incidencias.map((i) => [i.tipo, i.lado, i.jugador, i.otro, i.nota])).toEqual([
      ["gol", "l", "Ana", "Bea", null],
      ["gol", "v", "Ana", null, "propia"],
      ["gol", "v", "Cris", null, "penal"],
      ["penalFallado", "l", "Dani", null, null],
      ["amarilla", "l", "Eva", null, null],
      ["roja", "v", "Fer", null, null],
      ["cambio", "v", "Entra", "Sale", null],
    ]);
  });

  it("asigna estadísticas y alineaciones por equipo, no por orden", () => {
    const j = (id: string, starter: boolean) => ({ starter, jersey: "7", athlete: { displayName: id, shortName: id } });
    const d = norm(base("STATUS_FULL_TIME", {
      boxscore: { teams: [{ team: { id: "2" }, statistics: [{ name: "possessionPct", displayValue: "71.9" }] }, { team: { id: "1" }, statistics: [{ name: "possessionPct", displayValue: "28.1" }] }] },
      rosters: [{ team: { id: "2" }, roster: [j("visita", true)] }, { team: { id: "1" }, formation: "4-4-2", roster: [j("local", true), j("banca", false)] }],
    }));
    expect(d.estadisticas).toEqual([{ nombre: "Posesión", l: 28.1, v: 71.9, pct: true }]);
    expect(d.alineaciones!.l).toMatchObject({ formacion: "4-4-2", titulares: [{ nombre: "local" }], suplentes: [{ nombre: "banca" }] });
    expect(d.alineaciones!.v.titulares[0]!.nombre).toBe("visita");
  });

  it("tabla: solo el grupo de los equipos", () => {
    const g = (header: string, id: string) => ({ header, standings: { entries: [{ id, team: `E${id}`, stats: [{ name: "rank", displayValue: "3" }] }] } });
    const d = norm(base("STATUS_FULL_TIME", { standings: { groups: [g("A", "8"), g("B", "2")] } }));
    expect(d.tabla).toEqual([{ nombre: "B", filas: [{ id: "2", equipo: "E2", pos: "3", pj: "", dg: "", pts: "" }] }]);
  });

  it("sin datos: solo Resumen; sin equipos: ErrorProveedor", () => {
    expect(pestanasDe(norm(base()))).toEqual(["resumen"]);
    expect(() => norm({})).toThrow(ErrorProveedor);
  });

  it("caché de 30 s en vivo o a punto de empezar; 10 min si no", () => {
    expect(normalizarDetalle(base("STATUS_FIRST_HALF"), "9", AHORA).ttl).toBe(30);
    expect(normalizarDetalle(base("STATUS_SCHEDULED"), "9", AHORA).ttl).toBe(30);
    expect(normalizarDetalle(base("STATUS_SCHEDULED"), "9", AHORA - 86_400_000).ttl).toBe(600);
    expect(normalizarDetalle(base(), "9", AHORA).ttl).toBe(600);
  });
});

describe("obtenerDetalle", () => {
  it("id no numérico → RangeError sin llamar a ESPN", async () => {
    const f = vi.fn();
    await expect(obtenerDetalle("1&x=2", f as unknown as typeof fetch, crearCacheMemoria())).rejects.toBeInstanceOf(RangeError);
    expect(f).not.toHaveBeenCalled();
  });
  it("usa la caché y, si ESPN falla después, la copia marcada", async () => {
    let t = AHORA;
    const cache = crearCacheMemoria(() => t);
    const f = vi.fn(async () => Response.json(base()));
    const pedir = () => obtenerDetalle("9", f as unknown as typeof fetch, cache, t);
    await pedir();
    await pedir();
    expect(f).toHaveBeenCalledTimes(1);
    t += 3_600_000;
    f.mockImplementation(async () => new Response("x", { status: 403 }));
    expect(await pedir()).toMatchObject({ copia: true, actualizado: new Date(AHORA).toISOString() });
  });
});

it("htmlDetalle escapa los textos de ESPN", () => {
  const d = norm(base("STATUS_FULL_TIME", { keyEvents: [ev("goal", "1", ["<img src=x>"], gol)], gameInfo: { venue: { fullName: "<b>E</b>" } } }));
  const h = htmlDetalle({ liga: "<i>L</i>", marcador: "", equipos: ["<u>A</u>", "B"], ids: ["1", "2"], ficha: [], sinEmpezar: false, estilo: "", datos: d, error: false, sinActualizar: null, pestana: "resumen" });
  expect(h).not.toMatch(/<img|<b>E|<i>L|<u>A/);
});
