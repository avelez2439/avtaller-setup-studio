import { product } from '../data/catalog';
import { deg } from './geometry';
import { hostOf } from './layout';
import type { AppState, Placed, Product } from './types';

/**
 * Proporciones antropométricas aproximadas respecto a la estatura (Drillis y Contini).
 * Sirven para un primer ajuste; un estudio ergonómico usa las medidas reales del usuario.
 */
export const ANTHRO = {
  /** Altura poplítea: altura ideal del asiento. */
  popliteal: 0.25,
  /** Ojo sobre el asiento, sentado erguido. */
  eyeSeated: 0.45,
  /** Ojo sobre el asiento en butaca de carreras reclinada. */
  eyeReclined: 0.4,
  /** Codo sobre el asiento. */
  elbowSeated: 0.14,
  /** Codo de pie sobre el piso. */
  elbowStanding: 0.63,
};

export const ERGO = {
  /** El borde superior de la pantalla queda entre 0 y 5 cm bajo el ojo. */
  topBelowEye: 0.03,
  topTol: 0.05,
  /** Distancia ojo–pantalla recomendada en escritorio (m). */
  viewMin: 0.5,
  viewMax: 0.75,
  /** Distancia objetivo en escritorio y en cockpit. */
  viewDesk: 0.65,
  viewCockpit: 0.75,
  /** El ojo queda 12 cm detrás del borde frontal del escritorio. */
  eyeBehindEdge: 0.12,
  /** Espacio libre entre el volante y la pantalla en cockpit. */
  wheelGap: 0.15,
  /** Holgura de altura de escritorio sin ajuste (m). */
  deskTol: 0.03,
};

export interface Panel {
  /** Monitor (uid) al que pertenece. */
  uid: number;
  d: Product;
  /** Centro del panel en coordenadas locales del anfitrión. */
  x: number;
  y: number;
  z: number;
  /** Giro del panel (rad, local), hacia el ojo. */
  yaw: number;
  w: number;
  h: number;
  /** Ángulo horizontal que ocupa en la vista (rad). */
  span: number;
}

export interface Speaker { x: number; y: number; z: number; yaw: number; angle: number }

export interface Rig {
  host: Placed;
  hd: Product;
  isDesk: boolean;
  /** Altura del tablero (m) o de la base del cockpit. */
  top: number;
  seatH: number;
  eye: { x: number; y: number; z: number };
  /** Distancia ojo–pantalla real (m). */
  dist: number;
  panels: Panel[];
  /** Ángulo horizontal total de las pantallas (grados). */
  fov: number;
  /** Diferencia borde superior de pantalla – ojo (m, negativo = debajo). */
  topVsEye: number;
  /** Altura ideal del tablero sentado para la estatura (m). */
  idealDesk: number;
  idealSeat: number;
  hasArm: boolean;
  /** Las pantallas usan la base propia (escritorio) o el soporte del cockpit. */
  mountKind: 'base' | 'brazo' | 'cockpit';
  wheelZ: number;
  speakers: Speaker[];
}

export function panelSize(d: Product): { w: number; h: number } {
  const ar = d.ar ?? 16 / 9;
  const diag = (d.diag ?? 27) * 0.0254;
  const w = (diag * ar) / Math.sqrt(1 + ar * ar);
  const h = diag / Math.sqrt(1 + ar * ar);
  return { w, h };
}

/** Ángulo horizontal que ocupa un panel visto desde distancia r a su centro (rad). */
export function panelSpan(d: Product, r: number): number {
  const { w } = panelSize(d);
  if (!d.curve) return 2 * Math.atan(w / 2 / r);
  const R = d.curve;
  const phi = Math.asin(Math.min(1, w / 2 / R));
  const sag = R * (1 - Math.cos(phi));
  return 2 * Math.atan(w / 2 / Math.max(0.05, r - sag));
}

/**
 * Calcula dónde quedan el ojo, las pantallas y los parlantes respecto al escritorio o cockpit.
 * La escena 3D y las reglas usan este mismo cálculo, así lo que se ve es lo que se valida.
 */
