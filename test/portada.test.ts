import { describe, expect, it } from "vitest";
import { LISTA_INICIAL } from "../src/lib/catalogo";
import { clasificarEstado } from "../src/lib/estados";
import { agruparDia, calcularPortada, type Item } from "../src/lib/portada";
import type { Partido } from "../src/lib/tipos";

const ZONA = "UTC";
const hoy = "2026-12-20";
const T = (hhmm: string, dia = hoy) => `${dia}T${hhmm}:00.000Z`;
const AHORA = Date.parse(T("18:00"));

const SLUG: Record<string, string> = {
  bundesliga: "ger.1", premier: "eng.1", "serie-a": "ita.1", laliga: "esp.1", champions: "uefa.champions",
  peru: "per.1", otra: "ned.1", rara: "espn.9999",
};
const eq = (id: string) => ({ id, nombre: id, abreviatura: id, color: null, colorAlterno: null, logo: null, goles: 0 });
let n = 0;
function p(liga: keyof typeof SLUG, inicio: string, codigo = "STATUS_SCHEDULED", local?: string): Partido {
  n++;
  local ??= `l${n}`;
  return {
    id: `p${n}`, ligaSlug: SLUG[liga]!, ligaNombre: liga, inicio, estado: clasificarEstado(codigo, "desc"),
    minuto: codigo === "STATUS_SCHEDULED" ? null : "10'", detalle: "", local: eq(local), visitante: eq(`v${n}`),
  };
}
const ids = (items: Item[]) => items.map((i) => i.partido.id);
const calc = (ps: Partido[], mis = LISTA_INICIAL, favs: string[] = [], ahora = AHORA) => calcularPortada(ps, mis, favs, ahora, ZONA);

describe("criterio 2: orden de «Para ver ahora»", () => {
  it("Bundesliga en vivo, Premier 18:40 y Serie A 18:35 (misma franja, desempata la liga), LaLiga 20:30", () => {
    const bun = p("bundesliga", T("16:00"), "STATUS_SECOND_HALF");
    const pre = p("premier", T("18:40"));
    const ser = p("serie-a", T("18:35"));
    const lal = p("laliga", T("20:30"));
    const r = calc([lal, ser, pre, bun]);
    expect(r.paraVerAhora.nivel).toBe(0);
    expect(r.paraVerAhora.etiqueta).toBeNull();
    expect(ids(r.paraVerAhora.items)).toEqual([bun.id, pre.id, ser.id, lal.id]);
  });
});

describe("franjas de 15 min alineadas al reloj (criterio 3)", () => {
  it("18:44 cae en la franja 18:30 y 18:46 en la 18:45: la hora manda sobre la liga", () => {
    const pre = p("premier", T("18:46"));
    const ser = p("serie-a", T("18:44"));
    expect(ids(calc([pre, ser], LISTA_INICIAL, [], Date.parse(T("17:50"))).paraVerAhora.items)).toEqual([ser.id, pre.id]);
  });
  it("dentro de la misma franja (18:31 y 18:44) desempata la liga", () => {
    const lal = p("laliga", T("18:31"));
    const pre = p("premier", T("18:44"));
    expect(ids(calc([lal, pre], LISTA_INICIAL, [], Date.parse(T("17:50"))).paraVerAhora.items)).toEqual([pre.id, lal.id]);
  });
  it("la ventana de 3 h incluye hasta ahora+3h exactas y deja fuera lo siguiente", () => {
    const dentro = p("premier", T("21:00"));
    const fuera = p("laliga", T("21:01"));
    const r = calc([dentro, fuera]);
    expect(ids(r.paraVerAhora.items)).toEqual([dentro.id]);
    expect(ids(r.masTarde.grupos.flatMap((g) => g.items))).toEqual([fuera.id]);
  });
});

