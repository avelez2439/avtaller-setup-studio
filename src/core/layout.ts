import { itemProduct, product } from '../data/catalog';
import { TRACK_DEFAULT } from '../data/track';
import { PRESETS } from '../data/styles';
import { aabbHalf, corners, norm360, overlap, toLocal, WALLS, type V2 } from './geometry';
import type { AppState, Placed, Profile } from './types';
import { DESK_ACC } from './rig';
import { freeAlong, lampHead, MONITOR_ZONE, wallSpan } from './coexist';

export function dimsOf(it: Placed): [number, number, number] {
  return itemProduct(it).dims ?? [0.1, 0.1, 0.1];
}

/** Medio ancho (x) y medio fondo (z) de la caja que envuelve la huella rotada. */
export function footprint(it: Placed): { hw: number; hd: number } {
  const d = dimsOf(it);
  return aabbHalf(it.rot, d[0] / 2, d[1] / 2);
}

/** Esquinas reales de la huella rotada. */
export function outline(it: Placed): V2[] {
  const d = dimsOf(it);
  return corners(it, d[0] / 2, d[1] / 2);
}

/** Objeto principal donde se apoyan pantallas y accesorios: cockpit primero, si no escritorio. */
export function hostOf(s: AppState): Placed | null {
  return (
    s.items.find((i) => product(i.id).kind === 'cockpit') ??
    s.items.find((i) => product(i.id).kind === 'desk') ??
    null
  );
}

function solid(it: Placed): boolean {
  const p = product(it.id);
  return (p.mount === 'floor' || !!it.free) && p.kind !== 'rug' && p.kind !== 'chair';
}

/** Choque exacto entre huellas rotadas (no solo sus cajas envolventes), más los choques en altura. */
export function collides(s: AppState, it: Placed): boolean {
  if (!solid(it)) return false;
  const a = outline(it);
  // Lo que está apoyado sobre otro mueble no choca con él (ni él con lo que tiene encima).
  const sup = supportOf(s, it);
  return s.items.some((o) => o !== it && solid(o) && o !== sup && supportOf(s, o) !== it && (overlap(a, outline(o)) || headClash(it, o) || headClash(o, it)));
}

/**
 * La cabeza de una lámpara de pie se mete en la zona de las pantallas de un escritorio:
 * su huella en planta cae sobre el tablero y su altura cruza la franja de las pantallas.
 */
export function headClash(lamp: Placed, desk: Placed): boolean {
  const h = lampHead(lamp);
  const dd = itemProduct(desk);
  if (!h || dd.kind !== 'desk' || !dd.dims) return false;
  const top = dd.dims[2];
  if (h.y1 <= top || h.y0 >= top + MONITOR_ZONE) return false;
  const p = headPos(lamp);
  return !!p && overlap(corners({ x: p.x, z: p.z, rot: 0 }, h.r, h.r), outline(desk));
}

/** Centro en planta de la cabeza de una lámpara de pie (coordenadas del cuarto). */
export function headPos(lamp: Placed): V2 | null {
  const h = lampHead(lamp);
  if (!h) return null;
  const t = (lamp.rot * Math.PI) / 180;
  return { x: lamp.x + h.lx * Math.cos(t) + h.lz * Math.sin(t), z: lamp.z - h.lx * Math.sin(t) + h.lz * Math.cos(t) };
}

/** La cabeza de la lámpara queda dentro del cuarto (no atraviesa un muro). */
function headInside(s: AppState, lamp: Placed): boolean {
  const p = headPos(lamp);
  const h = lampHead(lamp);
  if (!p || !h) return true;
  return Math.abs(p.x) <= s.room.w / 2 - h.r && Math.abs(p.z) <= s.room.l / 2 - h.r;
}

export function inside(s: AppState, it: Placed): boolean {
  const R = s.room;
  const e = 0.001;
  return outline(it).every((p) => p.x >= -R.w / 2 - e && p.x <= R.w / 2 + e && p.z >= -R.l / 2 - e && p.z <= R.l / 2 + e);
}

