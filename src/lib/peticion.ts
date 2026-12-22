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

/** IPv6 se agrupa por su /64 (lo que recibe un solo cliente): rotar direcciones no esquiva el límite. */
export function claveIp(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [izq = "", der] = ip.toLowerCase().split("::");
  const a = izq ? izq.split(":") : [];
  const b = der ? der.split(":") : [];
  const grupos = der === undefined ? a : [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  return `${grupos.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/** Cuerpo como texto, o null si supera `max` bytes: se deja de leer al pasarse. */
export async function leerCuerpo(request: Request, max: number): Promise<string | null> {
  if (!request.body) return "";
  const lector = request.body.getReader();
  const deco = new TextDecoder();
  let texto = "";
  let bytes = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) return texto + deco.decode();
    bytes += value.byteLength;
    if (bytes > max) {
      await lector.cancel();
      return null;
    }
    texto += deco.decode(value, { stream: true });
  }
}

/** Límite por IP (`CF-Connecting-IP`, con IPv6 por /64). */
export async function limitarPorIp(limitador: Limitador, headers: Headers): Promise<Rechazo | null> {
  const { success } = await limitador.limit({ key: claveIp(headers.get("cf-connecting-ip") ?? "sin-ip") });
  return success ? null : { status: 429, error: "Demasiadas preguntas seguidas, espera un momento" };
}
