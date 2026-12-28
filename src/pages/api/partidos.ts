import type { APIRoute } from "astro";
import { crearCache } from "../../lib/cache";
import { crearProveedorEspn } from "../../lib/espn";
import { obtenerDia } from "../../lib/servicio";
import { ErrorProveedor } from "../../lib/tipos";

export const prerender = false;

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

export const GET: APIRoute = async ({ url }) => {
  const fecha = url.searchParams.get("fecha") ?? "";
  try {
    return json(await obtenerDia(fecha, url.searchParams.get("zona"), crearProveedorEspn(), crearCache()));
  } catch (e) {
    if (e instanceof RangeError) return json({ error: e.message }, 400);
    // Sin esto el log solo muestra «502» y no el motivo (p. ej. ESPN respondió 403).
    console.error("partidos:", e);
    if (e instanceof ErrorProveedor) return json({ error: e.message }, 502);
    return json({ error: "Error interno" }, 500);
  }
};
