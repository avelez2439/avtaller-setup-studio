import * as THREE from 'three';
import { product } from '../data/catalog';
import type { ChairLook, DeskLook, Placed, Product, StyleDef } from '../core/types';
import { box, cyl, extrude, glow, pbr, plain, profile4080, rbox, roundRect, sphere, tube } from './materials';

/** Contexto para modelar: estilo y alturas que salen del cálculo ergonómico. */
export interface ModelCtx {
  st: StyleDef;
  /** Altura real del tablero (escritorio elevable ajustado a la estatura). */
  deskTop?: number;
  /** Altura del asiento ajustada a la estatura. */
  seatH?: number;
}

export function group(uid: number, parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  g.userData.uid = uid;
  parent.add(g);
  return g;
}

/* Paleta de materiales compartidos */
const M = {
  oak: (st: StyleDef, len = 1.6) => pbr('wood', st.key === 'motor' ? '#6e4a30' : st.key === 'ladrillo' ? '#8a5e3c' : '#b98a5c', { rep: [len / 1.2, 0.5], rough: 1, normal: 0.7, clearcoat: 0.25 }),
  walnut: (len = 1.8) => pbr('wood', '#74503a', { rep: [len / 1.2, 0.5], rough: 1, normal: 0.7, clearcoat: 0.3 }),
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
  /** Cuero o cuerina lisa de tapicería (sin grano marcado). */
  smoothLeather: (c: string) => plain(c, { rough: 0.42, clearcoat: 0.35 }),
};

/* ------------------------------ Escritorios ------------------------------ */

