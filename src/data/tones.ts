import type { AccentKind, FloorKind, Product } from '../core/types';

/** Tono de acabado: nombre comercial y color de referencia. */
export interface Tone { name: string; c: string }

export const WOOD: Tone[] = [
  { name: 'Roble natural', c: '#b08a62' },
  { name: 'Roble claro', c: '#caa77c' },
  { name: 'Fresno blanqueado', c: '#d9c7aa' },
  { name: 'Roble ahumado', c: '#7d6650' },
  { name: 'Nogal', c: '#6e4c38' },
  { name: 'Roble negro', c: '#2f2925' },
];
/** Iluminación interna de los PC: un solo color, sobrio. */
export const PC_LED: Tone[] = [
  { name: 'Blanco cálido', c: '#ffd2a1' },
  { name: 'Blanco frío', c: '#dfe9ff' },
  { name: 'Azul hielo', c: '#7cc4ff' },
  { name: 'Violeta', c: '#9a74ff' },
  { name: 'Rojo', c: '#ff4a3d' },
  { name: 'Verde menta', c: '#5cf0b0' },
  { name: 'Ámbar', c: '#ff9a3c' },
];
/** Puertas: chapas de madera y lacados. */
export const DOORS: Tone[] = [
  { name: 'Roble natural', c: '#b08a62' },
  { name: 'Roble claro', c: '#caa77c' },
  { name: 'Nogal', c: '#6e4c38' },
  { name: 'Roble negro', c: '#2f2925' },
  { name: 'Lacada blanca', c: '#f1efea' },
  { name: 'Lacada gris', c: '#8f8d88' },
  { name: 'Lacada negra', c: '#1f1f1f' },
];
/** Lacados de puerta: se pintan (sin veta). */
export const DOOR_LACQUER = ['#f1efea', '#8f8d88', '#1f1f1f'];
/** Colores de la cajonera ALEX en IKEA Colombia. */
export const ALEX: Tone[] = [
  { name: 'Blanco', c: '#f1efea' },
  { name: 'Gris oscuro', c: '#45474a' },
  { name: 'Negro', c: '#2a2a2a' },
  { name: 'Efecto roble', c: '#d6c19c' },
];
/** Colores de tapetes por modelo (el primero es el de catálogo). */
export const RUG_TONES: Record<string, Tone[]> = {
  rugStripe: [{ name: 'Negro y hueso', c: '#1e1d1b' }, { name: 'Gris y hueso', c: '#6b6966' }, { name: 'Café y hueso', c: '#7a5a40' }],
  rugJute: [{ name: 'Yute natural', c: '#c4ab82' }, { name: 'Yute oscuro', c: '#8e7350' }],
  rugShag: [{ name: 'Hueso', c: '#ddd5c6' }, { name: 'Beige', c: '#c9b99d' }, { name: 'Gris oscuro', c: '#4a4946' }, { name: 'Verde oliva', c: '#7a7a52' }],
  rugPlain: [{ name: 'Hueso', c: '#e4ddd0' }, { name: 'Gris', c: '#8a8884' }, { name: 'Terracota', c: '#a8583c' }, { name: 'Azul noche', c: '#2f3a4a' }, { name: 'Verde', c: '#5c6b4c' }],
  rugBorder: [{ name: 'Arena', c: '#cfc4b1' }, { name: 'Gris', c: '#8f8b84' }, { name: 'Carbón', c: '#3a3936' }],
};
/** Marcos de los cuadros. */
export const FRAMES: Tone[] = [
  { name: 'Negro', c: '#1b1b1b' },
  { name: 'Roble', c: '#b08a62' },
  { name: 'Blanco', c: '#f1efea' },
];
/** Colores del módulo EKET. */
export const EKET: Tone[] = [
  { name: 'Café efecto nogal', c: '#8a5f3e' },
  { name: 'Blanco', c: '#f2f0eb' },
];
/** Forros Kelinge (pana) de la poltrona DYVLINGE. */
export const KELINGE: Tone[] = [
  { name: 'Kelinge naranja', c: '#ee6200' },
  { name: 'Kelinge beige', c: '#c9bfae' },
  { name: 'Kelinge verde', c: '#1f8a4f' },
];
/** Fieltros, espumas y telas acústicas. */
export const FELT: Tone[] = [
  { name: 'Grafito', c: '#2a2826' },
  { name: 'Gris medio', c: '#6b6966' },
  { name: 'Arena', c: '#c8bca8' },
  { name: 'Terracota', c: '#a35a3e' },
  { name: 'Salvia', c: '#7d8a6e' },
  { name: 'Azul noche', c: '#2f3a4a' },
];
export const PAINT: Tone[] = [
  { name: 'Blanco cálido', c: '#f1ede4' },
  { name: 'Hueso', c: '#e6dccb' },
  { name: 'Greige', c: '#cfc6b8' },
  { name: 'Salvia', c: '#a9b3a0' },
  { name: 'Verde bosque', c: '#4a5a4a' },
  { name: 'Azul petróleo', c: '#3c5560' },
  { name: 'Grafito', c: '#3b3b38' },
  { name: 'Verde carbón', c: '#2f3a33' },
];
export const STONE: Tone[] = [
  { name: 'Travertino claro', c: '#d6cab5' },
  { name: 'Arena', c: '#c4b49a' },
  { name: 'Gris piedra', c: '#a8a39b' },
  { name: 'Grafito', c: '#6a6762' },
];
export const BRICK: Tone[] = [
  { name: 'Rojo tradicional', c: '#9a5841' },
  { name: 'Rosado', c: '#b07a5a' },
  { name: 'Oscuro', c: '#6e4334' },
  { name: 'Blanqueado', c: '#ddd5c8' },
];

