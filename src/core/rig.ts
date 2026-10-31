import { itemProduct, product } from '../data/catalog';
import { deg } from './geometry';
import { hostOf } from './layout';
import { freeSpot, rectsOverlap, stackMats, surfaceAt, type Rect } from './coexist';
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
  /** Ojo de pie sobre el piso (recorrido en primera persona). */
  eyeStanding: 0.936,
  /** Ojo sobre el asiento en butaca de carreras reclinada. */
  eyeReclined: 0.4,
  /** Codo sobre el asiento. */
  elbowSeated: 0.14,
  /** Codo de pie sobre el piso. */
  elbowStanding: 0.63,
};

/**
 * Rango de altura del tablero que se puede elegir: los elevables dentro de su motor; los de AV Taller
 * se fabrican a la altura pedida; los demás escritorios comerciales son fijos (null).
 */
export function deskHeightRange(d: Product): [number, number] | null {
  if (d.kind !== 'desk') return null;
  if (d.lift && d.hMin != null && d.hMax != null) return [d.hMin, d.hMax];
  if (d.brand === 'AV Taller') return ERGO.deskHCustom;
  return null;
}

/** Fija la altura del tablero (m) dentro de su rango; null vuelve a la automática. */
export function setDeskHeight(it: Placed, h: number | null): void {
  const r = deskHeightRange(itemProduct(it));
  if (!r || h == null) { delete it.deskH; return; }
  it.deskH = Math.round(Math.min(r[1], Math.max(r[0], h)) * 1000) / 1000;
}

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
  /** Alturas de tablero que AV Taller fabrica a medida (m): de puesto sentado a barra de pie. */
  deskHCustom: [0.6, 1.1] as [number, number],
  /** Sobre la altura ideal sentado más esto, se trabaja de pie (m). */
  standOver: 0.15,
  /** Espacio libre entre el borde del escritorio y el teclado para apoyar las muñecas (m). */
  kbFromEdge: 0.1,
  /** Separación entre teclado y mouse (m). */
  mouseGap: 0.06,
  /** La fila guía del teclado queda a este porcentaje de su altura total. */
  kbHome: 0.7,
};

/** Accesorio de escritorio ubicado: centro de su base en coordenadas locales del anfitrión. */
export interface Acc {
  uid: number;
  d: Product;
  x: number;
  /** Altura de la superficie donde se apoya (m). */
  y: number;
  z: number;
  yaw: number;
  /** Medidas usadas [ancho, fondo, alto] (m); el tapete se recorta al escritorio. */
  w: number;
  dp: number;
  h: number;
  /** Movido a mano por el usuario (no por la regla ergonómica). */
  manual?: boolean;
  /** Se corrió de su lugar ergonómico porque ahí había otra cosa. */
  bumped?: boolean;
  tone?: string;
}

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

/** Junta entre pantallas vecinas (marcos que se tocan, m). */
export const BEZEL = 0.01;
const rightOf = (yaw: number) => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });

/**
 * Cadena de pantallas con bisagras: la ancla queda donde dice la cadena y cada vecina se pega a su
 * costado y gira sobre la junta. Las de la derecha giran hacia el usuario restando el ángulo y las
 * de la izquierda sumándolo. Devuelve x, z y giro (rad) de cada pantalla.
 */
