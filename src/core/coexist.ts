import { product } from '../data/catalog';
import type { AppState, Kind, Placed } from './types';
import { panelBox, wallBox, wallLength } from './walls';

/* ------------------------------------------------------------------ *
 * Convivencia de objetos: qué hacer cuando dos cosas ocupan el mismo  *
 * lugar (reemplazar, apilar, correr o advertir).                      *
 * ------------------------------------------------------------------ */

/**
 * Grupos de objetos que normalmente van uno solo por setup. Al agregar otro del mismo
 * grupo se pregunta si reemplazar el existente o conservar ambos.
 */
const GROUP: Partial<Record<Kind, string>> = {
  desk: 'host', cockpit: 'host',
  chair: 'chair', keyboard: 'keyboard', mouse: 'mouse', deskmat: 'deskmat',
  riser: 'riser', lightbar: 'lightbar', backlight: 'backlight', desklamp: 'desklamp', rug: 'rug',
};

/** Objetos ya colocados que compiten con el producto que se va a agregar. */
export function rivalsOf(s: Pick<AppState, 'items'>, id: string): Placed[] {
  const g = GROUP[product(id).kind];
  if (!g) return [];
  return s.items.filter((it) => GROUP[product(it.id).kind] === g);
}

/** Texto del botón "conservar ambos" según el caso: los tapetes se apilan. */
export function keepBothLabel(id: string): string {
  const k = product(id).kind;
  if (k === 'deskmat' || k === 'rug') return 'Poner encima';
  if (k === 'desk' || k === 'cockpit') return 'Conservar ambos (el primero sigue siendo el principal)';
  return 'Conservar ambos';
}

/**
 * Reemplaza un objeto por otro producto conservando su lugar: posición, giro, muro,
 * ubicación a mano sobre el escritorio y tono. Devuelve el objeto nuevo.
 */
export function replaceWith(s: AppState, old: Placed, id: string): Placed {
  const it: Placed = { uid: s.uid++, id, x: old.x, z: old.z, rot: old.rot };
  for (const k of ['wall', 'w', 'lx', 'lz', 'lrot', 'tone', 'tone2'] as const) if (old[k] != null) (it as unknown as Record<string, unknown>)[k] = old[k];
  const i = s.items.indexOf(old);
  s.items.splice(i < 0 ? s.items.length : i, i < 0 ? 0 : 1, it);
  if (s.sel === old.uid) s.sel = it.uid;
  return it;
}

/* ------------------------------ Sobre el escritorio ------------------------------ */

/** Rectángulo en el plano del tablero (coordenadas locales, m), girado yaw (rad). */
export interface Rect { x: number; z: number; w: number; dp: number; yaw: number }

/** Medias extensiones de la caja alineada que envuelve el rectángulo girado. */
export function halfOf(r: Rect): { hw: number; hd: number } {
  const c = Math.abs(Math.cos(r.yaw));
  const s = Math.abs(Math.sin(r.yaw));
  return { hw: (r.w * c + r.dp * s) / 2, hd: (r.w * s + r.dp * c) / 2 };
}

export function rectsOverlap(a: Rect, b: Rect, tol = 0.005): boolean {
  const A = halfOf(a);
  const B = halfOf(b);
  return Math.abs(a.x - b.x) < A.hw + B.hw - tol && Math.abs(a.z - b.z) < A.hd + B.hd - tol;
}

const contains = (r: Rect, x: number, z: number) => { const h = halfOf(r); return Math.abs(x - r.x) <= h.hw && Math.abs(z - r.z) <= h.hd; };

/**
 * Tapetes apilados: cada uno se apoya sobre los que ya estaban debajo (el último agregado queda arriba).
 * Devuelve la altura de la base de cada tapete.
 */