export interface ToneSlot {
  key: 'tone' | 'tone2' | 'sillTone';
  label: string;
  list: Tone[];
  /** Además de la lista, se puede escoger cualquier color (selector libre). */
  custom?: boolean;
}

/** Marcos de ventanas y puertas-ventana: colores de perfilería de aluminio y madera. */
export const WINDOW_FRAMES: Tone[] = [
  { name: 'Blanco', c: '#ecebe6' },
  { name: 'Negro mate', c: '#1c1c1c' },
  { name: 'Grafito', c: '#3b3f44' },
  { name: 'Champaña anodizado', c: '#c9b896' },
  { name: 'Bronce', c: '#5b4636' },
  { name: 'Madera roble', c: '#b08a62' },
];
/** Alfajías (antepecho interior de la ventana): piedras, madera o pintadas. */
export const SILLS: Tone[] = [
  { name: 'Piedra clara', c: '#d9d4c9' },
  { name: 'Mármol blanco', c: '#ece9e3' },
  { name: 'Travertino', c: '#d6c7ab' },
  { name: 'Granito negro', c: '#2a2a2a' },
  { name: 'Madera roble', c: '#b08a62' },
];

/** Tonos que se pueden elegir para un producto (vacío si no tiene). */
export function tonesFor(d: Product): ToneSlot[] {
  if (d.kind === 'panel' && d.style === 'slat') return [{ key: 'tone', label: 'Madera', list: WOOD }, { key: 'tone2', label: 'Fondo de fieltro', list: FELT }];
  if (d.kind === 'panel' && d.style === 'hex') return [{ key: 'tone', label: 'Color', list: FELT }, { key: 'tone2', label: 'Hexágonos de acento', list: FELT }];
  if (d.kind === 'panel') return [{ key: 'tone', label: 'Color', list: FELT }];
  if (d.kind === 'molding') return [{ key: 'tone', label: 'Pintura', list: PAINT }];
  if (d.id === 'alex-ruedas') return [{ key: 'tone', label: 'Color', list: ALEX.filter((t) => t.name !== 'Blanco' && t.name !== 'Negro') }];
  if (d.kind === 'rug' && d.style && RUG_TONES[d.style]) return [{ key: 'tone', label: 'Color', list: RUG_TONES[d.style] }];
  // Ventanas y puertas-ventana: marco en cualquier color; la ventana, además, su alfajía.
  if (d.kind === 'opening' && d.style === 'window') return [{ key: 'tone', label: 'Marco', list: WINDOW_FRAMES, custom: true }, { key: 'sillTone', label: 'Alfajía', list: SILLS, custom: true }];
  if (d.kind === 'opening' && (d.style === 'french' || d.style === 'slider' || d.id === 'op-puerta-v')) return [{ key: 'tone', label: 'Marco', list: WINDOW_FRAMES, custom: true }];
  if (d.kind === 'opening' && d.style === 'door') return [{ key: 'tone', label: 'Acabado', list: DOORS, custom: true }];
  if (d.style === 'poster') return [{ key: 'tone', label: 'Marco', list: FRAMES }];
  if (d.kind === 'ceil' && d.style) return [{ key: 'tone', label: d.style === 'track' ? 'Perfil y módulos' : 'Aro', list: [{ name: 'Blanco', c: '#f2f1ec' }, { name: 'Negro', c: '#141414' }] }];
  if (d.kind === 'tower') return [{ key: 'tone', label: 'Iluminación interna', list: PC_LED, custom: true }];
  if (d.style === 'eket') return [{ key: 'tone', label: 'Color', list: EKET }];
  if (d.kind === 'armchair') return [{ key: 'tone', label: 'Forro', list: KELINGE }];
  if (d.style === 'alex') return [{ key: 'tone', label: 'Color', list: ALEX }];
  if (d.kind === 'deskmat') return [{ key: 'tone', label: 'Color', list: FELT }];
  // Piezas AV Taller en madera
  if (d.brand === 'AV Taller' && ['desk', 'riser', 'shelf', 'organizer', 'cockpit'].includes(d.kind)) return [{ key: 'tone', label: 'Madera', list: WOOD }];
  return [];
}

export function floorTones(k: FloorKind): Tone[] {
  if (k === 'planks' || k === 'chevron') return WOOD;
  if (k === 'rubber') return [];
  return STONE;
}

export function accentTones(k: AccentKind): Tone[] {
  switch (k) {
    case 'slats': return WOOD;
    case 'stone': case 'ledge': case 'formwork': case 'travertine': case 'microcement': return STONE;
    case 'brick': return BRICK;
    case 'panel': return FELT;
    default: return PAINT;
  }
}
