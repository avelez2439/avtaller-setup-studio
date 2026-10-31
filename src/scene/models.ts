import * as THREE from 'three';
import { itemProduct } from '../data/catalog';
import type { Placed, Product, StyleDef } from '../core/types';
import { lounge, officeChair } from './chairs';
import { deskLamp, lathe, pcFan } from './gear';
import { pointLm } from './fixtures';
import { Books, fillCell, modernPalette } from './decor';
import { fiddleFig, monstera, pot } from './flora';
import { box, cyl, extrude, glow, pbr, plain, profile4080, rbox, roundRect, sphere, tube } from './materials';

/** Contexto para modelar: estilo y alturas que salen del cálculo ergonómico. */
export interface ModelCtx {
  st: StyleDef;
  /** Altura real del tablero (escritorio elevable ajustado a la estatura). */
  deskTop?: number;
  /** Altura del asiento ajustada a la estatura. */
  seatH?: number;
  /** Tono elegido por el usuario (madera de las piezas AV Taller). */
  tone?: string;
}

export function group(uid: number, parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  g.userData.uid = uid;
  parent.add(g);
  return g;
}

/* Paleta de materiales compartidos */
const M = {
  oak: (st: StyleDef, len = 1.6, tone?: string) => pbr('wood', tone ?? st.wood, { rep: [len / 1.2, 0.5], rough: 1, normal: 0.6, clearcoat: 0.18 }),
  walnut: (len = 1.8, tone?: string) => pbr('wood', tone ?? '#6e4c38', { rep: [len / 1.2, 0.5], rough: 1, normal: 0.6, clearcoat: 0.2 }),
  /** Chapa de madera (corte plano con catedrales); vertical = la veta corre a lo alto. */
  veneer: (tone: string, w: number, h: number, vertical = false) => pbr('veneer', tone, { rep: vertical ? [h / 1.2, w / 1.2] : [w / 1.2, h / 1.2], rot: vertical ? Math.PI / 2 : 0, rough: 1, normal: 0.35, clearcoat: 0.35 }),
  alu: () => pbr('brushed', '#b9bcbf', { rep: [1, 1], rough: 1, metal: 1, normal: 0.4 }),
  blackMetal: () => plain('#1d1d1c', { rough: 0.38, metal: 0.6 }),
  powder: (c: string) => plain(c, { rough: 0.55, metal: 0.2 }),
  plastic: (c = '#151515') => plain(c, { rough: 0.45 }),
  gloss: (c = '#101010') => plain(c, { rough: 0.15, clearcoat: 1 }),
  rubber: () => plain('#0c0c0c', { rough: 0.9 }),
  fabric: (c: string) => pbr('fabric', c, { rep: [3, 3], rough: 1, normal: 0.8, sheen: 0.6 }),
  leather: (c: string) => pbr('leather', c, { rep: [2, 2], rough: 1, normal: 0.6, clearcoat: 0.1 }),
  mesh: (c: string) => pbr('fabric', c, { rep: [10, 10], rough: 1, normal: 1.4, opacity: 0.88, side: THREE.DoubleSide }),
  felt: (c = '#1f1f1e') => pbr('felt', c, { rep: [2, 2], rough: 1 }),
};

/* ------------------------------ Escritorios ------------------------------ */
function deskAvt(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, D] = d.dims as number[];
  const H = c.deskTop ?? (d.dims as number[])[2];
  const t = d.top ?? 0.04;
  const oak = M.oak(c.st, W, c.tone);
  rbox(W, t, D, 0.006, oak, 0, H - t / 2, 0, g);
  // Caballetes de madera maciza con patas ahusadas.
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - 0.12);
    rbox(0.07, 0.05, D - 0.08, 0.008, oak, x, H - t - 0.025, 0, g);
    rbox(0.08, 0.04, D - 0.04, 0.01, oak, x, 0.02, 0, g);
    for (const sz of [-1, 1]) {
      const leg = rbox(0.055, H - t - 0.09, 0.055, 0.006, oak, x, (H - t - 0.09) / 2 + 0.04, sz * (D / 2 - 0.12), g);
      leg.rotation.x = sz * 0.05;
    }
    rbox(0.04, 0.05, D - 0.24, 0.006, oak, x, 0.26, 0, g);
  }
  rbox(W - 0.24, 0.05, 0.03, 0.006, oak, 0, 0.26, 0, g);
  // Canal pasacables en fieltro bajo el tablero.
  rbox(W * 0.7, 0.08, 0.12, 0.01, M.felt(), 0, H - t - 0.05, -D / 2 + 0.09, g);
}

/** Tablero de nogal (o el tono elegido) sobre marcos cerrados de acero negro; viga trasera en los largos. */
function deskSteel(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, D] = d.dims as number[];
  const H = c.deskTop ?? (d.dims as number[])[2];
  const t = d.top ?? 0.04;
  rbox(W, t, D, 0.004, M.walnut(W, c.tone), 0, H - t / 2, 0, g);
  const steel = M.powder('#141414');
  const lh = H - t;
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - 0.08);
    // Marco cerrado de 60 × 20 mm: dos montantes, travesaño superior y patín inferior.
    for (const sz of [-1, 1]) rbox(0.02, lh, 0.06, 0.002, steel, x, lh / 2, sz * (D / 2 - 0.07), g);
    rbox(0.02, 0.06, D - 0.08, 0.002, steel, x, lh - 0.03, 0, g);
    rbox(0.02, 0.02, D - 0.08, 0.002, steel, x, 0.01, 0, g);
    for (const sz of [-1, 1]) cyl(0.012, 0.012, 0.006, M.rubber(), x, 0.003, sz * (D / 2 - 0.07), g, 12);
  }
  // Desde 2,6 m una viga trasera evita que el tablero se arquee.
  if (W >= 2.6) rbox(W - 0.2, 0.06, 0.02, 0.002, steel, 0, lh - 0.03, -D / 2 + 0.06, g);
  rbox(Math.min(1.2, W * 0.5), 0.08, 0.12, 0.01, M.felt(), 0, H - t - 0.05, -D / 2 + 0.09, g);
}

/** Tablero flotante anclado al muro: faldón trasero con canaleta y ménsulas ocultas, sin patas. */
function deskFloat(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, D] = d.dims as number[];
  const H = c.deskTop ?? (d.dims as number[])[2];
  const t = d.top ?? 0.05;
  const wood = M.oak(c.st, W, c.tone);
  rbox(W, t, D, 0.004, wood, 0, H - t / 2, 0, g);
  // Faldón con canaleta de cables pegado al muro.
  rbox(W - 0.02, 0.12, 0.02, 0.003, wood, 0, H - t - 0.06, -D / 2 + 0.01, g);
  rbox(W * 0.8, 0.07, 0.1, 0.01, M.felt(), 0, H - t - 0.04, -D / 2 + 0.07, g);
  // Ménsulas de acero escondidas bajo el tablero (se ven solo de cerca).
  const n = Math.max(2, Math.ceil(W / 0.8));
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + 0.1 + (i * (W - 0.2)) / (n - 1);
    rbox(0.012, 0.012, D * 0.7, 0.002, M.powder('#1a1a1a'), x, H - t - 0.006, -D / 2 + D * 0.35, g);
  }
}

