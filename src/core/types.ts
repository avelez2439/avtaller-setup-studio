export type FamKey =
  | 'mob' | 'sil' | 'pan' | 'sop' | 'per' | 'esc' | 'aud' | 'vid'
  | 'ilu' | 'acu' | 'cli' | 'ene' | 'alm' | 'aca' | 'arq';

export type Kind =
  | 'desk' | 'cockpit' | 'chair' | 'monitor' | 'arm' | 'speaker' | 'cam' | 'mic'
  | 'lightbar' | 'led' | 'ceil' | 'lamp' | 'panel' | 'acport' | 'split' | 'fan'
  | 'ups' | 'tray' | 'tower' | 'shelf' | 'rug' | 'molding'
  // Poltrona o sillón de lectura (no es la silla del puesto de trabajo)
  | 'armchair'
  // Accesorios sobre el escritorio
  | 'keyboard' | 'mouse' | 'deskmat' | 'desklamp' | 'riser' | 'backlight' | 'charger' | 'organizer' | 'plant' | 'gadget' | 'spkstand'
  // Decoración de muro (tableros, repisas, lámparas de pared)
  | 'walldecor' | 'printer'
  // Vanos en los muros: puertas, ventanas y puertas-ventana
  | 'opening'
  // Plantas grandes de piso
  | 'floorplant';

/** Dónde vive el objeto: piso, sobre el escritorio/cockpit, en un muro o en el cielo raso. */
export type Mount = 'floor' | 'desk' | 'wall' | 'ceiling';
export type Tier = 'Entrada' | 'Media' | 'Premium' | 'AV Taller' | 'Cliente';
/** Muros del cuarto: fondo (−z), izquierdo (−x), derecho (+x) y frontal (+z). */
export type Wall = 'back' | 'left' | 'right' | 'front';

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
  /** [ancho x, fondo z, alto y] en metros, para objetos de piso y accesorios de escritorio. */
  dims?: [number, number, number];
  kg?: number;
  W?: number;
  // Escritorios y cockpits
  load?: number;
  lift?: boolean;
  /** Listones en WPC (compuesto de madera y plástico) en lugar de madera. */
  wpc?: boolean;
  /** Ventana: altura del antepecho (borde inferior) por defecto (m). */
  sill?: number;
  /** Mueble a medida: rango de largo y fondo que se puede pedir (m). */
  custom?: { w: [number, number]; d: [number, number] };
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
  style?: 'foam' | 'slat' | 'hex' | 'groove' | 'grid' | 'lib' | 'alex' | 'fjallbo' | 'eket' | 'poster' | 'aquarium' | 'downlight' | 'orient' | 'trimless' | 'washer' | 'track' | 'rugBorder' | 'rugStripe' | 'rugJute' | 'rugShag' | 'rugPlain' | 'chairmat' | 'strip' | 'deskstrip' | 'go' | 'fado' | 'streamdeck' | 'headphones' | 'monstera' | 'ficus' | 'vestaboard' | 'wallshelf' | 'donut' | 'steel' | 'float' | 'drawers' | 'laser' | 'mfp' | 'tank' | 'door' | 'window' | 'french' | 'slider';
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
  /** Accesorio de escritorio movido a mano: posición local sobre el tablero (m) y giro (°). */
  lx?: number;
  lz?: number;
  lrot?: number;
  /** Panel de muro recortado: ancho, alto y altura del borde inferior (m). */
  pw?: number;
  ph?: number;
  y?: number;
  /** Parlantes ubicados a mano: posición local sobre el tablero (m) del izquierdo y del derecho. */
  spL?: [number, number];
  spR?: [number, number];
  /** Giro a mano de cada parlante respecto a la dirección del oído (°). */
  spLr?: number;
  spRr?: number;
  /**
   * Escritorio con pantallas ubicadas a mano (cadena con bisagras): centro (m, local) y giro (°)
   * de la pantalla ancla, y el ángulo de cada bisagra respecto a la vecina hacia el ancla (°).
   */
  chain?: { x: number; z: number; yaw: number; hinges: number[] };
  /** Luz elegida: temperatura de blanco (K), color (#rrggbb, en luminarias de color) y brillo (0–1). */
  light?: { k?: number; rgb?: string; dim?: number };
  /** Ventana: cortina o persiana y cuánto está abierta (0 cerrada, 1 abierta). */
  cover?: CoverKind;
  coverOpen?: number;
  /** Puerta: abre hacia el otro lado (bisagra al lado contrario). */
  flip?: boolean;
  /** Riel magnético: módulos encajados, en orden a lo largo del riel. */
  mods?: TrackMod[];
  /** Decoración de muro: escala respecto al tamaño de catálogo (1 = 100 %). */
  scale?: number;
  /** Accesorio de escritorio sacado a otro mueble o al piso: se ubica como un objeto de piso (x, z, rot). */
  free?: boolean;
  /** Escritorio: altura del tablero elegida a mano (m); vacío = la ergonómica (elevables) o la de fábrica. */
  deskH?: number;
  /** Mueble a medida: largo y fondo elegidos (m). */
  size?: [number, number];
  /** Panel de muro: se apoya sobre el zócalo (por defecto) o arranca desde el piso cortando el zócalo. */
  base?: 'zocalo' | 'piso';
  /** Tono elegido (color principal y secundario, p. ej. madera y fieltro). */
  tone?: string;
  tone2?: string;
  /** Ventana: color o material de la alfajía (aparte del color de la cortina, que usa tone2). */
  sillTone?: string;
}

