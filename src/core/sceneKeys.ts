import { product } from '../data/catalog';
import { isOpening, isPanel, toFloor } from './walls';
import { elevOf } from './layout';
import type { Rig } from './rig';
import type { AppState } from './types';

/**
 * Fichas de la escena para reconstruirla por partes (como el LiveSync de D5): cada objeto 3D se
 * identifica con un texto que resume todo lo que influye en su forma. Si la ficha no cambió, la
 * escena reutiliza lo que ya estaba construido; si cambió, rehace solo eso.
 */

/** Lo que afecta a todos: estilo, fondo de pantalla, medidas y techo del cuarto. */
const globalKey = (s: AppState) => JSON.stringify([s.style, s.wallpaper ?? '', s.room, s.ceiling ?? '']);

/** Piezas de muro que cambian el cuarto: vanos (cortan el muro) y paneles o muebles que cortan el zócalo. */
function cutsRoom(id: string): boolean {
  const d = product(id);
  return isOpening(d) || isPanel(d) || toFloor(d);
}

/** Ficha del cuarto: medidas, acabados y lo que perfora o recorta sus muros. */
export function roomKey(s: AppState): string {
  const cuts = s.items.filter((i) => i.wall && cutsRoom(i.id)).map((i) => [i.uid, i.id, i.wall, i.w, i.y, i.pw, i.ph, i.base]);
  return JSON.stringify([
    s.room, s.style, s.floor ?? '', s.accent ?? '', s.floorTone ?? '', s.accentTone ?? '', s.wallTone ?? '',
    s.walls ?? {}, s.ceiling ?? '', s.ceilingTone ?? '', !!s.noZocalo, cuts,
  ]);
}

/**
 * Ficha de cada objeto que tiene construcción propia (uid → ficha). Los accesorios que van sobre
 * el escritorio se construyen con él: cambian la ficha del escritorio (vía el rig), no tienen una aparte.
 */
export function itemKeys(s: AppState, rig: Rig | null): Map<number, string> {
  const g = globalKey(s);
  // El escritorio se arma con su rig y con todo lo que va encima (brazos, accesorios), que se lee de la lista.
  const rigKey = rig ? JSON.stringify([rig, s.items.filter((i) => product(i.id).mount === 'desk' && !i.free)]) : '';
  const out = new Map<number, string>();
  const room = roomKey(s);
  let noRig = 0;
  for (const it of s.items) {
    const d = product(it.id);
    const own = JSON.stringify(it);
    if (it.free && d.mount === 'desk') out.set(it.uid, `libre|${g}|${own}|${elevOf(s, it)}`);
    else if (d.mount === 'floor') {
      const host = rig?.host === it;
      out.set(it.uid, `piso|${g}|${own}|${host ? rigKey : elevOf(s, it)}|${d.kind === 'chair' && rig?.isDesk ? rig.seatH : ''}`);
    } else if (d.mount === 'wall') out.set(it.uid, `muro|${g}|${room}|${own}`);
    else if (d.mount === 'ceiling') out.set(it.uid, `techo|${g}|${own}`);
    else if (d.mount === 'desk' && !rig) out.set(it.uid, `sin-escritorio|${g}|${noRig++}`);
  }
  return out;
}
