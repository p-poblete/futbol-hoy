import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { ErrorAgente, ErrorCuota, limpiarHistorial, MAX_PREGUNTA, responder } from "../../lib/agente";
import { crearCache } from "../../lib/cache";
import { resolverZona } from "../../lib/dia";
import { crearProveedorEspn } from "../../lib/espn";
import { leerCuerpo, limitarPorIp, validarPeticion } from "../../lib/peticion";
import { limpiarLigas } from "../../lib/preferencias";

export const prerender = false;

const MAX_CUERPO = 10_000;

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

export const POST: APIRoute = async ({ request }) => {
  const rechazo = validarPeticion(request) ?? (await limitarPorIp(env.LIMITADOR, request.headers));
  if (rechazo) return json({ error: rechazo.error }, rechazo.status);

  const texto = await leerCuerpo(request, MAX_CUERPO);
  if (texto === null) return json({ error: "Petición demasiado grande" }, 413);
  let cuerpo: Record<string, unknown>;
  try {
    const v: unknown = JSON.parse(texto);
    if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error();
    cuerpo = v as Record<string, unknown>;
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }
  const pregunta = typeof cuerpo.pregunta === "string" ? cuerpo.pregunta.trim() : "";
  if (!pregunta || pregunta.length > MAX_PREGUNTA) return json({ error: `La pregunta debe tener entre 1 y ${MAX_PREGUNTA} caracteres` }, 400);

  const ctx = {
    proveedor: crearProveedorEspn(),
    cache: crearCache(),
    fetchFn: fetch,
    zona: resolverZona(typeof cuerpo.zona === "string" ? cuerpo.zona : null).zona,
    ahora: Date.now(),
    misLigas: limpiarLigas(cuerpo.misLigas),
  };
  if (!env.AI) return json({ error: "El chat no está disponible ahora" }, 503);
  try {
    const r = await responder(pregunta, limpiarHistorial(cuerpo.historial), ctx, env.AI);
    return json({
      // El modelo pequeño a veces mezcla markdown o caracteres chinos y japoneses: se quitan.
      texto: r.texto
        .replace(/\*\*|__|^#+\s*|^\s*[-*]\s+/gm, "")
        .replace(/[\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]+/g, "")
        .replace(/ {2,}/g, " "),
      partidos: r.partidos,
      total: r.total,
      fuente: "ESPN",
      actualizado: r.actualizado === null ? null : new Date(r.actualizado).toISOString(),
      zona: ctx.zona,
    });
  } catch (e) {
    if (e instanceof ErrorCuota) return json({ error: e.message }, 429);
    if (e instanceof ErrorAgente) return json({ error: e.message }, 502);
    console.error("chat:", e);
    return json({ error: "El chat no está disponible ahora" }, 502);
  }
};
