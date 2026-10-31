import { itemProduct, product } from '../data/catalog';
import type { AppState, Placed, Product, Wall } from './types';
import { wallFrame } from './geometry';
import { COVERS } from '../data/covers';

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
/**
 * Objetos de muro que se mueven en su plano sin recortarse con el manipulador: decoración
 * (tableros, repisas, lámparas de pared) y vanos (puertas y ventanas; su tamaño va en la ficha).
 */
export const isDecor = (d: Product) => d.kind === 'walldecor' || d.kind === 'opening';
export const isOpening = (d: Product) => d.kind === 'opening';
/** Vano que llega al piso: puertas y puertas-ventana. */
export const toFloor = (d: Product) => d.kind === 'opening' && d.style !== 'window';
/** Dintel mínimo sobre un vano (m). */
const LINTEL = 0.05;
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
  if (isOpening(d)) {
    // Vano: ancho y alto elegidos; las puertas arrancan del piso y las ventanas de su antepecho.
    const pw = Math.max(0.4, Math.min(it.pw ?? d.pw ?? 0.9, wallLength(s, it) - 2 * SIDE_GAP));
    const y0 = toFloor(d) ? 0 : Math.max(0.2, Math.min(it.y ?? d.sill ?? 1, s.room.h - LINTEL - 0.3));
    const ph = Math.max(0.3, Math.min(it.ph ?? d.ph ?? 2.1, s.room.h - LINTEL - y0));
    return { pw, ph, y0, area: pw * ph };
  }
  // Los cuadros se escalan sin deformarse (50 % a 250 %), sin pasarse del alto ni del largo del muro.
  const k = d.style === 'poster' ? scaleOf(s, it) : 1;
  const pw = (d.pw ?? 0.5) * k;
  const ph = (d.ph ?? 0.3) * k;
  const y0 = Math.max(0.1, Math.min(it.y ?? DECOR_Y - ph / 2, s.room.h - TOP_GAP - ph));
  return { pw, ph, y0, area: pw * ph };
}

