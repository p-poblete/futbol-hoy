import { describe, expect, it } from "vitest";
import { diasEspn, fechaLocal, filtrarPorIntervalo, horaLocal, intervaloDia, resolverZona } from "../src/lib/dia";

const iso = (ms: number) => new Date(ms).toISOString();

describe("resolverZona", () => {
  it("acepta zonas IANA y cae a America/Lima si no son válidas", () => {
    expect(resolverZona("Europe/Madrid")).toEqual({ zona: "Europe/Madrid", corregida: false });
    expect(resolverZona("Nada/Valido")).toEqual({ zona: "America/Lima", corregida: true });
    expect(resolverZona(null)).toEqual({ zona: "America/Lima", corregida: true });
    expect(resolverZona("")).toEqual({ zona: "America/Lima", corregida: true });
  });
});

describe("intervaloDia y días ESPN", () => {
  it("America/Lima: un solo día ESPN", () => {
    const { inicio, fin } = intervaloDia("2026-12-20", "America/Lima");
    expect([iso(inicio), iso(fin)]).toEqual(["2026-12-20T05:00:00.000Z", "2026-12-21T05:00:00.000Z"]);
    expect(diasEspn(inicio, fin)).toEqual(["20261220"]);
  });

  it("Europe/Madrid: dos días ESPN", () => {
    const { inicio, fin } = intervaloDia("2026-12-20", "Europe/Madrid");
    expect([iso(inicio), iso(fin)]).toEqual(["2026-12-19T23:00:00.000Z", "2026-12-20T23:00:00.000Z"]);
    expect(diasEspn(inicio, fin)).toEqual(["20261219", "20261220"]);
  });

  it("respeta el horario de verano", () => {
    const { inicio, fin } = intervaloDia("2026-07-15", "Europe/Madrid");
    expect([iso(inicio), iso(fin)]).toEqual(["2026-07-14T22:00:00.000Z", "2026-07-15T22:00:00.000Z"]);
  });

  it("un partido cerca de medianoche cae en días distintos según la zona", () => {
    const partido = { inicio: "2026-12-21T03:30:00.000Z" }; // 22:30 en Lima, 04:30 en Madrid
    const lima = intervaloDia("2026-12-20", "America/Lima");
    const madrid = intervaloDia("2026-12-20", "Europe/Madrid");
    expect(filtrarPorIntervalo([partido], lima.inicio, lima.fin)).toHaveLength(1);
    expect(filtrarPorIntervalo([partido], madrid.inicio, madrid.fin)).toHaveLength(0);
    const t = Date.parse(partido.inicio);
    expect(fechaLocal(t, "America/Lima")).toBe("2026-12-20");
    expect(fechaLocal(t, "Europe/Madrid")).toBe("2026-12-21");
    expect(horaLocal(t, "America/Lima")).toBe("22:30");
    expect(horaLocal(t, "Europe/Madrid")).toBe("04:30");
  });

  it("el intervalo es semiabierto: la medianoche exacta pertenece al día siguiente", () => {
    const { inicio, fin } = intervaloDia("2026-12-20", "America/Lima");
    const ps = [{ inicio: iso(inicio) }, { inicio: iso(fin) }];
    expect(filtrarPorIntervalo(ps, inicio, fin)).toEqual([ps[0]]);
  });
});
