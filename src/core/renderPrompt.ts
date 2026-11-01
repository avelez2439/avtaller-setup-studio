import { itemProduct, product } from '../data/catalog';
import { LOOKS } from '../data/looks';
import { TRACK_DEFAULT } from '../data/track';
import { itemInfo } from './exportInfo';
import { CEILINGS, finishesOf, FLOORS, PROFILE_NAMES, styleOf, wallFinish } from '../data/styles';
import { isLight, isRgb } from './color';
import { dayFactor, hourText, sunKelvin, sunOf, sunVector } from './sun';
import type { AccentKind, AppState, CeilingKind, FloorKind, Kind, Placed, Wall } from './types';

/**
 * Prompt para un render con IA de imagen (Nano Banana, GPT Image, Seedream, Magnific…) a partir de
 * una captura de la escena. La captura fija la geometría; el prompt describe acabados, productos,
 * luz y cámara con los datos reales del diseño, y le pide a la IA no mover ni inventar nada.
 * El prompt va en inglés (es como mejor responden estos modelos); el resumen, en español.
 */

export type RenderView = 'iso' | 'eye' | 'walk' | 'plan';
export interface RenderPrompt { prompt: string; negative: string; resumen: string[] }

/* ------------------------------ Colores en palabras ------------------------------ */

function hsl(hex: string): { h: number; s: number; l: number } {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0x808080;
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  if (d < 1e-6) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s, l };
}

/** Nombre aproximado en inglés de un color, con el hex al lado (p. ej. "honey brown (#b08a62)"). */
export function colorWord(hex: string): string {
  const { h, s, l } = hsl(hex);
  let w: string;
  if (s < 0.1 || (s < 0.2 && (l < 0.15 || l > 0.85))) {
    const warm = s >= 0.04 && h >= 15 && h <= 60;
    w = l < 0.1 ? 'black' : l < 0.22 ? 'charcoal' : l < 0.42 ? 'dark gray' : l < 0.62 ? 'mid gray' : l < 0.8 ? 'light gray' : l < 0.92 ? 'off-white' : 'white';
    if (warm && l >= 0.22) w = `warm ${w}`;
  } else if (h >= 15 && h < 50) {
    // Maderas, cueros y tierras.
    w = l > 0.8 ? 'cream' : l > 0.68 ? 'beige' : l > 0.52 ? (s > 0.45 ? 'honey' : 'sand') : l > 0.36 ? 'medium brown' : l > 0.22 ? 'dark brown' : 'espresso';
    if (s > 0.75 && l > 0.35 && l < 0.65) w = h < 30 ? 'burnt orange' : 'amber';
  } else {
    const name = h < 15 || h >= 345 ? 'red' : h < 70 ? 'yellow' : h < 160 ? 'green' : h < 200 ? 'teal' : h < 255 ? 'blue' : h < 290 ? 'purple' : 'pink';
    const tone = l < 0.22 ? 'deep' : l < 0.4 ? 'dark' : l > 0.75 ? 'pale' : l > 0.6 ? 'light' : '';
    const sat = s < 0.3 ? 'muted ' : '';
    w = `${tone ? tone + ' ' : ''}${sat}${name}`;
  }
  return `${w} (${hex.toLowerCase()})`;
}

/* ------------------------------ Acabados ------------------------------ */

const FLOOR_EN: Record<FloorKind, string> = {
  planks: 'wide-plank natural oak flooring with visible grain',
  chevron: 'oak chevron (Hungarian point) parquet',
  porc120: '120 × 120 cm large-format stone-look porcelain tiles with 2 mm joints',
  porc60: '60 × 120 cm cement-look porcelain tiles in one-third offset',
  microcement: 'seamless microcement floor',
  travertine: '120 × 60 cm honed travertine tiles',
  concrete: 'polished concrete floor',
  rubber: 'black sports rubber flooring',
};
const WALL_EN: Record<AccentKind, string> = {
  plain: 'smooth painted plaster',
  stone: 'limestone ashlar blocks',
  ledge: 'stacked natural ledgestone',
  formwork: 'board-formed exposed concrete',
  brick: 'exposed clay brick',
  panel: 'dark grooved wall paneling',
  slats: 'vertical oak slats over black acoustic felt',
  limewash: 'limewash paint with a soft mottled texture',
  travertine: 'travertine cladding',
  microcement: 'microcement',
};
const CEIL_EN: Record<CeilingKind, string> = {
  liso: 'smooth painted ceiling',
  madera: 'wood slat ceiling',
  concreto: 'exposed concrete ceiling',
  buna: 'flat ceiling with only a narrow shadow-gap reveal where it meets the walls, washed by warm indirect light (no dropped soffit, no coffer, no bulkhead)',
};
const WALL_NAME: Record<Wall, string> = { back: 'back wall', left: 'left wall', right: 'right wall', front: 'front wall' };

