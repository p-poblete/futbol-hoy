/** Pitidos como [inicio, duración] en segundos (spec de movimiento §3.4.5-6). */
export type Pitos = readonly (readonly [number, number])[];
export const PITO_EMPIEZA: Pitos = [[0, 0.7]];
export const PITO_FINAL: Pitos = [[0, 0.18], [0.32, 0.18], [0.64, 0.75]];

/** Segundos desde el primer pitido hasta que acaba el último. */
export const duracionPitos = (p: Pitos): number => Math.max(...p.map(([t, d]) => t + d));

/** Chrome bloquea la vibración sin gesto previo y avisa en consola. */
export const puedeVibrar = (ajuste: boolean, gesto: boolean | undefined): boolean => ajuste && !!gesto;
