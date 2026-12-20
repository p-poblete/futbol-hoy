import { describe, expect, it, vi } from "vitest";
import {
  MAX_TARJETAS,
  MAX_VUELTAS,
  ErrorAgente,
  construirSystem,
  definirHerramientas,
  ejecutarHerramienta,
  fechasDisponibles,
  limpiarHistorial,
  responder,
  type ClienteIA,
  type Contexto,
} from "../src/lib/agente";
import { crearCacheMemoria } from "../src/lib/cache";
import { clasificarEstado } from "../src/lib/estados";
import type { Partido, Proveedor } from "../src/lib/tipos";

// 2026-12-20 15:00 en Lima (UTC-5) = 20:00 UTC.
const AHORA = Date.parse("2026-12-20T20:00:00Z");
const eq = (id: string, goles: number | null = null) => ({ id, nombre: `Equipo ${id}`, abreviatura: id, color: null, colorAlterno: null, logo: null, goles });
const partido = (id: string, inicio: string, slug = "eng.1", l = "a", v = "b", codigo = "STATUS_SCHEDULED"): Partido => ({
  id, ligaSlug: slug, ligaNombre: slug, inicio, estado: clasificarEstado(codigo, ""), minuto: null, detalle: "", local: eq(l), visitante: eq(v),
});

// Día Lima 2026-12-20 = [05:00Z, 05:00Z+1d). El proveedor responde por día ESPN (Nueva York).
const TODOS: Partido[] = [
  partido("ayer", "2026-12-20T04:00:00.000Z"), // 23:00 del 19 en Lima
  partido("h3", "2026-12-20T22:00:00.000Z", "esp.1", "c", "d"),
  partido("h1", "2026-12-20T14:00:00.000Z", "eng.1", "a", "b"),
  partido("h2", "2026-12-20T18:00:00.000Z", "per.1", "e", "f"), // Liga 1 Perú
  partido("sig", "2026-12-21T19:00:00.000Z", "eng.1", "a", "g"),
];
const proveedor: Proveedor = { partidosDelDia: vi.fn(async () => TODOS) };

const ctx = (extra: Partial<Contexto> = {}): Contexto => ({
  proveedor,
  cache: crearCacheMemoria(),
  fetchFn: vi.fn() as unknown as typeof fetch,
  zona: "America/Lima",
  ahora: AHORA,
  misLigas: ["premier", "laliga"],
  ...extra,
});

describe("fechas", () => {
  it("ayer, hoy y mañana en la zona del usuario, 8 fechas", () => {
    const f = fechasDisponibles(AHORA, "America/Lima");
    expect(f).toHaveLength(8);
    expect(f[0]!.fecha).toBe("2026-12-19");
    expect(f[1]!.etiqueta).toContain("2026-12-20 (hoy, domingo)");
    expect(f[2]!.fecha).toBe("2026-12-21");
  });

  it("cerca de medianoche UTC la fecha de hoy depende de la zona", () => {
    const t = Date.parse("2026-12-21T02:00:00Z"); // 21:00 del 20 en Lima, 03:00 del 21 en Madrid
    expect(fechasDisponibles(t, "America/Lima")[1]!.fecha).toBe("2026-12-20");
    expect(fechasDisponibles(t, "Europe/Madrid")[1]!.fecha).toBe("2026-12-21");
  });

  it("el system lleva hoy, ayer y mañana ya calculados y las reglas", () => {
    const s = construirSystem(AHORA, "America/Lima");
    expect(s).toContain("2026-12-19 (ayer");
    expect(s).toContain("2026-12-21 (mañana");
    expect(s).toContain("quién ganará");
    expect(s).toContain("SOLO con datos devueltos por las herramientas");
  });

  it("el esquema de fecha es un enum de las fechas válidas y es estricto", () => {
    const t = definirHerramientas(AHORA, "America/Lima");
    expect(t.map((x) => x.name)).toEqual(["partidos_por_fecha", "proximos_de_equipo"]);
    for (const x of t) expect(x).toMatchObject({ strict: true, input_schema: { additionalProperties: false } });
    const props = t[0]!.input_schema.properties as { fecha: { enum: string[] } };
    expect(props.fecha.enum).toContain("2026-12-20");
  });
});

