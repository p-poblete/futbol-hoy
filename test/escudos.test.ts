import { describe, expect, it } from "vitest";
import { depurar } from "../src/cliente/escudos";

describe("depurar caché de escudos", () => {
  it("descarta valores corruptos y conserva los válidos", () => {
    expect(depurar({ "1|#112233": "#aabbcc", "2|#112233": "rojo", "3|x": "#aabbcc", "4|#112233": 5 })).toEqual({ "1|#112233": "#aabbcc" });
  });
  it("forma inválida → vacío", () => {
    for (const v of [null, [], "x", 3]) expect(depurar(v)).toEqual({});
  });
});