describe("respaldo escalonado", () => {
  it("nivel 1 «Lo próximo»: nada de Mis ligas en 3 h → siguiente franja de Mis ligas; otras ligas plegadas", () => {
    const tarde1 = p("laliga", T("22:00"));
    const tarde2 = p("premier", T("22:10"));
    const despues = p("serie-a", T("23:00"));
    const otra = p("otra", T("19:00"));
    const r = calc([despues, tarde2, tarde1, otra]);
    expect(r.paraVerAhora).toMatchObject({ nivel: 1, etiqueta: "Lo próximo" });
    expect(ids(r.paraVerAhora.items)).toEqual([tarde2.id, tarde1.id]);
    expect(ids(r.paraVerAhora.verMas)).toEqual([otra.id]);
    expect(ids(r.masTarde.grupos.flatMap((g) => g.items))).toEqual([despues.id]);
  });

  it("nivel 2 «En otras ligas»: Mis ligas sin nada → lo de otras ligas dentro de 3 h (en vivo primero)", () => {
    const fin = p("premier", T("12:00"), "STATUS_FULL_TIME");
    const vivo = p("otra", T("17:30"), "STATUS_FIRST_HALF");
    const prox = p("rara", T("19:00"));
    const r = calc([fin, prox, vivo]);
    expect(r.paraVerAhora).toMatchObject({ nivel: 2, etiqueta: "En otras ligas" });
    expect(ids(r.paraVerAhora.items)).toEqual([vivo.id, prox.id]);
  });

  it("nivel 2: otras ligas solo dentro de 5 h → siguiente franja de hoy de cualquier liga, ordenada por catálogo", () => {
    const fuera1 = p("otra", T("22:30"));
    const fuera2 = p("rara", T("22:30"));
    const luego = p("otra", T("23:30"));
    const r = calc([fuera2, luego, fuera1], []);
    expect(r.paraVerAhora).toMatchObject({ nivel: 2, etiqueta: "En otras ligas" });
    expect(ids(r.paraVerAhora.items)).toEqual([fuera1.id, fuera2.id]);
    expect(ids(r.masTarde.verMas.flatMap((g) => g.items))).toEqual([luego.id]);
  });

  it("nivel 3 «Mañana a las HH:MM»: prefiere Mis ligas aunque otra liga empiece antes", () => {
    const fin = p("premier", T("12:00"), "STATUS_FULL_TIME");
    const otra = p("otra", T("09:00", "2026-12-21"));
    const mi1 = p("laliga", T("10:05", "2026-12-21"));
    const mi2 = p("premier", T("10:10", "2026-12-21"));
    const r = calc([fin, otra, mi2, mi1]);
    expect(r.paraVerAhora).toMatchObject({ nivel: 3, etiqueta: "Mañana a las 10:05" });
    expect(ids(r.paraVerAhora.items)).toEqual([mi2.id, mi1.id]);
  });

  it("un partido de hoy con estado desconocido impide el nivel 3 y va a «Más tarde»", () => {
    const desc = p("premier", T("20:00"), "STATUS_RARO");
    const man = p("laliga", T("10:00", "2026-12-21"));
    const r = calc([desc, man]);
    expect(desc.estado.apartado).toBe("desconocido");
    expect(r.paraVerAhora).toMatchObject({ nivel: 4, mensaje: "Estado sin confirmar: mira «Más tarde»" });
    expect(ids(r.masTarde.grupos.flatMap((g) => g.items))).toContain(desc.id);
  });

  it("un desconocido que empezó hace más de 3 h ya no impide el nivel 3", () => {
    const viejo = p("premier", T("14:59"), "STATUS_RARO");
    const limite = p("premier", T("15:01"), "STATUS_RARO");
    const man = p("laliga", T("10:00", "2026-12-21"));
    expect(calc([viejo, man]).paraVerAhora).toMatchObject({ nivel: 3, etiqueta: "Mañana a las 10:00" });
    expect(calc([limite, man]).paraVerAhora).toMatchObject({ nivel: 4 });
  });

  it("nivel 3 sin Mis ligas mañana → cualquier liga", () => {
    const otra = p("otra", T("09:00", "2026-12-21"));
    const r = calc([otra]);
    expect(r.paraVerAhora).toMatchObject({ nivel: 3, etiqueta: "Mañana a las 09:00" });
    expect(ids(r.paraVerAhora.items)).toEqual([otra.id]);
  });

  it("nivel 4: nada hoy ni mañana; los finalizados siguen visibles", () => {
    const fin = p("premier", T("12:00"), "STATUS_FULL_TIME");
    const r = calc([fin]);
    expect(r.paraVerAhora).toMatchObject({ nivel: 4, mensaje: "No quedan partidos hoy ni mañana", items: [] });
    expect(ids(r.finalizados.grupos.flatMap((g) => g.items))).toEqual([fin.id]);
  });
});