export function chainLayout(ws: number[], k: number, ch: { x: number; z: number; yaw: number; hinges: number[] }) {
  const P: { x: number; z: number; yaw: number }[] = [];
  P[k] = { x: ch.x, z: ch.z, yaw: (ch.yaw * Math.PI) / 180 };
  for (let i = k + 1; i < ws.length; i++) {
    const p = P[i - 1];
    const r0 = rightOf(p.yaw);
    const ex = p.x + r0.x * (ws[i - 1] / 2 + BEZEL / 2), ez = p.z + r0.z * (ws[i - 1] / 2 + BEZEL / 2);
    const yaw = p.yaw - ((ch.hinges[i] ?? 0) * Math.PI) / 180;
    const r = rightOf(yaw);
    P[i] = { x: ex + r.x * (ws[i] / 2 + BEZEL / 2), z: ez + r.z * (ws[i] / 2 + BEZEL / 2), yaw };
  }
  for (let i = k - 1; i >= 0; i--) {
    const p = P[i + 1];
    const r0 = rightOf(p.yaw);
    const ex = p.x - r0.x * (ws[i + 1] / 2 + BEZEL / 2), ez = p.z - r0.z * (ws[i + 1] / 2 + BEZEL / 2);
    const yaw = p.yaw + ((ch.hinges[i] ?? 0) * Math.PI) / 180;
    const r = rightOf(yaw);
    P[i] = { x: ex - r.x * (ws[i] / 2 + BEZEL / 2), z: ez - r.z * (ws[i] / 2 + BEZEL / 2), yaw };
  }
  return P;
}

/** Ángulo máximo de un parlante respecto al eje de la vista sobre un escritorio (rad, 50°). */
const SPK_MAX = (50 * Math.PI) / 180;

/**
 * Parlante: y es la base del parlante; stand, la altura del soporte bajo él (0 si no hay);
 * side −1 izquierdo y 1 derecho; manual si el usuario lo ubicó a mano; w, dp y h, su caja (m).
 */
export interface Speaker { x: number; y: number; z: number; yaw: number; angle: number; stand: number; side: -1 | 1; manual: boolean; w: number; dp: number; h: number }

/**
 * ¿La caja de un parlante (en planta, sin giro) se cruza con una pantalla? La pantalla ocupa su
 * ancho girado y 8 cm de fondo detrás del vidrio, en la franja de alto del panel.
 */
export function spkHitsPanel(b: { x: number; z: number; w: number; dp: number; y0: number; y1: number }, panels: Panel[]): boolean {
  return panels.some((p) => {
    if (b.y1 <= p.y - p.h / 2 || b.y0 >= p.y + p.h / 2) return false;
    return rectsOverlap({ x: b.x, z: b.z, w: b.w, dp: b.dp, yaw: 0 }, { x: p.x - Math.sin(p.yaw) * 0.04, z: p.z - Math.cos(p.yaw) * 0.04, w: p.w, dp: 0.08, yaw: p.yaw });
  });
}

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
  /** Índice de la pantalla ancla de la cadena (la dominante o la del centro). */
  anchor: number;
  /** Las pantallas están ubicadas a mano (cadena con bisagras) y no en el arco automático. */
  chained: boolean;
  /** Ángulo horizontal total de las pantallas (grados). */
  fov: number;
  /** Diferencia borde superior de pantalla – ojo (m, negativo = debajo). */
  topVsEye: number;
  /** Altura ideal del tablero sentado para la estatura (m). */
  idealDesk: number;
  /** El tablero está a altura de trabajo de pie: el ojo y la ergonomía pasan a de pie. */
  standing: boolean;
  idealSeat: number;
  hasArm: boolean;
  /** Las pantallas usan la base propia (escritorio) o el soporte del cockpit. */
  mountKind: 'base' | 'brazo' | 'cockpit';
  wheelZ: number;
  speakers: Speaker[];
  /** Accesorios sobre el escritorio (teclado, mouse, tapete, lámpara, repisa…). */
  acc: Acc[];
  /** Superficie donde se apoyan las bases de las pantallas (tablero o repisa). */
  standY: number;
  /** Altura del codo sentado (m). */
  elbowY: number;
  /** Altura de la fila guía del teclado (m), si hay teclado. */
  kbHomeY?: number;
  /** Accesorios ubicados a mano que quedaron encima de otra cosa (pares de nombres). */
  clashes: [string, string][];
  /** Parlantes (lado −1 / 1) que se cruzan con una pantalla. */
  spkClash: (-1 | 1)[];
}