export function stackMats(mats: (Rect & { h: number })[], top: number): number[] {
  const ys: number[] = [];
  mats.forEach((m, i) => {
    let y = top;
    for (let j = 0; j < i; j++) if (rectsOverlap(m, mats[j], 0.001)) y = Math.max(y, ys[j] + mats[j].h);
    ys.push(y);
  });
  return ys;
}

/** Altura de la superficie en un punto del tablero: el tapete más alto que lo cubre, o el tablero. */
export function surfaceAt(mats: (Rect & { h: number; y: number })[], x: number, z: number, top: number): number {
  return mats.reduce((y, m) => (contains(m, x, z) ? Math.max(y, m.y + m.h) : y), top);
}

/**
 * Lugar libre más cercano para un accesorio que choca: busca en anillos de 2 cm alrededor
 * de la posición deseada, sin salirse del tablero. Si no hay lugar, deja la posición deseada.
 */
export function freeSpot(r: Rect, obstacles: Rect[], W: number, Dp: number, step = 0.02): { x: number; z: number; moved: boolean } {
  const h = halfOf(r);
  const fits = (x: number, z: number) =>
    Math.abs(x) <= W / 2 - h.hw + 1e-9 && Math.abs(z) <= Dp / 2 - h.hd + 1e-9 &&
    !obstacles.some((o) => rectsOverlap({ ...r, x, z }, o));
  if (fits(r.x, r.z)) return { x: r.x, z: r.z, moved: false };
  const maxR = Math.max(W, Dp);
  for (let d = step; d <= maxR; d += step) {
    let best: { x: number; z: number; e: number } | null = null;
    const n = Math.max(8, Math.round((2 * Math.PI * d) / step));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const x = r.x + Math.cos(a) * d;
      const z = r.z + Math.sin(a) * d;
      // Entre puntos a la misma distancia, prefiere quedarse cerca del frente del escritorio (z mayor).
      if (fits(x, z) && (!best || z > best.z)) best = { x, z, e: d };
    }
    if (best) return { x: best.x, z: best.z, moved: true };
  }
  return { x: r.x, z: r.z, moved: false };
}

/* ------------------------------ Muros ------------------------------ */

/** Tramo que ocupa algo en un muro: a lo largo (coordenada w del muro) y en altura (m). */
export interface Span { a0: number; a1: number; y0: number; y1: number; it: Placed }

/** Tramo de un objeto de pared (paneles, decoración y aire acondicionado); el resto no ocupa tramo. */
export function wallSpan(s: Pick<AppState, 'room'>, it: Placed): Span | null {
  const d = product(it.id);
  const w = it.w ?? 0;
  if (d.kind === 'panel') {
    const b = panelBox(s, it);
    return { a0: w - b.pw / 2, a1: w + b.pw / 2, y0: b.y0, y1: b.y0 + b.ph, it };
  }
  if (d.kind === 'walldecor') {
    const b = wallBox(s, it);
    return { a0: w - b.pw / 2, a1: w + b.pw / 2, y0: b.y0, y1: b.y0 + b.ph, it };
  }
  if (d.kind === 'split') {
    const pw = d.pw ?? 0.8;
    const ph = d.ph ?? 0.28;
    const yc = s.room.h - 0.32;
    return { a0: w - pw / 2, a1: w + pw / 2, y0: yc - ph / 2, y1: yc + ph / 2, it };
  }
  return null;
}

/** Distancia máxima al muro para que un mueble cuente como "contra el muro" (m). */
const AGAINST = 0.12;

