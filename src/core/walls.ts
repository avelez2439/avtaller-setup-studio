import { product } from '../data/catalog';
import type { AppState, Placed, Product, Wall } from './types';
import { wallFrame } from './geometry';

/** Medidas mínimas de un panel recortado (m). */
export const PANEL_MIN = { w: 0.2, h: 0.2 };
/** Módulo de un panel de listones: listón de 27 mm + junta de 13 mm. */
export const SLAT_MODULE = 0.04;
/** Zócalo (guardaescobas) de 8 cm. */
export const ZOCALO_H = 0.08;
/** Altura por defecto del boiserie (m): un tercio largo del muro, la proporción clásica del friso. */
export const BOISERIE_H = 0.9;
/** Cornisa del boiserie sobre su altura nominal (m). */
export const BOISERIE_CAP = 0.03;
/** Holguras: 5 cm a cada lado del muro y 2 cm bajo el cielo raso. */
const SIDE_GAP = 0.05;
const TOP_GAP = 0.02;

export interface PanelBox {
  /** Ancho, alto y borde inferior (m). */
  pw: number;
  ph: number;
  y0: number;
  /** Área real del panel (m²). */
  area: number;
  /** El boiserie del mismo muro recortó el borde inferior del panel. */
  cut?: boolean;
}

type WallState = Pick<AppState, 'room'> & Partial<Pick<AppState, 'items' | 'noZocalo'>>;

/** Altura del zócalo (0 si el cuarto no lleva). */
export const zocaloH = (s: Partial<Pick<AppState, 'noZocalo'>>) => (s.noZocalo ? 0 : ZOCALO_H);

/** Altura del boiserie de un muro, con su cornisa (0 si ese muro no tiene). */
export function boiserieTop(s: WallState, wall: Placed['wall']): number {
  const m = s.items?.find((o) => o.wall === wall && product(o.id).kind === 'molding');
  return m ? (m.ph ?? BOISERIE_H) + BOISERIE_CAP : 0;
}

/** Piso efectivo de un panel en su muro: zócalo o piso, y encima de eso el boiserie si lo hay. */
export function panelFloor(s: WallState, it: Placed): { floor: number; boiserie: number } {
  return { floor: it.base === 'piso' ? 0 : zocaloH(s), boiserie: boiserieTop(s, it.wall) };
}

export const isPanel = (d: Product) => d.kind === 'panel';
/** Decoración de muro (tableros, repisas, lámparas de pared): tamaño fijo, se mueve en el plano del muro. */
export const isDecor = (d: Product) => d.kind === 'walldecor';
/** Altura por defecto del centro de una decoración de muro: sobre el borde de las pantallas (m). */
export const DECOR_Y = 1.6;

/** Largo del muro donde está el objeto (m). */
export const wallLength = (s: Pick<AppState, 'room'>, it: Placed) => wallFrame(s.room, it.wall ?? 'back').len;

/**
 * Medidas efectivas de un panel de muro: las del catálogo o las recortadas por el usuario,
 * limitadas al muro. Por defecto queda centrado en la altura, a 12 cm del piso como mínimo.
 */
export function panelBox(s: WallState, it: Placed): PanelBox {
  const raw = panelRaw(s, it);
  const { boiserie } = panelFloor(s, it);
  // El boiserie va por delante: el panel se recorta y arranca sobre su cornisa, sin mover el borde de arriba.
  if (boiserie <= raw.y0) return raw;
  const top = raw.y0 + raw.ph;
  const y0 = Math.min(boiserie, s.room.h - TOP_GAP - PANEL_MIN.h);
  const ph = Math.max(PANEL_MIN.h, top - y0);
  return { pw: raw.pw, ph, y0, area: raw.pw * ph, cut: true };
}

/**
 * Medidas del panel antes del recorte del boiserie: es lo que se guarda en el objeto,
 * para que al quitar o bajar el boiserie el panel recupere su tamaño.
 */
export function panelRaw(s: WallState, it: Placed): PanelBox {
  const d = product(it.id);
  const R = s.room;
  const along = wallLength(s, it);
  const maxW = along - 2 * SIDE_GAP;
  let pw = Math.min(it.pw ?? d.pw ?? 1, maxW);
  // Listones: número entero de módulos, sin pasarse del muro.
  if (d.style === 'slat') {
    pw = Math.round(pw / SLAT_MODULE) * SLAT_MODULE;
    if (pw > maxW) pw = Math.floor(maxW / SLAT_MODULE) * SLAT_MODULE;
    pw = Math.max(SLAT_MODULE, pw);
  }
  pw = Math.max(PANEL_MIN.w, pw);
  const { floor } = panelFloor(s, it);
  const ph = Math.max(PANEL_MIN.h, Math.min(it.ph ?? d.ph ?? 2, R.h - TOP_GAP - floor));
  // Por defecto: centrado en la altura, apoyado como mínimo sobre el zócalo (o el piso).
  const yDef = Math.max(floor, (R.h - ph) / 2 + 0.05);
  const y0 = Math.max(floor, Math.min(it.y ?? yDef, R.h - TOP_GAP - ph));
  return { pw, ph, y0, area: pw * ph };
}