/** Tablero sobre dos cajoneras en los extremos (ALEX de IKEA o cajoneras AV Taller). */
function deskDrawers(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, D] = d.dims as number[];
  const H = c.deskTop ?? (d.dims as number[])[2];
  const t = d.top ?? 0.04;
  const ikea = d.brand === 'IKEA';
  rbox(W, t, D, 0.004, ikea ? M.walnut(W, c.tone) : M.oak(c.st, W, c.tone), 0, H - t / 2, 0, g);
  const cw = ikea ? 0.36 : 0.4;
  const cd = Math.min(D - 0.03, ikea ? 0.58 : D - 0.05);
  const ch = H - t;
  const body = ikea ? plain('#efede8', { rough: 0.5 }) : M.oak(c.st, 0.6, c.tone);
  const n = ikea ? 5 : 3;
  const handle = ikea ? plain('#efede8', { rough: 0.5 }) : M.powder('#1c1c1c');
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - cw / 2 - 0.02);
    const z = -D / 2 + cd / 2 + 0.005;
    rbox(cw, ch, cd, 0.003, body, x, ch / 2, z, g);
    // Frentes de cajón con junta de 3 mm.
    const fh = (ch - 0.04) / n;
    for (let k = 0; k < n; k++) {
      const y = 0.03 + fh * (k + 0.5);
      rbox(cw - 0.01, fh - 0.004, 0.012, 0.002, body, x, y, z + cd / 2 + 0.004, g);
      if (ikea) box(cw * 0.5, 0.012, 0.004, plain('#d9d6cf', { rough: 0.6 }), x, y + fh / 2 - 0.02, z + cd / 2 + 0.011, g);
      else rbox(cw * 0.35, 0.01, 0.012, 0.004, handle, x, y + fh * 0.25, z + cd / 2 + 0.016, g);
    }
  }
}

function deskLift(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, D] = d.dims as number[];
  const H = c.deskTop ?? (d.dims as number[])[2];
  const t = d.top ?? 0.025;
  // Tableros en nogal: BALOLO, KARLBY en nogal y Grovemade, todos con base negra.
  const balolo = d.brand === 'BALOLO' || d.brand === 'Grovemade' || d.id === 'desk-karlby';
  const premium = d.brand === 'UPLIFT' || d.brand === 'AV Taller' || balolo;
  const topM = balolo ? M.walnut(W, c.tone) : premium ? M.oak(c.st, W, c.tone) : plain('#e6e1d6', { rough: 0.55 });
  rbox(W, t, D, 0.004, topM, 0, H - t / 2, 0, g);
  const frame = balolo ? M.powder('#161615') : premium ? M.powder(c.st.key === 'minimal' ? '#e9e7e2' : '#1e1e1d') : M.powder('#2b2b2a');
  const legX = W / 2 - 0.16;
  const stageH = (H - t - 0.04) / 3;
  for (const sx of [-1, 1]) {
    const x = sx * legX;
    rbox(0.07, 0.035, D - 0.04, 0.01, frame, x, 0.0175, 0, g); // pie
    rbox(0.08, stageH + 0.02, 0.06, 0.004, frame, x, stageH / 2 + 0.03, 0, g); // columna exterior
    rbox(0.072, stageH + 0.02, 0.052, 0.004, frame, x, stageH * 1.5 + 0.03, 0, g);
    rbox(0.064, stageH, 0.044, 0.004, frame, x, stageH * 2.5 + 0.03, 0, g);
    rbox(0.06, 0.03, D - 0.12, 0.004, frame, x, H - t - 0.015, 0, g); // soporte superior
    for (const sz of [-1, 1]) cyl(0.012, 0.012, 0.01, M.rubber(), x, 0.005, sz * (D / 2 - 0.05), g, 16);
  }
  rbox(2 * legX - 0.08, 0.05, 0.05, 0.004, frame, 0, H - t - 0.035, 0, g); // travesaño
  rbox(0.22, 0.06, 0.1, 0.01, M.plastic('#202020'), 0, H - t - 0.06, 0.05, g); // motor y caja de control
  // Teclado de memoria en el frente derecho.
  rbox(0.12, 0.02, 0.05, 0.006, M.plastic('#1a1a1a'), W / 2 - 0.25, H - t - 0.012, D / 2 - 0.02, g);
  box(0.08, 0.002, 0.012, glow('#9fd0ff', 1.2), W / 2 - 0.25, H - t - 0.001, D / 2 + 0.004, g);
}

/* ------------------------------ Cockpit ------------------------------ */
function profileBar(len: number, m: THREE.Material, g: THREE.Group, x: number, y: number, z: number, axis: 'x' | 'y' | 'z', rotProfile = 0) {
  const mesh = extrude(profile4080(), len, m, g, 0.0008);
  mesh.position.set(x, y, z);
  if (axis === 'x') mesh.rotation.y = Math.PI / 2;
  if (axis === 'y') mesh.rotation.x = Math.PI / 2;
  mesh.rotation.z = rotProfile;
  return mesh;
}

function bucketSeat(g: THREE.Group, z: number, y: number, shell: THREE.Material, insert: THREE.Material) {
  const s = new THREE.Group();
  s.position.set(0, y, z);
  g.add(s);
  // Asiento: base con laterales (bolsters).
  rbox(0.4, 0.08, 0.46, 0.035, insert, 0, 0.05, 0, s);
  for (const sx of [-1, 1]) rbox(0.07, 0.14, 0.46, 0.03, shell, sx * 0.235, 0.07, 0, s);
  rbox(0.54, 0.05, 0.5, 0.02, shell, 0, 0.0, 0.0, s);
  // Respaldo reclinado 22° hacia atrás (+z), carcasa envolvente y orificios para arneses.
  const back = new THREE.Group();
  back.position.set(0, 0.06, 0.24);
  back.rotation.x = 0.38;
  s.add(back);
  rbox(0.36, 0.66, 0.07, 0.03, insert, 0, 0.36, -0.01, back);
  rbox(0.38, 0.72, 0.035, 0.015, shell, 0, 0.37, 0.035, back);
  for (const sx of [-1, 1]) {
    // Alas laterales que envuelven el torso
    const w = rbox(0.12, 0.66, 0.035, 0.015, shell, sx * 0.235, 0.34, 0.0, back);
    w.rotation.y = -sx * 0.55;
    const b = rbox(0.06, 0.42, 0.1, 0.03, insert, sx * 0.2, 0.28, -0.04, back);
    b.rotation.y = -sx * 0.4;
  }
  rbox(0.3, 0.17, 0.05, 0.025, shell, 0, 0.8, 0.03, back);
  for (const sx of [-1, 1]) rbox(0.05, 0.035, 0.05, 0.01, plain('#050505'), sx * 0.08, 0.68, 0.0, back);
}

