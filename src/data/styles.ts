import type { AccentKind, AppState, CeilingKind, FloorKind, Placed, Profile, Room, StyleDef, Wall } from '../core/types';

export const STYLES: StyleDef[] = [
  { key: 'roble', name: 'Roble y piedra', wall: '#e7e2d6', accent: 'stone', floor: 'planks', floorC: '#a3896c', wood: '#b08a62', metal: '#2a2928', fabric: '#cfc6b8', led: '#ffd3a0' },
  { key: 'nordico', name: 'Nórdico cálido', wall: '#ece7de', accent: 'slats', floor: 'chevron', floorC: '#b39773', wood: '#c4a27a', metal: '#e6e3dd', fabric: '#c9bfb0', led: '#ffd9ae' },
  { key: 'travertino', name: 'Travertino y nogal', wall: '#e8e1d5', accent: 'travertine', floor: 'microcement', floorC: '#b4ada2', wood: '#7a5640', metal: '#2a2826', fabric: '#a99a86', led: '#ffd3a0' },
  { key: 'cal', name: 'Cal y roble ahumado', wall: '#e4dccf', accent: 'limewash', floor: 'planks', floorC: '#7d6650', wood: '#8c6a4c', metal: '#1f1e1c', fabric: '#b9ad9c', led: '#ffcf9a' },
  { key: 'moody', name: 'Urbano oscuro', wall: '#2f3a33', accent: 'plain', floor: 'planks', floorC: '#6b5340', wood: '#6e4c38', metal: '#1a1a1a', fabric: '#3a3a37', led: '#ffc48a' },
  { key: 'ladrillo', name: 'Ladrillo industrial', wall: '#d6d1c8', accent: 'brick', floor: 'concrete', floorC: '#8f8c86', wood: '#8a5e3c', metal: '#1c1c1b', fabric: '#4b4a47', led: '#ffae6a' },
  { key: 'minimal', name: 'Minimal claro', wall: '#f1efe9', accent: 'plain', floor: 'planks', floorC: '#d2c2a5', wood: '#c9ae86', metal: '#e4e2dc', fabric: '#9da29e', led: '#e6eeff' },
  { key: 'motor', name: 'Motorsport', wall: '#3b3b38', accent: 'panel', floor: 'rubber', floorC: '#2a2a28', wood: '#6e4a30', metal: '#151514', fabric: '#1f1f1e', led: '#d97757' },
];

/** Acabados de piso: nombre, color de referencia y reflectancia aproximada. */
export const FLOORS: Record<FloorKind, { name: string; color: string; rho: number }> = {
  planks: { name: 'Duela de roble', color: '#a3896c', rho: 0.3 },
  chevron: { name: 'Espiga húngara en roble', color: '#b39773', rho: 0.33 },
  porc120: { name: 'Porcelanato 120 × 120 tipo piedra', color: '#cfc8bb', rho: 0.5 },
  porc60: { name: 'Porcelanato 60 × 120 tipo cemento', color: '#a8a49c', rho: 0.38 },
  microcement: { name: 'Microcemento', color: '#b4ada2', rho: 0.4 },
  travertine: { name: 'Travertino 120 × 60', color: '#d6cab5', rho: 0.5 },
  concrete: { name: 'Concreto pulido', color: '#8f8c86', rho: 0.25 },
  rubber: { name: 'Caucho deportivo', color: '#2a2a28', rho: 0.06 },
};

/**
 * Acabados del techo: nombre, reflectancia aproximada, luz indirecta perimetral (lm por metro)
 * y cuánto baja la cara inferior respecto a la altura del cuarto (m), para colgar las lámparas.
 */
export const CEILINGS: Record<CeilingKind, { name: string; rho: number; coveLm: number; drop: number }> = {
  liso: { name: 'Liso en yeso pintado', rho: 0.8, coveLm: 0, drop: 0 },
  madera: { name: 'Listones de madera', rho: 0.35, coveLm: 0, drop: 0.02 },
  concreto: { name: 'Concreto a la vista', rho: 0.3, coveLm: 0, drop: 0 },
  buna: { name: 'Cielo con buña perimetral y luz indirecta', rho: 0.8, coveLm: 350, drop: 0.12 },
};

/** Acabados del muro de fondo. */
export const ACCENTS: Record<AccentKind, { name: string; color: string }> = {
  plain: { name: 'Pañete pintado', color: '' },
  stone: { name: 'Caliza en sillares', color: '#cfc6b4' },
  ledge: { name: 'Piedra laja apilada', color: '#8f8879' },
  formwork: { name: 'Concreto a la vista con tableros', color: '#a39f98' },
  brick: { name: 'Ladrillo a la vista', color: '#9a5841' },
  panel: { name: 'Panel ranurado oscuro', color: '#3a3633' },
  slats: { name: 'Listones de roble sobre fieltro', color: '#b08a62' },
  limewash: { name: 'Pintura a la cal', color: '#d6ccbc' },
  travertine: { name: 'Enchape en travertino', color: '#d6cab5' },
  microcement: { name: 'Microcemento', color: '#b4ada2' },
};

export interface Finishes { floor: FloorKind; floorC: string; accent: AccentKind; accentC: string; wallC: string }

/** Acabados efectivos: los que eligió el usuario (tipo y tono) o, si no, los del estilo. */
export function finishesOf(s: Pick<AppState, 'style' | 'floor' | 'accent' | 'floorTone' | 'accentTone' | 'wallTone'>): Finishes {
  const st = styleOf(s.style);
  const floor = s.floor ?? st.floor;
  const accent = s.accent ?? st.accent;
  const wallC = s.wallTone ?? st.wall;
  return {
    floor,
    floorC: s.floorTone ?? (floor === st.floor ? st.floorC : FLOORS[floor].color),
    accent,
    accentC: s.accentTone ?? (accent === 'plain' ? wallC : ACCENTS[accent].color),
    wallC,
  };
}

