import type { Pitos } from "../lib/sonido";

/** Silbato con Web Audio, sin archivos (spec de movimiento §3.4.7). Depende solo del ajuste, no del movimiento reducido. */

let activo = true;
let ac: AudioContext | null = null;

export const sonidoActivo = () => activo;
export const ajustarSonido = (v: boolean) => void (activo = v);

/** El contexto se crea o reanuda en el primer gesto del usuario; sin gesto, el pitido se omite. */
function despertar(): void {
  if (!activo) return;
  try {
    ac ??= new AudioContext();
    if (ac.state === "running") for (const t of GESTOS) removeEventListener(t, despertar, true);
    else void ac.resume().catch(() => undefined);
  } catch {
    /* sin Web Audio */
  }
}
const GESTOS = ["pointerup", "keydown", "touchend"];
for (const t of GESTOS) addEventListener(t, despertar, { capture: true, passive: true });

/** Programa los pitidos `enS` segundos desde ahora. Devuelve cómo callarlos; no hace nada si el ajuste está apagado o el audio sigue bloqueado. */
export function pitar(pitos: Pitos, enS = 0): () => void {
  if (!activo || !ac || ac.state !== "running") return () => undefined;
  const nodos: { stop(t?: number): void }[] = [];
  try {
    for (const [ini, dur] of pitos) {
      const t0 = ac.currentTime + enS + ini;
      const sal = ac.createGain();
      sal.gain.setValueAtTime(0, t0);
      sal.gain.linearRampToValueAtTime(0.16, t0 + 0.02);
      sal.gain.setValueAtTime(0.16, t0 + dur - 0.06);
      sal.gain.linearRampToValueAtTime(0, t0 + dur);
      sal.connect(ac.destination);
      const o = ac.createOscillator();
      o.frequency.setValueAtTime(2500, t0);
      o.frequency.exponentialRampToValueAtTime(2950, t0 + 0.05);
      const lfo = ac.createOscillator();
      const prof = ac.createGain();
      lfo.frequency.value = 26;
      prof.gain.value = 170;
      lfo.connect(prof).connect(o.frequency);
      o.connect(sal);
      const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ruido = ac.createBufferSource();
      const bp = ac.createBiquadFilter();
      const rg = ac.createGain();
      ruido.buffer = buf;
      bp.type = "bandpass";
      bp.frequency.value = 3000;
      bp.Q.value = 1.5;
      rg.gain.value = 0.35;
      ruido.connect(bp).connect(rg).connect(sal);
      for (const n of [o, lfo, ruido]) {
        n.start(t0);
        n.stop(t0 + dur);
        nodos.push(n);
      }
    }
  } catch {
    /* sin Web Audio */
  }
  return () => {
    for (const n of nodos) {
      try {
        n.stop();
      } catch {
        /* ya parado */
      }
    }
  };
}
