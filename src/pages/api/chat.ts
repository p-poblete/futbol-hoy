import Anthropic from "@anthropic-ai/sdk";
import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { ErrorAgente, limpiarHistorial, responder, type ClienteIA } from "../../lib/agente";
import { crearCache } from "../../lib/cache";
import { resolverZona } from "../../lib/dia";
import { crearProveedorEspn } from "../../lib/espn";
import { limpiarLigas } from "../../lib/preferencias";

export const prerender = false;

const MAX_PREGUNTA = 300;
const MAX_CUERPO = 10_000;

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

/** Cliente de Claude con la clave del secreto del Worker; sin clave, null. Solo existe en el servidor. */
function crearCliente(): ClienteIA | null {
  const apiKey = env.ANTHROPIC_API_KEY;
  return apiKey ? new Anthropic({ apiKey, maxRetries: 1, timeout: 30_000 }) : null;
}

export const POST: APIRoute = async ({ request }) => {
  const cliente = crearCliente();
  if (!cliente) return json({ error: "Chat no configurado" }, 503);

  const texto = await request.text();
  if (texto.length > MAX_CUERPO) return json({ error: "Petición demasiado grande" }, 413);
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
  try {
    const r = await responder(pregunta, limpiarHistorial(cuerpo.historial), ctx, cliente);
    return json({
      texto: r.texto,
      partidos: r.partidos,
      total: r.total,
      fuente: "ESPN",
      actualizado: r.actualizado === null ? null : new Date(r.actualizado).toISOString(),
      zona: ctx.zona,
    });
  } catch (e) {
    if (e instanceof ErrorAgente) return json({ error: e.message }, 502);
    if (e instanceof Anthropic.RateLimitError) return json({ error: "El asistente está saturado. Inténtalo en un minuto." }, 429);
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return json({ error: "Chat no configurado" }, 503);
    if (e instanceof Anthropic.APIError || e instanceof Anthropic.APIConnectionError) return json({ error: "No se pudo contactar con el asistente. Inténtalo de nuevo." }, 502);
    return json({ error: "Error interno" }, 500);
  }
};