describe("casos límite (criterio 3)", () => {
  it("«Mis ligas» vacía: todo va a «Ver más» y el bloque pasa al respaldo 2", () => {
    const vivo = p("premier", T("17:00"), "STATUS_SECOND_HALF");
    const r = calc([vivo], []);
    expect(r.paraVerAhora.nivel).toBe(2);
    expect(ids(r.paraVerAhora.items)).toEqual([vivo.id]);
  });

  it("un partido en vivo que empezó ayer entra con «Empezó ayer» y no sale en Más tarde", () => {
    const ayer = p("premier", T("23:30", "2026-12-19"), "STATUS_IN_PROGRESS");
    const r = calc([ayer], LISTA_INICIAL, [], Date.parse(T("00:10")));
    expect(r.paraVerAhora.items).toHaveLength(1);
    expect(r.paraVerAhora.items[0]).toMatchObject({ empezoAyer: true });
    const ay = agruparDia([ayer], "2026-12-19", LISTA_INICIAL, [], ZONA);
    expect(ids(ay.grupos.flatMap((g) => g.items))).toEqual([ayer.id]);
  });

  it("un aplazado dentro de la ventana de 3 h nunca entra en «Para ver ahora»: va a Finalizados con etiqueta", () => {
    const apl = p("premier", T("19:00"), "STATUS_POSTPONED");
    const r = calc([apl]);
    expect(r.paraVerAhora.nivel).toBe(4);
    const fin = r.finalizados.grupos.flatMap((g) => g.items);
    expect(ids(fin)).toEqual([apl.id]);
    expect(fin[0]!.partido.estado.etiqueta).toBe("Aplazado");
  });

  it("un retrasado dentro de la ventana sí entra, con su etiqueta", () => {
    const ret = p("premier", T("18:30"), "STATUS_DELAYED");
    const r = calc([ret]);
    expect(ids(r.paraVerAhora.items)).toEqual([ret.id]);
    expect(r.paraVerAhora.items[0]!.partido.estado.etiqueta).toBe("Retrasado");
  });

  it("un estado desconocido va a «Más tarde», nunca al bloque", () => {
    const x = { ...p("premier", T("18:30")), estado: clasificarEstado("STATUS_RARO", "Algo raro") };
    const r = calc([x]);
    expect(r.paraVerAhora.items).toEqual([]);
    expect(r.masTarde.grupos[0]!.items[0]!.partido.estado.etiqueta).toBe("Algo raro");
  });
});

describe("favoritos (criterio 16)", () => {
  it("un favorito de una liga fuera de Mis ligas va en el bloque, no plegado, y gana el desempate de franja", () => {
    const cha = p("champions", T("18:40"));
    const fav = p("peru", T("18:35"), "STATUS_SCHEDULED", "alianza");
    const r = calc([cha, fav], LISTA_INICIAL, ["alianza"]);
    expect(ids(r.paraVerAhora.items)).toEqual([fav.id, cha.id]);
    expect(r.paraVerAhora.items[0]).toMatchObject({ favorito: true, propio: true });
    expect(r.paraVerAhora.verMas).toEqual([]);
  });
  it("criterio 16: favorito de Liga 1 Perú sin Liga 1 en Mis ligas → ★, fuera de «Ver más», antes que Champions de la misma franja", () => {
    const cha = p("champions", T("18:40"));
    const fav = p("peru", T("18:35"), "STATUS_SCHEDULED", "alianza");
    const r = calc([cha, fav], ["champions", "premier"], ["alianza"]);
    expect(ids(r.paraVerAhora.items)).toEqual([fav.id, cha.id]);
    expect(r.paraVerAhora.items[0]).toMatchObject({ favorito: true });
    expect(ids(r.paraVerAhora.verMas)).toEqual([]);
  });
  it("Mis ligas vacía: nada es propio y el bloque pasa al respaldo 2", () => {
    const a = p("champions", T("18:40"));
    const b = p("premier", T("19:00"));
    const r = calc([a, b], []);
    expect(r.paraVerAhora.nivel).toBe(2);
    expect(r.paraVerAhora.etiqueta).toBe("En otras ligas");
    expect(r.paraVerAhora.items.some((i) => i.propio)).toBe(false);
    expect(ids(r.paraVerAhora.items)).toEqual([a.id, b.id]);
  });
  it("la hora sigue mandando: un favorito a las 21:00 no adelanta a las 18:30", () => {
    const cha = p("champions", T("18:30"));
    const fav = p("peru", T("20:55"), "STATUS_SCHEDULED", "alianza");
    expect(ids(calc([fav, cha], LISTA_INICIAL, ["alianza"]).paraVerAhora.items)).toEqual([cha.id, fav.id]);
  });
  it("cuenta como de Mis ligas para el respaldo (nivel 1)", () => {
    const fav = p("peru", T("22:00"), "STATUS_SCHEDULED", "alianza");
    const r = calc([fav], LISTA_INICIAL, ["alianza"]);
    expect(r.paraVerAhora.nivel).toBe(1);
  });
  it("no queda plegado en Más tarde ni en Finalizados", () => {
    const fav = p("peru", T("23:00"), "STATUS_SCHEDULED", "alianza");
    const fin = p("peru", T("10:00"), "STATUS_FULL_TIME", "alianza");
    const r = calc([fav, fin], LISTA_INICIAL, ["alianza"]);
    expect(r.masTarde.verMas).toEqual([]);
    expect(r.finalizados.verMas).toEqual([]);
    expect(r.finalizados.grupos[0]!.nombre).toBe("Liga 1 Perú");
  });
});