/** Escritorios de tienda (IKEA) según su tipo de estructura. */
function deskLook(d: Product, g: THREE.Group, c: ModelCtx) {
  const L = d.look as DeskLook;
  const [W, D] = d.dims as number[];
  const H = c.deskTop ?? (d.dims as number[])[2];
  const t = d.top ?? 0.025;
  const frame = M.powder(L.frame);
  const woodTop = L.type === 'cabinet' || L.type === 'panels' || L.type === 'legs4';
  const topM = woodTop ? pbr('wood', L.top, { rep: [W / 1.2, 0.5], rough: 1, normal: 0.5, clearcoat: L.type === 'cabinet' ? 0.2 : 0.05 }) : plain(L.top, { rough: 0.6 });
  rbox(W, t, D, 0.003, topM, 0, H - t / 2, 0, g);

  if (L.type === 'ladder') {
    // UTESPELARE: dos marcos en escalera de tubo rectangular, travesaño trasero y panel de malla.
    for (const sx of [-1, 1]) {
      const x = sx * (W / 2 - 0.08);
      for (const sz of [-1, 1]) rbox(0.05, H - t, 0.03, 0.006, frame, x, (H - t) / 2, sz * (D / 2 - 0.06), g);
      for (const y of [0.03, 0.3, H - t - 0.03]) rbox(0.04, 0.025, D - 0.12, 0.005, frame, x, y, 0, g);
      for (const sz of [-1, 1]) rbox(0.07, 0.015, 0.05, 0.004, M.rubber(), x, 0.0075, sz * (D / 2 - 0.06), g);
    }
    rbox(W - 0.16, 0.05, 0.025, 0.005, frame, 0, H - t - 0.06, -D / 2 + 0.06, g);
    if (L.mesh) {
      // Inserto de malla metálica a la derecha para ventilar la torre.
      const meshM = pbr('fabric', '#111111', { rep: [28, 18], rough: 1, normal: 2, metal: 0.6 });
      box(0.42, 0.003, D * 0.62, meshM, W / 2 - 0.3, H + 0.0005, -0.03, g);
      rbox(0.44, 0.004, D * 0.64, 0.002, frame, W / 2 - 0.3, H - 0.001, -0.03, g).scale.set(1, 1, 1);
    }
    // Canasta pasacables en tela
    rbox(W * 0.55, 0.09, 0.14, 0.02, M.felt('#1a1a1a'), 0, H - t - 0.07, -D / 2 + 0.12, g);
  } else if (L.type === 'panels') {
    // MICKE: costados de tablero, cajón a la derecha, repisa posterior y patas metálicas delanteras.
    const panel = pbr('wood', L.top, { rep: [0.6, 1], rot: Math.PI / 2, rough: 1, normal: 0.4 });
    rbox(0.03, H - t, D, 0.003, panel, -W / 2 + 0.015, (H - t) / 2, 0, g);
    const cw = 0.36;
    rbox(0.02, H - t, D, 0.003, panel, W / 2 - cw, (H - t) / 2, 0, g);
    rbox(0.02, H - t, D, 0.003, panel, W / 2 - 0.01, (H - t) / 2, 0, g);
    rbox(cw, 0.14, 0.018, 0.003, panel, W / 2 - cw / 2, H - t - 0.08, D / 2 - 0.009, g);
    rbox(0.1, 0.012, 0.01, 0.004, M.alu(), W / 2 - cw / 2, H - t - 0.06, D / 2 + 0.004, g);
    rbox(cw - 0.03, 0.018, D - 0.04, 0.002, panel, W / 2 - cw / 2, 0.32, 0, g);
    rbox(W - 0.05, 0.12, 0.015, 0.002, panel, 0, H - t - 0.08, -D / 2 + 0.03, g);
    rbox(0.08, 0.02, 0.05, 0.004, M.plastic('#3a3a3a'), -W / 2 + 0.2, H + 0.001, -D / 2 + 0.06, g);
  } else if (L.type === 'cabinet') {
    // FJÄLLBO: marco de acero negro, gabinete con puerta a la izquierda y repisa baja.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) rbox(0.035, H - t, 0.035, 0.004, frame, sx * (W / 2 - 0.02), (H - t) / 2, sz * (D / 2 - 0.02), g);
    for (const sz of [-1, 1]) rbox(W - 0.04, 0.03, 0.02, 0.003, frame, 0, H - t - 0.02, sz * (D / 2 - 0.02), g);
    for (const sx of [-1, 1]) rbox(0.02, 0.03, D - 0.04, 0.003, frame, sx * (W / 2 - 0.02), 0.1, 0, g);
    rbox(W - 0.06, 0.012, D - 0.06, 0.002, frame, 0, 0.1, 0, g);
    const cw = 0.42;
    rbox(cw, 0.4, D - 0.06, 0.004, frame, -W / 2 + 0.03 + cw / 2, H - t - 0.23, 0, g);
    rbox(cw - 0.02, 0.38, 0.008, 0.003, plain('#1c1c1c', { rough: 0.5, metal: 0.3 }), -W / 2 + 0.03 + cw / 2, H - t - 0.23, D / 2 - 0.025, g);
    rbox(0.012, 0.1, 0.012, 0.004, M.alu(), -W / 2 + cw - 0.02, H - t - 0.23, D / 2 - 0.015, g);
  } else {
    // LAGKAPTEN + ADILS: cuatro patas cilíndricas de acero con regatón.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      cyl(0.0175, 0.0175, H - t, frame, sx * (W / 2 - 0.06), (H - t) / 2, sz * (D / 2 - 0.06), g, 24);
      cyl(0.019, 0.019, 0.012, M.plastic(L.frame), sx * (W / 2 - 0.06), 0.006, sz * (D / 2 - 0.06), g, 20);
    }
  }
}

function deskAvt(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, D] = d.dims as number[];
  const H = c.deskTop ?? (d.dims as number[])[2];
  const t = d.top ?? 0.04;
  const oak = M.oak(c.st, W);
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