/* ------------------------------ Objetos ------------------------------ */

const KIND_EN: Record<Kind, string> = {
  desk: 'desk', cockpit: 'sim-racing cockpit', chair: 'office chair', monitor: 'monitor', arm: 'monitor arm', speaker: 'speakers',
  cam: 'webcam', mic: 'microphone on boom arm', lightbar: 'monitor light bar', led: 'LED strip', ceil: 'ceiling light', lamp: 'floor lamp',
  panel: 'acoustic wall panel', acport: 'portable air conditioner', split: 'wall-mounted split air conditioner', fan: 'tower fan', ups: 'UPS',
  tray: 'cable tray', tower: 'desktop PC tower', shelf: 'shelving unit', rug: 'rug', molding: 'wall molding', armchair: 'lounge armchair',
  keyboard: 'keyboard', mouse: 'mouse', deskmat: 'desk mat', desklamp: 'desk lamp', riser: 'monitor riser shelf', backlight: 'monitor backlight',
  charger: 'charging stand', organizer: 'desk organizer', plant: 'small potted plant', gadget: 'desk gadget', spkstand: 'speaker stands',
  walldecor: 'wall piece', printer: 'printer', opening: 'opening', floorplant: 'large potted floor plant',
};

const TRACK_EN: Record<string, string> = { spot: 'adjustable 24° cylindrical spot', line: '30 cm diffused linear module', grid: '6-light anti-glare grille', pend: 'cylindrical pendant' };
const cm = (m: number) => Math.round(m * 100);

/** Medidas reales en cm (ancho × fondo × alto), de la ficha o del objeto a medida. */
function sizeOf(s: Pick<AppState, 'room'>, it: Placed): string {
  const e = itemInfo(s, it).extras;
  if (typeof e.ancho_m !== 'number' || typeof e.alto_m !== 'number') return '';
  const d = itemProduct(it);
  if (d.mount === 'wall') return `${cm(e.ancho_m)} × ${cm(e.alto_m as number)} cm`;
  // Tapetes y tapetes de escritorio: solo planta (el alto de 1 cm no aporta).
  if ((e.alto_m as number) < 0.02) return `${cm(e.ancho_m)} × ${cm(e.fondo_m as number)} cm`;
  return `${cm(e.ancho_m)} × ${cm(e.fondo_m as number)} × ${cm(e.alto_m as number)} cm, W × D × H`;
}

/**
 * Un objeto como lo necesita la IA: producto real (marca y modelo), rasgos que lo identifican,
 * medidas reales y el tono elegido. Ej.: "IKEA DYVLINGE swivel armchair (73 × 81 × 83 cm):
 * low lounge armchair in button-tufted Kelinge corduroy…, color burnt orange (#ee6200)".
 */
export function itemPhrase(it: Placed, s: Pick<AppState, 'room'> = { room: { w: 4, l: 4, h: 2.6 } }): string {
  const d = itemProduct(it);
  const [name, look] = LOOKS[it.id] ?? [modelOf(it), KIND_EN[d.kind]];
  const size = sizeOf(s, it);
  const parts = [`${name}${size ? ` (${size})` : ''}: ${look}`];
  if (it.tone) parts.push(`color ${colorWord(it.tone)}`);
  if (it.tone2 && d.kind !== 'opening') parts.push(`secondary color ${colorWord(it.tone2)}`);
  if (d.style === 'track') {
    const mods = it.mods ?? TRACK_DEFAULT[it.id] ?? [];
    if (mods.length) parts.push(`fitted with ${grouped(mods.map((m) => TRACK_EN[m] ?? m)).join(', ')}`);
  }
  return parts.join(', ');
}

/** Nombre del producto real (sin repetir la marca ni nombrar marcas genéricas). */
export function modelOf(it: Placed): string {
  const l = LOOKS[it.id];
  if (l) return l[0];
  const d = itemProduct(it);
  const last = d.brand.split(' ').pop()?.toLowerCase() ?? '';
  const skip = !d.brand || ['Genérico', 'Cliente'].includes(d.brand) || d.name.toLowerCase().startsWith(d.brand.toLowerCase()) || (!!last && d.name.toLowerCase().startsWith(last));
  return skip ? d.name : `${d.brand} ${d.name}`;
}

/** Agrupa repetidos: "2 × small potted plant: …". */
function grouped(list: string[]): string[] {
  const n = new Map<string, number>();
  list.forEach((x) => n.set(x, (n.get(x) ?? 0) + 1));
  return [...n].map(([x, k]) => (k > 1 ? `${k} × ${x}` : x));
}

