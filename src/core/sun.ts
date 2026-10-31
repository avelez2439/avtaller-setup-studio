import type { AppState } from './types';

/**
 * Posición del sol según latitud, día del año y hora solar (declinación de Cooper y ángulo horario).
 * La hora es la solar: en Colombia difiere de la del reloj en minutos, suficiente para diseñar.
 * El cuarto se orienta con `north`: rumbo (°, desde el norte en el sentido del reloj) hacia el que
 * mira el muro de fondo (−z). 0 = el muro de fondo es el muro norte.
 */

export interface SunSettings { hour: number; day: number; lat: number; north: number }

/** Ciudades de referencia (latitud, °). */
export const CITIES: Record<string, number> = {
  'Medellín': 6.25, 'Bogotá': 4.71, 'Cali': 3.45, 'Barranquilla': 10.96, 'Cartagena': 10.39, 'Bucaramanga': 7.12,
  'Ciudad de México': 19.43, 'Miami': 25.76, 'Madrid': 40.42,
};

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Día del año (1–365) de una fecha. */
export const dayOfYear = (d: Date) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86400000);

export const defaultSun = (): SunSettings => ({ hour: 15, day: dayOfYear(new Date()), lat: CITIES['Medellín'], north: 0 });

export const sunOf = (s: Pick<AppState, 'sun'>): SunSettings => ({ ...defaultSun(), ...(s.sun ?? {}) });

/** Elevación y azimut (rumbo desde el norte, sentido del reloj) del sol, en grados. */
export function sunPosition(lat: number, day: number, hour: number): { el: number; az: number } {
  const decl = rad(23.44) * Math.sin((2 * Math.PI * (284 + day)) / 365);
  const H = rad(15 * (hour - 12));
  const L = rad(lat);
  const sinEl = Math.sin(L) * Math.sin(decl) + Math.cos(L) * Math.cos(decl) * Math.cos(H);
  const el = deg(Math.asin(Math.max(-1, Math.min(1, sinEl))));
  // Azimut desde el sur hacia el oeste; luego se pasa a rumbo desde el norte.
  const azS = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(L) - Math.tan(decl) * Math.cos(L));
  const az = (deg(azS) + 180 + 360) % 360;
  return { el, az };
}

/** Dirección hacia el sol en ejes del cuarto (x a la derecha, y arriba, z hacia el frente). */
export function sunVector(sun: SunSettings): { x: number; y: number; z: number; el: number; az: number } {
  const { el, az } = sunPosition(sun.lat, sun.day, sun.hour);
  const th = rad(az - sun.north);
  const c = Math.cos(rad(el));
  return { x: Math.sin(th) * c, y: Math.sin(rad(el)), z: -Math.cos(th) * c, el, az };
}

/** Cuánta luz de día hay (0 de noche, 1 con el sol alto); el cielo nublado aporta aun con sol bajo. */
export function dayFactor(el: number): number {
  if (el <= -6) return 0;
  if (el <= 0) return 0.08 * (1 + el / 6);
  return Math.min(1, 0.08 + 0.92 * Math.sin(rad(Math.min(el, 50))) / Math.sin(rad(50)));
}

/** Temperatura de color del sol (K): rojizo al amanecer y al atardecer, blanco cálido al mediodía. */
export const sunKelvin = (el: number) => 2000 + 3500 * Math.min(1, Math.max(0, el) / 40);

/** Hora en texto (p. ej. 15.5 → "3:30 p. m."). */
export function hourText(h: number): string {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  const h12 = ((hh + 11) % 12) + 1;
  return `${h12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'a. m.' : 'p. m.'}`;
}
