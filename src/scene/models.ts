import * as THREE from 'three';
import { itemProduct } from '../data/catalog';
import type { Placed, Product, StyleDef } from '../core/types';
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
  const H = (d.dims as number[])[2];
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
  const H = (d.dims as number[])[2];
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
function starBase(g: THREE.Group, m: THREE.Material, r = 0.33) {
  cyl(0.035, 0.03, 0.06, m, 0, 0.1, 0, g, 24);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 10;
    const leg = new THREE.Group();
    leg.rotation.y = -a;
    g.add(leg);
    const arm = rbox(r - 0.03, 0.035, 0.05, 0.012, m, (r - 0.03) / 2, 0.1, 0, leg);
    arm.rotation.z = -0.12;
    // Rodachina doble
    for (const sz of [-0.012, 0.012]) {
      const w = cyl(0.028, 0.028, 0.012, M.plastic('#0d0d0d'), r - 0.02, 0.03, sz, leg, 24);
      w.rotation.x = Math.PI / 2;
    }
    cyl(0.008, 0.008, 0.05, M.blackMetal(), r - 0.02, 0.07, 0, leg, 12);
  }
}

function officeChair(d: Product, g: THREE.Group, c: ModelCtx) {
  const seatH = c.seatH ?? (d.seatMin != null && d.seatMax != null ? (d.seatMin + d.seatMax) / 2 : 0.47);
  const premium = d.tier === 'Premium';
  const frameM = premium ? (d.brand === 'Herman Miller' ? plain('#2b2b2c', { rough: 0.5, metal: 0.3 }) : M.powder('#3a3a3a')) : M.plastic('#1a1a1a');
  const cushion = d.brand === 'Herman Miller' ? M.mesh('#2a2a2a') : d.brand === 'Steelcase' ? M.fabric('#4a4f55') : M.fabric(d.brand === 'Marsail' ? '#2b2b2b' : c.st.fabric);
  starBase(g, premium ? plain('#2a2a2a', { rough: 0.3, metal: 0.7 }) : M.plastic('#161616'));
  // Pistón a gas con fuelle
  const gas = seatH - 0.17;
  cyl(0.022, 0.022, gas, plain('#9a9a9a', { rough: 0.25, metal: 0.9 }), 0, 0.12 + gas / 2, 0, g, 24);
  cyl(0.03, 0.03, gas * 0.5, M.plastic('#111111'), 0, 0.12 + gas * 0.25, 0, g, 24);
  rbox(0.2, 0.05, 0.22, 0.01, frameM, 0, seatH - 0.07, 0.01, g);
  // Asiento con cascada frontal
  if (d.brand === 'Herman Miller') {
    rbox(0.5, 0.025, 0.46, 0.012, frameM, 0, seatH - 0.02, 0.02, g);
    rbox(0.46, 0.012, 0.42, 0.01, cushion, 0, seatH, 0.02, g);
  } else {
    rbox(0.5, 0.075, 0.48, 0.035, cushion, 0, seatH - 0.02, 0.02, g);
  }
  // Respaldo curvo: banda en arco extruida.
  const backH = (d.dims as number[])[2] - seatH - (d.brand === 'Marsail' ? 0.18 : 0.04);
  const R = 0.55;
  const arcW = 0.46;
  const ang = arcW / R;
  const shape = new THREE.Shape();
  shape.absarc(0, R, R, -Math.PI / 2 - ang / 2, -Math.PI / 2 + ang / 2, false);
  shape.absarc(0, R, R - 0.025, -Math.PI / 2 + ang / 2, -Math.PI / 2 - ang / 2, true);
  const back = extrude(shape, backH, d.brand === 'Herman Miller' ? M.mesh('#262626') : cushion, g, 0.008);
  // El perfil (x ancho, y concavidad) se lleva a: y → −z (hacia quien se sienta), extrusión → arriba, reclinado 7°.
  back.rotation.x = -Math.PI / 2 + 0.12;
  back.position.set(0, seatH + 0.06 + backH / 2, 0.27);
  if (d.brand === 'Herman Miller') {
    // Marco perimetral del respaldo
    tube([[-0.24, seatH + 0.05, 0.27], [-0.25, seatH + backH * 0.5, 0.3], [-0.22, seatH + backH, 0.33], [0.22, seatH + backH, 0.33], [0.25, seatH + backH * 0.5, 0.3], [0.24, seatH + 0.05, 0.27]], 0.012, frameM, g);
  }
  // Soporte lumbar
  rbox(0.3, 0.07, 0.035, 0.015, frameM, 0, seatH + 0.2, 0.25, g);
  // Apoyabrazos regulables
  for (const sx of [-1, 1]) {
    rbox(0.035, 0.24, 0.05, 0.01, frameM, sx * 0.27, seatH + 0.06, 0.08, g);
    rbox(0.08, 0.03, 0.25, 0.012, M.plastic('#1b1b1b'), sx * 0.28, seatH + 0.19, 0.05, g);
  }
  if (d.brand === 'Marsail' || ((d.dims as number[])[2] > 1.15)) {
    rbox(0.28, 0.13, 0.06, 0.03, cushion, 0, seatH + backH + 0.14, 0.35, g);
    for (const sx of [-1, 1]) cyl(0.008, 0.008, 0.12, frameM, sx * 0.1, seatH + backH + 0.06, 0.34, g, 12);
  }
}

