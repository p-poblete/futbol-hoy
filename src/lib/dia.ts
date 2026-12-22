export const ZONA_DEFECTO = "America/Lima";
/** ESPN agrupa sus «días» en hora de la costa este de EE. UU. (verificado, ver espn.ts). */
const ZONA_ESPN = "America/New_York";
const DIA_MS = 86_400_000;

const formateadores = new Map<string, Intl.DateTimeFormat>();
function formateador(zona: string): Intl.DateTimeFormat {
  let f = formateadores.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zona,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    // La zona llega del cliente y admite muchas grafías («aMerica/lima»): sin tope, el mapa crecería sin fin.
    if (formateadores.size >= 500) formateadores.clear();
    formateadores.set(zona, f);
  }
  return f;
}

export function resolverZona(zona: string | null | undefined): { zona: string; corregida: boolean } {
  if (zona) {
    try {
      return { zona: formateador(zona).resolvedOptions().timeZone, corregida: false };
    } catch {
      /* zona inválida */
    }
  }
  return { zona: ZONA_DEFECTO, corregida: true };
}

export function fechaValida(fecha: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  return new Date(`${fecha}T00:00:00Z`).toISOString().startsWith(fecha);
}

/** Desfase (ms) de la zona respecto a UTC en el instante `ms`. */
export function offsetMs(ms: number, zona: string): number {
  const p: Record<string, number> = {};
  for (const { type, value } of formateador(zona).formatToParts(ms)) p[type] = Number(value);
  const local = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  return local - Math.floor(ms / 1000) * 1000;
}

/** Fecha local AAAA-MM-DD de un instante. */
export function fechaLocal(ms: number, zona: string): string {
  return new Date(ms + offsetMs(ms, zona)).toISOString().slice(0, 10);
}

/** HH:MM local de un instante. */
export function horaLocal(ms: number, zona: string): string {
  return new Date(ms + offsetMs(ms, zona)).toISOString().slice(11, 16);
}

export function sumarDias(fecha: string, n: number): string {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);
}

/** Instante UTC (ms) de la medianoche local de `fecha`. */
export function inicioDiaLocal(fecha: string, zona: string): number {
  const base = Date.parse(`${fecha}T00:00:00Z`);
  const off = offsetMs(base, zona);
  const t = base - off;
  const off2 = offsetMs(t, zona);
  return off2 === off ? t : base - off2;
}

/** Intervalo UTC [inicio, fin) del día local. */
export function intervaloDia(fecha: string, zona: string): { inicio: number; fin: number } {
  return { inicio: inicioDiaLocal(fecha, zona), fin: inicioDiaLocal(sumarDias(fecha, 1), zona) };
}

/** Días ESPN (AAAAMMDD) que cubren el intervalo UTC [inicio, fin): uno o dos. */
export function diasEspn(inicio: number, fin: number): string[] {
  const dias: string[] = [];
  const ultimo = fechaLocal(fin - 1, ZONA_ESPN);
  for (let d = fechaLocal(inicio, ZONA_ESPN); d <= ultimo; d = sumarDias(d, 1)) {
    dias.push(d.replaceAll("-", ""));
  }
  return dias;
}

/** Deja solo lo que empieza dentro del intervalo [inicio, fin). */
export function filtrarPorIntervalo<T extends { inicio: string }>(
  partidos: T[],
  inicio: number,
  fin: number,
): T[] {
  return partidos.filter((p) => {
    const t = Date.parse(p.inicio);
    return t >= inicio && t < fin;
  });
}
