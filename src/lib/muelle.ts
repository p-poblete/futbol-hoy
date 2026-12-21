export interface Muelle {
  /** `linear(...)` listo para CSS y Web Animations. */
  easing: string;
  /** Duración natural en ms. */
  ms: number;
  /** Las 51 muestras (de 0 a 1) que forman la curva. */
  puntos: number[];
}

/** Muelle amortiguado de masa 1 (rigidez `k`, amortiguación `c`) convertido en curva `linear()`. */
export function muelle(k: number, c: number): Muelle {
  let x = 0;
  let v = 0;
  let t = 0;
  const dt = 1 / 600;
  const crudos: number[] = [];
  while (t < 3) {
    v += (-k * (x - 1) - c * v) * dt;
    x += v * dt;
    t += dt;
    crudos.push(x);
    if (Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.01) break;
  }
  const n = 50;
  const puntos = Array.from({ length: n + 1 }, (_, i) => +crudos[Math.round((i / n) * (crudos.length - 1))]!.toFixed(4));
  puntos[0] = 0;
  puntos[n] = 1;
  return { easing: `linear(${puntos.join(",")})`, ms: Math.round(t * 1000), puntos };
}

export const SUAVE = muelle(260, 26);
export const REBOTE = muelle(380, 18);
