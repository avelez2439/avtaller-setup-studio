import { deg } from './geometry';
import { hostOf } from './layout';
import { computeRig, type Rig } from './rig';
import type { AppState, Placed } from './types';

/**
 * Pantallas ubicadas a mano como una cadena con bisagras: la ancla se mueve y gira con toda la
 * cadena, y las demás quedan pegadas por el costado y solo giran sobre su junta.
 */

/** Rango de giro de una bisagra (°): un poco hacia afuera hasta casi en ángulo recto hacia el usuario. */
export const HINGE_MIN = -20;
export const HINGE_MAX = 80;

const clampHinge = (a: number) => Math.max(HINGE_MIN, Math.min(HINGE_MAX, a));

/** Cadena equivalente al arco automático actual (ancla, giro y ángulos entre vecinas). */
export function chainFromRig(r: Rig): NonNullable<Placed['chain']> {
  const P = r.panels;
  const k = r.anchor;
  const hinges = P.map((p, i) => (i === k ? 0 : i > k ? deg(P[i - 1].yaw - p.yaw) : deg(p.yaw - P[i + 1].yaw)));
  return { x: P[k].x, z: P[k].z, yaw: deg(P[k].yaw), hinges: hinges.map((h) => Math.round(h * 10) / 10) };
}

/** Pasa las pantallas a ubicación manual partiendo de donde están; devuelve el escritorio. */
export function startChain(s: AppState): Placed | null {
  const r = computeRig(s);
  if (!r?.isDesk || !r.panels.length) return null;
  if (!r.host.chain || r.host.chain.hinges.length !== r.panels.length) r.host.chain = chainFromRig(r);
  return r.host;
}

/** Mueve la cadena completa (m, ejes del tablero), sin sacar el ancla del tablero. */
export function moveChain(s: AppState, x: number, z: number): void {
  const h = startChain(s);
  const D = computeRig(s)?.hd.dims;
  if (!h?.chain || !D) return;
  h.chain.x = Math.max(-D[0] / 2, Math.min(D[0] / 2, x));
  h.chain.z = Math.max(-D[1] / 2, Math.min(D[1] / 2, z));
}

/** Gira la pantalla elegida: la ancla gira toda la cadena; las demás, su bisagra. */
export function turnScreen(s: AppState, i: number, ddeg: number): void {
  const h = startChain(s);
  const r = computeRig(s);
  if (!h?.chain || !r) return;
  if (i === r.anchor) h.chain.yaw = ((((h.chain.yaw + ddeg) % 360) + 540) % 360) - 180;
  else h.chain.hinges[i] = clampHinge((h.chain.hinges[i] ?? 0) + (i > r.anchor ? -ddeg : ddeg));
}

/** Fija el ángulo de una bisagra (°). */
export function setHinge(s: AppState, i: number, a: number): void {
  const h = startChain(s);
  if (!h?.chain) return;
  h.chain.hinges[i] = clampHinge(a);
}

/** Vuelve al arco automático, girado hacia el ojo. */
export function resetChain(s: AppState): void {
  const h = hostOf(s);
  if (h) delete h.chain;
}
