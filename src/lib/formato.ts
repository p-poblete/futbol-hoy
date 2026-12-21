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

/** Cuenta atrás grande: «45 min», «1 h», «1 h 05», «Ya empieza». `falta` en minutos, ya redondeados hacia arriba. */
export function cuentaAtras(falta: number): string {
  if (falta <= 1) return "Ya empieza";
  if (falta < 60) return `${falta} min`;
  const h = Math.floor(falta / 60);
  const r = falta % 60;
  return r ? `${h} h ${String(r).padStart(2, "0")}` : `${h} h`;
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
    const falta = Math.ceil((Date.parse(p.inicio) - ahora) / 60_000);
    const esHoy = fechaLocal(Date.parse(p.inicio), zona) === fechaLocal(ahora, zona);
    if (etiqueta && falta <= 1) return { principal: etiqueta, marcador: false, etiqueta: hora, vivo: false };
    // ESPN a veces no actualiza amistosos menores: pasados 15 min, no fingir que «ya empieza».
    if (falta < -15) return { principal: hora, marcador: false, etiqueta: "Sin confirmar", vivo: false };
    if (esHoy && falta < 360) return { principal: cuentaAtras(falta), marcador: false, etiqueta: etiqueta ?? hora, vivo: false };
    if (etiqueta) return { principal: hora, marcador: false, etiqueta, vivo: false };
    return { principal: hora, marcador: false, etiqueta: esHoy ? faltaTexto(falta) : null, vivo: false };
  }
  return { principal: hora, marcador: false, etiqueta: etiqueta ?? null, vivo: false };
}

const PRORROGA = new Set([
  "STATUS_OVERTIME",
  "STATUS_EXTRA_TIME",
  "STATUS_FIRST_HALF_EXTRA_TIME",
  "STATUS_SECOND_HALF_EXTRA_TIME",
  "STATUS_END_OF_EXTRATIME",
]);

/** Línea del reloj del cartel en vivo (spec de movimiento §3.3.11): fracción 0–1 y si late (descanso); null si no hay minuto. */
export function relojPartido(p: Partido): { fraccion: number; descanso: boolean } | null {
  if (p.estado.apartado !== "vivo") return null;
  const c = p.estado.codigo;
  if (c === "STATUS_HALFTIME") return { fraccion: 45 / 90, descanso: true };
  if (c === "STATUS_HALFTIME_ET") return { fraccion: 105 / 120, descanso: true };
  if (c === "STATUS_END_OF_REGULATION" || c === "STATUS_SHOOTOUT") return { fraccion: 1, descanso: false };
  const n = /^\d+/.exec(p.minuto ?? "");
  if (!n) return null;
  return { fraccion: Math.min(1, Number(n[0]) / (PRORROGA.has(c) ? 120 : 90)), descanso: false };
}