/** Muebles de piso recostados contra un muro (bibliotecas, equipos), como tramos de ese muro (de 0 a su altura). */
export function floorSpans(s: Pick<AppState, 'room' | 'items'>, wall: 'back' | 'left', outline: (it: Placed) => { x: number; z: number }[]): Span[] {
  const R = s.room;
  const out: Span[] = [];
  for (const it of s.items) {
    const d = product(it.id);
    // Escritorios, sillas, cockpits y lámparas dejan pasar un panel detrás (van separados del muro).
    if (d.mount !== 'floor' || !d.dims || ['rug', 'desk', 'chair', 'cockpit', 'lamp'].includes(d.kind)) continue;
    const pts = outline(it);
    if (wall === 'back') {
      if (Math.min(...pts.map((p) => p.z)) > -R.l / 2 + AGAINST) continue;
      out.push({ a0: Math.min(...pts.map((p) => p.x)), a1: Math.max(...pts.map((p) => p.x)), y0: 0, y1: d.dims[2], it });
    } else {
      if (Math.min(...pts.map((p) => p.x)) > -R.w / 2 + AGAINST) continue;
      // En el muro izquierdo, w crece hacia +z.
      out.push({ a0: Math.min(...pts.map((p) => p.z)), a1: Math.max(...pts.map((p) => p.z)), y0: 0, y1: d.dims[2], it });
    }
  }
  return out;
}

export const spansOverlap = (a: Span, b: Span, tol = 0.01) => a.a0 < b.a1 - tol && b.a0 < a.a1 - tol && a.y0 < b.y1 - tol && b.y0 < a.y1 - tol;

/** Lo que tapa o pisa un objeto de pared: otros objetos de pared y muebles contra ese muro. */
export function wallConflicts(s: Pick<AppState, 'room' | 'items'>, it: Placed, outline: (it: Placed) => { x: number; z: number }[]): Placed[] {
  const me = wallSpan(s, it);
  if (!me || !it.wall) return [];
  // La decoración se cuelga sobre los paneles (va por delante): entre ellos no hay conflicto.
  const k0 = product(it.id).kind;
  const layered = (o: Placed) => { const k = product(o.id).kind; return (k0 === 'walldecor' && k === 'panel') || (k0 === 'panel' && k === 'walldecor'); };
  const others = s.items
    .filter((o) => o !== it && o.wall === it.wall && product(o.id).mount === 'wall' && !layered(o))
    .map((o) => wallSpan(s, o))
    .filter((x): x is Span => !!x);
  return [...others, ...floorSpans(s, it.wall, outline)].filter((o) => spansOverlap(me, o)).map((o) => o.it);
}

/**
 * Corre un objeto de pared al tramo libre más cercano de su muro (pasos de 5 cm).
 * Si no hay ninguno libre, lo deja donde estaba. Devuelve true si quedó libre.
 */
export function freeAlong(s: Pick<AppState, 'room' | 'items'>, it: Placed, outline: (it: Placed) => { x: number; z: number }[]): boolean {
  const w0 = it.w ?? 0;
  const me = wallSpan(s, it);
  if (!me) return true;
  const half = Math.max(0, wallLength(s, it) / 2 - (me.a1 - me.a0) / 2 - 0.05);
  for (let d = 0; d <= 2 * half + 1e-9; d += 0.05) {
    for (const sg of d ? [1, -1] : [1]) {
      const w = w0 + sg * d;
      if (Math.abs(w) > half + 1e-9) continue;
      it.w = w;
      if (!wallConflicts(s, it, outline).length) return true;
    }
  }
  it.w = w0;
  return false;
}

/* ------------------------------ Volúmenes altos ------------------------------ */

/** Cabeza de una lámpara de pie: caja en planta (local) y rango de altura que ocupa. */
export function lampHead(it: Placed): { lx: number; lz: number; r: number; y0: number; y1: number } | null {
  const d = product(it.id);
  if (d.kind !== 'lamp' || !d.dims) return null;
  const H = d.dims[2];
  // El brazo de la Tolomeo avanza ≈ 0,72 m en +x local y la pantalla cuelga hasta ≈ 0,55 m bajo la punta.
  return { lx: 0.7, lz: 0.08, r: 0.14, y0: H - 0.6, y1: H - 0.2 };
}

/** Altura que ocupan las pantallas sobre un escritorio (m sobre el tablero), para choques en altura. */
export const MONITOR_ZONE = 0.65;