function cockpit(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, L] = d.dims as number[];
  const avt = d.brand === 'AV Taller';
  const frameM = avt ? M.alu() : d.brand === 'ARES WING' ? M.powder('#1c1c1c') : M.powder('#2a2a29');
  if (avt || d.brand === 'ARES WING') {
    // Chasis de perfil 40×80: largueros, travesaños y columnas.
    for (const sx of [-1, 1]) profileBar(L, frameM, g, sx * (W / 2 - 0.02), 0.04, 0, 'z');
    for (const z of [-L / 2 + 0.02, -L / 2 + 0.42, L / 2 - 0.25]) profileBar(W - 0.08, frameM, g, 0, 0.04, z, 'x', Math.PI / 2);
    for (const sx of [-1, 1]) profileBar(0.6, frameM, g, sx * (W / 2 - 0.06), 0.38, -L / 2 + 0.42, 'y');
    profileBar(W - 0.04, frameM, g, 0, 0.66, -L / 2 + 0.42, 'x', Math.PI / 2);
    if (avt) for (const sx of [-1, 1]) rbox(0.02, 0.28, L * 0.62, 0.006, M.oak(c.st, L, c.tone), sx * (W / 2 + 0.012), 0.18, L * 0.12, g);
  } else {
    // Cockpits plegables: tubo de acero.
    const tm = frameM;
    for (const sx of [-1, 1]) {
      tube([[sx * (W / 2 - 0.05), 0.03, L / 2 - 0.1], [sx * (W / 2 - 0.05), 0.03, -L / 2 + 0.15], [sx * (W / 2 - 0.08), 0.35, -L / 2 + 0.38], [sx * (W / 2 - 0.12), 0.62, -L / 2 + 0.45]], 0.018, tm, g);
    }
    tube([[-(W / 2 - 0.12), 0.62, -L / 2 + 0.45], [W / 2 - 0.12, 0.62, -L / 2 + 0.45]], 0.018, tm, g);
    tube([[-(W / 2 - 0.05), 0.03, -L / 2 + 0.15], [W / 2 - 0.05, 0.03, -L / 2 + 0.15]], 0.016, tm, g);
  }

  // Butaca
  const seatShell = avt ? M.gloss('#141414') : M.plastic('#1a1a1a');
  const seatIn = avt ? M.leather('#5a4232') : M.fabric(c.st.fabric === '#1f1f1e' ? '#2a2a2a' : c.st.fabric);
  bucketSeat(g, L / 2 - 0.42, 0.3, seatShell, seatIn);
  if (avt || d.brand === 'ARES WING') for (const sx of [-1, 1]) box(0.03, 0.2, 0.5, frameM, sx * 0.2, 0.18, L / 2 - 0.42, g);

  // Base directa (direct drive), volante y pedalera
  const wheelZ = -L / 2 + 0.55;
  rbox(0.32, 0.03, 0.26, 0.004, avt ? M.oak(c.st, 0.3, c.tone) : frameM, 0, 0.69, -L / 2 + 0.44, g);
  const base = cyl(0.065, 0.065, 0.2, M.blackMetal(), 0, 0.76, -L / 2 + 0.47, g, 40);
  base.rotation.x = Math.PI / 2 - 0.25;
  for (let i = 0; i < 10; i++) {
    const fin = box(0.004, 0.14, 0.15, M.blackMetal(), 0, 0.76, -L / 2 + 0.47, g);
    fin.rotation.set(0, 0, (i / 10) * Math.PI);
    fin.position.z -= 0.01;
  }
  const wheel = new THREE.Group();
  wheel.position.set(0, 0.8, wheelZ);
  wheel.rotation.x = -0.25;
  g.add(wheel);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.016, 16, 64), M.leather('#151515'));
  rim.castShadow = true;
  wheel.add(rim);
  for (const a of [Math.PI / 2, Math.PI / 2 + (2 * Math.PI) / 3, Math.PI / 2 - (2 * Math.PI) / 3]) {
    const sp = box(0.135, 0.022, 0.012, M.alu(), Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0, wheel);
    sp.rotation.z = a;
  }
  cyl(0.045, 0.045, 0.035, M.plastic('#0f0f0f'), 0, 0, -0.012, wheel, 32).rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) sphere(0.007, glow(i % 2 ? '#d97757' : '#6a9bcc', 0.8), -0.03 + (i % 3) * 0.03, i < 3 ? 0.018 : -0.018, 0.012, wheel);
  // Pedalera
  const pz = -L / 2 + 0.16;
  const plate = rbox(0.42, 0.012, 0.3, 0.004, frameM, 0, 0.2, pz, g);
  plate.rotation.x = 0.35;
  [-0.11, 0, 0.11].forEach((px, i) => {
    const arm = box(0.012, 0.16, 0.02, M.alu(), px, 0.27, pz + 0.03, g);
    arm.rotation.x = 0.55;
    rbox(0.05, 0.085, 0.01, 0.004, M.blackMetal(), px, 0.33, pz + 0.07, g).rotation.x = 0.4;
    cyl(0.01, 0.01, 0.05, glow(['#6a9bcc', '#d97757', '#788c5d'][i], 0.4), px, 0.22, pz - 0.03, g, 12);
  });
}

/* ------------------------------ Sillas ------------------------------ */
function chair(d: Product, g: THREE.Group, c: ModelCtx) {
  const seatH = c.seatH ?? (d.seatMin != null && d.seatMax != null ? (d.seatMin + d.seatMax) / 2 : 0.47);
  officeChair(d, g, seatH, c.st.fabric);
}

/* ------------------------------ Almacenamiento ------------------------------ */
/**
 * ALEX: cuerpo con los cajones embutidos entre los costados y agarradera calada en curva al centro
 * de cada frente. La de 36 × 70 lleva dos cajones bajos arriba y tres altos sobre patas negras; la
 * de ruedas (67 × 66), seis cajones iguales sobre cuatro ruedas.
 */
function alex(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, Dp, H] = d.dims as number[];
  const wheels = d.id === 'alex-ruedas';
  const col = c.tone ?? (wheels ? '#d6c19c' : '#f1efea');
  const oak = col === '#d6c19c';
  const body = oak ? pbr('wood', col, { rep: [0.6, 0.6], rough: 1, normal: 0.3 }) : plain(col, { rough: 0.45 });
  const t = 0.016;
  const foot = wheels ? 0.058 : 0.012;
  const black = plain('#141414', { rough: 0.6 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (W / 2 - 0.045);
    const z = sz * (Dp / 2 - 0.05);
    if (!wheels) { cyl(0.012, 0.012, foot, black, x, foot / 2, z, g, 16); continue; }
    // Rueda giratoria: placa, horquilla y rueda doble.
    cyl(0.022, 0.022, 0.006, black, x, foot - 0.003, z, g, 20);
    box(0.03, 0.02, 0.012, black, x, foot - 0.016, z + 0.008, g);
    for (const dx of [-0.009, 0.009]) {
      const w = cyl(0.021, 0.021, 0.014, plain('#1b1b1b', { rough: 0.5 }), x + dx, 0.021, z + 0.016, g, 24);
      w.rotation.z = Math.PI / 2;
    }
  }
  const y0 = foot;
  const ch = H - foot;
  rbox(W, t, Dp, 0.002, body, 0, y0 + ch - t / 2, 0, g);
  rbox(W, t, Dp, 0.002, body, 0, y0 + t / 2, 0, g);
  for (const sx of [-1, 1]) rbox(t, ch, Dp, 0.002, body, sx * (W / 2 - t / 2), y0 + ch / 2, 0, g);
  // Fondo oscuro entre los frentes (se ve por las juntas y los calados).
  box(W - 2 * t, ch - 2 * t, 0.004, plain('#1a1a1a', { rough: 1 }), 0, y0 + ch / 2, Dp / 2 - 0.03, g);
  // Cajones de abajo hacia arriba: en la de 36 × 70, tres altos (1,4) y dos bajos (1); con ruedas, seis iguales.
  const ratios = wheels ? [1, 1, 1, 1, 1, 1] : [1.4, 1.4, 1.4, 1, 1];
  const inner = ch - 2 * t;
  const gap = 0.003;
  const unit = (inner - gap * (ratios.length + 1)) / ratios.reduce((a, b) => a + b, 0);
  const cut = plain('#151515', { rough: 1 });
  let y = y0 + t + gap;
  for (const k of ratios) {
    const fh = unit * k;
    const fw = W - 2 * t - 2 * gap;
    rbox(fw, fh, 0.016, 0.0015, body, 0, y + fh / 2, Dp / 2 - 0.009, g);
    // Calado curvo al borde superior: recto arriba y en arco abajo.
    const hw = wheels ? 0.11 : 0.085;
    const sh = new THREE.Shape();
    sh.moveTo(-hw, 0);
    sh.lineTo(hw, 0);
    sh.bezierCurveTo(hw * 0.55, 0, hw * 0.45, -0.024, 0, -0.024);
    sh.bezierCurveTo(-hw * 0.45, -0.024, -hw * 0.55, 0, -hw, 0);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh, 24), cut);
    m.position.set(0, y + fh, Dp / 2 + 0.0005);
    g.add(m);
    y += fh + gap;
  }
}