const dimsOr = (d: Product, def: [number, number, number]): [number, number, number] => d.dims ?? def;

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
  const hd = itemProduct(host);
  const D = hd.dims ?? [1, 1, 1];
  const S = s.stature / 100;
  const isDesk = hd.kind === 'desk';
  const att = s.items.filter((i) => product(i.id).mount === 'desk' && !i.free);
  const mons = att.filter((i) => product(i.id).kind === 'monitor');
  const arms = att.filter((i) => product(i.id).kind === 'arm');
  const hasArm = isDesk && arms.length > 0;
  const armCap = arms.reduce((t, a) => t + (product(a.id).arms ?? 1), 0);
  const chair = s.items.map((i) => product(i.id)).find((d) => d.kind === 'chair');
  const first = (k: Product['kind']) => att.find((i) => product(i.id).kind === k);
  const kbIt = isDesk ? first('keyboard') : undefined;
  const riserIt = isDesk ? first('riser') : undefined;
  // Tapetes apilados bajo el teclado: suma de sus espesores.
  const matT = isDesk ? att.filter((i) => product(i.id).kind === 'deskmat').reduce((t, i) => t + dimsOr(product(i.id), [0.9, 0.4, 0.003])[2], 0) : 0;
  /** Altura de la fila guía sobre el tablero: el codo debe quedar a esta altura. */
  const kbHome = kbIt ? matT + dimsOr(product(kbIt.id), [0.43, 0.13, 0.02])[2] * ERGO.kbHome : 0;
  const riserH = riserIt ? dimsOr(product(riserIt.id), [1, 0.23, 0.11])[2] : 0;
  // Soportes de parlante (par): levantan los tweeters hacia la altura del oído.
  const standIt = isDesk ? first('spkstand') : undefined;
  const standH = standIt ? dimsOr(product(standIt.id), [0.14, 0.16, 0.12])[2] : 0;

  const idealSeat = ANTHRO.popliteal * S;
  const idealDesk = idealSeat + ANTHRO.elbowSeated * S;
  let seatH = idealSeat;
  if (chair?.seatMin != null && chair.seatMax != null) seatH = Math.min(chair.seatMax, Math.max(chair.seatMin, idealSeat));

  let top: number;
  let eye: { x: number; y: number; z: number };
  let wheelZ = 0;
  let standing = false;
  if (isDesk) {
    // El escritorio elevable baja lo que mide el teclado para dejar la fila guía al nivel del codo.
    const auto = hd.lift && hd.hMin != null && hd.hMax != null ? Math.min(hd.hMax, Math.max(hd.hMin, idealDesk - kbHome)) : D[2];
    // Altura elegida a mano, dentro de lo que permite el escritorio.
    const range = deskHeightRange(hd);
    top = range && host.deskH != null ? Math.min(range[1], Math.max(range[0], host.deskH)) : auto;
    // De pie solo cuando el usuario sube el tablero a mano (la altura automática siempre es sentado).
    standing = host.deskH != null && !!range && top > idealDesk + ERGO.standOver;
    // Con escritorio fijo más alto que el ideal (sentado), el usuario sube la silla (y usa reposapiés).
    if (!hd.lift && !standing) seatH = Math.max(seatH, top + kbHome - ANTHRO.elbowSeated * S);
    eye = { x: 0, y: standing ? ANTHRO.eyeStanding * S : seatH + ANTHRO.eyeSeated * S, z: D[1] / 2 + ERGO.eyeBehindEdge };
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
  // Si una pantalla domina (p. ej. 45" junto a una de 27"), va centrada al frente y las demás a su lado;
  // si son parecidas, el grupo queda centrado.
  const k = spans.indexOf(Math.max(...spans));
  const main = spans.every((sp, i) => i === k || spans[k] > 1.3 * sp);
  let phi = main ? -spans.slice(0, k).reduce((a, b) => a + b, 0) - spans[k] / 2 : -total / 2;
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
      // Sobre una repisa, la base de la pantalla arranca a la altura de la repisa.
      // Las pantallas que no alcanzan los brazos usan su propia base.
      const armed = hasArm && i < armCap;
      const lo = armed ? 0 : (d.standMin ?? 0.08) + riserH;
      const hi = armed ? Math.max(...arms.map((a) => product(a.id).liftMax ?? 0.45)) : (d.standMax ?? 0.2) + riserH;
      cy = top + Math.min(hi, Math.max(lo, wantBottom)) + h / 2;
    } else {
      cy = eye.y - 0.04;
    }
    topY = Math.max(topY, cy + h / 2);
    panels.push({ uid: m.uid, d, x: eye.x + dist * Math.sin(c), y: cy, z: eye.z - dist * Math.cos(c), yaw: -c, w, h, span: panelSpan(d, dist) });
  });
  // Pantalla ancla: la dominante o la del centro.
  const anchor = main ? k : Math.floor(items.length / 2);
  // Ubicadas a mano: la cadena reemplaza el arco (la altura sigue siendo la ergonómica).
  const ch = isDesk ? host.chain : undefined;
  const chained = !!ch && panels.length > 0;
  if (ch && panels.length) {
    const P = chainLayout(panels.map((p) => p.w), anchor, ch);
    panels.forEach((p, i) => Object.assign(p, P[i]));
    dist = Math.hypot(panels[anchor].x - eye.x, panels[anchor].z - eye.z);
  }
  const fov = deg(panels.reduce((t, p) => t + p.span, 0));

  // Parlantes: triángulo estéreo a ±30° del eje, justo detrás del arco de pantallas.
  const speakers: Speaker[] = [];
  const spkIt = att.find((i) => product(i.id).kind === 'speaker');
  if (spkIt) {
    const sd = product(spkIt.id);
    const [sw, sdp, sh] = sd.spk ?? [0.1, 0.1, 0.15];
    const half = Math.max(rad30(), total / 2 + 0.08);
    const r = isDesk ? Math.min(dist + 0.02, eye.z - (-D[1] / 2 + 0.08)) : dist + 0.05;
    const y = isDesk ? top : eye.y - 0.35;
    const lim = D[0] / 2 - sw / 2 - 0.02;
    const limZ = D[1] / 2 - sdp / 2 - 0.02;
    /** Base del parlante en (x, z): sobre la repisa de pantallas si cae encima, si no sobre el tablero. */
    const baseAt = (x: number, z: number) => {
      if (riserIt && isDesk) {
        const [rw, rd] = dimsOr(product(riserIt.id), [1, 0.23, 0.11]);
        const rz = -D[1] / 2 + rd / 2 + 0.03;
        if (Math.abs(x) < Math.min(rw, D[0] - 0.04) / 2 - 0.04 && Math.abs(z - rz) < rd / 2 + 0.02) return top + riserH;
      }
      return y;
    };
    for (const sgn of [-1, 1] as const) {
      const man = sgn < 0 ? spkIt.spL : spkIt.spR;
      let x: number;
      let sz: number;
      let sy: number;
      if (isDesk && man) {
        // Ubicado a mano: dentro del tablero y girado hacia el oído.
        x = Math.max(-lim, Math.min(lim, man[0]));
        sz = Math.max(-limZ, Math.min(limZ, man[1]));
        sy = baseAt(x, sz);
      } else {
        let a = sgn * half;
        x = eye.x + r * Math.sin(a);
        if (isDesk && Math.abs(x) > lim) { x = Math.sign(x) * lim; a = Math.asin(Math.max(-1, Math.min(1, (x - eye.x) / r))); }
        sz = eye.z - r * Math.cos(a);
        // Pantallas muy anchas (45" o dos monitores) llevarían los parlantes al lado de la cabeza:
        // entonces van en las esquinas de atrás del tablero, girados hacia el oído.
        if (isDesk && Math.abs(a) > SPK_MAX) { x = sgn * lim; sz = -D[1] / 2 + 0.12; }
        sy = y;
        // Si hay repisa de monitores y el parlante cae sobre ella, se apoya encima.
        if (riserIt && isDesk) {
          const [rw, rd] = dimsOr(product(riserIt.id), [1, 0.23, 0.11]);
          const rz = -D[1] / 2 + rd / 2 + 0.03;
          if (Math.abs(x) < Math.min(rw, D[0] - 0.04) / 2 - 0.04 && sz < rz + rd / 2 + 0.1) { sy = top + riserH; sz = Math.min(sz, rz); }
        }
        // No se cruza con las pantallas: se corre hacia afuera hasta salir de ellas (o al rincón).
        if (isDesk) {
          const hit = (px: number) => spkHitsPanel({ x: px, z: sz, w: sw, dp: sdp, y0: sy + standH, y1: sy + standH + sh }, panels);
          let px = x;
          while (hit(px) && Math.abs(px) < lim) px += sgn * 0.01;
          x = Math.max(-lim, Math.min(lim, px));
          if (hit(x)) { x = sgn * lim; sz = -D[1] / 2 + sdp / 2 + 0.03; sy = baseAt(x, sz); }
        }
      }
      const a = Math.atan2(x - eye.x, eye.z - sz);
      const turn = ((isDesk ? (sgn < 0 ? spkIt.spLr : spkIt.spRr) : 0) ?? 0) * Math.PI / 180;
      speakers.push({ x, y: sy + standH, z: sz, yaw: -a + turn, angle: Math.abs(deg(a)), stand: standH, side: sgn, manual: !!(isDesk && man), w: sw, dp: sdp, h: sh });
    }
  }
  const spkClash = isDesk ? speakers.filter((sp) => spkHitsPanel({ x: sp.x, z: sp.z, w: sp.w, dp: sp.dp, y0: sp.y, y1: sp.y + sp.h }, panels)).map((sp) => sp.side) : [];

  const acc = isDesk ? layoutDesk(att, D, top, matT, riserH, panels, speakers) : [];
  const clashes = isDesk ? settleDesk(acc, D, top, riserH, panels, speakers, hasArm) : [];
  const kbAcc = acc.find((a) => a.d.kind === 'keyboard');

  return {
    host, hd, isDesk, top, seatH, eye, dist, panels, anchor, chained, fov,
    topVsEye: panels.length ? topY - eye.y : 0,
    idealDesk, standing, idealSeat, hasArm,
    mountKind: isDesk ? (hasArm ? 'brazo' : 'base') : 'cockpit',
    wheelZ, speakers, acc, clashes, spkClash,
    standY: top + riserH,
    elbowY: seatH + ANTHRO.elbowSeated * S,
    kbHomeY: kbAcc ? kbAcc.y + kbAcc.h * ERGO.kbHome : undefined,
  };
}

