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
  /** Precio local en pesos colombianos (tienda en Colombia), si existe. */
  cop?: number;
  /** Variante de modelo 3D. */
  look?: DeskLook | ChairLook;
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
  /** Rango de altura del tablero (m) en escritorios elevables. */
  hMin?: number;
  hMax?: number;
  /** Espesor del tablero (m). */
  top?: number;
  stand?: boolean;
  torque?: number;
  // Sillas
  /** Rango de altura del asiento (m). */
  seatMin?: number;
  seatMax?: number;
  // Pantallas
  diag?: number;
  ar?: number;
  n?: number;
  vesa?: number;
  /** Radio de curvatura (m): 1,0 = 1000R. Ausente = plana. */
  curve?: number;
  /** Ancho y alto reales del cuerpo sin base (m), si se conocen. */
  bodyW?: number;
  bodyH?: number;
  /** Espesor del cuerpo (m). */
  bodyD?: number;
  /** Rango de altura del borde inferior sobre el escritorio con su base (m). */
  standMin?: number;
  standMax?: number;
  // Brazos
  arms?: number;
  min?: number;
  max?: number;
  vesas?: number[];
  /** Alcance horizontal máximo del brazo (m). */
  reach?: number;
  /** Altura máxima del borde inferior de la pantalla sobre el escritorio (m). */
  liftMax?: number;
  // Audio
  sz?: number;
  /** Medidas reales del parlante [ancho, fondo, alto] (m). */
  spk?: [number, number, number];
  /** Distancia mínima recomendada al muro posterior (m). */
  wallGap?: number;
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
  /** Absorción por banda 125–4000 Hz. */
  bands?: number[];
  // Clima y energía
  btu?: number;
  va?: number;
  wcap?: number;
}

/** Variantes de escritorio: marco en escalera, paneles con cajón, marco metálico con gabinete, cuatro patas. */
export interface DeskLook { type: 'ladder' | 'panels' | 'cabinet' | 'legs4'; top: string; frame: string; mesh?: boolean }

/** Variantes de silla: tipo de respaldo, cabecero, color y acabado de la base. */
export interface ChairLook { back: 'mesh' | 'fabric' | 'leather' | 'tufted'; head?: boolean; color: string; base?: 'black' | 'chrome'; frame?: string }

export interface Placed {
  uid: number;
  id: string;
  x: number;
  z: number;
  /** Rotación en grados (sentido antihorario visto desde arriba). 0 = frente hacia +z. */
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
  /** Estatura del usuario (cm), base de la ergonomía. */
  stature: number;
  /** Imán: posiciones cada 5 cm y giros cada 15°. */
  snap: boolean;
  /** Mostrar cotas en 3D. */
  dims: boolean;
  quality: 'alta' | 'rapida';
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
  /** RT60 medio (500–1000 Hz). */
  rt: number;
  rtTarget: number;
  /** RT60 por banda de octava 125–4000 Hz. */
  rtBands: number[];
  lux: number;
  fov?: number;
  free: number;
  /** Distancia ojo–pantalla (m). */
  viewDist?: number;
}
