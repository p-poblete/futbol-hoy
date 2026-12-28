import { describe, expect, it, vi } from "vitest";
import fixture from "./fixtures/espn-20261220.json";
import { crearProveedorEspn, normalizarRespuesta } from "../src/lib/espn";
import { ErrorProveedor } from "../src/lib/tipos";

describe("normalizarRespuesta (fixture real de ESPN)", () => {
  const partidos = normalizarRespuesta(fixture);

  it("normaliza los 15 eventos", () => {
    expect(partidos).toHaveLength(15);
    const p = partidos[0]!;
    expect(p).toMatchObject({
      id: "401878739",
      ligaSlug: "eng.1",
      ligaNombre: "Premier League",
      inicio: "2026-12-20T14:00:00.000Z",
      estado: { codigo: "STATUS_FULL_TIME", apartado: "finalizado" },
      minuto: null,
      local: { id: "331", abreviatura: "BHA", goles: 4, color: "0606fa", colorAlterno: "005F60" },
    });
    expect(p.local.logo).toContain("331.png");
  });

  it("saca el slug del id numérico del uid y, si la liga no es conocida, usa espn.<id>", () => {
    const desconocida = partidos.find((p) => p.ligaSlug.startsWith("espn."));
    expect(desconocida).toBeDefined();
    expect(desconocida!.ligaNombre).not.toMatch(/Round of/);
  });

  it("cubre varios estados y el minuto solo en los que están en vivo", () => {
    const apartados = new Set(partidos.map((p) => p.estado.apartado));
    expect(apartados).toContain("vivo");
    for (const p of partidos) expect(p.minuto !== null).toBe(p.estado.apartado === "vivo");
  });

  it("falla si el formato es inesperado", () => {
    expect(() => normalizarRespuesta({})).toThrow(ErrorProveedor);
    expect(() => normalizarRespuesta({ events: [{ id: "1" }] })).toThrow(ErrorProveedor);
    const roto = structuredClone(fixture) as typeof fixture;
    roto.events[0]!.competitions[0]!.competitors.length = 1;
    expect(() => normalizarRespuesta(roto)).toThrow(ErrorProveedor);
  });

  it("falla si llega al tope de eventos (posible truncado)", () => {
    const lleno = { events: Array.from({ length: 1000 }, () => fixture.events[0]) };
    expect(() => normalizarRespuesta(lleno)).toThrow(/máximo/);
  });
});

describe("crearProveedorEspn", () => {
  it("pide el día con limit y devuelve los partidos", async () => {
    const f = vi.fn(async () => Response.json(fixture));
    const partidos = await crearProveedorEspn(f as unknown as typeof fetch).partidosDelDia("20261220");
    expect(partidos).toHaveLength(15);
    expect(String((f.mock.calls as unknown as string[][])[0]![0])).toMatch(/scoreboard\?dates=20261220&limit=\d+/);
  });
  it("un 403 suelto se reintenta una vez; dos seguidos fallan", async () => {
    const f = vi.fn(async () => Response.json(fixture)).mockImplementationOnce(async () => new Response("x", { status: 403 }));
    expect(await crearProveedorEspn(f as unknown as typeof fetch).partidosDelDia("20261220")).toHaveLength(15);
    expect(f).toHaveBeenCalledTimes(2);
    const g = vi.fn(async () => new Response("x", { status: 403 }));
    await expect(crearProveedorEspn(g as unknown as typeof fetch).partidosDelDia("20261220")).rejects.toThrow("403");
    expect(g).toHaveBeenCalledTimes(2);
  });
  it("HTTP de error, red caída y JSON inválido → ErrorProveedor", async () => {
    const casos = [
      async () => new Response("x", { status: 500 }),
      async () => {
        throw new TypeError("red");
      },
      async () => new Response("no json"),
    ];
    for (const c of casos) {
      await expect(crearProveedorEspn(c as unknown as typeof fetch).partidosDelDia("20261220")).rejects.toBeInstanceOf(ErrorProveedor);
    }
  });
});
