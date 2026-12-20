import { fechaLocal, inicioDiaLocal, sumarDias } from "./dia";
import type { Partido } from "./tipos";

export const REFRESCO_MS = 60_000;
const HORA_MS = 3_600_000;

/**
 * Instante (ms UTC) de la próxima petición de datos (spec §3, «Actualización con la página abierta»).
 * - Cada 60 s mientras haya partidos en vivo o que empiecen en la próxima hora.
 * - En el próximo inicio de partido (y una hora antes, cuando entra en la ventana de refresco).
 * - En la medianoche local.
 * Nunca devuelve un instante anterior a `ahora`. `ultima` es la última petición (0 si ninguna).
 */
export function proximaPeticion(partidos: Partido[], ahora: number, ultima: number, zona: string): number {
  const medianoche = inicioDiaLocal(sumarDias(fechaLocal(ahora, zona), 1), zona);
  let proxima = medianoche;
  const periodico = ultima + REFRESCO_MS;
  for (const p of partidos) {
    const inicio = Date.parse(p.inicio);
    const a = p.estado.apartado;
    if (a === "vivo" || (a === "porJugar" && inicio <= ahora + HORA_MS)) {
      proxima = Math.min(proxima, periodico);
    }
    if (a === "porJugar" && inicio > ahora) {
      proxima = Math.min(proxima, inicio);
      if (inicio - HORA_MS > ahora) proxima = Math.min(proxima, inicio - HORA_MS);
    }
  }
  return Math.max(proxima, ahora);
}

/** Cambió el día local respecto a `fechaMostrada`. */
export function cambioDeDia(fechaMostrada: string, ahora: number, zona: string): boolean {
  return fechaLocal(ahora, zona) !== fechaMostrada;
}

/** Fechas que hay que pedir: sin datos o con datos de más de `REFRESCO_MS` de antigüedad. */
export function fechasAPedir(fechas: string[], actualizado: (f: string) => number | undefined, ahora: number): string[] {
  return fechas.filter((f) => {
    const a = actualizado(f);
    return a === undefined || ahora - a > REFRESCO_MS;
  });
}