/* ------------------------------ Almacenamiento ------------------------------ */
function books(g: THREE.Group, x0: number, x1: number, y: number, z: number, h: number, seed: number) {
  const pal = ['#8e5b3e', '#3f5b73', '#7a7f5c', '#c9b79a', '#2f2f2d', '#a24b3b', '#d8cdb8'];
  let x = x0;
  let k = seed;
  while (x < x1 - 0.03) {
    const w = 0.018 + ((k * 37) % 13) / 400;
    const hh = h * (0.68 + ((k * 53) % 25) / 100);
    const lean = (k % 9 === 0) ? 0.18 : 0;
    const b = rbox(w, hh, 0.17 + ((k * 7) % 5) / 100, 0.002, plain(pal[k % pal.length], { rough: 0.75 }), x + w / 2, y + hh / 2, z, g);
    b.rotation.z = lean;
    x += w + 0.002 + (lean ? 0.03 : 0);
    k++;
    if (k % 11 === 0) x += 0.06;
  }
}

function shelf(d: Product, g: THREE.Group, c: ModelCtx) {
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
  for (let r = 0; r < rows; r++) for (let cc = 0; cc < cols; cc++) {
    const x0 = -W / 2 + outer + cc * (cellW + inner);
    const y0 = outer + r * (cellH + inner);
    const k = r * cols + cc;
    if (k % 4 === 3) {
      // Planta en matera
      cyl(0.06, 0.05, 0.11, plain('#d8d0c2', { rough: 0.8 }), x0 + cellW / 2, y0 + 0.055, 0, g, 24);
      sphere(0.09, plain('#5f7a4a', { rough: 0.9 }), x0 + cellW / 2, y0 + 0.17, 0, g, 0.9);
    } else if (k % 4 === 1 && !lib) {
      rbox(cellW - 0.02, cellH - 0.02, Dp - 0.03, 0.01, M.fabric('#9a8f80'), x0 + cellW / 2, y0 + cellH / 2, 0.005, g);
    } else books(g, x0 + 0.01, x0 + cellW - 0.01, y0, 0.02, Math.min(cellH, 0.3), k * 13 + 3);
    if (lib) box(cellW - 0.02, 0.004, 0.01, glow('#ffd8a8', 1.6), x0 + cellW / 2, y0 + cellH - 0.003, Dp / 2 - 0.03, g);
  }
  if (lib) { const l = new THREE.PointLight(0xffd29a, 2.2, 2.6, 2); l.position.set(0, H - 0.25, Dp); g.add(l); }
}