/**
 * Posición elegida por el usuario: reemplaza la de la regla ergonómica.
 * El accesorio no se sale del tablero (su huella girada queda dentro).
 */
function applyManual(a: Acc, it: Placed, W: number, Dp: number) {
  if (it.lrot != null) a.yaw = (it.lrot * Math.PI) / 180;
  if (it.lx == null && it.lz == null) return;
  const c = Math.abs(Math.cos(a.yaw));
  const s = Math.abs(Math.sin(a.yaw));
  const hw = (a.w * c + a.dp * s) / 2;
  const hd = (a.w * s + a.dp * c) / 2;
  a.x = Math.max(-W / 2 + hw, Math.min(W / 2 - hw, it.lx ?? a.x));
  a.z = Math.max(-Dp / 2 + hd, Math.min(Dp / 2 - hd, it.lz ?? a.z));
  a.manual = true;
}

/** Accesorios que se ubican sobre el tablero (y se pueden mover a mano), en orden de ubicación. */
export const DESK_ACC: Product['kind'][] = ['deskmat', 'riser', 'keyboard', 'mouse', 'backlight', 'printer', 'desklamp', 'organizer', 'plant', 'charger', 'gadget'];

type Slot = 'BL' | 'BR' | 'FR' | 'FL';
/** Rincones preferidos por tipo de accesorio, en orden. */
const SLOT_PREF: Partial<Record<Product['kind'], Slot[]>> = {
  // Las impresoras van a un rincón de atrás, lejos del teclado.
  printer: ['BR', 'BL', 'FR', 'FL'],
  desklamp: ['BL', 'BR', 'FL'],
  plant: ['BR', 'BL', 'FL', 'FR'],
  organizer: ['BR', 'BL', 'FR', 'FL'],
  charger: ['FR', 'FL', 'BR', 'BL'],
  gadget: ['FL', 'FR', 'BR', 'BL'],
};

