import { crearCacheMemoria } from "../lib/cache";
import { obtenerDetalle, type Detalle } from "../lib/detalle";
import { crearProveedorEspn } from "../lib/espn";
import { obtenerDia, type RespuestaDia } from "../lib/servicio";

const cache = crearCacheMemoria();
const pedir: typeof fetch = (...a) => fetch(...a);

/**
 * Primero nuestra API (con caché). ESPN rechaza con 403 a algunos centros de datos de Cloudflare y reintentar
 * desde allí no sirve: si falla o solo tiene una copia vieja, el navegador pregunta a ESPN directamente.
 */
export async function conRespaldo<T extends { copia?: true }>(url: string, directo: () => Promise<T>): Promise<T> {
  let copia: T | null = null;
  let error: unknown;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (r.ok) {
      const j = (await r.json()) as T;
      if (!j.copia) return j;
      copia = j;
    } else {
      error = new Error(`HTTP ${r.status}`);
      if (r.status < 500) throw error;
    }
  } catch (e) {
    if (e === error) throw e; // 4xx: la petición está mal, ESPN no lo arregla
    error = e;
  }
  try {
    return await directo();
  } catch (e) {
    if (copia) return copia;
    throw error ?? e;
  }
}

export const pedirPartidos = (fecha: string, zona: string): Promise<RespuestaDia> =>
  conRespaldo(`/api/partidos?fecha=${fecha}&zona=${encodeURIComponent(zona)}`, () => obtenerDia(fecha, zona, crearProveedorEspn(pedir), cache));

export const pedirDetalle = (id: string): Promise<Detalle> =>
  conRespaldo(`/api/partido?id=${encodeURIComponent(id)}`, () => obtenerDetalle(id, pedir, cache));
