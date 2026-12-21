import { describe, expect, it } from "vitest";
import { cambioDeDia, fechasAPedir, proximaPeticion } from "../src/lib/actualizar";
import { placa } from "../src/lib/formato";
import { colorearCartel, deltaE, fondosBase } from "../src/lib/colores";
import type { Partido } from "../src/lib/tipos";

const ZONA = "America/Lima"; // UTC-5, sin DST
const AHORA = Date.parse("2026-12-20T20:00:00Z"); // 15:00 en Lima

const equipo = (id: string, goles: number | null = null, color: string | null = "cc0000", alt: string | null = "0000cc") => ({
  id, nombre: id, abreviatura: id.toUpperCase(), color, colorAlterno: alt, logo: null, goles,
});
function partido(inicioMs: number, apartado: Partido["estado"]["apartado"], extra: Partial<Partido> = {}): Partido {
  return {
    id: String(inicioMs) + apartado, ligaSlug: "eng.1", ligaNombre: "Premier League", inicio: new Date(inicioMs).toISOString(),
    estado: { codigo: "X", apartado }, minuto: null, detalle: "", local: equipo("a"), visitante: equipo("b"), ...extra,
  };
}
const min = (n: number) => n * 60_000;

describe("proximaPeticion", () => {
  it("con un partido en vivo pide 60 s después de la última petición", () => {
    const ultima = AHORA - min(0.5);
    expect(proximaPeticion([partido(AHORA - min(30), "vivo")], AHORA, ultima, ZONA)).toBe(ultima + 60_000);
  });
  it("si la petición está atrasada, pide ya", () => {
    expect(proximaPeticion([partido(AHORA - min(30), "vivo")], AHORA, AHORA - min(10), ZONA)).toBe(AHORA);
  });
  it("con un partido en la próxima hora refresca cada 60 s", () => {
    expect(proximaPeticion([partido(AHORA + min(40), "porJugar")], AHORA, AHORA - 10_000, ZONA)).toBe(AHORA + 50_000);
  });
  it("con el próximo partido a 3 h programa la petición una hora antes del inicio", () => {
    expect(proximaPeticion([partido(AHORA + min(180), "porJugar")], AHORA, AHORA, ZONA)).toBe(AHORA + min(120));
  });
  it("sin nada próximo programa la medianoche local", () => {
    const medianoche = Date.parse("2026-12-21T05:00:00Z");
    expect(proximaPeticion([partido(AHORA - min(300), "finalizado")], AHORA, AHORA, ZONA)).toBe(medianoche);
    expect(proximaPeticion([], AHORA, 0, ZONA)).toBe(medianoche);
  });
  it("un finalizado o un porJugar ya pasado no obliga a pedir cada minuto", () => {
    expect(proximaPeticion([partido(AHORA - min(200), "finalizado")], AHORA, AHORA, ZONA)).toBeGreaterThan(AHORA + min(60));
  });
});

describe("cambioDeDia", () => {
  it("detecta la medianoche local, no la UTC", () => {
    expect(cambioDeDia("2026-12-20", Date.parse("2026-12-21T04:59:00Z"), ZONA)).toBe(false);
    expect(cambioDeDia("2026-12-20", Date.parse("2026-12-21T05:00:00Z"), ZONA)).toBe(true);
  });
});

describe("placa", () => {
  it("por jugar: cuenta atrás grande y hora local pequeña", () => {
    const p = placa(partido(AHORA + min(12), "porJugar"), AHORA, ZONA);
    expect(p).toMatchObject({ principal: "12 min", etiqueta: "15:12", vivo: false });
  });
  it("por jugar a más de una hora: «2 h 05» grande y la hora pequeña", () => {
    expect(placa(partido(AHORA + min(125), "porJugar"), AHORA, ZONA)).toMatchObject({ principal: "2 h 05", etiqueta: "17:05" });
  });
  it("retrasado lleva su etiqueta", () => {
    const p = partido(AHORA + min(5), "porJugar", { estado: { codigo: "STATUS_DELAYED", apartado: "porJugar", etiqueta: "Retrasado" } });
    expect(placa(p, AHORA, ZONA).etiqueta).toBe("Retrasado");
  });
  it("en vivo: marcador y minuto; descanso", () => {
    const vivo = partido(AHORA - min(67), "vivo", { minuto: "67'", local: equipo("a", 2), visitante: equipo("b", 1) });
    expect(placa(vivo, AHORA, ZONA)).toMatchObject({ principal: "2–1", etiqueta: "En vivo 67'", vivo: true, marcador: true });
    const desc = { ...vivo, estado: { codigo: "STATUS_HALFTIME", apartado: "vivo" as const } };
    expect(placa(desc, AHORA, ZONA).etiqueta).toBe("Descanso");
  });
  it("finalizado: «Final»; aplazado sin goles: hora y su etiqueta", () => {
    const fin = partido(AHORA - min(200), "finalizado", { local: equipo("a", 0), visitante: equipo("b", 3) });
    expect(placa(fin, AHORA, ZONA)).toMatchObject({ principal: "0–3", etiqueta: "Final" });
    const apl = partido(AHORA, "finalizado", { estado: { codigo: "STATUS_POSTPONED", apartado: "finalizado", etiqueta: "Aplazado" } });
    expect(placa(apl, AHORA, ZONA)).toMatchObject({ principal: "15:00", etiqueta: "Aplazado", marcador: false });
  });
});

describe("colores de club", () => {
  it("el visitante pasa a su color alterno si choca con el local", () => {
    const { l, v } = fondosBase({ color: "cc0000", colorAlterno: null }, { color: "dd0000", colorAlterno: "66ccff" });
    expect(l).toBe("#cc0000");
    expect(v).toBe("#66ccff");
  });
  it("si el alterno también choca, el visitante cambia de luminosidad (mismo tono); un blanco sin alterno pasa a #f2f2f2", () => {
    const { v } = fondosBase({ color: "cc0000", colorAlterno: null }, { color: "dd0000", colorAlterno: "cc1111" });
    expect(v).not.toBe("#dd0000");
    expect(deltaE("#cc0000", v)).toBeGreaterThanOrEqual(20);
    expect(fondosBase({ color: "ffffff", colorAlterno: null }, { color: "0000ff", colorAlterno: null }).l).toBe("#f2f2f2");
  });
  it("texto: oscuro sobre fondo claro, blanco sobre oscuro", () => {
    const c = colorearCartel({ color: "ffff00", colorAlterno: null }, { color: "000033", colorAlterno: null }, "#111111");
    expect([c.tl, c.tv]).toEqual(["#111", "#fff"]);
  });
});

describe("fechasAPedir", () => {
  it("pide las fechas sin datos o con datos de más de 60 s", () => {
    const datos: Record<string, number> = { a: AHORA - 10_000, b: AHORA - 61_000 };
    expect(fechasAPedir(["a", "b", "c"], (f) => datos[f], AHORA)).toEqual(["b", "c"]);
  });
  it("no pide nada si todo es reciente", () => {
    expect(fechasAPedir(["a"], () => AHORA - 60_000, AHORA)).toEqual([]);
  });
});