/** Malla de metal expandido (rombos) como textura con transparencia; se repite cada ~3 cm. */
let meshTex: THREE.CanvasTexture | null = null;
function expandedMetal(w: number, h: number): THREE.MeshStandardMaterial {
  if (!meshTex) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const c = cv.getContext('2d') as CanvasRenderingContext2D;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 16;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, 64); c.lineTo(64, 0); c.lineTo(128, 64); c.lineTo(64, 128); c.closePath();
    c.moveTo(-64, 0); c.lineTo(0, -64);
    c.stroke();
    meshTex = new THREE.CanvasTexture(cv);
    meshTex.wrapS = meshTex.wrapT = THREE.RepeatWrapping;
  }
  const t = meshTex.clone();
  t.repeat.set(w / 0.03, h / 0.018);
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ color: '#1a1a19', alphaMap: t, alphaTest: 0.5, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide });
}

/** Panel de malla con marco de tubo de esquinas redondeadas, en el plano xy, centrado en (x, y, z). */
function meshPanel(g: THREE.Object3D, w: number, h: number, x: number, y: number, z: number, rotY: number, steel: THREE.Material) {
  const pg = new THREE.Group();
  pg.position.set(x, y, z);
  pg.rotation.y = rotY;
  g.add(pg);
  const r = Math.min(0.05, w * 0.25);
  const sh = roundRect(w, h, r);
  const pts = sh.getSpacedPoints(64).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const frame = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 128, 0.005, 8, true), steel);
  frame.castShadow = true;
  pg.add(frame);
  const panel = new THREE.Mesh(new THREE.ShapeGeometry(roundRect(w - 0.006, h - 0.006, r * 0.9), 12), expandedMetal(w, h));
  // UV de ShapeGeometry en metros: se normalizan al panel.
  const uv = panel.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h + 0.5);
  panel.castShadow = true;
  pg.add(panel);
  return pg;
}

/**
 * FJÄLLBO en acero negro con tablero de pino: la estantería 100 × 95 (entrepaño abierto arriba y
 * mueble con dos puertas abajo) y el mueble de TV 150 × 54 (tres módulos con puertas de malla y
 * entrepaño de madera adentro). Esquinas en arco y costados y fondo de malla de metal expandido.
 */
function fjallbo(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, Dp, H] = d.dims as number[];
  const tv = d.id === 'fjallbo-tv';
  const steel = M.powder('#161615');
  const wood = pbr('wood', '#b07a45', { rep: [W / 1.2, 0.4], rough: 1, normal: 0.6, clearcoat: 0.15 });
  const p = 0.022;
  const bays = tv ? 3 : 2;
  const xs = Array.from({ length: bays + 1 }, (_, i) => -W / 2 + p / 2 + (i * (W - p)) / bays);
  const zs = [-Dp / 2 + p / 2, Dp / 2 - p / 2];
  const topY = H - 0.022;
  // Postes en cada división, adelante y atrás.
  xs.forEach((x, i) => {
    const edge = i === 0 || i === bays;
    for (const z of zs) box(edge ? p : 0.018, topY, edge ? p : 0.018, steel, x, topY / 2, z, g);
  });
  // Tablero superior de pino sobre su marco.
  rbox(W + 0.01, 0.022, Dp + 0.01, 0.003, wood, 0, H - 0.011, 0, g);
  const rail = (y: number, hh = 0.02) => {
    for (const z of zs) box(W, hh, 0.015, steel, 0, y, z, g);
    for (const x of [xs[0], xs[bays]]) box(0.015, hh, Dp, steel, x, y, 0, g);
  };
  rail(topY - 0.01);
  // Estantería: entrepaño medio a 52 cm. Mueble de TV: todo el cuerpo es el mueble cerrado.
  const lowY = tv ? 0.11 : 0.085;
  const midY = tv ? topY - 0.01 : 0.52;
  if (!tv) {
    rail(midY - 0.02);
    rbox(W - 0.03, 0.02, Dp - 0.02, 0.002, wood, 0, midY, 0, g);
  }
  rail(lowY - 0.012, 0.016);
  box(W - 0.03, 0.012, Dp - 0.03, steel, 0, lowY, 0, g);
  // Entrepaño interior de madera en cada módulo del mueble de TV.
  if (tv) for (let i = 0; i < bays; i++) rbox(xs[i + 1] - xs[i] - 0.03, 0.016, Dp - 0.06, 0.002, wood, (xs[i] + xs[i + 1]) / 2, (lowY + midY) / 2, -0.005, g);
  // Arcos: en la estantería, en cada módulo arriba y abajo; en el de TV, solo en los extremos de abajo.
  const arc = (x0: number, side: number, y: number, up: boolean, z: number) => {
    const R = 0.05;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * (Math.PI / 2);
      pts.push(new THREE.Vector3(x0 - side * (R - Math.cos(t) * R), up ? y - (R - Math.sin(t) * R) : y + (R - Math.sin(t) * R), z));
    }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.004, 6), steel);
    m.castShadow = true;
    g.add(m);
  };
  for (const z of zs) {
    if (tv) {
      arc(xs[0] + p / 2, -1, lowY - 0.07, false, z);
      arc(xs[bays] - p / 2, 1, lowY - 0.07, false, z);
    } else for (let i = 0; i < bays; i++) for (const side of [-1, 1]) {
      const x0 = side < 0 ? xs[i] + p / 2 : xs[i + 1] - p / 2;
      arc(x0, side, topY - 0.02, true, z);
      arc(x0, side, lowY - 0.07, false, z);
    }
  }
  // Puertas de malla en cada módulo, con aro tirador; costados y fondo de malla.
  const dh = midY - lowY - 0.05;
  const dyc = (midY + lowY) / 2 - 0.005;
  for (let i = 0; i < bays; i++) {
    const cx = (xs[i] + xs[i + 1]) / 2;
    const dw = xs[i + 1] - xs[i] - p - 0.02;
    meshPanel(g, dw, dh, cx, dyc, Dp / 2 + 0.002, 0, steel);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.0018, 6, 16), steel);
    ring.position.set(cx + (i === bays - 1 ? -1 : 1) * (dw / 2 - 0.02), dyc + 0.04, Dp / 2 + 0.008);
    g.add(ring);
  }
  for (const side of [-1, 1]) meshPanel(g, Dp - 2 * p - 0.01, dh, side * (W / 2 - 0.004), dyc, 0, Math.PI / 2, steel);
  meshPanel(g, W - 2 * p - 0.01, dh, 0, dyc, -Dp / 2 + 0.004, 0, steel);
  if (tv) return;
  // Decoración moderna en el entrepaño abierto y sobre el tablero (la estantería).
  const palette = modernPalette(c.st);
  const B = new Books();
  for (let i = 0; i < bays; i++) {
    fillCell(g, B, xs[i] + p / 2 + 0.01, xs[i + 1] - p / 2 - 0.01, midY + 0.01, { h: topY - midY - 0.05, d: Dp - 0.05, zFront: Dp / 2 - 0.02, decor: 0.45, palette }, i === 0 ? 9103 : 9259);
  }
  fillCell(g, B, -W / 2 + 0.06, W / 2 - 0.06, H, { h: 0.35, d: Dp - 0.06, zFront: Dp / 2 - 0.02, decor: 1, palette }, 9177);
  B.flush(g);
}