/**
 * Ubica los accesorios sobre el tablero (coordenadas locales, frente hacia +z):
 * teclado centrado a 10 cm del borde, mouse a su derecha, tapete debajo de ambos,
 * repisa al fondo y lámpara, planta, organizador y cargador en los rincones libres.
 */
function layoutDesk(att: Placed[], D: number[], top: number, matT: number, riserH: number, panels: Panel[], speakers: Speaker[]): Acc[] {
  const [W, Dp] = D;
  const front = Dp / 2;
  const out: Acc[] = [];
  const used = new Set<Slot>();
  let kb: Acc | null = null;
  const order = DESK_ACC;
  const items = att
    .map((it) => ({ it, d: product(it.id) }))
    .filter((o) => order.includes(o.d.kind))
    .sort((a, b) => order.indexOf(a.d.kind) - order.indexOf(b.d.kind));
  const seen = new Map<string, number>();
  for (const { it, d } of items) {
    const n = seen.get(d.kind) ?? 0;
    seen.set(d.kind, n + 1);
    const [w0, dp0, h] = dimsOr(d, [0.1, 0.1, 0.1]);
    let w = w0;
    let dp = dp0;
    let x = 0;
    let z = 0;
    let yaw = 0;
    switch (d.kind) {
      case 'deskmat':
        w = Math.min(w0, W - 0.04);
        dp = Math.min(dp0, Dp - 0.04);
        z = front - 0.03 - dp / 2;
        break;
      case 'riser':
        w = Math.min(w0, W - 0.04);
        z = -Dp / 2 + dp / 2 + 0.03;
        break;
      case 'keyboard':
        z = front - ERGO.kbFromEdge - dp / 2 - n * (dp + 0.03);
        kb = kb ?? { uid: it.uid, d, x, y: 0, z, yaw, w, dp, h };
        break;
      case 'mouse':
        x = (kb ? kb.x + kb.w / 2 : 0.2) + ERGO.mouseGap + w / 2 + n * (w + 0.04);
        z = kb ? kb.z : front - ERGO.kbFromEdge - dp / 2;
        break;
      case 'backlight': {
        // Detrás de la pantalla central, mirando al muro: luz de fondo indirecta.
        const c = panels[Math.floor(panels.length / 2)];
        const cx = c ? c.x : 0;
        const cz = c ? c.z - 0.14 : -Dp / 2 + 0.12;
        yaw = c ? c.yaw : 0;
        if (d.style === 'strip') { x = cx; z = c ? c.z - 0.04 : cz; break; }
        // Tira bajo el borde posterior del tablero, a lo ancho del escritorio.
        if (d.style === 'deskstrip') { x = 0; z = -Dp / 2 + 0.012; yaw = 0; w = Math.min(w0, W - 0.1); break; }
        // Barras: una a cada lado detrás de la pantalla (un paquete trae d.n barras).
        const off = Math.min(0.3, (c?.w ?? 0.6) * 0.4);
        z = Math.max(-Dp / 2 + dp / 2 + 0.01, cz);
        const y = top + riserH;
        // Movidas a mano, las barras conservan su separación alrededor del nuevo centro.
        const c0 = { x: it.lx ?? cx, z: it.lz ?? z };
        for (let k = 0; k < (d.n ?? 1); k++) {
          const b: Acc = { uid: it.uid, d, x: c0.x + (k % 2 ? 1 : -1) * off * (1 + Math.floor(k / 2) * 0.6), y, z: c0.z, yaw: it.lrot != null ? (it.lrot * Math.PI) / 180 : yaw, w, dp, h, tone: it.tone, manual: it.lx != null };
          out.push(b);
        }
        continue;
      }
      default: {
        const pref = SLOT_PREF[d.kind] ?? ['BR'];
        const slot = pref.find((p) => !used.has(p)) ?? pref[0];
        used.add(slot);
        const inset = Math.max(w, dp) / 2 + 0.06;
        x = slot.endsWith('L') ? -W / 2 + inset : W / 2 - inset;
        z = slot.startsWith('B') ? -Dp / 2 + inset : front - inset - 0.08;
        // No pisar los parlantes: si el rincón queda sobre uno, se corre hacia el borde.
        for (const sp of speakers) if (Math.abs(sp.x - x) < 0.14 && Math.abs(sp.z - z) < 0.14) z = slot.startsWith('B') ? Math.min(z, sp.z - 0.18) : z;
        break;
      }
    }
    // La altura final la fija settleDesk (tapetes apilados).
    const y = d.kind === 'backlight' && d.style !== 'deskstrip' ? top + riserH : top + (d.kind === 'keyboard' || d.kind === 'mouse' ? matT : 0);
    const a: Acc = { uid: it.uid, d, x, y, z, yaw, w, dp, h, tone: it.tone };
    applyManual(a, it, W, Dp);
    if (d.kind === 'keyboard' && kb && kb.uid === it.uid) kb = a;
    out.push(a);
  }
  return out;
}