/* ------------------------------ Equipos ------------------------------ */
function tower(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, Dp, H] = d.dims as number[];
  const shell = plain('#151515', { rough: 0.35, metal: 0.4 });
  rbox(W, H, Dp, 0.008, shell, 0, H / 2 + 0.02, 0, g);
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) cyl(0.012, 0.012, 0.02, M.rubber(), sx * (W / 2 - 0.03), 0.01, sz * (Dp / 2 - 0.05), g, 12);
  // Panel de vidrio templado con iluminación interior
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x222222, roughness: 0.05, transmission: 0.0, transparent: true, opacity: 0.35, clearcoat: 1 });
  box(0.004, H - 0.04, Dp - 0.04, glass, W / 2 + 0.002, H / 2 + 0.02, 0, g);
  const led = c.st.led;
  for (const z of [-0.12, 0.0, 0.12]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.006, 8, 32), glow(led, 2.4));
    ring.position.set(W / 2 - 0.03, H - 0.12, z + 0.05);
    ring.rotation.y = Math.PI / 2;
    g.add(ring);
  }
  rbox(0.12, 0.05, 0.2, 0.004, plain('#202020', { rough: 0.4 }), 0, H / 2, 0.02, g);
  box(0.002, H * 0.85, 0.01, glow(led, 2), W / 2 - 0.002, H / 2 + 0.02, Dp / 2 - 0.02, g);
}

function ups(d: Product, g: THREE.Group) {
  const [W, Dp, H] = d.dims as number[];
  rbox(W, H, Dp, 0.01, plain('#1b1b1b', { rough: 0.5 }), 0, H / 2, 0, g);
  box(0.06, 0.03, 0.002, glow('#7fd3ff', 0.8), 0, H - 0.06, Dp / 2 + 0.001, g);
  cyl(0.008, 0.008, 0.004, glow('#8ad35f', 1.2), 0, H - 0.11, Dp / 2 + 0.002, g, 16).rotation.x = Math.PI / 2;
}

function lamp(d: Product, g: THREE.Group) {
  const H = (d.dims as number[])[2];
  const alu = M.alu();
  cyl(0.165, 0.165, 0.025, alu, 0, 0.0125, 0, g, 48);
  cyl(0.01, 0.01, 1.05, alu, 0, 0.55, 0, g, 16);
  // Brazos articulados tipo pantógrafo con tensores
  tube([[0, 1.08, 0], [0.35, H - 0.05, 0.05]], 0.009, alu, g);
  tube([[0.35, H - 0.05, 0.05], [0.7, H - 0.3, 0.08]], 0.008, alu, g);
  tube([[0.02, 1.0, 0], [0.33, H - 0.13, 0.05]], 0.003, alu, g);
  const head = cyl(0.03, 0.085, 0.16, alu, 0.72, H - 0.38, 0.08, g, 32);
  head.rotation.z = 0.35;
  const l = new THREE.SpotLight(0xffe0b8, 18, 4, 0.9, 0.6, 2);
  l.position.set(0.74, H - 0.44, 0.08);
  l.target.position.set(0.6, 0, 0.1);
  l.castShadow = false;
  g.add(l, l.target);
  sphere(0.025, glow('#fff1d6', 3), 0.74, H - 0.44, 0.08, g);
}

function acPortable(d: Product, g: THREE.Group) {
  const [W, Dp, H] = d.dims as number[];
  rbox(W, H, Dp, 0.03, plain('#f2f1ed', { rough: 0.45 }), 0, H / 2 + 0.02, 0, g);
  for (let i = 0; i < 8; i++) box(W * 0.75, 0.006, 0.004, plain('#cfcdc6'), 0, H * 0.75 + i * 0.016, Dp / 2 + 0.001, g);
  rbox(0.1, 0.03, 0.004, 0.003, glow('#7fd3ff', 0.6), 0, H - 0.04, Dp / 2 + 0.002, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) sphere(0.02, M.rubber(), sx * (W / 2 - 0.05), 0.02, sz * (Dp / 2 - 0.05), g);
  tube([[0, H * 0.6, -Dp / 2], [0, H * 0.75, -Dp / 2 - 0.2], [0, H * 0.9, -Dp / 2 - 0.45]], 0.065, plain('#d9d7d0', { rough: 0.7 }), g);
}