function shelf(d: Product, g: THREE.Group, c: ModelCtx) {
  if (d.style === 'alex') { alex(d, g, c); return; }
  if (d.style === 'fjallbo') { fjallbo(d, g, c); return; }
  const [W, Dp, H] = d.dims as number[];
  const lib = d.style === 'lib';
  const m = lib ? M.walnut(H, c.tone) : plain(c.st.key === 'motor' ? '#232322' : '#f2efe8', { rough: 0.6 });
  const outer = lib ? 0.03 : 0.039;
  const inner = lib ? 0.025 : 0.015;
  rbox(W, outer, Dp, 0.002, m, 0, outer / 2, 0, g);
  rbox(W, outer, Dp, 0.002, m, 0, H - outer / 2, 0, g);
  rbox(outer, H, Dp, 0.002, m, -W / 2 + outer / 2, H / 2, 0, g);
  rbox(outer, H, Dp, 0.002, m, W / 2 - outer / 2, H / 2, 0, g);
  if (lib) rbox(W, H, 0.012, 0.001, M.walnut(H, c.tone), 0, H / 2, -Dp / 2 + 0.006, g);
  const rows = lib ? 6 : 4;
  const cols = lib ? 3 : 2;
  const cellH = (H - 2 * outer - (rows - 1) * inner) / rows;
  const cellW = (W - 2 * outer - (cols - 1) * inner) / cols;
  for (let r = 1; r < rows; r++) rbox(W - 2 * outer, inner, Dp - 0.01, 0.001, m, 0, outer + r * (cellH + inner) - inner / 2, 0, g);
  for (let cc = 1; cc < cols; cc++) rbox(inner, H - 2 * outer, Dp - 0.01, 0.001, m, -W / 2 + outer + cc * (cellW + inner) - inner / 2, H / 2, 0, g);
  // Entrepaños con libros, objetos y plantas (composición fija por mueble).
  // Decoración moderna: libros y objetos en blanco, negro y los tonos del estilo de la escena.
  const palette = modernPalette(c.st);
  const B = new Books();
  for (let r = 0; r < rows; r++) for (let cc = 0; cc < cols; cc++) {
    const x0 = -W / 2 + outer + cc * (cellW + inner);
    const y0 = outer + r * (cellH + inner);
    fillCell(g, B, x0 + 0.004, x0 + cellW - 0.004, y0, { h: cellH, d: Dp - (lib ? 0.03 : 0.02), zFront: Dp / 2 - 0.008, baskets: !lib, trail: r > 0, decor: lib ? 0.45 : 0.45, palette }, (lib ? 7000 : 3000) + r * 31 + cc * 7);
    if (lib) box(cellW - 0.02, 0.004, 0.01, glow('#ffd8a8', 1.6), x0 + cellW / 2, y0 + cellH - 0.003, Dp / 2 - 0.03, g);
  }
  B.flush(g);
  if (lib) { const l = new THREE.PointLight(0xffd29a, 2.2, 2.6, 2); l.position.set(0, H - 0.25, Dp); g.add(l); }
}

/* ------------------------------ Equipos ------------------------------ */
/**
 * Torre de PC con componentes reales. Frente hacia +z; el lado de vidrio mira a +x.
 * - Cliente: torre media de chasis negro, frente de malla metálica, vidrio templado lateral, cámara
 *   de fuente cubierta, disipador de aire y luz blanca tenue.
 * - Gamer de doble cámara (blanco o negro): vidrio frontal y lateral sin parales en la esquina,
 *   refrigeración líquida de 360 mm arriba, tres ventiladores abajo y tres al costado, placa
 *   base, gráfica con placa trasera y memorias; iluminación interna de un solo color a elegir.
 * El color de la iluminación (tone) baña el interior con una luz puntual suave.
 */
