import { fechaLocal, horaLocal } from "./dia";
import type { Partido } from "./tipos";

export interface Placa {
  /** Texto grande: hora o marcador. */
  principal: string;
  /** Línea inferior (texto siempre; el estado nunca va solo con color). */
  etiqueta: string | null;
  /** `principal` es un marcador (no una hora). */
  marcador: boolean;
  /** La etiqueta es la de «en vivo» (fondo --vivo). */
  vivo: boolean;
}

/** «En 12 min», «En 2 h 5 min», «En 3 h». */
export function faltaTexto(minutos: number): string {
  const m = Math.max(0, minutos);
  if (m < 60) return `En ${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `En ${h} h ${r} min` : `En ${h} h`;
}

/** Contenido de la placa central del cartel (diseno.md §6). */
export function placa(p: Partido, ahora: number, zona: string): Placa {
  const hora = horaLocal(Date.parse(p.inicio), zona);
  const { apartado, etiqueta, codigo } = p.estado;
  const marcador = p.local.goles !== null || p.visitante.goles !== null;
  const goles = `${p.local.goles ?? 0}–${p.visitante.goles ?? 0}`;
  if (apartado === "vivo") {
    const descanso = codigo === "STATUS_HALFTIME" || codigo === "STATUS_HALFTIME_ET";
    const min = p.minuto ? ` ${p.minuto}` : "";
    return { principal: goles, marcador: true, etiqueta: descanso ? "Descanso" : `En vivo${min}`, vivo: true };
  }
  if (apartado === "finalizado") {
    if (etiqueta) return { principal: marcador ? goles : hora, marcador, etiqueta, vivo: false };
    return { principal: goles, marcador: true, etiqueta: "Final", vivo: false };
  }
  if (apartado === "porJugar") {
    if (etiqueta) return { principal: hora, marcador: false, etiqueta, vivo: false };
    const falta = Math.ceil((Date.parse(p.inicio) - ahora) / 60_000);
    const esHoy = fechaLocal(Date.parse(p.inicio), zona) === fechaLocal(ahora, zona);
    if (!esHoy) return { principal: hora, marcador: false, etiqueta: null, vivo: false };
    return { principal: hora, marcador: false, etiqueta: falta > 0 ? faltaTexto(falta) : "Por empezar", vivo: false };
  }
  return { principal: hora, marcador: false, etiqueta: etiqueta ?? null, vivo: false };
}
