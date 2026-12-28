import { describe, expect, it, vi } from "vitest";
import { crearCacheMemoria } from "../src/lib/cache";
import { obtenerDia, ttlPara } from "../src/lib/servicio";
import { clasificarEstado } from "../src/lib/estados";
import { ErrorProveedor, type Partido, type Proveedor } from "../src/lib/tipos";

const eq = (id: string) => ({ id, nombre: id, abreviatura: id, color: null, colorAlterno: null, logo: null, goles: 0 });
const partido = (id: string, inicio: string, codigo = "STATUS_SCHEDULED"): Partido => ({
  id, ligaSlug: "eng.1", ligaNombre: "Premier League", inicio, estado: clasificarEstado(codigo, ""),
  minuto: null, detalle: "", local: eq("a"), visitante: eq("b"),
});

const AHORA = Date.parse("2026-12-20T12:00:00Z");

describe("obtenerDia", () => {
  it("Madrid pide dos días, une, deduplica y filtra por día local", async () => {
    const proveedor: Proveedor = {
      partidosDelDia: vi.fn(async (d: string) =>
        d === "20261219"
          ? [partido("1", "2026-12-19T22:00:00.000Z"), partido("2", "2026-12-19T23:30:00.000Z")]
          : [partido("2", "2026-12-19T23:30:00.000Z"), partido("3", "2026-12-20T23:30:00.000Z")],
      ),
    };
    const r = await obtenerDia("2026-12-20", "Europe/Madrid", proveedor, crearCacheMemoria(), AHORA);
    expect(proveedor.partidosDelDia).toHaveBeenCalledTimes(2);
    expect(r.partidos.map((p) => p.id)).toEqual(["2"]);
    expect(r).toMatchObject({ zona: "Europe/Madrid", zonaCorregida: false, fuente: "ESPN", actualizado: "2026-12-20T12:00:00.000Z" });
  });

  it("la zona se normaliza a su forma canónica y comparte caché", async () => {
    const proveedor: Proveedor = { partidosDelDia: vi.fn(async () => []) };
    const cache = crearCacheMemoria();
    const canon = new Intl.DateTimeFormat("en", { timeZone: "europe/madrid" }).resolvedOptions().timeZone;
    const a = await obtenerDia("2026-12-20", "europe/madrid", proveedor, cache, AHORA);
    expect(a.zona).toBe(canon);
    await obtenerDia("2026-12-20", canon, proveedor, cache, AHORA);
    expect(proveedor.partidosDelDia).toHaveBeenCalledTimes(2); // solo la primera carga
  });

  it("zona inválida → America/Lima con indicación", async () => {
    const proveedor: Proveedor = { partidosDelDia: async () => [] };
    const r = await obtenerDia("2026-12-20", "Mala/Zona", proveedor, crearCacheMemoria(), AHORA);
    expect(r).toMatchObject({ zona: "America/Lima", zonaCorregida: true });
  });

  it("si falla una de las llamadas, el día falla entero y no se cachea", async () => {
    const cache = crearCacheMemoria();
    const proveedor: Proveedor = {
      partidosDelDia: async (d) => {
        if (d === "20261220") throw new ErrorProveedor("ESPN respondió 500");
        return [];
      },
    };
    await expect(obtenerDia("2026-12-20", "Europe/Madrid", proveedor, cache, AHORA)).rejects.toBeInstanceOf(ErrorProveedor);
    expect(await cache.get("partidos/2026-12-20/Europe/Madrid")).toBeUndefined();
  });

  it("si ESPN falla, sirve la última copia marcada y con su hora; pasadas 3 h, falla", async () => {
    let t = AHORA;
    const cache = crearCacheMemoria(() => t);
    const partidosDelDia = vi.fn(async () => [partido("1", "2026-12-20T20:00:00.000Z")]);
    await obtenerDia("2026-12-20", "America/Lima", { partidosDelDia }, cache, t);
    partidosDelDia.mockRejectedValue(new ErrorProveedor("ESPN respondió 403"));
    t += 3_600_000;
    const r = await obtenerDia("2026-12-20", "America/Lima", { partidosDelDia }, cache, t);
    expect(r).toMatchObject({ copia: true, actualizado: new Date(AHORA).toISOString() });
    expect(r.partidos).toHaveLength(1);
    t = AHORA + 3 * 3_600_000;
    await expect(obtenerDia("2026-12-20", "America/Lima", { partidosDelDia }, cache, t)).rejects.toBeInstanceOf(ErrorProveedor);
  });

  it("rechaza fechas inválidas", async () => {
    await expect(obtenerDia("20-12-2026", null, { partidosDelDia: async () => [] }, crearCacheMemoria())).rejects.toBeInstanceOf(RangeError);
  });

  it("sirve de la caché sin volver a llamar al proveedor", async () => {
    const proveedor: Proveedor = { partidosDelDia: vi.fn(async () => []) };
    const cache = crearCacheMemoria();
    await obtenerDia("2026-12-20", "America/Lima", proveedor, cache, AHORA);
    await obtenerDia("2026-12-20", "America/Lima", proveedor, cache, AHORA);
    expect(proveedor.partidosDelDia).toHaveBeenCalledTimes(1);
  });
});

describe("ttl y caché en memoria", () => {
  it("30 s con partidos en vivo o a punto de empezar; 10 min en otro caso", () => {
    const vivo = partido("1", "2026-12-20T11:00:00.000Z", "STATUS_FIRST_HALF");
    const pronto = partido("2", "2026-12-20T12:30:00.000Z");
    const lejos = partido("3", "2026-12-20T20:00:00.000Z");
    const fin = partido("4", "2026-12-20T09:00:00.000Z", "STATUS_FULL_TIME");
    expect(ttlPara([vivo], AHORA)).toBe(30);
    expect(ttlPara([pronto], AHORA)).toBe(30);
    expect(ttlPara([lejos, fin], AHORA)).toBe(600);
  });

  it("las entradas vencen", async () => {
    let t = 0;
    const c = crearCacheMemoria(() => t);
    await c.put("k", "v", 30);
    t = 29_999;
    expect(await c.get("k")).toBe("v");
    t = 30_000;
    expect(await c.get("k")).toBeUndefined();
  });
});
