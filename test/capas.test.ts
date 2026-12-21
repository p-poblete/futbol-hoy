import { describe, expect, it } from "vitest";
import { elegirTuEquipo, repartirDia, repartirPortada } from "../src/lib/capas";
import { atenuado, contraste, desaturar, luminancia } from "../src/lib/colores";
import { CATALOGO, LISTA_INICIAL, REGIONES } from "../src/lib/catalogo";
import { clasificarEstado } from "../src/lib/estados";
import { agruparDia, calcularPortada, type Item } from "../src/lib/portada";
import type { Partido } from "../src/lib/tipos";

const ZONA = "UTC";
const hoy = "2026-12-20";
const T = (hhmm: string, dia = hoy) => `${dia}T${hhmm}:00.000Z`;
const AHORA = Date.parse(T("18:00"));
const SLUG: Record<string, string> = { premier: "eng.1", laliga: "esp.1", bundesliga: "ger.1", otra: "ned.1", rara: "espn.9999" };
const eq = (id: string) => ({ id, nombre: id, abreviatura: id, color: null, colorAlterno: null, logo: null, goles: 0 });
let n = 0;
function p(liga: keyof typeof SLUG, inicio: string, codigo = "STATUS_SCHEDULED"): Partido {
  n++;
  return {
    id: `p${n}`, ligaSlug: SLUG[liga]!, ligaNombre: liga, inicio, estado: clasificarEstado(codigo, "desc"),
    minuto: "10'", detalle: "", local: eq(`l${n}`), visitante: eq(`v${n}`),
  };
}
const calc = (ps: Partido[]) => calcularPortada(ps, LISTA_INICIAL, [], AHORA, ZONA);
const ids = (xs: Item[] | undefined) => (xs ?? []).map((i) => i.partido.id);
const todosIds = (c: ReturnType<typeof repartirPortada>) => [
  ...ids(c.enVivo?.items), ...ids(c.proximos?.items), ...ids(c.resultados?.items),
  ...ids(c.otras?.enVivo), ...ids(c.otras?.proximos), ...ids(c.otras?.resultados),
];