const rad30 = () => Math.PI / 6;

/** Accesorios que ocupan lugar en el tablero (el tapete va debajo y las barras de luz detrás de la pantalla). */
const SOLID: Product['kind'][] = ['keyboard', 'mouse', 'desklamp', 'organizer', 'plant', 'charger', 'gadget', 'printer'];

/**
 * Acomoda lo que hay sobre el tablero para que nada se pise:
 * 1. Los tapetes se apilan (el último agregado queda arriba).
 * 2. Lo ubicado a mano se respeta y estorba a lo automático.
 * 3. Lo automático que choca con la repisa, las bases de las pantallas, los parlantes u otro
 *    accesorio se corre al lugar libre más cercano; el mouse sigue al teclado.
 * 4. Cada objeto se apoya sobre el tapete más alto que tenga debajo.
 * Devuelve los choques que quedan entre objetos ubicados a mano.
 */
function settleDesk(acc: Acc[], D: number[], top: number, riserH: number, panels: Panel[], speakers: Speaker[], hasArm: boolean): [string, string][] {
  const [W, Dp] = D;
  const mats = acc.filter((a) => a.d.kind === 'deskmat');
  stackMats(mats, top).forEach((y, i) => (mats[i].y = y));

  const fixed: Rect[] = [];
  const riser = acc.find((a) => a.d.kind === 'riser');
  if (riser) fixed.push(riser);
  // Bases propias de las pantallas sobre el tablero (si no hay brazo ni repisa).
  if (!hasArm && !riserH) for (const p of panels) fixed.push({ x: p.x, z: p.z - 0.05, w: 0.26, dp: 0.22, yaw: p.yaw });
  for (const sp of speakers) if (Math.abs(sp.y - sp.stand - top) < 1e-6) fixed.push({ x: sp.x, z: sp.z, w: 0.16, dp: 0.18, yaw: sp.yaw });

  const solids = acc.filter((a) => SOLID.includes(a.d.kind));
  const placed: Acc[] = solids.filter((a) => a.manual);
  const clashes: [string, string][] = [];
  for (const a of placed) {
    for (const o of placed) if (o !== a && o.uid > a.uid && rectsOverlap(a, o)) clashes.push([a.d.name, o.d.name]);
  }
  const kb = solids.find((a) => a.d.kind === 'keyboard');
  for (const a of solids.filter((x) => !x.manual)) {
    if (a.d.kind === 'mouse' && kb) {
      // El mouse va junto al teclado ya acomodado.
      a.x = kb.x + kb.w / 2 + ERGO.mouseGap + a.w / 2;
      a.z = kb.z;
    }
    const f = freeSpot(a, [...fixed, ...placed], W, Dp);
    if (f.moved) { a.x = f.x; a.z = f.z; a.bumped = true; }
    placed.push(a);
  }
  for (const a of solids) a.y = surfaceAt(mats, a.x, a.z, top);
  return clashes;
}