function deskLift(d: Product, g: THREE.Group, c: ModelCtx) {
  const [W, D] = d.dims as number[];
  const H = c.deskTop ?? (d.dims as number[])[2];
  const t = d.top ?? 0.025;
  const premium = d.brand === 'UPLIFT';
  const topM = premium ? M.oak(c.st, W) : plain('#e6e1d6', { rough: 0.55 });
  rbox(W, t, D, 0.004, topM, 0, H - t / 2, 0, g);
  const frame = premium ? M.powder(c.st.key === 'minimal' ? '#e9e7e2' : '#1e1e1d') : M.powder('#2b2b2a');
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
    if (avt) for (const sx of [-1, 1]) rbox(0.02, 0.28, L * 0.62, 0.006, M.oak(c.st, L), sx * (W / 2 + 0.012), 0.18, L * 0.12, g);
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
  rbox(0.32, 0.03, 0.26, 0.004, avt ? M.oak(c.st, 0.3) : frameM, 0, 0.69, -L / 2 + 0.44, g);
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
  const L = d.look as ChairLook | undefined;
  const premium = d.tier === 'Premium';
  const chrome = L?.base === 'chrome';
  const frameM = L ? (chrome ? M.alu() : M.plastic('#161616')) : premium ? (d.brand === 'Herman Miller' ? plain('#2b2b2c', { rough: 0.5, metal: 0.3 }) : M.powder('#3a3a3a')) : M.plastic('#1a1a1a');
  const cushion = L
    ? (L.back === 'mesh' || L.back === 'fabric' ? M.fabric(L.color) : M.smoothLeather(L.color))
    : d.brand === 'Herman Miller' ? M.mesh('#2a2a2a') : d.brand === 'Steelcase' ? M.fabric('#4a4f55') : M.fabric(d.brand === 'Marsail' ? '#2b2b2b' : c.st.fabric);
  starBase(g, chrome ? plain('#c9ccce', { rough: 0.15, metal: 1 }) : premium && !L ? plain('#2a2a2a', { rough: 0.3, metal: 0.7 }) : M.plastic('#161616'));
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
  const H = (d.dims as number[])[2];
  const hasHead = L ? !!L.head : d.brand === 'Marsail' || H > 1.15;
  const backH = Math.max(0.36, (H - (c.seatH ?? seatH)) - (hasHead ? 0.2 : 0.04));
  const R = 0.55;
  const arcW = L?.back === 'tufted' ? 0.52 : 0.46;
  const ang = arcW / R;
  const thick = L?.back === 'tufted' || L?.back === 'leather' ? 0.06 : 0.025;
  const shape = new THREE.Shape();
  shape.absarc(0, R, R, -Math.PI / 2 - ang / 2, -Math.PI / 2 + ang / 2, false);
  shape.absarc(0, R, R - thick, -Math.PI / 2 + ang / 2, -Math.PI / 2 - ang / 2, true);
  const backM = d.brand === 'Herman Miller' ? M.mesh('#262626') : L?.back === 'mesh' ? M.mesh(L.color) : cushion;
  const back = extrude(shape, backH, backM, g, 0.012);
  // El perfil (x ancho, y concavidad) se lleva a: y → −z (hacia quien se sienta), extrusión → arriba, reclinado 7°.
  back.rotation.x = -Math.PI / 2 + 0.12;
  back.position.set(0, seatH + 0.06 + backH / 2, 0.27);
  if (L?.back === 'mesh') {
    // Marco plástico perimetral del respaldo en malla.
    const y0 = seatH + 0.07;
    const y1 = seatH + 0.05 + backH;
    tube([[-0.23, y0, 0.27], [-0.24, (y0 + y1) / 2, 0.3], [-0.22, y1, 0.33], [0.22, y1, 0.33], [0.24, (y0 + y1) / 2, 0.3], [0.23, y0, 0.27]], 0.014, M.plastic('#1a1a1a'), g);
  }
  if (L?.back === 'tufted') {
    // Capitoné: botones en retícula sobre el respaldo.
    const bm = M.smoothLeather(L.color);
    for (let r = 0; r < 4; r++) for (let k = -1; k <= 1; k++) {
      const y = seatH + 0.14 + r * (backH - 0.12) / 3.4;
      const t = 0.27 + (y - seatH) * 0.12 - 0.035;
      const x = k * 0.13 + (r % 2 ? 0.065 : 0);
      if (Math.abs(x) < 0.2) sphere(0.012, bm, x, y, t, g, 0.6);
    }
    for (const sx of [-1, 1]) {
      const roll = cyl(0.05, 0.05, 0.42, cushion, sx * 0.27, seatH + 0.17, 0.03, g, 28);
      roll.rotation.x = Math.PI / 2;
    }
  }
  if (d.brand === 'Herman Miller') {
    // Marco perimetral del respaldo
    tube([[-0.24, seatH + 0.05, 0.27], [-0.25, seatH + backH * 0.5, 0.3], [-0.22, seatH + backH, 0.33], [0.22, seatH + backH, 0.33], [0.25, seatH + backH * 0.5, 0.3], [0.24, seatH + 0.05, 0.27]], 0.012, frameM, g);
  }
  // Soporte lumbar
  if (L?.back !== 'tufted') rbox(0.3, 0.07, 0.035, 0.015, frameM, 0, seatH + 0.2, 0.25, g);
  // Apoyabrazos
  if (L?.back !== 'tufted') {
    if (chrome) {
      // Brazo continuo en tubo cromado (ALEFJÄLL)
      for (const sx of [-1, 1]) tube([[sx * 0.25, seatH - 0.03, -0.12], [sx * 0.28, seatH + 0.2, -0.08], [sx * 0.28, seatH + 0.21, 0.12], [sx * 0.26, seatH + 0.05, 0.22]], 0.011, M.alu(), g);
      for (const sx of [-1, 1]) rbox(0.06, 0.025, 0.22, 0.01, M.smoothLeather(L?.color ?? '#333'), sx * 0.28, seatH + 0.225, 0.02, g);
    } else {
      for (const sx of [-1, 1]) {
        rbox(0.035, 0.24, 0.05, 0.01, frameM, sx * 0.27, seatH + 0.06, 0.08, g);
        rbox(0.08, 0.03, 0.25, 0.012, M.plastic('#1b1b1b'), sx * 0.28, seatH + 0.19, 0.05, g);
      }
    }
  }
  if (hasHead) {
    rbox(0.28, 0.13, 0.06, 0.03, L?.back === 'mesh' ? M.mesh(L.color) : cushion, 0, seatH + backH + 0.14, 0.35, g);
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
  const m = lib ? M.walnut(H) : plain(c.st.key === 'motor' ? '#232322' : '#f2efe8', { rough: 0.6 });
  const outer = lib ? 0.03 : 0.039;
  const inner = lib ? 0.025 : 0.015;
  rbox(W, outer, Dp, 0.002, m, 0, outer / 2, 0, g);
  rbox(W, outer, Dp, 0.002, m, 0, H - outer / 2, 0, g);
  rbox(outer, H, Dp, 0.002, m, -W / 2 + outer / 2, H / 2, 0, g);
  rbox(outer, H, Dp, 0.002, m, W / 2 - outer / 2, H / 2, 0, g);
  if (lib) rbox(W, H, 0.012, 0.001, M.walnut(H), 0, H / 2, -Dp / 2 + 0.006, g);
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
  const outer = c.st.key === 'motor' ? '#3a3936' : c.st.key === 'ladrillo' ? '#6f6a60' : '#cfc4b1';
  const inner = c.st.key === 'motor' ? '#2c2b29' : c.st.key === 'ladrillo' ? '#5d584f' : '#bdb09a';
  const a = rbox(W, 0.012, Dp, 0.005, pbr('carpet', outer, { rep: [W * 2, Dp * 2], rough: 1, sheen: 0.8 }), 0, 0.006, 0, g);
  a.castShadow = false;
  const b = rbox(W - 0.18, 0.013, Dp - 0.18, 0.004, pbr('carpet', inner, { rep: [W * 2, Dp * 2], rough: 1, sheen: 0.8 }), 0, 0.007, 0, g);
  b.castShadow = false;
}

/** Modelo de un objeto de piso; devuelve el grupo seleccionable. */
export function buildFloorItem(it: Placed, parent: THREE.Object3D, c: ModelCtx): THREE.Group {
  const d = product(it.id);
  const g = group(it.uid, parent);
  switch (d.kind) {
    case 'desk': (d.look ? deskLook : d.brand === 'AV Taller' ? deskAvt : deskLift)(d, g, c); break;
    case 'cockpit': cockpit(d, g, c); break;
    case 'chair': officeChair(d, g, c); break;
    case 'shelf': shelf(d, g, c); break;
    case 'tower': tower(d, g, c); break;
    case 'ups': ups(d, g); break;
    case 'lamp': lamp(d, g); break;
    case 'acport': acPortable(d, g); break;
    case 'fan': fan(d, g); break;
    case 'rug': rug(d, g, c); break;
    default: break;
  }
  return g;
}

export { M, roundRect };
