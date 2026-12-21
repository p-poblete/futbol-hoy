import { colorDominante, necesitaContorno, type Pixeles } from "../lib/colores";

/** Caché en localStorage de la regla 3 (spec-rediseno §3.8): equipo + fondo → ¿lleva contorno? La clave v1 se ignora. */
const CLAVE = "fh:escudos:v2";
type Cache = Record<string, boolean | string | null>;
let memoria: Cache | null = null;

/** Conserva solo las entradas con forma válida: «equipo|#fondo» → booleano (contorno) y «equipo|dom» → «#rrggbb» o null (color derivado del escudo). */
export function depurar(crudo: unknown): Cache {
  const sano: Cache = {};
  if (typeof crudo !== "object" || crudo === null || Array.isArray(crudo)) return sano;
  for (const [k, v] of Object.entries(crudo)) {
    if (/^.+\|#[0-9a-f]{6}$/i.test(k) && typeof v === "boolean") sano[k] = v;
    else if (/^.+\|dom$/.test(k) && (v === null || (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)))) sano[k] = v;
  }
  return sano;
}

function cargar(): Cache {
  if (memoria) return memoria;
  try {
    const crudo = JSON.parse(localStorage.getItem(CLAVE) ?? "{}") as unknown;
    memoria = depurar(crudo);
  } catch {
    memoria = {};
  }
  return memoria;
}

const clave = (equipoId: string, fondo: string) => `${equipoId}|${fondo}`;

/** true/false si ya se analizó este escudo sobre este fondo; null si falta. */
export function contornoGuardado(equipoId: string, fondo: string): boolean | null {
  const v = cargar()[clave(equipoId, fondo)];
  return typeof v === "boolean" ? v : null;
}

/** Color derivado del escudo: «#rrggbb», null si el escudo no tiene color dominante, undefined si aún no se analizó. */
export function colorGuardado(equipoId: string): string | null | undefined {
  const v = cargar()[`${equipoId}|dom`];
  return typeof v === "string" || v === null ? v : undefined;
}

function guardar(clave: string, valor: boolean | string | null): void {
  const c = cargar();
  c[clave] = valor;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(c));
  } catch {
    /* sin espacio o bloqueado: se sigue con la caché en memoria */
  }
}

let lienzo: CanvasRenderingContext2D | null = null;
function pixeles(img: HTMLImageElement): Pixeles {
  lienzo ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!lienzo) throw new Error("sin canvas");
  lienzo.canvas.width = lienzo.canvas.height = 48;
  lienzo.clearRect(0, 0, 48, 48);
  lienzo.drawImage(img, 0, 0, 48, 48);
  const d = lienzo.getImageData(0, 0, 48, 48).data;
  const px: Pixeles = [];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 200) px.push([d[i]!, d[i + 1]!, d[i + 2]!]);
  return px;
}

const enCurso = new Set<string>();

/** Ejecuta `calcular` sobre los píxeles del escudo, una vez por clave; guarda el resultado. undefined si no se pudo analizar. */
async function analizar<T extends boolean | string | null>(img: HTMLImageElement, k: string, calcular: (px: Pixeles) => T): Promise<T | undefined> {
  if (enCurso.has(k)) return undefined;
  enCurso.add(k);
  try {
    if (!img.complete || !img.naturalWidth) {
      const ok = await new Promise<boolean>((res) => {
        img.addEventListener("load", () => res(true), { once: true });
        img.addEventListener("error", () => res(false), { once: true });
      });
      if (!ok) return undefined;
    }
    const r = calcular(pixeles(img));
    guardar(k, r);
    return r;
  } catch {
    return undefined; // canvas contaminado u otro fallo: se queda como estaba
  } finally {
    enCurso.delete(k);
  }
}

/** Decide (una vez por equipo y fondo) si el escudo necesita contorno. Devuelve null si no se pudo analizar. */
export async function analizarEscudo(img: HTMLImageElement, equipoId: string, fondo: string): Promise<boolean | null> {
  const previo = contornoGuardado(equipoId, fondo);
  if (previo !== null) return previo;
  return (await analizar(img, clave(equipoId, fondo), (px) => necesitaContorno(px, fondo))) ?? null;
}

/** Color dominante del escudo (una vez por equipo). undefined si no se pudo analizar; null si no tiene color dominante. */
export async function analizarColor(img: HTMLImageElement, equipoId: string): Promise<string | null | undefined> {
  const previo = colorGuardado(equipoId);
  if (previo !== undefined) return previo;
  return analizar(img, `${equipoId}|dom`, colorDominante);
}
