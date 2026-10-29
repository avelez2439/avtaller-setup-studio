import { product } from '../data/catalog';
import type { AppState, Placed, Product } from './types';

/** Medidas mínimas de un panel recortado (m). */
export const PANEL_MIN = { w: 0.2, h: 0.2 };
/** Módulo de un panel de listones: listón de 27 mm + junta de 13 mm. */
export const SLAT_MODULE = 0.04;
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
}

export const isPanel = (d: Product) => d.kind === 'panel';
/** Decoración de muro (tableros, repisas, lámparas de pared): tamaño fijo, se mueve en el plano del muro. */
export const isDecor = (d: Product) => d.kind === 'walldecor';
/** Altura por defecto del centro de una decoración de muro: sobre el borde de las pantallas (m). */
export const DECOR_Y = 1.6;

/** Largo del muro donde está el objeto (m). */
export const wallLength = (s: Pick<AppState, 'room'>, it: Placed) => (it.wall === 'left' ? s.room.l : s.room.w);

/**
 * Medidas efectivas de un panel de muro: las del catálogo o las recortadas por el usuario,
 * limitadas al muro. Por defecto queda centrado en la altura, a 12 cm del piso como mínimo.
 */
export function panelBox(s: Pick<AppState, 'room'>, it: Placed): PanelBox {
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
  const ph = Math.max(PANEL_MIN.h, Math.min(it.ph ?? d.ph ?? 2, R.h - TOP_GAP));
  const yDef = Math.max(0.12, (R.h - ph) / 2 + 0.05);
  const y0 = Math.max(0, Math.min(it.y ?? yDef, R.h - TOP_GAP - ph));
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

/**
 * Precio de un objeto colocado. Un panel recortado cuesta según su área:
 * los productos a medida (AV Taller) en proporción al área, y los paquetes de tienda
 * por número de paquetes necesarios.
 */
export function itemPrice(s: Pick<AppState, 'room'>, it: Placed): number {
  const d = product(it.id);
  if (!isPanel(d) || !d.area) return d.price;
  const a = panelBox(s, it).area;
  if (d.brand === 'AV Taller') return (d.price * a) / d.area;
  return d.price * Math.max(1, Math.ceil(a / d.area - 1e-6));
}