/** Distancias libres (m) desde la huella a los cuatro muros. */
export function wallGaps(s: AppState, it: Placed): { left: number; right: number; back: number; front: number } {
  const R = s.room;
  const pts = outline(it);
  return {
    left: Math.min(...pts.map((p) => p.x)) + R.w / 2,
    right: R.w / 2 - Math.max(...pts.map((p) => p.x)),
    back: Math.min(...pts.map((p) => p.z)) + R.l / 2,
    front: R.l / 2 - Math.max(...pts.map((p) => p.z)),
  };
}

export function clampIn(s: AppState, it: Placed): void {
  const f = footprint(it);
  const R = s.room;
  it.x = Math.max(-R.w / 2 + f.hw, Math.min(R.w / 2 - f.hw, it.x));
  it.z = Math.max(-R.l / 2 + f.hd, Math.min(R.l / 2 - f.hd, it.z));
}

/** Ubica un objeto recién agregado en un sitio lógico según su tipo, sin chocar con lo existente. */
export function place(s: AppState, it: Placed): void {
  const d = product(it.id);
  const R = s.room;
  const h = hostOf(s);
  it.rot = 0;

  if (d.mount === 'wall') {
    it.wall = d.wall ?? 'back';
    it.w = 0;
    if (d.kind === 'split') { it.wall = 'left'; it.w = R.l / 2 - 0.7; }
    // Busca el tramo libre más cercano de su muro; si está lleno, prueba los demás en orden.
    if (!freeAlong(s, it, outline)) {
      const w0 = it.wall;
      const order = [w0, ...WALLS.filter((x) => x !== w0)];
      if (!order.slice(1).some((w) => { it.wall = w; it.w = 0; return freeAlong(s, it, outline); })) { it.wall = w0; it.w = 0; }
    }
    return;
  }
  if (d.mount === 'ceiling') {
    // Luminarias de techo: en una retícula de 1,2 m, en el primer punto libre (a 0,6 m de otras).
    const others = s.items.filter((o) => o !== it && product(o.id).mount === 'ceiling');
    const pts: [number, number][] = [[0, 0]];
    for (let r = 1; r < 6; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r) pts.push([i * 1.2, j * 1.2]);
    const ok = pts.find(([x, z]) => Math.abs(x) < R.w / 2 - 0.3 && Math.abs(z) < R.l / 2 - 0.3 && others.every((o) => Math.hypot(o.x - x, o.z - z) > 0.6));
    [it.x, it.z] = ok ?? [0, 0];
    if (d.style === 'track') it.mods = [...(TRACK_DEFAULT[d.id] ?? ['spot'])];
    return;
  }
  if (d.mount !== 'floor') return;

  let x = 0;
  let z = 0;
  const hd = h ? product(h.id) : null;
  switch (d.kind) {
    // Los flotantes van anclados al muro; los demás, separados 4 cm.
    case 'desk': z = -R.l / 2 + (d.dims?.[1] ?? 0.7) / 2 + (d.style === 'float' ? 0 : 0.04); break;
    case 'cockpit': z = 0.1; break;
    case 'chair': if (h && hd?.kind === 'desk') { x = h.x; z = h.z + (dimsOf(h)[1]) / 2 + 0.22; } break;
    case 'shelf': it.rot = 90; x = -R.w / 2 + (d.dims?.[1] ?? 0.4) / 2 + 0.03; z = R.l / 2 - (d.dims?.[0] ?? 1) / 2 - 0.5; break;
    case 'tower': if (h) { x = h.x + footprint(h).hw + 0.18; z = h.z - 0.05; } break;
    case 'ups': if (h) { x = h.x + footprint(h).hw + 0.42; z = h.z - 0.1; } break;
    case 'lamp': x = R.w / 2 - 0.35; z = -R.l / 2 + 0.35; break;
    // Poltrona: en el rincón del frente a la derecha, girada hacia el centro del cuarto.
    case 'armchair': { const r = Math.max(d.dims?.[0] ?? 0.8, d.dims?.[1] ?? 0.8) / 2 + 0.1; x = R.w / 2 - r; z = R.l / 2 - r; it.rot = 225; break; }
    case 'floorplant': {
      // En el primer rincón libre: primero los del fondo, luego los del frente.
      const r = Math.max(d.dims?.[0] ?? 0.5, d.dims?.[1] ?? 0.5) / 2 + 0.03;
      const spots = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => [sx * (R.w / 2 - r), sz * (R.l / 2 - r)]);
      const free = spots.find(([px, pz]) => { it.x = px; it.z = pz; return !collides(s, it); }) ?? spots[0];
      [x, z] = free;
      break;
    }
    case 'acport': x = R.w / 2 - 0.3; z = 0.5; break;
    case 'fan': x = -R.w / 2 + 0.35; z = -R.l / 2 + 0.35; break;
    case 'rug':
      if (h) { x = h.x; z = h.z + (hd?.kind === 'desk' ? 0.55 : 0); if (hd?.kind === 'cockpit') it.rot = 90; }
      break;
    default: break;
  }
  it.x = x;
  it.z = z;
  clampIn(s, it);
  // La lámpara de pie prueba primero a girar su brazo antes de cambiar de lugar.
  if (d.kind === 'lamp') for (const r of [0, 90, 180, 270]) { it.rot = r; clampIn(s, it); if (!collides(s, it) && inside(s, it) && headInside(s, it)) return; }
  if (d.kind === 'lamp') it.rot = 0;
  if (collides(s, it) || !inside(s, it)) {
    for (let r = 0.1; r < 6; r += 0.1) {
      for (let a = 0; a < 24; a++) {
        const t = (a / 24) * Math.PI * 2;
        it.x = x + Math.cos(t) * r;
        it.z = z + Math.sin(t) * r;
        clampIn(s, it);
        if (inside(s, it) && !collides(s, it)) return;
      }
    }
  }
}