/**
 * Caja de cualquier objeto de muro que se mueve en altura: panel (recortable) o decoración
 * (tamaño de catálogo). La decoración queda centrada a DECOR_Y salvo que el usuario la mueva.
 */
export function wallBox(s: Pick<AppState, 'room'>, it: Placed): PanelBox {
  const d = product(it.id);
  if (isPanel(d)) return panelBox(s, it);
  const pw = d.pw ?? 0.5;
  const ph = d.ph ?? 0.3;
  const y0 = Math.max(0.1, Math.min(it.y ?? DECOR_Y - ph / 2, s.room.h - TOP_GAP - ph));
  return { pw, ph, y0, area: pw * ph };
}

/** Posición a lo largo del muro limitada para que el panel no se salga (m, desde el centro). */
export function clampAlong(s: Pick<AppState, 'room'>, it: Placed, w: number, len: number): number {
  const half = Math.max(0, wallLength(s, it) / 2 - len / 2 - SIDE_GAP);
  return Math.max(-half, Math.min(half, w));
}

/** Parte fija del precio de un mueble a medida (patas, herrajes, armado); el resto va por área del tablero. */
export const CUSTOM_FIXED = 0.4;

/** Precio de un mueble a medida con otra área de tablero: base fija + tablero proporcional al área. */
export const customPrice = (price: number, area0: number, area: number) => price * (CUSTOM_FIXED + (1 - CUSTOM_FIXED) * (area / area0));

/**
 * Precio de un objeto colocado. Un panel recortado cuesta según su área:
 * los productos a medida (AV Taller) en proporción al área, y los paquetes de tienda
 * por número de paquetes necesarios.
 */
export function itemPrice(s: Pick<AppState, 'room'>, it: Placed): number {
  const d = product(it.id);
  if (d.custom && it.size && d.dims) return customPrice(d.price, d.dims[0] * d.dims[1], it.size[0] * it.size[1]);
  if (!isPanel(d) || !d.area) return d.price;
  const a = panelBox(s, it).area;
  if (d.brand === 'AV Taller') return (d.price * a) / d.area;
  return d.price * Math.max(1, Math.ceil(a / d.area - 1e-6));
}

/**
 * Tramos del zócalo a lo largo de un muro (m, desde el centro): el muro completo menos
 * lo que ocupan los paneles que arrancan desde el piso. Vacío si el cuarto no lleva zócalo.
 */
export function zocaloRuns(s: WallState, wall: Wall): [number, number][] {
  if (s.noZocalo) return [];
  const half = wallFrame(s.room, wall).len / 2;
  const cuts = (s.items ?? [])
    // Solo los paneles que de verdad llegan al piso (no los que el boiserie recortó por encima).
    .filter((it) => it.wall === wall && it.base === 'piso' && isPanel(product(it.id)) && panelBox(s, it).y0 < ZOCALO_H)
    .map((it) => { const b = panelBox(s, it); const w = it.w ?? 0; return [w - b.pw / 2, w + b.pw / 2] as [number, number]; })
    .sort((a, b) => a[0] - b[0]);
  const runs: [number, number][] = [];
  let a = -half;
  for (const [c0, c1] of cuts) {
    if (c0 > a + 1e-6) runs.push([a, Math.min(c0, half)]);
    a = Math.max(a, c1);
  }
  if (a < half - 1e-6) runs.push([a, half]);
  return runs;
}

/**
 * Cambia el apoyo de un panel conservando su borde superior: desde el piso (corta el zócalo
 * y baja hasta el piso) o sobre el zócalo (sube hasta apoyarse en él).
 */
export function setPanelBase(s: WallState, it: Placed, base: 'zocalo' | 'piso'): void {
  const b = panelRaw(s, it);
  const top = b.y0 + b.ph;
  it.base = base;
  it.y = base === 'piso' ? 0 : zocaloH(s);
  it.ph = top - it.y;
  const n = panelRaw(s, it);
  Object.assign(it, { pw: n.pw, ph: n.ph, y: n.y0 });
}

/** Altura del boiserie limitada a un rango razonable de friso (60–150 cm). */
export const clampBoiserie = (h: number) => Math.max(0.6, Math.min(1.5, h));
