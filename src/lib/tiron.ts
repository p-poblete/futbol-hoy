/** Lógica pura de «tirar para actualizar» (spec de movimiento §3.5). */

/** Desplazamiento a partir del que se actualiza al soltar, en px de pantalla. */
export const UMBRAL = 70;

/** Resistencia: cuánto baja `.app` (px) para un arrastre `dy` (px del dedo). */
export const resistencia = (dy: number): number => 130 * (1 - Math.exp(-Math.max(0, dy) / 170));

/** Pasado el umbral (estricto) se actualiza al soltar. */
export const pasaUmbral = (dy: number): boolean => resistencia(dy) > UMBRAL;

/** Un gesto solo es un tirón si baja y es más vertical que horizontal. */
export const esTiron = (dx: number, dy: number): boolean => dy > 0 && dy > Math.abs(dx);