/* ------------------------------ Luz ------------------------------ */

const isWindow = (it: Placed) => { const d = product(it.id); return d.kind === 'opening' && (d.style !== 'door' || it.id === 'op-puerta-v'); };

function daylight(s: AppState): { en: string; es: string } {
  const sun = sunOf(s);
  const v = sunVector(sun);
  const windows = s.items.filter(isWindow);
  const where = windows.length ? `through the window on the ${[...new Set(windows.map((w) => WALL_NAME[w.wall as Wall] ?? 'wall'))].join(' and ')}` : '';
  const df = dayFactor(v.el);
  const h = sun.hour;
  if (df < 0.05) return { en: 'Night scene: it is dark outside, the room is lit only by its own fixtures', es: `De noche (${hourText(h)}): solo luz artificial` };
  const moment = v.el < 12 ? (h < 12 ? 'early morning golden light' : 'late afternoon golden-hour light') : h < 11 ? 'soft morning daylight' : h < 14.5 ? 'bright midday daylight' : 'warm afternoon daylight';
  const k = Math.round(sunKelvin(v.el) / 100) * 100;
  const en = windows.length
    ? `${moment[0].toUpperCase()}${moment.slice(1)} (about ${k} K) entering ${where}, with soft realistic sun patches and long gentle shadows on the floor`
    : `${moment[0].toUpperCase()}${moment.slice(1)} (about ${k} K) as soft ambient fill; there is no window in view, so no direct sun patches`;
  return { en, es: `${hourText(h)}, luz de día ${windows.length ? 'por la ventana' : 'ambiente (sin ventana)'} ≈ ${k} K` };
}

function fixtures(s: AppState): string[] {
  const out: string[] = [];
  for (const it of s.items) {
    const d = itemProduct(it);
    if (!isLight(d)) continue;
    const l = it.light;
    const k = l?.k;
    const col = l?.rgb && isRgb(d) ? `${colorWord(l.rgb)} colored light` : k ? `${k} K ${k <= 3200 ? 'warm white' : k <= 4500 ? 'neutral white' : 'cool white'} light` : 'its natural white light';
    const dim = l?.dim != null && l.dim < 0.5 ? ', dimmed low' : '';
    out.push(`${modelOf(it)} glowing with ${col}${dim}`);
  }
  if (s.ceiling === 'buna') out.push('warm indirect cove light along the ceiling reveal');
  return grouped(out);
}

/* ------------------------------ Cámara ------------------------------ */

const CAMERA_EN: Record<RenderView, string> = {
  iso: 'Elevated three-quarter cutaway view of the room (the walls nearest to the camera are removed, like an architectural dollhouse section). Keep exactly this camera height, angle and framing',
  eye: 'Eye-level interior photograph from the seated user\'s point of view at the desk. Keep exactly this camera position, angle and framing',
  walk: 'Standing eye-level interior photograph (about 1.6 m high). Keep exactly this camera position, angle and framing',
  plan: 'Top-down orthographic-like plan view of the room. Keep exactly this top-down framing',
};

/* ------------------------------ Prompt ------------------------------ */

/** Proporción estándar más cercana a la de la captura (los modelos de imagen trabajan con estas). */
export function nearestRatio(w: number, h: number): string {
  const opts = ['1:1', '5:4', '4:3', '3:2', '16:10', '16:9', '21:9', '4:5', '3:4', '2:3', '9:16'];
  const r = w / h;
  let best = opts[0];
  let d = Infinity;
  for (const o of opts) { const [a, b] = o.split(':').map(Number); const e = Math.abs(Math.log(r / (a / b))); if (e < d) { d = e; best = o; } }
  return best;
}