/** Módulos del riel magnético. */
export type TrackMod = 'spot' | 'line' | 'grid' | 'pend';

/** Cortinas y persianas de una ventana. */
export type CoverKind = 'lino' | 'blackout' | 'enrollable' | 'veneciana';

/** Acabados del techo. */
export type CeilingKind = 'liso' | 'madera' | 'concreto' | 'buna';

/** Muros hacia la cámara: ocultos, cortados a 30 cm o transparentes. */
export type WallView = 'oculto' | 'corte' | 'transparente';

export type Profile = 'sim' | 'gamer' | 'office' | 'studio' | 'moody' | 'creator';
export interface Room { w: number; l: number; h: number }

/** Acabados de piso disponibles. */
export type FloorKind = 'planks' | 'chevron' | 'porc120' | 'porc60' | 'microcement' | 'travertine' | 'concrete' | 'rubber';
/** Acabados del muro de fondo (acento). `plain` = mismo pañete pintado de los demás muros. */
export type AccentKind = 'plain' | 'stone' | 'ledge' | 'brick' | 'formwork' | 'panel' | 'slats' | 'limewash' | 'travertine' | 'microcement';

export interface StyleDef {
  key: string;
  name: string;
  wall: string;
  accent: AccentKind;
  floor: FloorKind;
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
  /** Acabados elegidos por el usuario; vacío = los del estilo. */
  floor?: FloorKind;
  accent?: AccentKind;
  /** Tonos de piso, muro de fondo y muros laterales; vacío = los del estilo. */
  floorTone?: string;
  accentTone?: string;
  wallTone?: string;
  /** Acabado de cada muro (el de fondo usa accent / accentTone); vacío = pañete con la pintura de muros. */
  walls?: Partial<Record<Wall, { kind?: AccentKind; tone?: string }>>;
  /** Color del techo (pintura o madera); vacío = el de referencia. */
  ceilingTone?: string;
  /** Superficie elegida para cambiar su acabado (piso, techo o un muro). */
  selSurface?: 'floor' | 'ceiling' | Wall;
  /** Sol: hora solar, día del año, latitud y orientación del cuarto (rumbo del muro de fondo). */
  sun?: { hour?: number; day?: number; lat?: number; north?: number };
  /** Acabado del techo; vacío = liso. */
  ceiling?: CeilingKind;
  /** Cómo se ven los muros que quedan entre la cámara y el espacio. */
  wallView?: WallView;
  /** Pantalla seleccionada (índice en la cadena de pantallas). */
  selPanel?: number;
  /** Parlante seleccionado del par (−1 izquierdo, 1 derecho). */
  selSide?: -1 | 1;
  /** Fondo de pantalla de los monitores (id de WALLPAPERS); vacío = el del perfil. */
  wallpaper?: string;
  /** Sin zócalo (guardaescobas) en los muros; por defecto sí lleva. */
  noZocalo?: boolean;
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
