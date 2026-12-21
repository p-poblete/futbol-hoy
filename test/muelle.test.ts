import { describe, expect, it } from "vitest";
import { REBOTE, SUAVE, muelle } from "../src/lib/muelle";

describe("muelle", () => {
  it("empieza en 0, termina en 1 y da una curva linear() con duración", () => {
    for (const m of [SUAVE, REBOTE]) {
      expect(m.puntos[0]).toBe(0);
      expect(m.puntos.at(-1)).toBe(1);
      expect(m.puntos).toHaveLength(51);
      expect(m.easing).toMatch(/^linear\(0,.*,1\)$/);
      expect(m.ms).toBeGreaterThan(100);
      expect(m.ms).toBeLessThan(3000);
    }
  });
  it("REBOTE sobrepasa 1 y SUAVE casi no", () => {
    expect(Math.max(...REBOTE.puntos)).toBeGreaterThan(1.1);
    expect(Math.max(...SUAVE.puntos)).toBeLessThan(Math.max(...REBOTE.puntos));
  });
  it("un muelle sobreamortiguado no sobrepasa 1", () => {
    expect(Math.max(...muelle(200, 80).puntos)).toBeLessThanOrEqual(1);
  });
});
