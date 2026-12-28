import { afterEach, describe, expect, it, vi } from "vitest";
import { conRespaldo } from "../src/cliente/api";

type R = { v: string; copia?: true };
const api = (cuerpo: object, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => Response.json(cuerpo, { status })));
const directo = () => vi.fn(async (): Promise<R> => ({ v: "directo" }));
afterEach(() => vi.unstubAllGlobals());

describe("conRespaldo", () => {
  it("si la API responde, no se molesta a ESPN", async () => {
    api({ v: "api" });
    const d = directo();
    expect(await conRespaldo("/x", d)).toEqual({ v: "api" });
    expect(d).not.toHaveBeenCalled();
  });
  it("502, copia vieja o sin respuesta → directo", async () => {
    api({ error: "ESPN respondió 403" }, 502);
    expect(await conRespaldo("/x", directo())).toEqual({ v: "directo" });
    api({ v: "vieja", copia: true });
    expect(await conRespaldo("/x", directo())).toEqual({ v: "directo" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("red")));
    expect(await conRespaldo("/x", directo())).toEqual({ v: "directo" });
  });
  it("si lo directo también falla: la copia o, sin ella, el error", async () => {
    const falla = async (): Promise<R> => {
      throw new Error("ESPN");
    };
    api({ v: "vieja", copia: true });
    expect(await conRespaldo("/x", falla)).toEqual({ v: "vieja", copia: true });
    api({}, 502);
    await expect(conRespaldo("/x", falla)).rejects.toThrow("HTTP 502");
  });
  it("un 400 no pasa a ESPN", async () => {
    api({}, 400);
    const d = directo();
    await expect(conRespaldo("/x", d)).rejects.toThrow("HTTP 400");
    expect(d).not.toHaveBeenCalled();
  });
});
