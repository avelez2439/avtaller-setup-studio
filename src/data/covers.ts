import type { CoverKind } from '../core/types';

/**
 * Cortinas y persianas: precio por m² (estimado, confección e instalación), luz que dejan pasar
 * cerradas, absorción acústica por banda (125–4.000 Hz) y si cuelgan del techo (cortinas) o van
 * dentro del vano (persianas).
 */
export interface CoverDef { name: string; priceM2: number; trans: number; alpha: number[]; color: string; ceiling: boolean }

export const COVERS: Record<CoverKind, CoverDef> = {
  lino: { name: 'Cortina de lino en onda perfecta', priceM2: 45, trans: 0.45, alpha: [0.07, 0.31, 0.49, 0.75, 0.7, 0.6], color: '#e7e0d2', ceiling: true },
  blackout: { name: 'Cortina blackout', priceM2: 38, trans: 0.02, alpha: [0.14, 0.35, 0.55, 0.72, 0.7, 0.65], color: '#5d5853', ceiling: true },
  enrollable: { name: 'Persiana enrollable screen 5 %', priceM2: 30, trans: 0.12, alpha: [0.02, 0.05, 0.1, 0.15, 0.2, 0.2], color: '#cfc9be', ceiling: false },
  veneciana: { name: 'Persiana veneciana en madera de 50 mm', priceM2: 55, trans: 0.25, alpha: [0.05, 0.08, 0.1, 0.12, 0.12, 0.1], color: '#a07a55', ceiling: false },
};
