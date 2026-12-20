import type { CacheTexto } from "./cache";
import { diasEspn, fechaLocal, fechaValida, filtrarPorIntervalo, intervaloDia, resolverZona } from "./dia";
import type { Partido, Proveedor } from "./tipos";

export const TTL_EN_VIVO = 30;
export const TTL_NORMAL = 600;

export interface RespuestaDia {
  fecha: string;
  zona: string;
  zonaCorregida: boolean;
  actualizado: string;
  fuente: "ESPN";
  partidos: Partido[];
}

/** 30 s si hay algo en vivo o por empezar en la próxima hora; 10 min en otro caso (spec §6). */
export function ttlPara(partidos: Partido[], ahora: number): number {
  const activo = partidos.some(
    (p) =>
      p.estado.apartado === "vivo" ||
      (p.estado.apartado === "porJugar" && Date.parse(p.inicio) <= ahora + 3_600_000),
  );
  return activo ? TTL_EN_VIVO : TTL_NORMAL;
}

/** Margen de fechas admitido alrededor de hoy: evita llamadas y claves de caché arbitrarias. */
const MAX_DIAS = 7;

/** Partidos del día local normalizados. Si falla cualquier llamada, lanza: el día falla entero. */
export async function obtenerDia(
  fecha: string,
  zonaPedida: string | null,
  proveedor: Proveedor,
  cache: CacheTexto,
  ahora: number = Date.now(),
): Promise<RespuestaDia> {
  if (!fechaValida(fecha)) throw new RangeError("fecha inválida (AAAA-MM-DD)");
  const { zona, corregida } = resolverZona(zonaPedida);
  // El margen se mide en días locales: en zonas UTC+12 o más, «hoy+6» no supera los 7 días.
  if (Math.abs(Date.parse(`${fecha}T00:00:00Z`) - Date.parse(`${fechaLocal(ahora, zona)}T00:00:00Z`)) > MAX_DIAS * 86_400_000)
    throw new RangeError(`fecha fuera de rango (±${MAX_DIAS} días)`);
  const clave = `partidos/${fecha}/${zona}`;
  const guardado = await cache.get(clave);
  if (guardado) {
    try {
      return { ...(JSON.parse(guardado) as RespuestaDia), zonaCorregida: corregida };
    } catch {
      // Entrada corrupta: se ignora y se recarga desde la fuente.
    }
  }

  const { inicio, fin } = intervaloDia(fecha, zona);
  const lotes = await Promise.all(diasEspn(inicio, fin).map((d) => proveedor.partidosDelDia(d)));
  const unicos = new Map(lotes.flat().map((p) => [p.id, p]));
  const partidos = filtrarPorIntervalo([...unicos.values()], inicio, fin).sort(
    (a, b) => Date.parse(a.inicio) - Date.parse(b.inicio),
  );
  const respuesta: RespuestaDia = {
    fecha,
    zona,
    zonaCorregida: corregida,
    actualizado: new Date(ahora).toISOString(),
    fuente: "ESPN",
    partidos,
  };
  await cache.put(clave, JSON.stringify(respuesta), ttlPara(partidos, ahora));
  return respuesta;
}
