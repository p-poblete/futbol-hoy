import type { APIRoute } from "astro";
import { crearCache } from "../../lib/cache";
import { obtenerEquipos, TTL_EQUIPOS } from "../../lib/equipos";
import { ErrorProveedor } from "../../lib/tipos";

export const prerender = false;

const json = (cuerpo: unknown, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache },
  });

export const GET: APIRoute = async () => {
  try {
    const r = await obtenerEquipos(fetch, crearCache());
    return json(r, 200, r.ligasFallidas.length ? "no-store" : `public, max-age=${TTL_EQUIPOS}`);
  } catch (e) {
    // Sin esto el log solo muestra «502» y no el motivo (p. ej. ESPN respondió 403).
    console.error("equipos:", e);
    if (e instanceof ErrorProveedor) return json({ error: e.message }, 502);
    return json({ error: "Error interno" }, 500);
  }
};