describe("agrupación y unicidad (criterio 1)", () => {
  it("cada partido sale una sola vez; Más tarde y Finalizados se agrupan por competición en el orden de Mis ligas", () => {
    const todos = [
      p("premier", T("18:30")), p("laliga", T("22:00")), p("serie-a", T("23:00")), p("premier", T("23:30")),
      p("otra", T("19:00")), p("otra", T("23:45")), p("bundesliga", T("14:00"), "STATUS_FULL_TIME"),
      p("premier", T("12:00"), "STATUS_FULL_TIME"), p("laliga", T("20:00"), "STATUS_POSTPONED"),
      p("premier", T("17:00"), "STATUS_FIRST_HALF"), p("champions", T("09:00"), "STATUS_FULL_TIME"),
    ];
    const r = calc(todos, ["premier", "laliga", "serie-a", "bundesliga", "champions"]);
    const visibles = [
      ...r.paraVerAhora.items, ...r.paraVerAhora.verMas,
      ...[r.masTarde, r.finalizados].flatMap((s) => [...s.grupos, ...s.verMas].flatMap((g) => g.items)),
    ];
    expect(ids(visibles).sort()).toEqual(todos.map((x) => x.id).sort());
    expect(r.finalizados.grupos.map((g) => g.nombre)).toEqual(["Premier League", "LaLiga", "Bundesliga", "Champions League"]);
    expect(r.masTarde.grupos.map((g) => g.nombre)).toEqual(["Premier League", "LaLiga", "Serie A"]);
    expect(r.masTarde.verMas.map((g) => g.nombre)).toEqual(["Eredivisie"]);
  });

  it("Selecciones agrupa varios slugs en un solo grupo", () => {
    const a = { ...p("premier", T("22:00")), ligaSlug: "fifa.friendly" };
    const b = { ...p("premier", T("22:30")), ligaSlug: "uefa.nations" };
    const r = calc([a, b], ["selecciones"]);
    expect(r.paraVerAhora.nivel).toBe(1);
    expect(ids(r.paraVerAhora.items)).toEqual([a.id]);
    expect(r.masTarde.grupos.map((g) => g.nombre)).toEqual(["Selecciones"]);
    expect(ids(r.masTarde.grupos[0]!.items)).toEqual([b.id]);
  });
});

describe("pestañas Ayer y Mañana (criterio 4)", () => {
  it("todos los partidos del día, agrupados por competición y hora", () => {
    const a = p("laliga", T("20:00", "2026-12-21"));
    const b = p("premier", T("15:00", "2026-12-21"), "STATUS_SCHEDULED");
    const c = p("premier", T("12:00", "2026-12-21"));
    const otroDia = p("premier", T("12:00"));
    const s = agruparDia([a, b, c, otroDia], "2026-12-21", LISTA_INICIAL, [], ZONA);
    expect(s.grupos.map((g) => g.nombre)).toEqual(["Premier League", "LaLiga"]);
    expect(ids(s.grupos[0]!.items)).toEqual([c.id, b.id]);
  });
});
