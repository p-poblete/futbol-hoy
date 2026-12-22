import { CATALOGO, LISTA_INICIAL } from "./catalogo";

export const CLAVE_LIGAS = "futbolhoy:mis-ligas";

const ids = new Set(CATALOGO.map((c) => c.id));

/** Deja solo ids del catálogo, sin duplicados, conservando el orden. */
export function limpiarLigas(v: unknown): string[] {
  if (!Array.isArray(v)) return [...LISTA_INICIAL];
  return [...new Set(v.filter((x): x is string => typeof x === "string" && ids.has(x)))];
}

/** Sin clave, JSON inválido o no-array → lista inicial; `[]` es válido y se conserva. */
export function leerLigas(texto: string | null): string[] {
  if (texto === null) return [...LISTA_INICIAL];
  try {
    return limpiarLigas(JSON.parse(texto));
  } catch {
    return [...LISTA_INICIAL];
  }
}

export const escribirLigas = (ligas: string[]): string => JSON.stringify(limpiarLigas(ligas));

export const CLAVE_EQUIPOS = "futbolhoy:mis-equipos";

/** Ids de ESPN: cadenas no vacías, sin duplicados, en orden. */
export function limpiarEquipos(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is string => typeof x === "string" && x !== "" && x.length <= 40))];
}

/** Sin clave o JSON inválido → lista vacía. */
export function leerEquipos(texto: string | null): string[] {
  if (texto === null) return [];
  try {
    return limpiarEquipos(JSON.parse(texto));
  } catch {
    return [];
  }
}

export const escribirEquipos = (ids: string[]): string => JSON.stringify(limpiarEquipos(ids));

/** Para mostrar: solo los ids presentes en la lista de equipos cargada. */
export const equiposConocidos = <T extends { id: string }>(ids: string[], lista: T[]): T[] =>
  ids.flatMap((id) => lista.find((e) => e.id === id) ?? []);

/** Mueve `id` a la posición `destino` (acotada a la lista). Devuelve una lista nueva. */
export function moverA(lista: string[], id: string, destino: number): string[] {
  const i = lista.indexOf(id);
  if (i < 0) return [...lista];
  const l = lista.filter((x) => x !== id);
  l.splice(Math.max(0, Math.min(destino, l.length)), 0, id);
  return l;
}

/** Mueve `id` dentro de `sublista` (parte de `lista`) sin tocar los puestos de lo que no está en ella. */
export function moverEnSublista(lista: string[], sublista: string[], id: string, destino: number): string[] {
  const movida = moverA(sublista, id, destino);
  let k = 0;
  return lista.map((x) => (sublista.includes(x) ? movida[k++]! : x));
}

export const CLAVE_SONIDO = "futbolhoy:sonido";

/** «Sonido y vibración»: activado salvo que se guardara "0". */
export const leerSonido = (texto: string | null): boolean => texto !== "0";
export const escribirSonido = (activo: boolean): string => (activo ? "1" : "0");
