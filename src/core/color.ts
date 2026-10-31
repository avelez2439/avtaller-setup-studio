import { product } from '../data/catalog';
import type { Placed, Product } from './types';

/**
 * Color de la luz: temperatura de blanco (Kelvin), color (RGB) y brillo. Puro para poder probarlo.
 */

/** Temperaturas típicas de blanco (K). */
export const CCT = { calida: 2700, neutra: 4000, fria: 6500 } as const;
export const CCT_MIN = 2200;
export const CCT_MAX = 6500;

/** Luminarias a las que se les puede cambiar la luz. */
const LIGHT_KINDS: Product['kind'][] = ['ceil', 'lamp', 'desklamp', 'lightbar', 'led', 'backlight'];
export const isLight = (d: Product) => LIGHT_KINDS.includes(d.kind) || (d.kind === 'walldecor' && (d.lm ?? 0) > 0);
/** Luminarias de color (Hue, tiras RGB): además de blancos, cualquier color. */
export const isRgb = (d: Product) => d.brand === 'Philips Hue' || d.brand === 'Govee' || d.kind === 'led';

/** Blanco de una temperatura de color (aproximación de Tanner Helland), como #rrggbb. */
export function kelvinToHex(k: number): string {
  const t = Math.max(1000, Math.min(40000, k)) / 100;
  let r: number, g: number, b: number;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  const c = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}

/** Color con que se dibuja la luz del objeto, o null si conserva el de su ficha. */
export function lightHex(it: Placed): string | null {
  const l = it.light;
  if (!l) return null;
  if (l.rgb) return l.rgb;
  return l.k ? kelvinToHex(l.k) : null;
}

/**
 * Fracción de los lúmenes de ficha que entrega con el ajuste: el brillo y, en luz de color, la
 * pérdida de eficacia frente al blanco (≈ la mitad).
 */
export function lumenFactor(it: Pick<Placed, 'light'>): number {
  const l = it.light;
  if (!l) return 1;
  return Math.max(0, Math.min(1, l.dim ?? 1)) * (l.rgb ? 0.5 : 1);
}

export const lightOf = (id: string) => isLight(product(id));