describe("repartirPortada", () => {
  it("Hoy normal: En vivo, Próximos, Resultados y Otras, sin duplicados", () => {
    const viv = p("premier", T("17:00"), "STATUS_SECOND_HALF");
    const prox = p("premier", T("18:30"));
    const tarde = p("laliga", T("22:00"));
    const fin = p("laliga", T("12:00"), "STATUS_FULL_TIME");
    const ovivo = p("otra", T("17:30"), "STATUS_SECOND_HALF");
    const oprox = p("otra", T("20:00"));
    const ofin = p("rara", T("10:00"), "STATUS_FULL_TIME");
    const c = repartirPortada(calc([viv, prox, tarde, fin, ovivo, oprox, ofin]));
    expect(c.enVivo).toMatchObject({ titulo: "En vivo", contador: "1 partido de tus ligas" });
    expect(ids(c.enVivo!.items)).toEqual([viv.id]);
    expect(c.proximos).toMatchObject({ titulo: "Próximos", contador: "2 partidos hoy" });
    expect(ids(c.proximos!.items)).toEqual([prox.id, tarde.id]);
    expect(c.resultados).toMatchObject({ titulo: "Resultados", contador: "1 partido de tus ligas" });
    expect(c.otras).toMatchObject({ resumen: "1 en vivo · 1 próximo · 1 resultado" });
    const todos = todosIds(c);
    expect(todos).toHaveLength(7);
    expect(new Set(todos).size).toBe(7);
    expect(c.vacio).toBe(false);
  });

  it("nivel 1: Próximos lleva «Lo próximo»", () => {
    const a = p("premier", T("22:00"));
    const c = repartirPortada(calc([a]));
    expect(c.enVivo).toBeNull();
    expect(c.proximos).toMatchObject({ titulo: "Lo próximo", contador: "1 partido hoy" });
  });

  it("nivel 2: los items del respaldo van a Próximos y no se repiten en Otras", () => {
    const a = p("otra", T("18:30"));
    const b = p("otra", T("23:00"));
    const c = repartirPortada(calc([a, b]));
    expect(c.proximos?.titulo).toBe("En otras ligas");
    expect(ids(c.proximos!.items)).toContain(a.id);
    expect(todosIds(c).filter((x) => x === a.id)).toHaveLength(1);
    expect(todosIds(c).filter((x) => x === b.id)).toHaveLength(1);
  });

  it("nivel 2 con otros en vivo: van a Próximos con el título de respaldo, no a En vivo", () => {
    const a = p("otra", T("17:00"), "STATUS_SECOND_HALF");
    const c = repartirPortada(calc([a]));
    expect(c.enVivo).toBeNull();
    expect(ids(c.proximos!.items)).toEqual([a.id]);
  });

  it("nivel 3: título «Mañana a las…» y contador «mañana»", () => {
    const m = p("premier", T("19:00", "2026-12-21"));
    const c = repartirPortada(calc([m]));
    expect(c.proximos?.titulo).toBe("Mañana a las 19:00");
    expect(c.proximos?.contador).toBe("1 partido mañana");
    const m2 = p("premier", T("19:00", "2026-12-21"));
    expect(repartirPortada(calc([m, m2])).proximos?.contador).toBe("2 partidos mañana");
  });

  it("nivel 4: mensaje, y Resultados y Otras siguen visibles", () => {
    const fin = p("premier", T("12:00"), "STATUS_FULL_TIME");
    const ofin = p("otra", T("12:00"), "STATUS_FULL_TIME");
    const c = repartirPortada(calc([fin, ofin]));
    expect(c.mensaje).toBe("No quedan partidos hoy ni mañana");
    expect(c.enVivo).toBeNull();
    expect(c.proximos).toBeNull();
    expect(c.resultados?.items).toHaveLength(1);
    expect(c.otras?.resumen).toBe("1 resultado");
    expect(c.vacio).toBe(false);
  });

  it("nivel 4 por estado sin confirmar: mensaje y el partido propio en Próximos", () => {
    const desc = p("premier", T("20:00"), "STATUS_RARO");
    const c = repartirPortada(calc([desc]));
    expect(c.mensaje).toBe("Estado sin confirmar: revisa Próximos");
    expect(ids(c.proximos?.items)).toContain(desc.id);
  });

  it("día vacío: sin nada propio y fuera del nivel 4; Otras con partidos", () => {
    const o = p("otra", T("12:00"), "STATUS_FULL_TIME");
    const vacio = repartirPortada(calc([o]));
    expect(vacio.mensaje).toBe("No quedan partidos hoy ni mañana");
    // Con Tu equipo (corte 4) quitando todo lo propio, la portada queda vacía solo si no hay Tu equipo.
    const a = p("premier", T("19:00"));
    const base = calc([a]);
    const sin = repartirPortada(base, { excluir: new Set([a.id]) });
    expect(sin.vacio).toBe(true);
    expect(repartirPortada(base, { excluir: new Set([a.id]), hayTuEquipo: true }).vacio).toBe(false);
  });

  it("excluir quita antes de contar", () => {
    const a = p("premier", T("17:00"), "STATUS_SECOND_HALF");
    const b = p("premier", T("17:10"), "STATUS_SECOND_HALF");
    const c = repartirPortada(calc([a, b]), { excluir: new Set([a.id]) });
    expect(c.enVivo?.contador).toBe("1 partido de tus ligas");
    expect(todosIds(c)).not.toContain(a.id);
  });

  it("el resumen de Otras omite ceros", () => {
    const a = p("premier", T("19:00"));
    const o1 = p("otra", T("17:00"), "STATUS_SECOND_HALF");
    const o2 = p("otra", T("17:10"), "STATUS_SECOND_HALF");
    expect(repartirPortada(calc([a, o1, o2])).otras?.resumen).toBe("2 en vivo");
    expect(repartirPortada(calc([a])).otras).toBeNull();
  });
});

describe("repartirDia", () => {
  it("Mañana reparte en Próximos con contador «mañana»", () => {
    const m = "2026-12-21";
    const a = p("premier", T("15:00", m));
    const o = p("otra", T("16:00", m));
    const s = agruparDia([a, o], m, LISTA_INICIAL, [], ZONA);
    const c = repartirDia(s, "mañana");
    expect(c.enVivo).toBeNull();
    expect(c.resultados).toBeNull();
    expect(c.proximos).toMatchObject({ titulo: "Próximos", contador: "1 partido mañana" });
    expect(c.otras?.resumen).toBe("1 próximo");
  });

  it("Ayer reparte en Resultados (y En vivo si sigue algo)", () => {
    const d = "2026-12-19";
    const f = p("premier", T("15:00", d), "STATUS_FULL_TIME");
    const v = p("premier", T("23:00", d), "STATUS_SECOND_HALF");
    const of = p("otra", T("15:00", d), "STATUS_FULL_TIME");
    const c = repartirDia(agruparDia([f, v, of], d, LISTA_INICIAL, [], ZONA));
    expect(ids(c.resultados!.items)).toEqual([f.id]);
    expect(ids(c.enVivo!.items)).toEqual([v.id]);
    expect(c.proximos).toBeNull();
    expect(c.otras?.resumen).toBe("1 resultado");
  });

  it("día vacío solo con Otras", () => {
    const d = "2026-12-19";
    const of = p("otra", T("15:00", d), "STATUS_FULL_TIME");
    const c = repartirDia(agruparDia([of], d, LISTA_INICIAL, [], ZONA));
    expect(c.vacio).toBe(true);
    expect(c.otras?.resultados).toHaveLength(1);
    expect(repartirDia(agruparDia([], d, LISTA_INICIAL, [], ZONA)).otras).toBeNull();
  });
});

