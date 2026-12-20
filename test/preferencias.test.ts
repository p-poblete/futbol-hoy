import { describe, expect, it } from "vitest";
import { LISTA_INICIAL } from "../src/lib/catalogo";
import { equiposConocidos, escribirEquipos, escribirLigas, leerEquipos, leerLigas } from "../src/lib/preferencias";

describe("preferencias de ligas", () => {
  it("sin clave o JSON inválido → lista inicial", () => {
    expect(leerLigas(null)).toEqual(LISTA_INICIAL);
    expect(leerLigas("{no")).toEqual(LISTA_INICIAL);
    expect(leerLigas('{"a":1}')).toEqual(LISTA_INICIAL);
  });
  it("ignora ids desconocidos, no-cadenas y duplicados", () => {
    expect(leerLigas('["laliga","zzz",3,"laliga","mls"]')).toEqual(["laliga", "mls"]);
  });
  it("la lista vacía se conserva", () => {
    expect(leerLigas("[]")).toEqual([]);
    expect(leerLigas(escribirLigas([]))).toEqual([]);
  });
  it("ida y vuelta conserva el orden", () => {
    const l = ["liga-1-peru", "premier", "champions"];
    expect(leerLigas(escribirLigas(l))).toEqual(l);
  });
});

describe("preferencias de equipos", () => {
  it("sin clave, JSON inválido o no-array → lista vacía", () => {
    expect(leerEquipos(null)).toEqual([]);
    expect(leerEquipos("{no")).toEqual([]);
    expect(leerEquipos('{"a":1}')).toEqual([]);
  });
  it("descarta no-cadenas, vacíos y duplicados; ida y vuelta conserva el orden", () => {
    expect(leerEquipos('["5267",3,"","5267","86"]')).toEqual(["5267", "86"]);
    expect(leerEquipos(escribirEquipos(["b", "a"]))).toEqual(["b", "a"]);
  });
  it("ids desconocidos se ignoran al mostrar", () => {
    const lista = [{ id: "1" }, { id: "2" }];
    expect(equiposConocidos(["2", "zzz", "1"], lista)).toEqual([{ id: "2" }, { id: "1" }]);
  });
});
