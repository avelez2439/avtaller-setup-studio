import { product } from '../data/catalog';
import { finishesOf, wallFinish } from '../data/styles';
import { COVERS } from '../data/covers';
import { WALLS, wallFrame } from './geometry';
import type { AccentKind, AppState } from './types';
import { coverBox, panelBox } from './walls';

/** Bandas de octava (Hz). */
export const BANDS = [125, 250, 500, 1000, 2000, 4000];

/**
 * Coeficientes de absorción típicos de tablas de acústica arquitectónica, por banda.
 * Son valores de referencia; un diseño acústico usa los datos de ensayo del fabricante.
 */
export const ALPHA = {
  plaster: [0.01, 0.02, 0.02, 0.03, 0.04, 0.05], // pañete sobre mampostería
  brick: [0.03, 0.03, 0.03, 0.04, 0.05, 0.07], // ladrillo a la vista
  stone: [0.02, 0.02, 0.03, 0.04, 0.05, 0.05],
  woodPanel: [0.28, 0.22, 0.17, 0.09, 0.1, 0.11], // enchape de madera sobre bastidor
  drywall: [0.29, 0.1, 0.05, 0.04, 0.07, 0.09], // cielo en drywall
  woodFloor: [0.04, 0.04, 0.07, 0.06, 0.06, 0.07],
  concrete: [0.01, 0.01, 0.015, 0.02, 0.02, 0.02],
  rubber: [0.04, 0.04, 0.08, 0.12, 0.03, 0.1],
  rug: [0.02, 0.06, 0.14, 0.37, 0.6, 0.65],
  rugShag: [0.08, 0.24, 0.57, 0.69, 0.71, 0.73], // pelo largo sobre piso
  stoneFloor: [0.01, 0.01, 0.01, 0.01, 0.02, 0.02], // piedra pulida o travertino
  slatsFelt: [0.1, 0.35, 0.7, 0.8, 0.7, 0.6], // listones de madera sobre fieltro acústico
};

/** Absorción equivalente por unidad (m² Sabine) de objetos. */
export const UNIT_SABINS = {
  person: [0.25, 0.35, 0.42, 0.46, 0.5, 0.5],
  chair: [0.15, 0.25, 0.3, 0.35, 0.35, 0.35],
  bucket: [0.2, 0.3, 0.4, 0.45, 0.45, 0.45],
  /** Poltrona tapizada (referencia de butacas tapizadas, m² Sabine por unidad). */
  armchair: [0.2, 0.35, 0.5, 0.6, 0.6, 0.6],
};
/** Absorción por m² de frente de una biblioteca llena de libros. */
export const BOOKS = [0.3, 0.4, 0.4, 0.4, 0.4, 0.4];

const add = (a: number[], b: number[], k = 1) => a.map((v, i) => v + b[i] * k);

/**
 * Tiempo de reverberación por banda. Usa Sabine y pasa a Eyring cuando la absorción media
 * supera 0,2 (Sabine sobreestima la absorción en cuartos tratados).
 */
export function reverbBands(s: AppState): number[] {
  const R = s.room;
  const f = finishesOf(s);
  const floor = R.w * R.l;

  const V = floor * R.h;
  const S = 2 * floor + 2 * (R.w + R.l) * R.h;

  const floorA = ({ planks: ALPHA.woodFloor, chevron: ALPHA.woodFloor, rubber: ALPHA.rubber, travertine: ALPHA.stoneFloor, porc120: ALPHA.stoneFloor, porc60: ALPHA.stoneFloor, microcement: ALPHA.concrete, concrete: ALPHA.concrete })[f.floor];
  const wallA = (k: AccentKind) => ({ brick: ALPHA.brick, stone: ALPHA.stone, ledge: ALPHA.stone, formwork: ALPHA.concrete, travertine: ALPHA.stone, panel: ALPHA.woodPanel, slats: ALPHA.slatsFelt, microcement: ALPHA.concrete, limewash: ALPHA.plaster, plain: ALPHA.plaster })[k];
  let A = BANDS.map(() => 0);
  A = add(A, floorA, floor);
  A = add(A, ALPHA.drywall, floor);
  // Cada muro con su acabado.
  for (const w of WALLS) A = add(A, wallA(wallFinish(s, w).kind), wallFrame(R, w).len * R.h);
  A = add(A, UNIT_SABINS.person);

  for (const it of s.items) {
    const d = product(it.id);
    if (d.kind === 'chair') A = add(A, UNIT_SABINS.chair);
    if (d.kind === 'armchair') A = add(A, UNIT_SABINS.armchair);
    if (d.kind === 'cockpit') A = add(A, UNIT_SABINS.bucket);
    if (d.kind === 'panel' && d.bands) A = add(A, d.bands.map((b, i) => b - ALPHA.plaster[i]), panelBox(s, it).area);
    if (d.kind === 'rug') A = add(A, (d.style === 'rugShag' ? ALPHA.rugShag : ALPHA.rug).map((b, i) => b - floorA[i]), d.area ?? 0);
    // Cortinas: absorben sobre su área; recogidas a los lados cubren menos.
    const cb = coverBox(s, it);
    if (cb && it.cover) A = add(A, COVERS[it.cover].alpha.map((b, i) => b - ALPHA.plaster[i]), cb.area * (1 - Math.min(1, it.coverOpen ?? 0) * 0.6));
    if (d.kind === 'shelf' && d.dims) A = add(A, BOOKS, d.dims[0] * d.dims[2] * (d.style === 'lib' ? 0.8 : d.style === 'alex' ? 0 : 0.35));
  }

  return A.map((a) => {
    const mean = a / S;
    return mean > 0.2 ? (0.161 * V) / (-S * Math.log(1 - mean)) : (0.161 * V) / a;
  });
}

/** RT60 medio en 500 y 1000 Hz. */
export const midRt = (bands: number[]) => (bands[2] + bands[3]) / 2;