/** Acabado y color de un muro: el de fondo con el acento del estilo; los demás, pañete pintado. */
export function wallFinish(s: Pick<AppState, 'style' | 'floor' | 'accent' | 'floorTone' | 'accentTone' | 'wallTone' | 'walls'>, w: Wall): { kind: AccentKind; color: string } {
  const f = finishesOf(s);
  if (w === 'back') return { kind: f.accent, color: f.accentC };
  const o = s.walls?.[w];
  const kind = o?.kind ?? 'plain';
  return { kind, color: o?.tone ?? (kind === 'plain' ? f.wallC : ACCENTS[kind].color) };
}

export function styleOf(key: string): StyleDef {
  return STYLES.find((s) => s.key === key) ?? STYLES[0];
}

/** Objeto de un perfil: solo el id, o el id con medidas, altura, tono o muro ya definidos. */
export type PresetItem = string | (Partial<Omit<Placed, 'uid' | 'id'>> & { id: string });
export interface Preset { style: string; room: Room; items: PresetItem[] }

export const PRESETS: Record<Profile, Preset> = {
  sim: {
    style: 'motor', room: { w: 3.6, l: 4.2, h: 2.5 },
    items: ['cock-avt', 'mon-triple', 'acu-avt', 'rug', 'ac-split', 'ceil-led', 'led-govee', 'tower', 'ups-apc'],
  },
  gamer: {
    style: 'ladrillo', room: { w: 3.4, l: 3.8, h: 2.5 },
    items: ['desk-avt', 'ch-marsail', 'mon-34', 'arm-huanuo', 'kb-q1max', 'ms-mx3s', 'mat-oaky', 'spk-creative', 'cam-logi', 'mic-fifine', 'bar-quntis', 'led-govee', 'ceil-led', 'acu-tonor', 'kallax', 'tower', 'fan-tower'],
  },
  office: {
    style: 'roble', room: { w: 3.6, l: 4.0, h: 2.6 },
    items: ['desk-uplift', 'ch-aeron', 'mon-27', 'mon-27', 'arm-huanuo', 'kb-mxkeys', 'ms-mx3s', 'mat-orbit', 'cam-logi', 'bar-benq', 'spk-kef', 'org-avt', 'ceil-led', 'lamp-floor', 'lib-avt', 'rug', 'molding', 'ac-split'],
  },
  /**
   * Setup "Moody Urban Jungle" de Mattia Di Lisio (@matdilisio) en Tenerife, según el caso
   * publicado por BALOLO y las fichas de matdilisio.com: cuarto de 1,9 × 3 m con muros oscuros,
   * KARLBY en nogal sobre base UPPSPEL, Steelcase Gesture, LG UltraGear 45" curvo y Studio Display
   * sobre el Setup Cockpit, desk pad de cuero, Mode SixtyFive, MX Master 3S, ScreenBar Halo,
   * Edifier QR65 sobre soportes de nogal, Stream Deck, soporte de audífonos en nogal, paneles de
   * listones de nogal detrás del escritorio y plantas grandes.
   */
  moody: {
    style: 'moody', room: { w: 3.0, l: 1.9, h: 2.5 },
    items: [
      { id: 'acu-wvh', pw: 2.0, ph: 2.4, y: 0, base: 'piso' },
      'desk-karlby', 'ch-gesture', 'mon-lg45', 'mon-studio-h', 'riser-balolo', 'mat-balolo', 'kb-mode', 'ms-mx3s',
      'bar-halo', 'hue-desk', 'spk-edifier', 'stand-spk-balolo', 'gd-streamdeck', 'gd-headphones',
      'plant-desk', 'plant-monstera', 'plant-ficus', 'rug',
    ],
  },
  /**
   * Setup actual de @matdilisio según matdilisio.com: escritorio Grovemade en nogal macizo,
   * Meirro 32" 6K en brazo BenQ, Lofree Hyzen, ScreenBar Halo 2, parlantes Kanto, Vestaboard
   * sobre la pantalla, repisa con libros, lámpara dona VARMBLIXT y FADO. Los muros y el tamaño
   * del cuarto no están publicados: se usa la paleta oscura del perfil anterior.
   */
  creator: {
    style: 'moody', room: { w: 3.2, l: 2.8, h: 2.5 },
    items: [
      'desk-grove', 'ch-gesture', 'mon-meirro', 'arm-benq', 'kb-hyzen', 'ms-mx3s', 'mat-balolo', 'bar-halo2',
      'spk-kanto', 'gd-headphones', 'lamp-fado', 'plant-desk',
      { id: 'wd-vestaboard', w: 0, y: 1.42 }, { id: 'wd-shelf', w: 0.95, y: 1.3 }, { id: 'wd-donut', w: -0.95, y: 1.35 },
      { id: 'acu-wvh', wall: 'left', w: 0.2, pw: 1.2, ph: 2.4, y: 0, base: 'piso' },
      'plant-monstera', 'rug',
    ],
  },
  studio: {
    style: 'nordico', room: { w: 3.4, l: 3.8, h: 2.6 },
    items: ['desk-avt', 'ch-embody', 'mon-s9', 'riser-avt', 'kb-mxkeys', 'ms-mx3s', 'mat-grove', 'bar-halo', 'hue-play', 'spk-a2', 'lamp-type75', 'plant-desk', 'chg-nomad', 'ceil-led', 'lib-avt', 'rug'],
  },
};

export const PROFILE_NAMES: Record<Profile, string> = { sim: 'Simracing', gamer: 'Gamer', office: 'Oficina', studio: 'Estudio', moody: 'Urbano oscuro', creator: 'Creador' };