function fan(d: Product, g: THREE.Group) {
  const H = (d.dims as number[])[2];
  cyl(0.15, 0.16, 0.035, plain('#e8e6df', { rough: 0.5 }), 0, 0.0175, 0, g, 40);
  const body = cyl(0.1, 0.11, H - 0.05, plain('#f0eee8', { rough: 0.45 }), 0, H / 2 + 0.02, 0, g, 40);
  body.scale.z = 0.8;
  for (let i = 0; i < 26; i++) box(0.12, 0.004, 0.005, plain('#3a3a38'), 0, 0.2 + i * 0.026, 0.085, g);
}

function rug(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, Dp] = d.dims as number[];
  const outer = c.st.key === 'motor' || c.st.key === 'moody' ? '#3a3936' : c.st.key === 'ladrillo' ? '#6f6a60' : '#cfc4b1';
  const inner = c.st.key === 'motor' || c.st.key === 'moody' ? '#2c2b29' : c.st.key === 'ladrillo' ? '#5d584f' : '#bdb09a';
  const a = rbox(W, 0.012, Dp, 0.005, pbr('carpet', outer, { rep: [W * 2, Dp * 2], rough: 1, sheen: 0.8 }), 0, 0.006, 0, g);
  a.castShadow = false;
  const b = rbox(W - 0.18, 0.013, Dp - 0.18, 0.004, pbr('carpet', inner, { rep: [W * 2, Dp * 2], rough: 1, sheen: 0.8 }), 0, 0.007, 0, g);
  b.castShadow = false;
}

/** Planta grande de piso: matera de cerámica y follaje (hojas de monstera o de ficus). */
function floorPlant(d: Product, g: THREE.Group) {
  const [W, , H] = d.dims as number[];
  const ficus = d.style === 'ficus';
  const potR = ficus ? 0.15 : 0.175;
  const potH = ficus ? 0.32 : 0.36;
  cyl(potR, potR * 0.82, potH, plain(ficus ? '#1f1f1f' : '#d9d2c5', { rough: 0.65 }), 0, potH / 2, 0, g, 40);
  cyl(potR - 0.012, potR - 0.012, 0.01, plain('#2e241c', { rough: 1 }), 0, potH - 0.02, 0, g, 32);
  const greens = ['#3f5a33', '#4c6a3b', '#5b7a45', '#36502c'].map((c) => plain(c, { rough: 0.55, side: THREE.DoubleSide }));
  const leafGeo = new THREE.SphereGeometry(1, 18, 10);
  if (ficus) {
    // Tronco recto y hojas grandes en violín agrupadas arriba.
    cyl(0.02, 0.026, H - potH - 0.1, plain('#6b5442', { rough: 0.9 }), 0, potH + (H - potH - 0.1) / 2, 0, g, 12);
    for (let i = 0; i < 34; i++) {
      const a = i * 2.399963;
      const y = potH + (H - potH) * (0.35 + ((i * 37) % 64) / 100);
      const r = 0.08 + ((i * 53) % 10) / 45;
      const leaf = new THREE.Mesh(leafGeo, greens[i % 4]);
      leaf.scale.set(0.06, 0.006, 0.11);
      leaf.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      leaf.rotation.set(0.6 - ((i * 7) % 5) / 6, -a, 0.3);
      leaf.castShadow = true;
      g.add(leaf);
    }
    return;
  }
  // Monstera: tallos que salen de la matera en abanico y hojas anchas al final.
  for (let i = 0; i < 16; i++) {
    const a = i * 2.399963;
    const len = (H - potH) * (0.55 + ((i * 31) % 40) / 100);
    const out = W * 0.42 * (0.5 + ((i * 17) % 50) / 100);
    const tip = new THREE.Vector3(Math.cos(a) * out, potH + len, Math.sin(a) * out);
    tube([[0, potH - 0.02, 0], [tip.x * 0.35, potH + len * 0.6, tip.z * 0.35], [tip.x, tip.y, tip.z]], 0.006, plain('#4f6b3c', { rough: 0.7 }), g);
    const leaf = new THREE.Mesh(leafGeo, greens[i % 4]);
    leaf.scale.set(0.13, 0.008, 0.16);
    leaf.position.copy(tip);
    leaf.rotation.set(-0.5 + ((i * 11) % 7) / 10, -a, 0.2);
    leaf.castShadow = true;
    g.add(leaf);
  }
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
    case 'chair': officeChair(d, g, c); break;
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
