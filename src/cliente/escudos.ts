import { ajustarPorEscudo, type Pixeles } from "../lib/colores";

/** Caché en localStorage del resultado de la regla 3 (diseno.md §3): equipo + fondo base → fondo ajustado. */
const CLAVE = "fh:escudos:v1";
let memoria: Record<string, string> | null = null;

function cargar(): Record<string, string> {
  if (memoria) return memoria;
  try {
    const crudo = JSON.parse(localStorage.getItem(CLAVE) ?? "{}") as unknown;
    memoria = typeof crudo === "object" && crudo !== null && !Array.isArray(crudo) ? (crudo as Record<string, string>) : {};
  } catch {
    memoria = {};
  }
  return memoria;
}

const clave = (equipoId: string, base: string) => `${equipoId}|${base}`;

export function ajusteGuardado(equipoId: string, base: string): string | null {
  const v = cargar()[clave(equipoId, base)];
  return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : null;
}

function guardar(equipoId: string, base: string, ajustado: string): void {
  const c = cargar();
  c[clave(equipoId, base)] = ajustado;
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

/** Calcula (una vez por equipo y fondo) el fondo ajustado al escudo. Devuelve true si hay un valor nuevo. */
export async function analizarEscudo(img: HTMLImageElement, equipoId: string, base: string): Promise<boolean> {
  const k = clave(equipoId, base);
  if (enCurso.has(k) || cargar()[k]) return false;
  enCurso.add(k);
  try {
    if (!img.complete || !img.naturalWidth) {
      const ok = await new Promise<boolean>((res) => {
        img.addEventListener("load", () => res(true), { once: true });
        img.addEventListener("error", () => res(false), { once: true });
      });
      if (!ok) return false;
    }
    guardar(equipoId, base, ajustarPorEscudo(pixeles(img), base));
    return true;
  } catch {
    return false; // canvas contaminado u otro fallo: se queda el fondo base
  } finally {
    enCurso.delete(k);
  }
}