/** Escala de un cuadro (0,5 a 2,5), acotada para que quepa en el muro. */
export const SCALE_MIN = 0.5;
export const SCALE_MAX = 2.5;
export function scaleOf(s: Pick<AppState, 'room'>, it: Placed): number {
  const d = product(it.id);
  const k = Math.max(SCALE_MIN, Math.min(SCALE_MAX, it.scale ?? 1));
  const fitW = (wallLength(s, it) - 2 * SIDE_GAP) / (d.pw ?? 0.5);
  const fitH = (s.room.h - TOP_GAP - 0.1) / (d.ph ?? 0.3);
  return Math.min(k, fitW, fitH);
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
  if (d.style === 'track') return itemProduct(it).price;
  if (d.custom && it.size && d.dims) return customPrice(d.price, d.dims[0] * d.dims[1], it.size[0] * it.size[1]);
  // Ventana con cortina o persiana: se suma la confección por m².
  if (it.cover && isOpening(d)) { const cb = coverBox(s as Pick<AppState, 'room' | 'items'>, it); return d.price + (cb ? cb.area * COVERS[it.cover].priceM2 : 0); }
  // Cuadros: la impresión y el marco crecen con el área (con una parte fija de 40 %).
  if (d.style === 'poster' && it.scale && it.scale !== 1) { const k = scaleOf(s, it); return d.price * (0.4 + 0.6 * k * k); }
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
    .filter((it) => it.wall === wall && ((it.base === 'piso' && isPanel(product(it.id)) && panelBox(s, it).y0 < ZOCALO_H) || toFloor(product(it.id))))
    .map((it) => { const b = wallBox(s, it); const w = it.w ?? 0; return [w - b.pw / 2, w + b.pw / 2] as [number, number]; })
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

/** Rectángulo en el plano de un muro: de a0 a a1 a lo largo y de y0 a y1 en altura (m). */
export interface WallRect { a0: number; a1: number; y0: number; y1: number }

/** Vanos (puertas y ventanas) de un muro, como rectángulos a lo largo de él. */
export function openingsOn(s: WallState, wall: Wall): WallRect[] {
  return (s.items ?? [])
    .filter((it) => it.wall === wall && isOpening(product(it.id)))
    .map((it) => { const b = wallBox(s, it); const w = it.w ?? 0; return { a0: w - b.pw / 2, a1: w + b.pw / 2, y0: b.y0, y1: b.y0 + b.ph }; });
}

/**
 * Parte un muro de a0 a a1 y alto H en piezas rectangulares que dejan libres los vanos:
 * tramos completos entre vanos y, en cada vano, el antepecho (debajo) y el dintel (encima).
 */
export function wallPieces(a0: number, a1: number, H: number, holes: WallRect[]): WallRect[] {
  const hs = holes
    .map((h) => ({ ...h, a0: Math.max(a0, h.a0), a1: Math.min(a1, h.a1) }))
    .filter((h) => h.a1 > h.a0 + 1e-6)
    .sort((p, q) => p.a0 - q.a0);
  const out: WallRect[] = [];
  let x = a0;
  for (const h of hs) {
    if (h.a0 > x + 1e-6) out.push({ a0: x, a1: h.a0, y0: 0, y1: H });
    const l = Math.max(x, h.a0);
    if (h.a1 > l + 1e-6) {
      if (h.y0 > 1e-6) out.push({ a0: l, a1: h.a1, y0: 0, y1: Math.min(h.y0, H) });
      if (h.y1 < H - 1e-6 && h.y0 < H) out.push({ a0: l, a1: h.a1, y0: h.y1, y1: H });
    }
    x = Math.max(x, h.a1);
  }
  if (a1 > x + 1e-6) out.push({ a0: x, a1, y0: 0, y1: H });
  return out;
}

/**
 * Cortina o persiana de un vano: medidas que cubre (las cortinas van del techo al piso y 15 cm
 * más anchas a cada lado; las persianas, dentro del vano) y fracción de luz que deja pasar.
 */
/**
 * Persiana veneciana: la primera mitad del recorrido gira las lamas de cerradas (casi verticales,
 * traslapadas) a horizontales; la segunda mitad sube la persiana y apila las lamas arriba.
 * tilt: 0 cerrada → 1 lamas horizontales; lift: 0 abajo → 1 recogida; angle: inclinación (°).
 */
export function venetianState(open: number): { tilt: number; lift: number; angle: number } {
  const o = Math.max(0, Math.min(1, open));
  const tilt = Math.min(1, o / 0.5);
  const lift = Math.max(0, (o - 0.5) / 0.5);
  return { tilt, lift, angle: (1 - tilt) * VENETIAN_CLOSED_DEG };
}
/** Inclinación de las lamas cerradas (°): casi verticales, se traslapan y tapan la luz. */
export const VENETIAN_CLOSED_DEG = 80;

export function coverBox(s: Pick<AppState, 'room' | 'items'>, it: Placed): { w: number; h: number; area: number; light: number } | null {
  if (!it.cover) return null;
  const c = COVERS[it.cover];
  const b = wallBox(s, it);
  const w = c.ceiling ? b.pw + 0.3 : b.pw;
  const h = c.ceiling ? s.room.h - 0.02 : b.ph;
  const open = Math.max(0, Math.min(1, it.coverOpen ?? 0));
  if (it.cover === 'veneciana') {
    // Lamas horizontales dejan pasar ~80 % de la luz; recogida, toda.
    const v = venetianState(open);
    const slats = c.trans + (0.8 - c.trans) * v.tilt;
    return { w, h, area: w * h, light: v.lift + (1 - v.lift) * slats };
  }
  return { w, h, area: w * h, light: open + (1 - open) * c.trans };
}