function tower(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, Dp, H] = d.dims as number[];
  const aq = d.style === 'aquarium';
  const white = d.id === 'pc-white';
  const led = c.tone ?? (aq ? '#dfe9ff' : '#e8e8e8');
  const ledK = aq ? 1.6 : 0.5;
  const shellC = white ? '#eceae6' : '#151516';
  const shell = plain(shellC, { rough: 0.45, metal: white ? 0.1 : 0.4 });
  const inner = plain(white ? '#cfcdc8' : '#101011', { rough: 0.6 });
  const pcb = plain(white ? '#d9d9d6' : '#141516', { rough: 0.55 });
  const metalC = plain(white ? '#f4f4f2' : '#2a2b2e', { rough: 0.35, metal: 0.6 });
  const y0 = 0.02;
  const t = 0.006;
  const cy = y0 + H / 2;
  // Patas.
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) cyl(0.016, 0.018, y0, plain('#1a1a1a', { rough: 0.7 }), sx * (W / 2 - 0.03), y0 / 2, sz * (Dp / 2 - 0.04), g, 20);
  // Chasis: piso, techo, costado ciego (−x) y espalda.
  rbox(W, t, Dp, 0.003, shell, 0, y0 + t / 2, 0, g);
  rbox(W, 0.012, Dp, 0.004, shell, 0, y0 + H - 0.006, 0, g);
  rbox(t, H, Dp, 0.003, shell, -W / 2 + t / 2, cy, 0, g);
  rbox(W, H, t, 0.003, shell, 0, cy, -Dp / 2 + t / 2, g);
  // Malla del techo (salida del radiador o de los ventiladores).
  box(W * 0.75, 0.002, Dp * 0.8, plain(white ? '#d6d4cf' : '#0c0c0c', { rough: 0.9 }), 0.01, y0 + H + 0.0005, 0, g);
  const xm = -W / 2 + (aq ? 0.075 : 0.03); // bandeja de la placa base
  // Bandeja interior (en el gamer separa la cámara de atrás, donde van fuente y cables).
  box(0.003, H - 0.03, Dp - 0.03, inner, xm - 0.0015, cy, 0, g);
  if (aq) {
    // Parales solo atrás y en la esquina frontal del costado ciego: vidrio continuo al frente y a +x.
    for (const [px, pz] of [[W / 2 - 0.008, -Dp / 2 + 0.008], [-W / 2 + 0.008, Dp / 2 - 0.008]]) box(0.016, H, 0.016, shell, px, cy, pz, g);
    box(0.012, H, 0.012, shell, xm, cy, Dp / 2 - 0.006, g);
  } else {
    // Frente de malla metálica con marco y parales.
    const mesh = expandedMetal(W, H);
    (mesh.color as THREE.Color).set('#2a2a2b');
    box(W - 0.01, H - 0.01, 0.003, plain('#050505', { rough: 1 }), 0, cy, Dp / 2 - 0.012, g);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.02, H - 0.02), mesh);
    front.position.set(0, cy, Dp / 2 + 0.001);
    g.add(front);
    for (const sx of [-1, 1]) box(0.012, H, 0.014, shell, sx * (W / 2 - 0.006), cy, Dp / 2 - 0.006, g);
    box(W, 0.014, 0.014, shell, 0, y0 + H - 0.007, Dp / 2 - 0.006, g);
    box(W, 0.014, 0.014, shell, 0, y0 + 0.007, Dp / 2 - 0.006, g);
    box(0.016, H, 0.016, shell, W / 2 - 0.008, cy, -Dp / 2 + 0.008, g);
  }
  // Botón de encendido arriba al frente.
  cyl(0.006, 0.006, 0.003, glow('#ffffff', 0.6), -W / 2 + 0.035, y0 + H + 0.0015, Dp / 2 - 0.03, g, 20);

  // Placa base ATX (30,5 × 24,4 cm) contra la bandeja, arriba y hacia atrás.
  const mbH = Math.min(0.305, H - 0.1);
  const mbD = 0.244;
  const mbY = y0 + H - 0.04 - mbH / 2;
  const mbZ = -Dp / 2 + 0.03 + mbD / 2;
  box(0.002, mbH, mbD, pcb, xm + 0.001, mbY, mbZ, g);
  // Disipadores de VRM y cubierta de E/S.
  box(0.02, 0.1, 0.03, metalC, xm + 0.012, mbY + mbH / 2 - 0.07, mbZ - mbD / 2 + 0.03, g);
  box(0.02, 0.03, 0.12, metalC, xm + 0.012, mbY + mbH / 2 - 0.025, mbZ - 0.03, g);
  // Memorias: 2 módulos con disipador y franja de luz arriba.
  const cpuY = mbY + mbH / 2 - 0.1;
  const cpuZ = mbZ - 0.01;
  for (let i = 0; i < 2; i++) {
    const rz = cpuZ + 0.07 + i * 0.016;
    box(0.034, 0.133, 0.007, metalC, xm + 0.019, cpuY, rz, g);
    box(0.004, 0.13, 0.0072, glow(led, ledK * 1.2), xm + 0.037, cpuY, rz, g);
  }
  // Tarjeta gráfica: horizontal, sale de la placa hacia el vidrio; placa trasera arriba, tres
  // ventiladores abajo y una franja de luz en el canto que mira al vidrio.
  const gpuY = mbY - mbH / 2 + 0.11;
  const gpuL = Math.min(0.31, Dp - 0.06);
  const gpuX = xm + 0.004 + 0.07;
  const gpu = new THREE.Group();
  gpu.position.set(gpuX, gpuY, -Dp / 2 + 0.02 + gpuL / 2);
  g.add(gpu);
  rbox(0.14, 0.055, gpuL, 0.006, plain(white ? '#efefec' : '#1d1e20', { rough: 0.4, metal: 0.4 }), 0, 0, 0, gpu);
  box(0.135, 0.003, gpuL - 0.01, plain(white ? '#e2e2de' : '#2c2d30', { rough: 0.3, metal: 0.8 }), 0, 0.029, 0, gpu);
  box(0.003, 0.012, gpuL * 0.6, glow(led, ledK), 0.0705, 0.012, 0, gpu);
  // Aletas del disipador visibles en la mitad baja del canto, y placa de soporte del puerto PCIe.
  const fin = plain(white ? '#9fa1a4' : '#0b0b0c', { rough: 0.4, metal: 0.8 });
  for (let k = 0; k < 34; k++) box(0.004, 0.022, 0.0015, fin, 0.0705, -0.014, -gpuL / 2 + 0.02 + k * ((gpuL - 0.04) / 33), gpu);
  box(0.12, 0.06, 0.002, metalC, -0.005, 0, -gpuL / 2 - 0.004, gpu);
  for (const fz of [-0.1, 0, 0.1]) {
    const f = pcFan(gpu, 0.09, 0, -0.03, fz * (gpuL / 0.31), undefined, white ? '#e6e6e2' : '#18181a');
    f.rotation.x = Math.PI / 2;
  }
  if (aq) {
    // Bloque de la CPU con anillo de luz y mangueras hacia el radiador superior de 360 mm.
    const blk = cyl(0.035, 0.035, 0.03, metalC, xm + 0.018, cpuY, cpuZ, g, 40);
    blk.rotation.z = Math.PI / 2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.003, 10, 48), glow(led, ledK * 1.4));
    ring.rotation.y = Math.PI / 2;
    ring.position.set(xm + 0.034, cpuY, cpuZ);
    g.add(ring);
    const radY = y0 + H - 0.028;
    box(0.12, 0.027, 0.39, plain(white ? '#e8e8e5' : '#1a1a1b', { rough: 0.5 }), 0.035, radY, 0, g);
    for (const fz of [-0.125, 0, 0.125]) pcFan(g, 0.12, 0.035, radY - 0.04, fz, led, white ? '#f0f0ee' : '#141415', ledK).rotation.x = Math.PI / 2;
    const hose = plain(white ? '#e6e6e3' : '#121212', { rough: 0.6 });
    for (const dz of [-0.012, 0.012]) tube([[xm + 0.03, cpuY, cpuZ + dz], [xm + 0.06, cpuY + 0.05, cpuZ + dz + 0.02], [0.0, radY - 0.06, -0.15 + dz]], 0.006, hose, g);
    // Tres ventiladores abajo (entrada, hacia arriba) y tres en el costado de la cámara (hacia +x).
    for (const fz of [-0.13, 0, 0.13]) pcFan(g, 0.12, 0.04, y0 + 0.035, fz, led, white ? '#f0f0ee' : '#141415', ledK).rotation.x = -Math.PI / 2;
    // Cables cubiertos: pasan por los ojales de la bandeja.
    const cable = plain(white ? '#f2f2ef' : '#1b1b1c', { rough: 0.8 });
    for (let i = 0; i < 6; i++) box(0.008, 0.06, 0.004, cable, xm + 0.01, mbY, mbZ + mbD / 2 + 0.02 + i * 0.005, g);
  } else {
    // Disipador de aire de torre con ventilador frontal y cámara de la fuente cubierta.
    rbox(0.12, 0.13, 0.06, 0.004, plain('#a7a9ad', { rough: 0.3, metal: 0.9 }), xm + 0.065, cpuY, cpuZ, g);
    for (let i = 0; i < 14; i++) box(0.12, 0.002, 0.062, plain('#c5c7ca', { rough: 0.25, metal: 1 }), xm + 0.065, cpuY - 0.06 + i * 0.009, cpuZ, g);
    pcFan(g, 0.12, xm + 0.065, cpuY, cpuZ + 0.04, led, '#151515', ledK);
    box(W - 0.02, 0.09, Dp - 0.02, shell, 0, y0 + 0.045 + t, 0, g);
    for (const yy of [0.3, 0.55, 0.8]) pcFan(g, 0.12, 0, y0 + H * yy, Dp / 2 - 0.03, led, '#151515', ledK);
    pcFan(g, 0.12, 0.02, y0 + H * 0.78, -Dp / 2 + 0.03, led, '#151515', ledK).rotation.y = Math.PI;
  }
  // Vidrio templado: lateral (+x) y, en el gamer, también el frente, sin paral en la esquina.
  // Vidrio templado transparente (el blanco, sin tinte; el negro, ahumado).
  const glass = new THREE.MeshPhysicalMaterial({ color: white ? '#c9d2d4' : '#2a2c2e', roughness: 0.02, transparent: true, opacity: white ? 0.05 : 0.14, clearcoat: 0.5, depthWrite: false, envMapIntensity: 0.25 });
  box(0.004, H - 0.014, Dp - (aq ? 0.004 : 0.03), glass, W / 2 - 0.002, cy, aq ? 0.002 : 0, g);
  if (aq) box(W - 0.02, H - 0.014, 0.004, glass, 0.008, cy, Dp / 2 - 0.002, g);
  // Luz interior suave: baña los componentes y deja un reflejo tenue en el piso.
  const l = pointLm(led, aq ? 90 : 25, 1.4);
  l.position.set(0.04, cy, 0.02);
  g.add(l);
}

