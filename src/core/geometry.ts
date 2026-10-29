/**
 * Geometría plana del cuarto (vista en planta, ejes x y z, metros).
 * Convención igual a Three.js: rotación positiva alrededor de +y; con rot = 0 el frente del objeto mira a +z.
 */
export const rad = (d: number) => (d * Math.PI) / 180;
export const deg = (r: number) => (r * 180) / Math.PI;

export interface V2 { x: number; z: number }

/** Pasa un punto local del objeto (lx, lz) a coordenadas del cuarto. */
export function toWorld(o: { x: number; z: number; rot: number }, lx: number, lz: number): V2 {
  const t = rad(o.rot);
  const c = Math.cos(t);
  const s = Math.sin(t);
  return { x: o.x + lx * c + lz * s, z: o.z - lx * s + lz * c };
}

/** Pasa un punto del cuarto a coordenadas locales del objeto. */
export function toLocal(o: { x: number; z: number; rot: number }, wx: number, wz: number): V2 {
  const t = rad(o.rot);
  const c = Math.cos(t);
  const s = Math.sin(t);
  const dx = wx - o.x;
  const dz = wz - o.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/** Esquinas de un rectángulo de medio ancho hw y medio fondo hd, rotado. */
export function corners(o: { x: number; z: number; rot: number }, hw: number, hd: number): V2[] {
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => toWorld(o, a, b));
}

/** Medias extensiones de la caja alineada a los ejes que envuelve el rectángulo rotado. */
export function aabbHalf(rot: number, hw: number, hd: number): { hw: number; hd: number } {
  const t = rad(rot);
  const c = Math.abs(Math.cos(t));
  const s = Math.abs(Math.sin(t));
  return { hw: hw * c + hd * s, hd: hw * s + hd * c };
}

/** Prueba exacta de traslape entre dos rectángulos rotados (teorema del eje separador). */
export function overlap(a: V2[], b: V2[], tol = 0.004): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const nx = -(q.z - p.z);
      const nz = q.x - p.x;
      const len = Math.hypot(nx, nz) || 1;
      const proj = (pts: V2[]) => pts.map((v) => (v.x * nx + v.z * nz) / len);
      const pa = proj(a);
      const pb = proj(b);
      if (Math.max(...pa) <= Math.min(...pb) + tol || Math.max(...pb) <= Math.min(...pa) + tol) return false;
    }
  }
  return true;
}

export const snapTo = (v: number, step: number) => Math.round(v / step) * step;

/** Normaliza un ángulo a [0, 360). */
export const norm360 = (a: number) => ((a % 360) + 360) % 360;
