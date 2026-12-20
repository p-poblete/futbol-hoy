export type Apartado = "vivo" | "porJugar" | "finalizado" | "desconocido";

export interface EstadoPartido {
  /** `status.type.name` de ESPN tal cual (p. ej. STATUS_FULL_TIME). */
  codigo: string;
  apartado: Apartado;
  /** Etiqueta visible: Retrasado, Aplazado... o la descripción de ESPN si el estado es desconocido. */
  etiqueta?: string;
}

export interface Equipo {
  id: string;
  nombre: string;
  abreviatura: string;
  color: string | null;
  colorAlterno: string | null;
  logo: string | null;
  goles: number | null;
}

export interface Partido {
  id: string;
  ligaSlug: string;
  ligaNombre: string;
  /** ISO 8601 en UTC. */
  inicio: string;
  estado: EstadoPartido;
  /** `displayClock` de ESPN; solo en partidos en vivo. */
  minuto: string | null;
  detalle: string;
  local: Equipo;
  visitante: Equipo;
}

/** Fuente de datos intercambiable (spec §6). */
export interface Proveedor {
  /** Partidos del "día ESPN" AAAAMMDD. Lanza ErrorProveedor si algo falla o el formato es inesperado. */
  partidosDelDia(diaEspn: string): Promise<Partido[]>;
}

export class ErrorProveedor extends Error {
  override name = "ErrorProveedor";
}