function ups(d: Product, g: THREE.Group) {
  // APC Back-UPS Pro: torre angosta negra, frente con nervios diagonales, pantalla LCD y botón.
  const [W, Dp, H] = d.dims as number[];
  const body = plain('#1a1a1b', { rough: 0.5 });
  rbox(W, H, Dp, 0.01, body, 0, H / 2 + 0.006, 0, g);
  for (let i = 0; i < 9; i++) {
    const r = rbox(W * 0.8, 0.004, 0.006, 0.0015, plain('#232324', { rough: 0.4 }), 0, 0.03 + i * 0.016, Dp / 2 + 0.001, g);
    r.rotation.z = 0.35;
  }
  rbox(W * 0.62, 0.032, 0.003, 0.002, plain('#0b0d10', { rough: 0.1, clearcoat: 1 }), 0, H - 0.05, Dp / 2 + 0.001, g);
  box(W * 0.5, 0.022, 0.001, glow('#5a8fae', 0.35), 0, H - 0.05, Dp / 2 + 0.003, g);
  const b = cyl(0.009, 0.009, 0.004, plain('#2c2c2d', { rough: 0.3 }), 0, H - 0.1, Dp / 2 + 0.002, g, 24);
  b.rotation.x = Math.PI / 2;
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.0095, 0.0012, 6, 24), glow('#8ad35f', 1.2));
  ringB.position.set(0, H - 0.1, Dp / 2 + 0.004);
  g.add(ringB);
  for (const sz of [-1, 1]) box(W, 0.006, 0.02, M.rubber(), 0, 0.003, sz * (Dp / 2 - 0.03), g);
}

function lamp(d: Product, g: THREE.Group) {
  // Tolomeo Terra: el mismo modelo de brazos con tensores de la versión de escritorio, a escala de piso.
  const H = (d.dims as number[])[2];
  const { head, aim } = deskLamp('Artemide', H, 0.9, g, 1.65);
  const l = new THREE.SpotLight(0xffe0b8, 18, 4, 0.9, 0.6, 2);
  l.position.copy(head);
  l.target.position.copy(aim);
  l.castShadow = false;
  g.add(l, l.target);
}

function acPortable(d: Product, g: THREE.Group) {
  // Aire portátil: cuerpo blanco con esquinas suaves, rejilla de salida arriba con aletas inclinadas,
  // panel de control con pantalla, toma lateral y manguera corrugada hacia la ventana.
  const [W, Dp, H] = d.dims as number[];
  const white = plain('#f2f1ed', { rough: 0.4, clearcoat: 0.2 });
  rbox(W, H, Dp, 0.035, white, 0, H / 2 + 0.025, 0, g);
  rbox(W * 0.86, 0.11, 0.006, 0.01, plain('#e3e1db', { rough: 0.5 }), 0, H - 0.07, Dp / 2 - 0.001, g);
  for (let i = 0; i < 7; i++) {
    const f = box(W * 0.8, 0.012, 0.004, plain('#d6d4cd', { rough: 0.45 }), 0, H - 0.115 + i * 0.014, Dp / 2 + 0.003, g);
    f.rotation.x = -0.5;
  }
  rbox(0.12, 0.035, 0.006, 0.006, plain('#16181b', { rough: 0.15, clearcoat: 1 }), 0, H - 0.17, Dp / 2 + 0.001, g);
  box(0.03, 0.012, 0.001, glow('#7fd3ff', 0.9), -0.025, H - 0.17, Dp / 2 + 0.005, g);
  for (const bx of [0.02, 0.04]) cyl(0.004, 0.004, 0.002, glow('#ffffff', 0.4), bx, H - 0.17, Dp / 2 + 0.005, g, 12).rotation.x = Math.PI / 2;
  // Filtro lateral.
  rbox(0.004, H * 0.4, Dp * 0.6, 0.004, pbr('fabric', '#cfcdc6', { rep: [6, 6], rough: 0.9 }), W / 2 + 0.001, H * 0.35, 0, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    cyl(0.006, 0.006, 0.02, plain('#9a9a9a', { rough: 0.3, metal: 0.8 }), sx * (W / 2 - 0.05), 0.02, sz * (Dp / 2 - 0.05), g, 12);
    const w = cyl(0.02, 0.02, 0.016, M.rubber(), sx * (W / 2 - 0.05), 0.02, sz * (Dp / 2 - 0.05), g, 20);
    w.rotation.z = Math.PI / 2;
  }
  // Manguera corrugada: tubo con anillos.
  const pts: [number, number, number][] = [[0, H * 0.6, -Dp / 2], [0, H * 0.72, -Dp / 2 - 0.18], [0, H * 0.88, -Dp / 2 - 0.42]];
  tube(pts, 0.062, plain('#dcdad3', { rough: 0.75 }), g);
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  for (let i = 1; i < 18; i++) {
    const p = curve.getPoint(i / 18);
    const tg = curve.getTangent(i / 18);
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.063, 0.004, 6, 28), plain('#cfccc4', { rough: 0.7 }));
    r.position.copy(p);
    r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tg);
    g.add(r);
  }
}

function fan(d: Product, g: THREE.Group) {
  // Ventilador de torre: base redonda, columna ovalada con rejilla vertical y panel de mando arriba.
  const H = (d.dims as number[])[2];
  const white = plain('#f0eee8', { rough: 0.42, clearcoat: 0.2 });
  lathe([[0, 0.03], [0.14, 0.03], [0.155, 0.02], [0.16, 0.005], [0.158, 0]], white, 0, 0, 0, g, 48);
  const body = cyl(0.1, 0.11, H - 0.05, white, 0, H / 2 + 0.02, 0, g, 48);
  body.scale.z = 0.78;
  // Rejilla: ventana oscura y lamas verticales delante.
  const win = cyl(0.101, 0.101, H * 0.72, plain('#2e2e2c', { rough: 0.8 }), 0, H * 0.48, 0.002, g, 48);
  win.scale.set(0.62, 1, 0.8);
  for (let i = -7; i <= 7; i++) {
    const a = i * 0.075;
    box(0.005, H * 0.72, 0.012, white, Math.sin(a) * 0.1, H * 0.48, Math.cos(a) * 0.085, g).rotation.y = a;
  }
  rbox(0.11, 0.004, 0.06, 0.002, plain('#1c1d1f', { rough: 0.15, clearcoat: 1 }), 0, H - 0.028, 0.0, g);
  box(0.03, 0.001, 0.012, glow('#7fd3ff', 0.8), 0, H - 0.0255, 0.01, g);
}

