import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ LIMITADOR: { limit: vi.fn() }, AI: { run: vi.fn() } }));
vi.mock("cloudflare:workers", () => ({ env }));
import { POST } from "../src/pages/api/chat";

const pedir = (cuerpo: string) =>
  POST({
    request: new Request("https://futbol.example/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://futbol.example" },
      body: cuerpo,
    }),
  } as Parameters<typeof POST>[0]) as Promise<Response>;

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
  env.LIMITADOR.limit.mockReset().mockResolvedValue({ success: true });
  env.AI.run.mockReset();
});

describe("POST /api/chat", () => {
  it("429 por IP sin llegar al modelo", async () => {
    env.LIMITADOR.limit.mockResolvedValue({ success: false });
    const r = await pedir('{"pregunta":"hola"}');
    expect(r.status).toBe(429);
    expect(env.AI.run).not.toHaveBeenCalled();
  });
  it("429 con mensaje propio al agotar la cuota de Workers AI", async () => {
    env.AI.run.mockRejectedValue(new Error("3036: you have used up your daily free allocation"));
    const r = await pedir('{"pregunta":"hola"}');
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ error: "El chat ha llegado a su límite de hoy" });
  });
  it("413 si el cuerpo supera el tope", async () => {
    expect((await pedir(JSON.stringify({ pregunta: "x".repeat(11_000) }))).status).toBe(413);
  });
});
