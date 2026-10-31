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

/**
 * Marco de un muro: origen o (centro del muro a ras de piso, cara interior), dirección u en la que
 * crece la posición w a lo largo del muro, normal n hacia el cuarto y largo. rotY gira un grupo para
 * que su +z local sea n; sign indica si su +x local va en el sentido de u (1) o al revés (−1).
 * Fondo y frontal: w crece hacia +x; izquierdo y derecho: w crece hacia +z.
 */
export interface WallFrame { o: V2; u: V2; n: V2; len: number; rotY: number; sign: 1 | -1 }

export const WALLS = ['back', 'right', 'front', 'left'] as const;

export function wallFrame(room: { w: number; l: number }, wall: 'back' | 'left' | 'right' | 'front'): WallFrame {
  const { w: W, l: L } = room;
  switch (wall) {
    case 'left': return { o: { x: -W / 2, z: 0 }, u: { x: 0, z: 1 }, n: { x: 1, z: 0 }, len: L, rotY: Math.PI / 2, sign: -1 };
    case 'right': return { o: { x: W / 2, z: 0 }, u: { x: 0, z: 1 }, n: { x: -1, z: 0 }, len: L, rotY: -Math.PI / 2, sign: 1 };
    case 'front': return { o: { x: 0, z: L / 2 }, u: { x: 1, z: 0 }, n: { x: 0, z: -1 }, len: W, rotY: Math.PI, sign: -1 };
    default: return { o: { x: 0, z: -L / 2 }, u: { x: 1, z: 0 }, n: { x: 0, z: 1 }, len: W, rotY: 0, sign: 1 };
  }
}

/** Punto del cuarto a w metros a lo largo del muro y d metros hacia adentro. */
export function onWall(f: WallFrame, w: number, d = 0): V2 {
  return { x: f.o.x + f.u.x * w + f.n.x * d, z: f.o.z + f.u.z * w + f.n.z * d };
}
