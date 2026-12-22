import { describe, expect, it, vi } from "vitest";
import { claveIp, leerCuerpo, limitarPorIp, validarPeticion } from "../src/lib/peticion";

const peticion = (h: Record<string, string>) => ({ url: "https://futbol.example/api/chat", headers: new Headers(h) });
const buena = { "content-type": "application/json", origin: "https://futbol.example" };

describe("validarPeticion", () => {
  it("acepta JSON desde el mismo host (con charset)", () => {
    expect(validarPeticion(peticion(buena))).toBeNull();
    expect(validarPeticion(peticion({ ...buena, "content-type": "application/json; charset=utf-8" }))).toBeNull();
  });
  it("rechaza otro Content-Type", () => {
    expect(validarPeticion(peticion({ ...buena, "content-type": "text/plain" }))).toMatchObject({ status: 415 });
    expect(validarPeticion(peticion({ origin: buena.origin }))).toMatchObject({ status: 415 });
  });
  it("rechaza origen ajeno, ausente o inválido", () => {
    expect(validarPeticion(peticion({ ...buena, origin: "https://malo.example" }))).toMatchObject({ status: 403 });
    expect(validarPeticion(peticion({ "content-type": buena["content-type"] }))).toMatchObject({ status: 403 });
    expect(validarPeticion(peticion({ ...buena, origin: "no es url" }))).toMatchObject({ status: 403 });
  });
});

describe("limitarPorIp", () => {
  it("usa CF-Connecting-IP como clave y devuelve el mensaje visible al rechazar", async () => {
    const limit = vi.fn(async () => ({ success: false }));
    const r = await limitarPorIp({ limit }, new Headers({ "cf-connecting-ip": "1.2.3.4" }));
    expect(limit).toHaveBeenCalledWith({ key: "1.2.3.4" });
    expect(r).toEqual({ status: 429, error: "Demasiadas preguntas seguidas, espera un momento" });
  });
  it("si el límite permite, no rechaza", async () => {
    expect(await limitarPorIp({ limit: async () => ({ success: true }) }, new Headers())).toBeNull();
  });
});

describe("claveIp", () => {
  it("agrupa IPv6 por /64 en cualquier notación y deja IPv4 igual", () => {
    expect(claveIp("1.2.3.4")).toBe("1.2.3.4");
    expect(claveIp("2001:db8:0:1::5")).toBe("2001:db8:0:1::/64");
    expect(claveIp("2001:0DB8:0000:0001:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:0:1::/64");
    expect(claveIp("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(claveIp("2001:db8:0:2::5")).not.toBe(claveIp("2001:db8:0:1::5"));
  });
});

describe("leerCuerpo", () => {
  const con = (body: string) => new Request("https://futbol.example/", { method: "POST", body });
  it("devuelve el texto dentro del tope y null si lo supera (en bytes)", async () => {
    expect(await leerCuerpo(con("año"), 4)).toBe("año");
    expect(await leerCuerpo(con("año"), 3)).toBeNull();
    expect(await leerCuerpo(new Request("https://futbol.example/", { method: "POST" }), 3)).toBe("");
  });
});
