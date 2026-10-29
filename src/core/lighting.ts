import { product } from '../data/catalog';
import { styleOf } from '../data/styles';
import { toWorld } from './geometry';
import type { Rig } from './rig';
import type { AppState } from './types';

/** Reflectancia media de las superficies del cuarto según el estilo. */
export function reflectance(styleKey: string): number {
  return ({ roble: 0.5, ladrillo: 0.38, minimal: 0.62, motor: 0.18 } as Record<string, number>)[styleKey] ?? 0.45;
}

export interface LightCalc {
  /** Iluminancia horizontal en el punto de trabajo (lux). */
  total: number;
  direct: number;
  indirect: number;
  task: number;
  /** Punto evaluado (m, coordenadas del cuarto). */
  point: { x: number; y: number; z: number };
}

/**
 * Iluminancia en el plano de trabajo:
 * - Panel cenital lambertiano: E = (Φ/π)·cos²θ / d².
 * - Lámpara de pie como fuente puntual isotrópica: E = (Φ/4π)·cosθ / d².
 * - Componente indirecta por interreflexión: E = Φ·ρ / (S·(1−ρ)).
 * - Barras de monitor: la iluminancia que declara el fabricante sobre el escritorio.
 */
export function workLux(s: AppState, rig: Rig | null): LightCalc {
  const R = s.room;
  let point = { x: 0, y: 0.75, z: 0 };
  if (rig) {
    const lz = rig.isDesk ? rig.eye.z - 0.35 : rig.wheelZ;
    const p = toWorld(rig.host, 0, lz);
    point = { x: p.x, y: rig.isDesk ? rig.top : 0.8, z: p.z };
  }
  let direct = 0;
  let flux = 0;
  let task = 0;
  for (const it of s.items) {
    const d = product(it.id);
    const lm = d.lm ?? 0;
    if (d.kind === 'ceil') {
      const dx = point.x - 0;
      const dz = point.z - 0;
      const dy = R.h - point.y;
      const dist2 = dx * dx + dy * dy + dz * dz;
      const cos = dy / Math.sqrt(dist2);
      direct += ((lm / Math.PI) * cos * cos) / dist2;
      flux += lm;
    } else if (d.kind === 'lamp') {
      const dy = (d.dims?.[2] ?? 1.7) - point.y;
      const dx = point.x - it.x;
      const dz = point.z - it.z;
      const dist2 = dx * dx + dy * dy + dz * dz;
      if (dy > 0) direct += ((lm / (4 * Math.PI)) * (dy / Math.sqrt(dist2))) / dist2;
      flux += lm;
    } else if (d.kind === 'led') {
      flux += lm;
    } else if (d.kind === 'lightbar') {
      task = Math.max(task, d.lux ?? 0);
    }
  }
  const rho = reflectance(styleOf(s.style).key);
  const S = 2 * R.w * R.l + 2 * (R.w + R.l) * R.h;
  const indirect = (flux * rho) / (S * (1 - rho));
  return { total: direct + indirect + task, direct, indirect, task, point };
}