export function buildRenderPrompt(s: AppState, view: RenderView, ratio?: string): RenderPrompt {
  const st = styleOf(s.style);
  const f = finishesOf(s);
  const R = s.room;
  const walls = (['back', 'left', 'right'] as Wall[]).map((w) => ({ w, ...wallFinish(s, w) }));
  const wallTxt = walls.map(({ w, kind, color }) => `${WALL_NAME[w]}: ${WALL_EN[kind]}, ${colorWord(color)}`).join('; ');
  const ceil = s.ceiling ?? 'liso';
  const ceilTxt = `${CEIL_EN[ceil]}${s.ceilingTone ? `, ${colorWord(s.ceilingTone)}` : ''}`;

  const notOpen = s.items.filter((i) => product(i.id).kind !== 'opening');
  const byMount = (m: string) => grouped(notOpen.filter((i) => product(i.id).mount === m && !(product(i.id).mount === 'desk' && i.free)).map((i) => itemPhrase(i, s)));
  const floorItems = grouped(notOpen.filter((i) => product(i.id).mount === 'floor' || i.free).map((i) => itemPhrase(i, s)));
  const deskItems = byMount('desk');
  const wallItems = byMount('wall');
  const ceilItems = byMount('ceiling');
  const openings = grouped(s.items.filter((i) => product(i.id).kind === 'opening').map((it) => {
    const p = itemPhrase(it, s);
    const cover = it.cover ? ` with ${{ lino: 'sheer linen curtains', blackout: 'blackout curtains', enrollable: 'roller blind', veneciana: 'venetian blinds' }[it.cover]}` : '';
    return `${p} on the ${WALL_NAME[it.wall as Wall] ?? 'wall'}${cover}`;
  }));
  const day = daylight(s);
  const lights = fixtures(s);
  const ids = new Set(s.items.map((i) => i.id));
  let keepText = '';
  if (ids.has('wd-vestaboard')) keepText += ' The split-flap board keeps exactly the text "AV TALLER / DISEÑO VIVO".';
  if (s.items.some((i) => product(i.id).style === 'poster')) keepText += ' Framed artworks keep the same photographs and their small engraved brass plaques.';

  const prompt = [
    'Turn the attached image into a photorealistic, professional architectural interior photograph.',
    'STRICT REFERENCE: the attached image is the exact layout. Keep the same room geometry, camera angle and framing, and every object in the same position, size, proportion and count. Do not add, remove, move or resize anything.',
    'REAL PRODUCTS: the 3D models in the reference are simplified. Render each object as the REAL product named below, with its true design, materials, proportions and details (brand and model as listed), while keeping its position and size from the image. Never replace a named product with a generic look-alike.',
    `TEXT AND SCREENS: no added text, logos or watermarks. Screens keep the same image they show.${keepText}`,
    `CAMERA: ${CAMERA_EN[view]}.${ratio ? ` Output aspect ratio ${ratio}, exactly like the reference: do not crop to square or reframe.` : ''} Natural perspective, vertical lines kept straight (tilt-shift look), 24–35 mm lens feel, f/8, sharp throughout.`,
    `ROOM: a ${R.w} × ${R.l} m home office / setup room, ${R.h} m ceiling height. Design language by AV Taller (Medellín): modern and contemporary with subtly reinterpreted classic touches, natural materials (wood, stone, brick), warm, refined and calm.`,
    `FINISHES: floor in ${FLOOR_EN[f.floor]}, ${colorWord(f.floorC)}. ${wallTxt}.${s.noZocalo ? '' : ' Thin painted baseboard.'} Ceiling: ${ceilTxt}. Materials must look real: true wood grain and pores, stone texture, fabric weave, soft subtle imperfections, correct scale of planks, tiles and slats.`,
    floorItems.length ? `FURNITURE: ${floorItems.join('; ')}.` : '',
    deskItems.length ? `ON THE DESK: ${deskItems.join('; ')}. Tidy cable management.` : '',
    wallItems.length ? `ON THE WALLS: ${wallItems.join('; ')}.` : '',
    ceilItems.length ? `CEILING FIXTURES: ${ceilItems.join('; ')}.` : '',
    openings.length ? `OPENINGS: ${openings.join('; ')}.` : '',
    `LIGHT: ${day.en}.${lights.length ? ` Artificial lights on: ${lights.join('; ')}.` : ''} Physically correct global illumination, soft contact shadows, gentle bounce light, balanced exposure with no blown highlights; light sources glow softly without lens flares.`,
    `STYLE: high-end editorial interior photography (Architectural Digest, Dezeen), color palette driven by the real finishes (${st.name}), clean composition, no people.`,
  ].filter(Boolean).join('\n\n');

  const negative = 'cartoon, CGI look, plastic materials, oversaturated colors, distorted perspective, warped lines, extra furniture, missing objects, duplicated objects, changed layout, cropped or reframed image, invented ceiling soffits, generic look-alike products, text, logos, watermark, people, clutter, blurry, low resolution';

  const resumen = [
    `Perfil ${PROFILE_NAMES[s.profile]} · estilo ${st.name} · cuarto ${R.w} × ${R.l} × ${R.h} m`,
    `Piso: ${FLOORS[f.floor].name} ${f.floorC} · techo: ${CEILINGS[ceil].name}`,
    `${s.items.length} objetos con producto real, rasgos y medidas`,
    ...(ratio ? [`Formato de salida: ${ratio} (igual a la captura)`] : []),
    `Luz: ${day.es}${lights.length ? ` + ${lights.length} luminaria(s)` : ''}`,
  ];
  return { prompt, negative, resumen };
}