export function addItem(s: AppState, id: string, select = true): Placed {
  const it: Placed = { uid: s.uid++, id, x: 0, z: 0, rot: 0 };
  s.items.push(it);
  place(s, it);
  if (select) s.sel = it.uid;
  return it;
}

/** Separación entre el original y su copia (m). */
const COPY_GAP = 0.05;

/**
 * Copia un objeto con todos sus ajustes (tono, luz, medidas a medida, cortina…) y la deja al lado
 * del original sin chocar: en el piso, a su derecha (o izquierda, o donde haya espacio); en el muro,
 * a continuación en el mismo muro; sobre el escritorio, corrida a un lado; en el techo, a 70 cm.
 */
export function duplicateItem(s: AppState, src: Placed, select = true): Placed {
  const d = product(src.id);
  const it: Placed = { ...structuredClone(src), uid: s.uid++ };
  delete it.len;
  s.items.push(it);
  if (d.mount === 'wall') {
    const sp = wallSpan(s, src);
    const step = (sp ? sp.a1 - sp.a0 : d.pw ?? 0.4) + COPY_GAP;
    it.w = (src.w ?? 0) + step;
    if (!freeAlong(s, it, outline)) {
      const w0 = it.wall ?? 'back';
      WALLS.filter((w) => w !== w0).some((w) => { it.wall = w; it.w = 0; return freeAlong(s, it, outline); });
    }
  } else if (onPlan(src)) {
    // Eje x local del original en el mundo: rot 0 → +x; la copia va a un lado, luego al otro.
    const r = (src.rot * Math.PI) / 180;
    const ux = Math.cos(r);
    const uz = -Math.sin(r);
    const step = dimsOf(src)[0] + COPY_GAP;
    const spots: [number, number][] = [[src.x + ux * step, src.z + uz * step], [src.x - ux * step, src.z - uz * step]];
    const ok = spots.some(([x, z]) => { it.x = x; it.z = z; return inside(s, it) && !collides(s, it); });
    if (!ok) nudgeFree(s, it, spots[0][0], spots[0][1]);
  } else if (d.mount === 'desk' && isDeskAcc(src) && src.lx != null) {
    it.lx = src.lx + (d.dims?.[0] ?? 0.1) + 0.02;
  } else if (d.mount === 'ceiling') {
    it.x = src.x + 0.7;
    clampIn(s, it);
  }
  if (select) s.sel = it.uid;
  return it;
}

/** Busca en espiral, desde (x, z), el lugar libre más cercano dentro del cuarto. */
function nudgeFree(s: AppState, it: Placed, x: number, z: number): void {
  it.x = x;
  it.z = z;
  clampIn(s, it);
  if (inside(s, it) && !collides(s, it)) return;
  for (let r = 0.1; r < 6; r += 0.1) {
    for (let a = 0; a < 24; a++) {
      const t = (a / 24) * Math.PI * 2;
      it.x = x + Math.cos(t) * r;
      it.z = z + Math.sin(t) * r;
      clampIn(s, it);
      if (inside(s, it) && !collides(s, it)) return;
    }
  }
}