/** Rayas de tapete en canvas: anchas (STOCKHOLM) o franja doble en los extremos (TIPHEDE). */
const stripeTex = new Map<string, THREE.CanvasTexture>();
function rugStripes(dark: string, wide: boolean): THREE.CanvasTexture {
  const key = dark + wide;
  const hit = stripeTex.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 512;
  const c = cv.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = '#ece6da';
  c.fillRect(0, 0, 64, 512);
  c.fillStyle = dark;
  if (wide) for (let k = 0; k < 6; k++) c.fillRect(0, 512 * (k / 6 + 1 / 24), 64, 512 / 12);
  else for (const y of [0.06, 0.1, 0.88, 0.92]) c.fillRect(0, 512 * y, 64, 512 * 0.02);
  // Hilos: leve variación de tono en la trama.
  for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; c.fillRect(Math.random() * 64, Math.random() * 512, 1, 2); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  // Las rayas cambian a lo largo del tapete (eje x).
  t.center.set(0.5, 0.5);
  t.rotation = Math.PI / 2;
  stripeTex.set(key, t);
  return t;
}

/**
 * Tapetes por modelo: con borde (genérico), a rayas tejido plano (STOCKHOLM, TIPHEDE), yute
 * (LOHALS), pelo largo (VINDUM, ÅDUM), pelo corto liso (LANGSTED, STOENSE) y protector de
 * policarbonato para la silla. El largo va en x (dims[0]) y el ancho en z (dims[1]).
 */
function rug(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, Dp, T0] = d.dims as number[];
  const T = Math.max(0.003, T0 ?? 0.012);
  const st = d.style ?? 'rugBorder';
  const flat = (m: THREE.Material, w: number, dp: number, t: number, r: number, y = 0) => {
    const mesh = rbox(w, t, dp, r, m, 0, y + t / 2, 0, g);
    mesh.castShadow = false;
    return mesh;
  };
  if (st === 'chairmat') {
    const mat = new THREE.MeshPhysicalMaterial({ color: '#f4f6f6', roughness: 0.15, metalness: 0, transparent: true, opacity: 0.28, clearcoat: 1, depthWrite: false });
    flat(mat, W, Dp, T, 0.01);
    return;
  }
  if (st === 'rugStripe') {
    const dark = c.tone ?? '#1e1d1b';
    const m = new THREE.MeshPhysicalMaterial({ map: rugStripes(dark, d.id.includes('stockholm')), roughness: 1, sheen: 0.12, sheenColor: new THREE.Color('#d8d2c6') });
    const weave = pbr('fabric', '#ffffff', { rep: [W * 6, Dp * 6], rough: 1, normal: 1.2 });
    m.normalMap = weave.normalMap;
    m.normalScale = new THREE.Vector2(1.2, 1.2);
    flat(m, W, Dp, T, Math.min(0.003, T / 2 - 1e-4));
    // Flecos en las cabeceras.
    const fr = plain('#e3dccd', { rough: 1 });
    for (const sx of [-1, 1]) box(0.05, 0.002, Dp * 0.96, fr, sx * (W / 2 + 0.024), 0.001, 0, g).castShadow = false;
    return;
  }
  if (st === 'rugJute') {
    const col = c.tone ?? '#c4ab82';
    flat(pbr('carpet', col, { rep: [W * 10, Dp * 10], rough: 1, normal: 2.4 }), W, Dp, T, 0.003);
    // Ribete perimetral más oscuro, tejido en espiga.
    const rib = pbr('fabric', new THREE.Color(col).multiplyScalar(0.75).getStyle(), { rep: [W * 8, 2], rough: 1, normal: 1.6 });
    for (const [w, dp, x, z] of [[W, 0.05, 0, Dp / 2 - 0.025], [W, 0.05, 0, -Dp / 2 + 0.025], [0.05, Dp - 0.1, W / 2 - 0.025, 0], [0.05, Dp - 0.1, -W / 2 + 0.025, 0]] as number[][])
      box(w, T + 0.001, dp, rib, x, (T + 0.001) / 2, z, g).castShadow = false;
    return;
  }
  if (st === 'rugShag') {
    // Pelo largo: cuerpo grueso con bordes muy redondeados y textura de mechones.
    const col = c.tone ?? '#ddd5c6';
    flat(pbr('carpet', col, { rep: [W * 6, Dp * 6], rough: 1, normal: 4.5, sheen: 0.5 }), W, Dp, T, T * 0.45);
    return;
  }
  if (st === 'rugPlain') {
    const col = c.tone ?? '#e4ddd0';
    flat(pbr('carpet', col, { rep: [W * 5, Dp * 5], rough: 1, normal: 2.2, sheen: 0.4 }), W, Dp, T, 0.004);
    return;
  }
  // Con borde (genérico): marco exterior y campo interior en dos tonos de la misma familia.
  const base = c.tone ?? (c.st.key === 'motor' || c.st.key === 'moody' ? '#3a3936' : c.st.key === 'ladrillo' ? '#6f6a60' : '#cfc4b1');
  const inner = new THREE.Color(base).multiplyScalar(0.9).getStyle();
  flat(pbr('carpet', base, { rep: [W * 2, Dp * 2], rough: 1, sheen: 0.8 }), W, Dp, T, 0.005);
  flat(pbr('carpet', inner, { rep: [W * 2, Dp * 2], rough: 1, sheen: 0.8 }), W - 0.18, Dp - 0.18, T + 0.001, 0.004);
}

/** Planta grande de piso: matera de cerámica y follaje (hojas de monstera o de ficus). */
function floorPlant(d: Product, g: THREE.Group) {
  const [W, , H] = d.dims as number[];
  if (d.style === 'ficus') fiddleFig(g, H, pot(g, 0.15, 0.32, 'black'));
  else monstera(g, H, W, pot(g, 0.175, 0.36, 'ceramic'));
}

/** Modelo de un objeto de piso; devuelve el grupo seleccionable. */
export function buildFloorItem(it: Placed, parent: THREE.Object3D, c: ModelCtx): THREE.Group {
  const d = itemProduct(it);
  const g = group(it.uid, parent);
  switch (d.kind) {
    case 'desk': {
      const f = d.style === 'steel' ? deskSteel : d.style === 'float' ? deskFloat : d.style === 'drawers' ? deskDrawers : d.lift ? deskLift : deskAvt;
      f(d, g, c);
      break;
    }
    case 'cockpit': cockpit(d, g, c); break;
    case 'chair': chair(d, g, c); break;
    case 'armchair': lounge(d, g, c.tone); break;
    case 'shelf': shelf(d, g, c); break;
    case 'tower': tower(d, g, c); break;
    case 'ups': ups(d, g); break;
    case 'lamp': lamp(d, g); break;
    case 'acport': acPortable(d, g); break;
    case 'fan': fan(d, g); break;
    case 'rug': rug(d, g, c); break;
    case 'floorplant': floorPlant(d, g); break;
    default: break;
  }
  return g;
}

export { M, roundRect };
