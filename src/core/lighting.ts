import { itemProduct } from '../data/catalog';
import { CEILINGS, FLOORS, finishesOf, styleOf } from '../data/styles';
import { toWorld } from './geometry';
import type { Rig } from './rig';
import type { AppState } from './types';
import { K } from './rules';
import { lumenFactor } from './color';
import { coverBox, wallBox } from './walls';
import { dayFactor, sunOf, sunVector } from './sun';

/** Reflectancia media de las superficies del cuarto según el estilo. */
export function reflectance(styleKey: string): number {
  return ({ roble: 0.5, nordico: 0.55, travertino: 0.52, cal: 0.48, moody: 0.2, ladrillo: 0.38, minimal: 0.62, motor: 0.18 } as Record<string, number>)[styleKey] ?? 0.45;
}

/** Reflectancia media corregida por el piso elegido (el piso es ≈ 1/4 de la superficie). */
export function roomReflectance(s: Pick<AppState, 'style' | 'floor' | 'accent' | 'ceiling'>): number {
  const st = styleOf(s.style);
  const dFloor = FLOORS[finishesOf(s).floor].rho - FLOORS[st.floor].rho;
  // El techo es ≈ 1/6 de la superficie; la referencia es un techo liso blanco.
  const dCeil = CEILINGS[s.ceiling ?? 'liso'].rho - CEILINGS.liso.rho;
  return Math.min(0.85, Math.max(0.05, reflectance(st.key) + dFloor * 0.25 + dCeil * 0.17));
}

export interface LightCalc {
  /** Iluminancia horizontal en el punto de trabajo (lux). */
  total: number;
  direct: number;
  indirect: number;
  task: number;
  /** Punto evaluado (m, coordenadas del cuarto). */
  point: { x: number; y: number; z: number };
  /** Flujo de luz natural que entra por los vidrios (lm). */
  daylight: number;
}

/** Semiángulo del haz de una lámpara de escritorio típica (rad). */
export const DESK_LAMP_BEAM = (50 * Math.PI) / 180;

/**
 * Iluminancia de una lámpara de escritorio en un punto del tablero.
 * La cabeza se ubica a 85 % de la altura, avanzada hacia el punto hasta su alcance;
 * intensidad I = Φ / (2π(1 − cos θ)) dentro del haz y E = I·cos γ / d².
 */
export function deskLampLux(lm: number, height: number, reach: number, dx: number, dz: number): number {
  const r = Math.hypot(dx, dz);
  const toward = Math.min(reach, r);
  const h = height * 0.85;
  const rem = r - toward;
  const d2 = h * h + rem * rem;
  const cosG = h / Math.sqrt(d2);
  const inBeam = Math.acos(cosG) <= DESK_LAMP_BEAM;
  const I = lm / (2 * Math.PI * (1 - Math.cos(DESK_LAMP_BEAM)));
  return ((inBeam ? I : I * 0.1) * cosG) / d2;
}

/**
 * Iluminancia en el plano de trabajo:
 * - Panel cenital lambertiano: E = (Φ/π)·cos²θ / d².
 * - Lámpara de pie como fuente puntual isotrópica: E = (Φ/4π)·cosθ / d².
 * - Componente indirecta por interreflexión: E = Φ·ρ / (S·(1−ρ)).
 * - Barras de monitor: la iluminancia que declara el fabricante sobre el escritorio.
 * - Lámpara de escritorio: haz de 50° desde su cabeza (ver deskLampLux).
 * - Luz de fondo detrás de la pantalla: solo aporta por reflexión en el muro.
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
  let daylight = 0;
  let task = 0;
  for (const it of s.items) {
    const d = itemProduct(it);
    // Lúmenes con el brillo y el color elegidos.
    const lm = (d.lm ?? 0) * lumenFactor(it);
    if (d.kind === 'ceil') {
      // Cada luminaria de techo en su punto (los ojos de buey y rieles se ubican donde se quiera).
      const dx = point.x - (it.x ?? 0);
      const dz = point.z - (it.z ?? 0);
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
    } else if (d.kind === 'led' || d.kind === 'backlight') {
      flux += lm * (d.n ?? 1);
    } else if (d.kind === 'lightbar') {
      task = Math.max(task, (d.lux ?? 0) * lumenFactor(it));
    } else if (d.kind === 'opening' && (d.style !== 'door' || it.id === 'op-puerta-v')) {
      // Luz natural por el vidrio: aporta al ambiente por interreflexión.
      // La cortina o persiana deja pasar una parte según cuánto esté abierta.
      const b = wallBox(s, it);
      // La luz de día depende de la hora: de noche no entra.
      const pass = (coverBox(s, it)?.light ?? 1) * dayFactor(sunVector(sunOf(s)).el);
      flux += b.pw * b.ph * K.dayLmM2 * pass;
      daylight += b.pw * b.ph * K.dayLmM2 * pass;
    } else if (d.kind === 'walldecor') {
      // Lámparas de pared decorativas (dona VARMBLIXT): solo luz ambiente.
      flux += lm;
    } else if (d.kind === 'desklamp' && (d.style === 'go' || d.style === 'fado')) {
      // Luz de acento: no ilumina la tarea, suma al ambiente.
      flux += lm;
    } else if (d.kind === 'desklamp') {
      flux += lm * 0.3;
      const a = rig?.acc.find((x) => x.uid === it.uid);
      if (a && rig) {
        const p = toWorld(rig.host, a.x, a.z);
        task = Math.max(task, deskLampLux(lm, d.dims?.[2] ?? 0.5, d.reach ?? 0.4, point.x - p.x, point.z - p.z));
      }
    }
  }
  // Luz indirecta del cielo con buña: tira LED en todo el perímetro.
  const cove = CEILINGS[s.ceiling ?? 'liso'].coveLm * 2 * (R.w + R.l);
  flux += cove;
  const rho = roomReflectance(s);
  const S = 2 * R.w * R.l + 2 * (R.w + R.l) * R.h;
  const indirect = (flux * rho) / (S * (1 - rho));
  return { total: direct + indirect + task, direct, indirect, task, point, daylight };
}