export function computeRig(s: AppState): Rig | null {
  const host = hostOf(s);
  if (!host) return null;
  const hd = product(host.id);
  const D = hd.dims ?? [1, 1, 1];
  const S = s.stature / 100;
  const isDesk = hd.kind === 'desk';
  const att = s.items.filter((i) => product(i.id).mount === 'desk');
  const mons = att.filter((i) => product(i.id).kind === 'monitor');
  const arms = att.filter((i) => product(i.id).kind === 'arm');
  const hasArm = isDesk && arms.length > 0;
  const chair = s.items.map((i) => product(i.id)).find((d) => d.kind === 'chair');

  const idealSeat = ANTHRO.popliteal * S;
  const idealDesk = idealSeat + ANTHRO.elbowSeated * S;
  let seatH = idealSeat;
  if (chair?.seatMin != null && chair.seatMax != null) seatH = Math.min(chair.seatMax, Math.max(chair.seatMin, idealSeat));

  let top: number;
  let eye: { x: number; y: number; z: number };
  let wheelZ = 0;
  if (isDesk) {
    // Escritorios regulables (eléctricos o por pasos) se ajustan a la estatura dentro de su rango.
    const adjustable = hd.hMin != null && hd.hMax != null;
    top = adjustable ? Math.min(hd.hMax as number, Math.max(hd.hMin as number, idealDesk)) : D[2];
    // Si el tablero queda más alto que el ideal, el usuario sube la silla (y usa reposapiés).
    if (top > idealDesk) seatH = Math.max(seatH, top - ANTHRO.elbowSeated * S);
    eye = { x: 0, y: seatH + ANTHRO.eyeSeated * S, z: D[1] / 2 + ERGO.eyeBehindEdge };
  } else {
    top = 0;
    seatH = 0.32;
    const L = D[1];
    wheelZ = -L / 2 + 0.55;
    eye = { x: 0, y: seatH + ANTHRO.eyeReclined * S, z: L / 2 - 0.3 };
  }

  // Distancia: objetivo ergonómico limitado por el fondo del escritorio o por el volante.
  let dist: number;
  if (isDesk) {
    const backLimit = -D[1] / 2 + 0.04 + (hasArm ? 0 : 0.1);
    const maxDist = eye.z - backLimit;
    dist = hasArm ? Math.min(ERGO.viewDesk, maxDist) : maxDist;
    dist = Math.max(0.35, dist);
  } else {
    dist = Math.max(ERGO.viewCockpit, eye.z - (wheelZ - ERGO.wheelGap));
  }

  // Pantallas en arco: cada una tangente al círculo de radio dist alrededor del ojo, mirando al ojo.
  const items: { m: Placed; d: Product }[] = [];
  mons.forEach((m) => { const d = product(m.id); for (let k = 0; k < (d.n ?? 1); k++) items.push({ m, d }); });
  const bezel = 0.01;
  const spans = items.map(({ d }) => panelSpan(d, dist) + bezel / dist);
  const total = spans.reduce((a, b) => a + b, 0);
  let phi = -total / 2;
  const panels: Panel[] = [];
  let topY = 0;
  items.forEach(({ m, d }, i) => {
    const { w, h } = panelSize(d);
    const c = phi + spans[i] / 2;
    phi += spans[i];
    // Altura: borde superior 3 cm bajo el ojo, limitado por la base o el brazo.
    let cy: number;
    if (isDesk) {
      const wantBottom = eye.y - ERGO.topBelowEye - h - top;
      const lo = hasArm ? 0 : d.standMin ?? 0.08;
      const hi = hasArm ? Math.max(...arms.map((a) => product(a.id).liftMax ?? 0.45)) : d.standMax ?? 0.2;
      cy = top + Math.min(hi, Math.max(lo, wantBottom)) + h / 2;
    } else {
      cy = eye.y - 0.04;
    }
    topY = Math.max(topY, cy + h / 2);
    panels.push({ uid: m.uid, d, x: eye.x + dist * Math.sin(c), y: cy, z: eye.z - dist * Math.cos(c), yaw: -c, w, h, span: panelSpan(d, dist) });
  });
  const fov = deg(panels.reduce((t, p) => t + p.span, 0));

  // Parlantes: triángulo estéreo a ±30° del eje, justo detrás del arco de pantallas.
  const speakers: Speaker[] = [];
  if (att.some((i) => product(i.id).kind === 'speaker')) {
    const half = Math.max(rad30(), total / 2 + 0.08);
    const r = isDesk ? Math.min(dist + 0.02, eye.z - (-D[1] / 2 + 0.08)) : dist + 0.05;
    const y = isDesk ? top : eye.y - 0.35;
    for (const sgn of [-1, 1]) {
      let a = sgn * half;
      let x = eye.x + r * Math.sin(a);
      if (isDesk) {
        const lim = D[0] / 2 - 0.08;
        if (Math.abs(x) > lim) { x = Math.sign(x) * lim; a = Math.asin(Math.max(-1, Math.min(1, (x - eye.x) / r))); }
      }
      speakers.push({ x, y, z: eye.z - r * Math.cos(a), yaw: -a, angle: Math.abs(deg(a)) });
    }
  }

  return {
    host, hd, isDesk, top, seatH, eye, dist, panels, fov,
    topVsEye: panels.length ? topY - eye.y : 0,
    idealDesk, idealSeat, hasArm,
    mountKind: isDesk ? (hasArm ? 'brazo' : 'base') : 'cockpit',
    wheelZ, speakers,
  };
}

const rad30 = () => Math.PI / 6;
