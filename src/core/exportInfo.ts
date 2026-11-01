import { FAMS, itemProduct, product } from '../data/catalog';
import { PROFILE_NAMES } from '../data/styles';
import { dimsOf } from './layout';
import { panelSize } from './rig';
import { isOpening, isPanel, itemPrice, wallBox } from './walls';
import type { AppState, Placed } from './types';

/**
 * Información que acompaña cada objeto al exportar la escena a GLB (glTF 2.0).
 * Va en los "extras" del nodo: Blender la muestra como propiedades, Unreal como metadatos.
 * Todo en metros y USD, con los nombres en español.
 */
export type Extras = Record<string, string | number | boolean>;

const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function itemInfo(s: Pick<AppState, 'room'>, it: Placed): { name: string; extras: Extras } {
  const d = itemProduct(it);
  const base = product(it.id);
  // Medidas reales: muros y vanos por su caja en el muro, pantallas por su diagonal; si no hay dato, no se inventa.
  let size: [number, number, number] | null = null;
  if (base.mount === 'wall' && (isPanel(base) || isOpening(base))) {
    const b = wallBox(s, it);
    size = [b.pw, d.dims?.[1] ?? 0.02, b.ph];
  } else if (d.kind === 'monitor' && d.diag) {
    const p = panelSize(d);
    size = [p.w, d.dims?.[1] ?? 0.03, p.h];
  } else if (d.dims) size = dimsOf(it);
  const extras: Extras = {
    avtaller_id: d.id,
    producto: d.name,
    marca: d.brand,
    familia: FAMS[d.fam],
    montaje: { floor: 'piso', wall: 'muro', desk: 'escritorio', ceiling: 'techo' }[d.mount] ?? d.mount,
    precio_usd: Math.round(itemPrice(s, it)),
    precio_estimado: !!d.est,
  };
  if (size) Object.assign(extras, { ancho_m: r3(size[0]), fondo_m: r3(size[1]), alto_m: r3(size[2]) });
  if (d.source) extras.fuente = d.source;
  if (d.spec) extras.especificacion = d.spec;
  if (it.wall) extras.muro = WALL_NAMES[it.wall] ?? it.wall;
  return { name: d.brand && !d.name.startsWith(d.brand) ? `${d.brand} ${d.name}` : d.name, extras };
}

export const WALL_NAMES: Record<string, string> = { back: 'Muro de fondo', front: 'Muro frontal', left: 'Muro izquierdo', right: 'Muro derecho' };

/** Nombres sin repetir: el segundo "Planta" queda "Planta 2" (Unreal y D5 confunden nombres iguales). */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const k = (seen.get(n) ?? 0) + 1;
    seen.set(n, k);
    return k === 1 ? n : `${n} ${k}`;
  });
}

/** Datos del proyecto en la raíz del archivo. */
export function sceneInfo(s: AppState, version: string, date = new Date()): Extras {
  return {
    estudio: 'AV Taller · Estudio de setups',
    version_app: version,
    fecha: date.toISOString().slice(0, 10),
    perfil: PROFILE_NAMES[s.profile],
    cuarto_ancho_m: s.room.w,
    cuarto_largo_m: s.room.l,
    cuarto_alto_m: s.room.h,
    unidades: 'metros, Y hacia arriba',
    objetos: s.items.length,
  };
}

/** Nombre del archivo: AVTaller-setup-estudio-2026-10-31.glb */
export function exportName(s: Pick<AppState, 'profile'>, ext: string, date = new Date()): string {
  const slug = PROFILE_NAMES[s.profile].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '-');
  return `AVTaller-setup-${slug}-${date.toISOString().slice(0, 10)}.${ext}`;
}
