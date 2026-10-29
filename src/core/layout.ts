import { product } from '../data/catalog';
import { PRESETS } from '../data/styles';
import type { AppState, Placed, Profile } from './types';

export function dimsOf(it: Placed): [number, number, number] {
  return product(it.id).dims ?? [0.1, 0.1, 0.1];
}

/** Medio ancho (x) y medio fondo (z) de la huella, según la rotación. */
export function footprint(it: Placed): { hw: number; hd: number } {
  const d = dimsOf(it);
  const odd = it.rot % 2 === 1;
  return { hw: (odd ? d[1] : d[0]) / 2, hd: (odd ? d[0] : d[1]) / 2 };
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
  return p.mount === 'floor' && p.kind !== 'rug' && p.kind !== 'chair';
}

export function collides(s: AppState, it: Placed): boolean {
  if (!solid(it)) return false;
  const a = footprint(it);
  return s.items.some((o) => {
    if (o === it || !solid(o)) return false;
    const b = footprint(o);
    return Math.abs(it.x - o.x) < a.hw + b.hw - 0.005 && Math.abs(it.z - o.z) < a.hd + b.hd - 0.005;
  });
}

export function inside(s: AppState, it: Placed): boolean {
  const f = footprint(it);
  const R = s.room;
  const e = 0.001;
  return it.x - f.hw >= -R.w / 2 - e && it.x + f.hw <= R.w / 2 + e && it.z - f.hd >= -R.l / 2 - e && it.z + f.hd <= R.l / 2 + e;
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
    if (d.kind === 'split') { it.wall = 'left'; it.w = R.l / 2 - 0.7; return; }
    const same = s.items.filter((o) => {
      const od = product(o.id);
      return o !== it && od.mount === 'wall' && o.wall === it.wall && od.kind !== 'led' && od.kind !== 'molding';
    });
    if (same.length) it.w = (same.length % 2 ? -1 : 1) * Math.min(0.9, R.l / 4);
    return;
  }
  if (d.mount !== 'floor') return;

  let x = 0;
  let z = 0;
  const hd = h ? product(h.id) : null;
  switch (d.kind) {
    case 'desk': z = -R.l / 2 + (d.dims?.[1] ?? 0.7) / 2 + 0.04; break;
    case 'cockpit': z = 0.1; break;
    case 'chair': if (h && hd?.kind === 'desk') { x = h.x; z = h.z + (hd.dims?.[1] ?? 0.7) / 2 + 0.22; } break;
    case 'shelf': it.rot = 1; x = -R.w / 2 + (d.dims?.[1] ?? 0.4) / 2 + 0.03; z = R.l / 2 - (d.dims?.[0] ?? 1) / 2 - 0.5; break;
    case 'tower': if (h) { x = h.x + footprint(h).hw + 0.18; z = h.z - 0.05; } break;
    case 'ups': if (h) { x = h.x + footprint(h).hw + 0.42; z = h.z - 0.1; } break;
    case 'lamp': x = R.w / 2 - 0.35; z = -R.l / 2 + 0.35; break;
    case 'acport': x = R.w / 2 - 0.3; z = 0.5; break;
    case 'fan': x = -R.w / 2 + 0.35; z = -R.l / 2 + 0.35; break;
    case 'rug':
      if (h) { x = h.x; z = h.z + (hd?.kind === 'desk' ? 0.55 : 0); if (hd?.kind === 'cockpit') it.rot = 1; }
      break;
    default: break;
  }
  it.x = x;
  it.z = z;
  clampIn(s, it);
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

export function removeItem(s: AppState, uid: number): void {
  s.items = s.items.filter((i) => i.uid !== uid);
  if (s.sel === uid) s.sel = null;
}

export function canRotate(it: Placed): boolean {
  const d = product(it.id);
  return d.mount === 'floor' || (d.mount === 'wall' && d.kind !== 'led' && d.kind !== 'molding');
}

export function rotateItem(s: AppState, it: Placed): void {
  const d = product(it.id);
  if (d.mount === 'wall') { it.wall = it.wall === 'back' ? 'left' : 'back'; it.w = 0; }
  else if (d.mount === 'floor') { it.rot = (it.rot + 1) % 4; clampIn(s, it); }
}

export function loadPreset(s: AppState, p: Profile): void {
  const P = PRESETS[p];
  s.profile = p;
  s.style = P.style;
  s.room = { ...P.room };
  s.items = [];
  s.sel = null;
  P.items.forEach((id) => addItem(s, id, false));
}

export function newState(): AppState {
  return { profile: 'sim', style: 'motor', room: { w: 3.6, l: 4.2, h: 2.5 }, items: [], sel: null, uid: 1, fam: 'all', q: '', cur: 'USD', trm: 4000, tab: 'cat' };
}
