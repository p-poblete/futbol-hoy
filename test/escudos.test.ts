import { describe, expect, it } from "vitest";
import { depurar } from "../src/cliente/escudos";

describe("depurar caché de escudos", () => {
  it("descarta valores corruptos y conserva los válidos", () => {
    expect(depurar({ "1|#112233": true, "2|#112233": "rojo", "3|x": true, "4|#112233": 5, "5|#112233": false })).toEqual({ "1|#112233": true, "5|#112233": false });
  });
  it("color derivado: acepta «#rrggbb» o null en «equipo|dom»; descarta el resto", () => {
    expect(depurar({ "1|dom": "#c8141e", "2|dom": null, "3|dom": "rojo", "4|dom": true, "5|dom": 7, "6|#112233": "#c8141e", "7|domx": "#c8141e" })).toEqual({ "1|dom": "#c8141e", "2|dom": null });
  });
  it("forma inválida → vacío", () => {
    for (const v of [null, [], "x", 3]) expect(depurar(v)).toEqual({});
  });
});
