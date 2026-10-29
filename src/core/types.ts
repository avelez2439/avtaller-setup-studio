export type FamKey =
  | 'mob' | 'sil' | 'pan' | 'sop' | 'aud' | 'vid'
  | 'ilu' | 'acu' | 'cli' | 'ene' | 'alm' | 'aca';

export type Kind =
  | 'desk' | 'cockpit' | 'chair' | 'monitor' | 'arm' | 'speaker' | 'cam' | 'mic'
  | 'lightbar' | 'led' | 'ceil' | 'lamp' | 'panel' | 'acport' | 'split' | 'fan'
  | 'ups' | 'tray' | 'tower' | 'shelf' | 'rug' | 'molding';

/** Dónde vive el objeto: piso, sobre el escritorio/cockpit, en un muro o en el cielo raso. */
export type Mount = 'floor' | 'desk' | 'wall' | 'ceiling';
export type Tier = 'Entrada' | 'Media' | 'Premium' | 'AV Taller' | 'Cliente';
export type Wall = 'back' | 'left';

/** Ficha técnica de un producto. Unidades: m, kg, W, lm, lux, BTU/h, USD. */
export interface Product {
  id: string;
  fam: FamKey;
  kind: Kind;
  name: string;
  brand: string;
  tier: Tier;
  /** Precio de referencia en USD. */
  price: number;
  /** true cuando el precio es estimado (≈) y no viene de una fuente. */
  est?: boolean;
  mount: Mount;
  spec?: string;
  /** Fuente del precio o de los datos (URL). */
  source?: string;
  /** [ancho x, fondo z, alto y] en metros, para objetos de piso. */
  dims?: [number, number, number];
  kg?: number;
  W?: number;
  // Escritorios y cockpits
  load?: number;
  lift?: boolean;
  stand?: boolean;
  torque?: number;
  // Pantallas
  diag?: number;
  ar?: number;
  n?: number;
  vesa?: number;
  // Brazos
  arms?: number;
  min?: number;
  max?: number;
  vesas?: number[];
  // Audio
  sz?: number;
  // Iluminación
  lux?: number;
  lm?: number;
  // Muro
  wall?: Wall;
  style?: 'foam' | 'slat' | 'grid' | 'lib';
  pw?: number;
  ph?: number;
  // Acústica
  area?: number;
  nrc?: number;
  // Clima y energía
  btu?: number;
  va?: number;
  wcap?: number;
}

export interface Placed {
  uid: number;
  id: string;
  x: number;
  z: number;
  /** Rotación en pasos de 90°. */
  rot: number;
  wall?: Wall;
  /** Posición a lo largo del muro (m, desde el centro). */
  w?: number;
  /** Largo dibujado en el muro (lo calcula la escena). */
  len?: number;
}

export type Profile = 'sim' | 'gamer' | 'office';
export interface Room { w: number; l: number; h: number }

export interface StyleDef {
  key: string;
  name: string;
  wall: string;
  accent: 'stone' | 'brick' | 'panel' | null;
  floor: 'planks' | 'concrete' | 'rubber';
  floorC: string;
  wood: string;
  metal: string;
  fabric: string;
  led: string;
}

export interface AppState {
  profile: Profile;
  style: string;
  room: Room;
  items: Placed[];
  sel: number | null;
  uid: number;
  fam: 'all' | FamKey;
  q: string;
  cur: 'USD' | 'COP';
  trm: number;
  tab: 'cat' | 'val' | 'bud';
}

export type Status = 'ok' | 'warn' | 'bad' | 'info';

export interface Rule {
  key: string;
  area: string;
  status: Status;
  title: string;
  value: string;
  detail: string;
}

export interface Metrics {
  watts: number;
  heat: number;
  cap: number;
  rt: number;
  rtTarget: number;
  lux: number;
  fov?: number;
  free: number;
}
