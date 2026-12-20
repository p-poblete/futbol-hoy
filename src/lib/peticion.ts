export interface Rechazo {
  status: number;
  error: string;
}

export interface Limitador {
  limit(o: { key: string }): Promise<{ success: boolean }>;
}

/** Solo JSON y desde la propia página: el origen debe ser el host de la petición. */
export function validarPeticion(request: { url: string; headers: Headers }): Rechazo | null {
  if (!/^application\/json\s*(;|$)/i.test(request.headers.get("content-type") ?? ""))
    return { status: 415, error: "Content-Type debe ser application/json" };
  const origen = request.headers.get("origin");
  let host: string | null = null;
  try {
    host = origen ? new URL(origen).host : null;
  } catch {
    /* origen inválido */
  }
  if (host === null || host !== new URL(request.url).host) return { status: 403, error: "Origen no permitido" };
  return null;
}

/** Límite por IP (clave `CF-Connecting-IP`). */
export async function limitarPorIp(limitador: Limitador, headers: Headers): Promise<Rechazo | null> {
  const { success } = await limitador.limit({ key: headers.get("cf-connecting-ip") ?? "sin-ip" });
  return success ? null : { status: 429, error: "Demasiadas preguntas seguidas, espera un momento" };
}