describe("atenuado (perdedor, spec §3.6)", () => {
  it("desaturar ×0,12 deja un gris casi neutro y conserva la luminosidad", () => {
    const g = desaturar("#c8102e", 0.12);
    const [r, gg, b] = [1, 3, 5].map((i) => parseInt(g.slice(i, i + 2), 16));
    expect(Math.max(r!, gg!, b!) - Math.min(r!, gg!, b!)).toBeLessThan(40);
    expect(desaturar("#808080", 0.12)).toBe("#808080");
    expect(desaturar("#c8102e", 1)).toBe("#c8102e");
  });
  it("se acerca al suelo", () => {
    const a = atenuado("#c8102e", "#efefea");
    expect(luminancia(a)).toBeGreaterThan(luminancia("#c8102e"));
    expect(contraste(a, "#efefea")).toBeLessThan(contraste("#c8102e", "#efefea"));
  });
});

describe("elegirTuEquipo", () => {
  const con = (pt: Partido, l: string, v: string): Partido => ({ ...pt, local: eq(l), visitante: eq(v) });
  const tu = (ps: Partido[], favs: string[]) => elegirTuEquipo(calc(ps), favs, ZONA);

  it("favorito en vivo: un cartel, título «Tu equipo», y el partido no se repite en las capas", () => {
    const viv = con(p("premier", T("17:00"), "STATUS_SECOND_HALF"), "A", "B");
    const otro = p("premier", T("19:00"));
    const portada = calc([viv, otro]);
    const t = elegirTuEquipo(portada, ["A"], ZONA)!;
    expect(t.titulo).toBe("Tu equipo");
    expect(ids(t.carteles.map((c) => c.item))).toEqual([viv.id]);
    const c = repartirPortada(portada, { excluir: t.ids, hayTuEquipo: true });
    expect(c.enVivo).toBeNull();
    expect(todosIds(c)).toEqual([otro.id]);
    expect(c.vacio).toBe(false);
  });

  it("sin favoritos o sin partido hoy no hay capa", () => {
    expect(tu([p("premier", T("19:00"))], [])).toBeNull();
    expect(tu([p("premier", T("19:00"))], ["Z"])).toBeNull();
  });

  it("hayTuEquipo evita el día vacío aunque no queden capas", () => {
    const a = con(p("premier", T("19:00")), "A", "B");
    const portada = calc([a]);
    const t = elegirTuEquipo(portada, ["A"], ZONA)!;
    expect(repartirPortada(portada, { excluir: t.ids, hayTuEquipo: true }).vacio).toBe(false);
  });

  it("3 favoritos en 3 partidos: se muestran 2, vivo antes que próximo antes que finalizado", () => {
    const fin = con(p("premier", T("10:00"), "STATUS_FULL_TIME"), "A", "X");
    const prox = con(p("laliga", T("20:00")), "B", "Y");
    const viv = con(p("bundesliga", T("17:00"), "STATUS_SECOND_HALF"), "C", "W");
    const t = tu([fin, prox, viv], ["A", "B", "C"])!;
    expect(t.titulo).toBe("Tus equipos");
    expect(ids(t.carteles.map((c) => c.item))).toEqual([viv.id, prox.id]);
  });

  it("2 favoritos en el mismo partido: 1 cartel", () => {
    const a = con(p("premier", T("20:00")), "A", "B");
    const t = tu([a], ["A", "B"])!;
    expect(t.carteles).toHaveLength(1);
    expect(t.titulo).toBe("Tu equipo");
  });

  it("«Después»: hora del siguiente partido del equipo hoy", () => {
    const viv = con(p("premier", T("17:00"), "STATUS_SECOND_HALF"), "A", "B");
    const luego = con(p("laliga", T("22:00")), "A", "C");
    const t = tu([viv, luego], ["A"])!;
    expect(t.carteles).toHaveLength(1);
    expect(t.carteles[0]!.item.partido.id).toBe(viv.id);
    expect(t.carteles[0]!.despues).toBe("22:00");
    expect(tu([viv], ["A"])!.carteles[0]!.despues).toBeNull();
  });

  it("los excluidos no aparecen en ninguna capa ni en Otras ligas", () => {
    const viv = con(p("otra", T("17:00"), "STATUS_SECOND_HALF"), "A", "B");
    const fin = con(p("rara", T("10:00"), "STATUS_FULL_TIME"), "A", "C");
    const prop = p("premier", T("19:00"));
    const portada = calc([viv, fin, prop]);
    const t = elegirTuEquipo(portada, ["A"], ZONA)!;
    const c = repartirPortada(portada, { excluir: t.ids, hayTuEquipo: true });
    expect(todosIds(c)).not.toContain(viv.id);
    expect(todosIds(c)).toContain(fin.id);
  });
});

describe("catálogo", () => {
  it("todas las competiciones tienen región válida", () => {
    for (const c of CATALOGO) expect(REGIONES, c.id).toContain(c.region);
  });
});
