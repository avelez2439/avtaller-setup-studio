import type { TrackMod } from '../core/types';

/**
 * Módulos del riel magnético (48 V, perfil empotrado de 3,5 cm): se encajan a presión en cualquier
 * punto del riel. Lúmenes, consumo y precio estimados por módulo.
 */
export const TRACK_MODS: Record<TrackMod, { name: string; lm: number; W: number; price: number; len: number }> = {
  spot: { name: 'Spot orientable 24°', lm: 650, W: 7, price: 48, len: 0.06 },
  line: { name: 'Lineal difuso 30 cm', lm: 900, W: 10, price: 62, len: 0.3 },
  grid: { name: 'Rejilla antideslumbrante de 6 focos', lm: 1100, W: 12, price: 85, len: 0.22 },
  pend: { name: 'Colgante cilíndrico', lm: 500, W: 6, price: 78, len: 0.08 },
};

/** Módulos de fábrica de cada riel. */
export const TRACK_DEFAULT: Record<string, TrackMod[]> = {
  'track-1': ['spot', 'spot', 'spot'],
  'track-2': ['spot', 'line', 'spot', 'grid'],
};