export function removeItem(s: AppState, uid: number): void {
  s.items = s.items.filter((i) => i.uid !== uid);
  if (s.sel === uid) s.sel = null;
}

/** Accesorio que va sobre el tablero y se puede mover a mano. */
export const isDeskAcc = (it: Placed) => { const d = product(it.id); return !it.free && d.mount === 'desk' && DESK_ACC.includes(d.kind); };

/** Accesorio de escritorio que se puede sacar a otro mueble o al piso. */
export const canFree = (it: Placed) => { const d = product(it.id); return d.mount === 'desk' && DESK_ACC.includes(d.kind); };

/** Se ubica en planta (x, z, giro): objetos de piso y accesorios sacados del escritorio. */
export const onPlan = (it: Placed) => product(it.id).mount === 'floor' || !!it.free;

/** Muebles con superficie de apoyo arriba (tablero, cubierta, techo del PC…). */
const SURFACE = ['desk', 'shelf', 'tower', 'ups', 'acport'];

/** Altura de la superficie de apoyo de un objeto (m), o null si no se le puede poner nada encima. */
export function topOf(s: AppState, o: Placed, depth = 0): number | null {
  const d = itemProduct(o);
  if (!onPlan(o) || !d.dims || !SURFACE.includes(d.kind) || o.free) return null;
  if (d.kind === 'shelf' && d.style === 'lib') return null; // la biblioteca llega casi al techo
  let h = d.dims[2];
  if (d.kind === 'desk') h = o.deskH ?? (d.lift && d.hMin != null && d.hMax != null ? Math.min(d.hMax, Math.max(d.hMin, 0.72)) : h);
  if (d.kind === 'tower') h += 0.02;
  return h + elevOf(s, o, depth + 1);
}

const area = (it: Placed) => { const d = dimsOf(it); return d[0] * d[1]; };
function pointIn(p: V2, poly: V2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > p.z) !== (b.z > p.z) && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

/** Mueble sobre el que está apoyado un objeto (su centro cae sobre él y es más grande), si hay. */
export function supportOf(s: AppState, it: Placed, depth = 0): Placed | null {
  if (!onPlan(it) || depth > 3) return null;
  const k = product(it.id).kind;
  if (k === 'rug' || k === 'chair' || k === 'armchair' || k === 'desk' || k === 'cockpit') return null;
  let best: Placed | null = null;
  let bestH = 0;
  for (const o of s.items) {
    if (o === it || !onPlan(o) || area(o) <= area(it) * 0.9) continue;
    if (!pointIn({ x: it.x, z: it.z }, outline(o))) continue;
    const h = topOf(s, o, depth + 1);
    if (h != null && h > bestH) { best = o; bestH = h; }
  }
  return best;
}

/** Altura a la que queda la base de un objeto: la del mueble que lo sostiene, o 0 en el piso. */
export function elevOf(s: AppState, it: Placed, depth = 0): number {
  if (depth > 3) return 0;
  const sup = supportOf(s, it, depth);
  return sup ? (topOf(s, sup, depth + 1) ?? 0) : 0;
}

/** Muebles donde se puede apoyar el objeto (para elegir en la ficha). */
export function supportsFor(s: AppState, it: Placed): Placed[] {
  return s.items.filter((o) => o !== it && topOf(s, o) != null && area(o) > area(it) * 0.9);
}

/**
 * Pone el objeto sobre un mueble (centrado en su cubierta, un poco hacia un lado si ya hay algo) o,
 * con null, lo baja al piso al lado del mueble donde estaba. Los accesorios de escritorio pasan a
 * ubicación libre; volver al escritorio es freeItem(…, false).
 */
