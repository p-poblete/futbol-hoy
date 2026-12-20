import type { EstadoPartido } from "./tipos";

const VIVO = new Set([
  "STATUS_IN_PROGRESS",
  "STATUS_FIRST_HALF",
  "STATUS_SECOND_HALF",
  "STATUS_HALFTIME",
  "STATUS_OVERTIME",
  "STATUS_EXTRA_TIME",
  "STATUS_FIRST_HALF_EXTRA_TIME",
  "STATUS_SECOND_HALF_EXTRA_TIME",
  "STATUS_HALFTIME_ET",
  "STATUS_END_OF_REGULATION",
  "STATUS_END_OF_EXTRATIME",
  "STATUS_SHOOTOUT",
]);

const FINALIZADO = new Set([
  "STATUS_FULL_TIME",
  "STATUS_FINAL",
  "STATUS_FINAL_AET",
  "STATUS_FINAL_PEN",
]);

const POR_JUGAR = new Set(["STATUS_SCHEDULED"]);

const CON_ETIQUETA: Record<string, { apartado: EstadoPartido["apartado"]; etiqueta: string }> = {
  STATUS_DELAYED: { apartado: "porJugar", etiqueta: "Retrasado" },
  STATUS_RAIN_DELAY: { apartado: "porJugar", etiqueta: "Retrasado" },
  STATUS_POSTPONED: { apartado: "finalizado", etiqueta: "Aplazado" },
  STATUS_SUSPENDED: { apartado: "finalizado", etiqueta: "Suspendido" },
  STATUS_ABANDONED: { apartado: "finalizado", etiqueta: "Suspendido" },
  STATUS_CANCELED: { apartado: "finalizado", etiqueta: "Cancelado" },
  STATUS_CANCELLED: { apartado: "finalizado", etiqueta: "Cancelado" },
};

/** Tabla estado ESPN → apartado (spec §3). `descripcion` solo se usa si el estado es desconocido. */
export function clasificarEstado(codigo: string, descripcion: string): EstadoPartido {
  if (VIVO.has(codigo)) return { codigo, apartado: "vivo" };
  if (FINALIZADO.has(codigo)) return { codigo, apartado: "finalizado" };
  if (POR_JUGAR.has(codigo)) return { codigo, apartado: "porJugar" };
  const e = CON_ETIQUETA[codigo];
  if (e) return { codigo, ...e };
  return { codigo, apartado: "desconocido", etiqueta: descripcion || codigo };
}