describe("partidos_por_fecha", () => {
  it("solo el día local, filtrado por Mis ligas y ordenado por hora", async () => {
    const r = await ejecutarHerramienta("partidos_por_fecha", { fecha: "2026-12-20" }, ctx());
    expect(r.partidos.map((p) => p.id)).toEqual(["h1", "h3"]); // sin ayer, sin Perú, sin mañana
    expect(JSON.parse(r.texto)).toMatchObject({ fecha: "2026-12-20", total: 2, partidos: [{ hora: "09:00" }, { hora: "17:00" }] });
    expect(r.actualizado).toBe(AHORA);
  });

  it("la liga nombrada manda sobre Mis ligas, y «todas» no filtra", async () => {
    const per = await ejecutarHerramienta("partidos_por_fecha", { fecha: "2026-12-20", liga: "liga-1-peru" }, ctx());
    expect(per.partidos.map((p) => p.id)).toEqual(["h2"]);
    const todas = await ejecutarHerramienta("partidos_por_fecha", { fecha: "2026-12-20", liga: "todas" }, ctx());
    expect(todas.partidos.map((p) => p.id)).toEqual(["h1", "h2", "h3"]);
  });

  it("máximo 10 tarjetas, con el total real", async () => {
    const muchos = Array.from({ length: 14 }, (_, i) => partido(`m${i}`, `2026-12-20T${String(13 + (i % 9)).padStart(2, "0")}:00:00.000Z`));
    const r = await ejecutarHerramienta("partidos_por_fecha", { fecha: "2026-12-20" }, ctx({ proveedor: { partidosDelDia: async () => muchos } }));
    expect(r.partidos).toHaveLength(MAX_TARJETAS);
    expect(r.total).toBe(14);
    const horas = r.partidos.map((p) => p.inicio);
    expect([...horas].sort()).toEqual(horas);
  });

  it("fecha o liga inválidas → is_error sin tarjetas; ESPN caído → is_error", async () => {
    expect((await ejecutarHerramienta("partidos_por_fecha", { fecha: "2030-01-01" }, ctx())).esError).toBe(true);
    expect((await ejecutarHerramienta("partidos_por_fecha", { fecha: "2026-12-20", liga: "xx" }, ctx())).esError).toBe(true);
    const caido: Proveedor = { partidosDelDia: async () => { throw new (await import("../src/lib/tipos")).ErrorProveedor("x"); } };
    const r = await ejecutarHerramienta("partidos_por_fecha", { fecha: "2026-12-20" }, ctx({ proveedor: caido }));
    expect(r).toMatchObject({ esError: true, partidos: [] });
  });
});

describe("proximos_de_equipo", () => {
  const listaEquipos = {
    sports: [{ leagues: [{ teams: [
      { team: { id: "a", displayName: "Equipo a" } },
      { team: { id: "g", displayName: "Gamma FC" } },
      { team: { id: "x1", displayName: "Real Uno" } },
      { team: { id: "x2", displayName: "Real Dos" } },
    ] }] }],
  };
  const fetchFn = (async () => new Response(JSON.stringify(listaEquipos))) as unknown as typeof fetch;

  it("equipo que juega hoy: juegaHoy y próximos con fecha y hora locales", async () => {
    const r = await ejecutarHerramienta("proximos_de_equipo", { equipo: "equipo a" }, ctx({ fetchFn }));
    const j = JSON.parse(r.texto);
    expect(j).toMatchObject({ equipo: "Equipo a", juegaHoy: true });
    expect(r.partidos.map((p) => p.id)).toContain("h1");
  });

  it("equipo sin partido hoy: juegaHoy false y su próximo partido", async () => {
    const r = await ejecutarHerramienta("proximos_de_equipo", { equipo: "Gamma" }, ctx({ fetchFn }));
    expect(JSON.parse(r.texto)).toMatchObject({ equipo: "Gamma FC", juegaHoy: false, proximos: [{ fecha: "2026-12-21", hora: "14:00" }] });
    expect(r.partidos.map((p) => p.id)).toEqual(["sig"]);
  });

  it("nombre ambiguo o inexistente no genera tarjetas", async () => {
    const amb = await ejecutarHerramienta("proximos_de_equipo", { equipo: "Real" }, ctx({ fetchFn }));
    expect(JSON.parse(amb.texto)).toMatchObject({ ambiguo: true, candidatos: ["Real Uno", "Real Dos"] });
    expect(amb.partidos).toEqual([]);
    const no = await ejecutarHerramienta("proximos_de_equipo", { equipo: "Zzz" }, ctx({ fetchFn }));
    expect(no).toMatchObject({ esError: true, partidos: [] });
  });
});