export function placeOn(s: AppState, it: Placed, sup: Placed | null): void {
  if (canFree(it)) it.free = true;
  if (sup) {
    const others = s.items.filter((o) => o !== it && supportOf(s, o) === sup).length;
    const f = footprint(sup);
    const r = (sup.rot * Math.PI) / 180;
    const off = others ? Math.min(f.hw, f.hd) * 0.45 * (others % 2 ? 1 : -1) : 0;
    it.x = sup.x + Math.cos(r) * off;
    it.z = sup.z - Math.sin(r) * off;
    it.rot = sup.rot;
    return;
  }
  // Al piso: el lugar libre más cercano fuera de cualquier mueble.
  const x0 = it.x, z0 = it.z;
  for (let rr = 0.3; rr < 6; rr += 0.1) {
    for (let a = 0; a < 24; a++) {
      const t = (a / 24) * Math.PI * 2;
      it.x = x0 + Math.cos(t) * rr;
      it.z = z0 + Math.sin(t) * rr;
      clampIn(s, it);
      if (inside(s, it) && !supportOf(s, it) && !collides(s, it)) return;
    }
  }
}

/** Saca un accesorio del escritorio (queda donde estaba, en planta) o lo devuelve. */
export function freeItem(it: Placed, free: boolean, at?: { x: number; z: number; rot: number }): void {
  if (!canFree(it)) return;
  if (free) { it.free = true; if (at) Object.assign(it, at); }
  else { delete it.free; delete it.lx; delete it.lz; delete it.lrot; }
}

export function canRotate(it: Placed): boolean {
  const d = product(it.id);
  return onPlan(it) || isDeskAcc(it) || d.kind === 'speaker' || d.mount === 'ceiling' || (d.mount === 'wall' && d.kind !== 'led' && d.kind !== 'molding');
}

/** Gira 90° un objeto de piso o de escritorio, o pasa al otro muro uno de pared. */
export function rotateItem(s: AppState, it: Placed): void {
  const d = product(it.id);
  // Los de pared pasan al siguiente muro: fondo → derecho → frontal → izquierdo.
  if (d.mount === 'wall') { it.wall = WALLS[(WALLS.indexOf(it.wall ?? 'back') + 1) % 4]; it.w = 0; }
  else turnItem(s, it, d.kind === 'speaker' ? 15 : 90);
}

/** Gira los grados indicados un objeto de piso o un accesorio de escritorio. */
export function turnItem(s: AppState, it: Placed, deg: number): void {
  const d = product(it.id);
  if (onPlan(it)) setRotation(s, it, it.rot + deg);
  else if (isDeskAcc(it)) it.lrot = norm360((it.lrot ?? 0) + deg);
  else if (d.mount === 'ceiling') it.rot = norm360(it.rot + deg);
  else if (d.kind === 'speaker') {
    // Giro del parlante elegido respecto a la dirección del oído (−180° a 180°).
    const k = (s.selSide ?? -1) < 0 ? 'spLr' : 'spRr';
    it[k] = ((norm360((it[k] ?? 0) + deg) + 180) % 360) - 180;
  }
}

/** Devuelve el accesorio a la posición que le da la regla ergonómica. */
export function resetDeskAcc(it: Placed): void {
  delete it.lx;
  delete it.lz;
  delete it.lrot;
}

export function setRotation(s: AppState, it: Placed, degrees: number): void {
  it.rot = norm360(degrees);
  clampIn(s, it);
}

/** Ubica un objeto por su distancia al muro izquierdo y al muro de fondo (centro de la huella, m). */
export function setPosition(s: AppState, it: Placed, fromLeft: number, fromBack: number): void {
  it.x = fromLeft - s.room.w / 2;
  it.z = fromBack - s.room.l / 2;
  clampIn(s, it);
}

export function loadPreset(s: AppState, p: Profile): void {
  const P = PRESETS[p];
  s.profile = p;
  s.style = P.style;
  s.floor = s.accent = s.floorTone = s.accentTone = s.wallTone = s.walls = s.ceiling = s.ceilingTone = s.selSurface = undefined;
  s.room = { ...P.room };
  s.items = [];
  s.sel = null;
  for (const x of P.items) {
    const { id, ...set } = typeof x === 'string' ? { id: x } : x;
    Object.assign(addItem(s, id, false), set);
  }
}

export function newState(): AppState {
  return { profile: 'sim', style: 'motor', room: { w: 3.6, l: 4.2, h: 2.5 }, items: [], sel: null, uid: 1, fam: 'all', q: '', cur: 'USD', trm: 4000, tab: 'cat', stature: 175, snap: true, dims: true, quality: 'alta' };
}

