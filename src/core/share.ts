import { product } from '../data/catalog';
import { FLOORS } from '../data/styles';
import type { AppState, Placed, Profile } from './types';

/**
 * Guardar y compartir un diseño. Solo viaja lo que define el diseño (cuarto, objetos, acabados,
 * sol y moneda); lo de la sesión (selección, pestaña, búsqueda, calidad) se queda.
 * El enlace lleva el diseño comprimido en el fragmento (#d=…): no pasa por ningún servidor.
 */

/** Versión del formato; sube si cambia la forma de los datos. */
export const DESIGN_V = 1;

/** Campos del estado que forman el diseño. */
export const DESIGN_KEYS = [
  'profile', 'style', 'room', 'items', 'uid', 'cur', 'trm', 'stature', 'floor', 'accent', 'floorTone',
  'accentTone', 'wallTone', 'walls', 'ceilingTone', 'sun', 'ceiling', 'noZocalo', 'wallpaper',
] as const satisfies readonly (keyof AppState)[];

export type Design = Pick<AppState, (typeof DESIGN_KEYS)[number]> & { v: number };

/** Límites de cordura del cuarto (m) para no aceptar datos absurdos de un enlace. */
const ROOM_MIN = 1.5;
const ROOM_MAX = 15;
const H_MIN = 2;
const H_MAX = 6;

const PROFILES: Profile[] = ['sim', 'gamer', 'office', 'studio', 'moody', 'creator'];

/** Copia del diseño actual, sin datos de sesión ni valores que calcula la escena. */
export function designOf(s: AppState): Design {
  const d: Record<string, unknown> = { v: DESIGN_V };
  for (const k of DESIGN_KEYS) if (s[k] !== undefined) d[k] = structuredClone(s[k]);
  (d.items as Placed[]).forEach((it) => delete it.len);
  return d as Design;
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const known = (id: unknown) => {
  if (typeof id !== 'string') return false;
  try { product(id); return true; } catch { return false; }
};

/**
 * Carga un diseño en el estado. Descarta objetos de productos que ya no existen o con datos
 * dañados y devuelve cuántos quedaron por fuera. Lanza un error si el diseño no sirve.
 */
export function applyDesign(s: AppState, raw: unknown): { dropped: number } {
  if (!raw || typeof raw !== 'object') throw new Error('El diseño está vacío o dañado.');
  const d = raw as Partial<Design>;
  if (!num(d.v) || d.v > DESIGN_V) throw new Error('El diseño es de una versión más nueva del estudio.');
  const r = d.room;
  if (!r || !num(r.w) || !num(r.l) || !num(r.h)) throw new Error('El diseño no trae las medidas del cuarto.');
  if (!Array.isArray(d.items)) throw new Error('El diseño no trae objetos.');
  const items = d.items.filter((it): it is Placed => !!it && known(it.id) && num(it.uid) && num(it.x) && num(it.z) && num(it.rot));
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  // Limpia lo de la sesión y lo opcional antes de aplicar.
  for (const k of DESIGN_KEYS) if (k !== 'room' && k !== 'items') delete (s as unknown as Record<string, unknown>)[k];
  Object.assign(s, structuredClone({ ...d, items }));
  delete (s as unknown as Record<string, unknown>).v;
  s.room = { w: clamp(r.w, ROOM_MIN, ROOM_MAX), l: clamp(r.l, ROOM_MIN, ROOM_MAX), h: clamp(r.h, H_MIN, H_MAX) };
  if (!PROFILES.includes(s.profile)) s.profile = 'studio';
  if (typeof s.style !== 'string') s.style = 'motor';
  if (s.floor && !(s.floor in FLOORS)) delete s.floor;
  if (s.cur !== 'USD' && s.cur !== 'COP') s.cur = 'USD';
  if (!num(s.trm) || s.trm < 1) s.trm = 4000;
  if (!num(s.stature)) s.stature = 175;
  // El siguiente uid nunca puede repetir uno existente.
  s.uid = Math.max(num(d.uid) ? d.uid : 1, ...items.map((i) => i.uid + 1));
  s.sel = null;
  s.selSurface = undefined;
  s.selPanel = undefined;
  s.selSide = undefined;
  return { dropped: d.items.length - items.length };
}

/* ------------------------------ Empaque para el enlace ------------------------------ */
const b64url = (b: Uint8Array) => {
  let t = '';
  for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (t: string) => {
  const s = atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([data]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

/** Diseño → texto corto para el enlace (JSON comprimido con deflate y en base64 de URL). */
export async function packDesign(d: Design): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(d));
  return b64url(await pipe(json, new CompressionStream('deflate-raw')));
}

/** Texto del enlace → diseño (sin validar; pasarlo por applyDesign). */
export async function unpackDesign(t: string): Promise<unknown> {
  const raw = await pipe(fromB64url(t.trim()), new DecompressionStream('deflate-raw'));
  return JSON.parse(new TextDecoder().decode(raw));
}

/** Lee el diseño del fragmento de una URL (#d=…), si lo trae. */
export function designParam(hash: string): string | null {
  const m = /(?:^#|&)d=([A-Za-z0-9_-]+)/.exec(hash);
  return m ? m[1] : null;
}

/* ------------------------------ Diseños guardados ------------------------------ */
export interface SavedDesign { id: string; name: string; at: number; total: number; data: Design }

/** Agrega o reemplaza (mismo nombre) un diseño guardado; los más recientes primero, máximo 30. */
export function upsertSaved(list: SavedDesign[], entry: SavedDesign, max = 30): SavedDesign[] {
  const rest = list.filter((x) => x.name.trim().toLowerCase() !== entry.name.trim().toLowerCase() && x.id !== entry.id);
  return [entry, ...rest].sort((a, b) => b.at - a.at).slice(0, max);
}