describe("bucle del agente", () => {
  const uso = (content: unknown[], stop_reason: string) => ({ content, stop_reason }) as never;
  const falso = (...respuestas: unknown[]): ClienteIA & { llamadas: unknown[] } => {
    const llamadas: unknown[] = [];
    return {
      llamadas,
      messages: {
        create: vi.fn(async (p) => {
          llamadas.push(structuredClone(p));
          return respuestas.shift() as never;
        }),
      },
    };
  };

  it("tool_use → tool_result → texto; tarjetas del código, con fuente y actualización", async () => {
    const c = falso(
      uso([{ type: "tool_use", id: "t1", name: "partidos_por_fecha", input: { fecha: "2026-12-20" } }], "tool_use"),
      uso([{ type: "text", text: "Hoy hay 2 partidos." }], "end_turn"),
    );
    const r = await responder("¿qué partidos hay hoy?", [], ctx(), c);
    expect(r.texto).toBe("Hoy hay 2 partidos.");
    expect(r.partidos.map((p) => p.id)).toEqual(["h1", "h3"]);
    expect(r.total).toBe(2);
    expect(r.actualizado).toBe(AHORA);
    const [primera, segunda] = c.llamadas as { messages: { role: string; content: unknown }[]; model: string; tools: { strict: boolean }[]; output_config: unknown; tool_choice: unknown; thinking?: unknown }[];
    expect(primera).toMatchObject({ model: "claude-haiku-5-5", output_config: { effort: "low" }, tool_choice: { type: "auto" } });
    expect(primera!.thinking).toBeUndefined();
    expect(segunda!.messages.at(-1)).toMatchObject({ role: "user", content: [{ type: "tool_result", tool_use_id: "t1" }] });
    expect(segunda!.messages.at(-2)).toMatchObject({ role: "assistant" });
  });

  it("pregunta fuera de alcance: sin herramientas no hay tarjetas ni actualización", async () => {
    const c = falso(uso([{ type: "text", text: "No puedo predecir resultados." }], "end_turn"));
    const r = await responder("¿quién ganará?", [], ctx(), c);
    expect(r).toMatchObject({ texto: "No puedo predecir resultados.", partidos: [], total: 0, actualizado: null });
  });

  it("el error de una herramienta vuelve al modelo con is_error", async () => {
    const c = falso(
      uso([{ type: "tool_use", id: "t1", name: "inexistente", input: {} }], "tool_use"),
      uso([{ type: "text", text: "No pude consultar." }], "end_turn"),
    );
    await responder("hola", [], ctx(), c);
    expect((c.llamadas[1] as { messages: { content: unknown[] }[] }).messages.at(-1)!.content[0]).toMatchObject({ is_error: true });
  });

  it("refusal, max_tokens y exceso de vueltas → ErrorAgente, nunca texto inventado", async () => {
    await expect(responder("x", [], ctx(), falso(uso([], "refusal")))).rejects.toThrow(ErrorAgente);
    await expect(responder("x", [], ctx(), falso(uso([{ type: "text", text: "cortado" }], "max_tokens")))).rejects.toThrow(ErrorAgente);
    const bucle = Array.from({ length: MAX_VUELTAS }, (_, i) =>
      uso([{ type: "tool_use", id: `t${i}`, name: "partidos_por_fecha", input: { fecha: "2026-12-20" } }], "tool_use"),
    );
    const c = falso(...bucle);
    await expect(responder("x", [], ctx(), c)).rejects.toThrow(/demasiados pasos/);
    expect(c.llamadas).toHaveLength(MAX_VUELTAS);
    await expect(responder("x", [], ctx(), falso(uso([], "end_turn")))).rejects.toThrow(ErrorAgente);
  });

  it("los errores del cliente (p. ej. tipados del SDK) se propagan", async () => {
    const c: ClienteIA = { messages: { create: async () => { throw new Error("401"); } } };
    await expect(responder("x", [], ctx(), c)).rejects.toThrow("401");
  });
});

describe("limpiarHistorial", () => {
  it("alterna roles, descarta basura, recorta y termina en el asistente", () => {
    const h = limpiarHistorial([
      { rol: "assistant", texto: "suelto" },
      { rol: "user", texto: "hola" },
      { rol: "user", texto: "repetido" },
      { rol: "assistant", texto: "qué tal" },
      { rol: "otro", texto: "x" },
      { rol: "user", texto: "pregunta sin respuesta" },
      null,
    ]);
    expect(h).toEqual([{ rol: "user", texto: "hola" }, { rol: "assistant", texto: "qué tal" }]);
    expect(limpiarHistorial("nada")).toEqual([]);
  });
});