/** Radio del cuerpo para el recorrido en primera persona (m). */
export const WALK_R = 0.2;

/**
 * ¿Puede pararse una persona en (x, z)? Debe quedar dentro del cuarto y sin pisar
 * muebles; tapetes y sillas no bloquean el paso.
 */
export function walkable(s: AppState, x: number, z: number, r = WALK_R): boolean {
  const R = s.room;
  if (Math.abs(x) > R.w / 2 - r || Math.abs(z) > R.l / 2 - r) return false;
  const me = corners({ x, z, rot: 0 }, r, r);
  return !s.items.some((it) => solid(it) && overlap(me, outline(it), 0));
}

/**
 * Avanza desde (x, z) hacia (x + dx, z + dz) sin atravesar muebles ni muros:
 * si el paso completo choca, intenta deslizarse a lo largo de cada eje.
 */
export function walkStep(s: AppState, x: number, z: number, dx: number, dz: number): V2 {
  if (walkable(s, x + dx, z + dz)) return { x: x + dx, z: z + dz };
  if (dx && walkable(s, x + dx, z)) return { x: x + dx, z };
  if (dz && walkable(s, x, z + dz)) return { x, z: z + dz };
  return { x, z };
}

/** Punto de partida del recorrido: esquina del frente del cuarto, o el lugar libre más cercano. */
export function walkStart(s: AppState): V2 {
  const R = s.room;
  const z0 = R.l / 2 - 0.45;
  const x0 = R.w / 4;
  if (walkable(s, x0, z0)) return { x: x0, z: z0 };
  for (let r = 0; r < Math.max(R.w, R.l); r += 0.1) {
    for (let a = 0; a < 16; a++) {
      const x = Math.cos((a / 16) * Math.PI * 2) * r;
      const z = z0 + Math.sin((a / 16) * Math.PI * 2) * r;
      if (walkable(s, x, z)) return { x, z };
    }
  }
  return { x: 0, z: 0 };
}

/** Distancia (m) del punto (x, z) al objeto, medida en sus coordenadas locales (0 si está encima). */
export function distTo(it: Placed, x: number, z: number): number {
  const d = dimsOf(it);
  const l = toLocal(it, x, z);
  return Math.hypot(Math.max(0, Math.abs(l.x) - d[0] / 2), Math.max(0, Math.abs(l.z) - d[1] / 2));
}


/**
 * Cambia el largo y el fondo de un mueble a medida, dentro de su rango de fabricación y del
 * muro donde se recuesta; lo mantiene dentro del cuarto.
 */
export function setDeskSize(s: AppState, it: Placed, w: number, dp: number): void {
  const d = product(it.id);
  if (!d.custom) return;
  const along = Math.abs(Math.sin((it.rot * Math.PI) / 180)) > 0.5 ? s.room.l : s.room.w;
  const cl = (v: number, [a, b]: [number, number], max = Infinity) => Math.max(a, Math.min(b, max, v));
  it.size = [cl(w, d.custom.w, along), cl(dp, d.custom.d)];
  clampIn(s, it);
  if (d.style === 'float') anchorToWall(s, it);
}

/** Un escritorio flotante va anclado: se pega al muro hacia el que mira su espalda. */
export function anchorToWall(s: AppState, it: Placed): void {
  const f = footprint(it);
  const r = norm360(it.rot);
  if (r === 0) it.z = -s.room.l / 2 + f.hd;
  else if (r === 90) it.x = -s.room.w / 2 + f.hw;
  else if (r === 180) it.z = s.room.l / 2 - f.hd;
  else if (r === 270) it.x = s.room.w / 2 - f.hw;
}

/** Lleva un mueble a medida de muro a muro (el largo del muro, si cabe en su rango) y lo recuesta en él. */
export function wallToWall(s: AppState, it: Placed): void {
  const d = product(it.id);
  if (!d.custom) return;
  const side = Math.abs(Math.sin((it.rot * Math.PI) / 180)) > 0.5;
  setDeskSize(s, it, side ? s.room.l : s.room.w, it.size?.[1] ?? d.dims?.[1] ?? 0.7);
  if (side) it.z = 0; else it.x = 0;
  clampIn(s, it);
}
