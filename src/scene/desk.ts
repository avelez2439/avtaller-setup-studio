import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Acc, Rig } from '../core/rig';
import type { Product, StyleDef } from '../core/types';
import { DESK_LAMP_BEAM } from '../core/lighting';
import { box, cyl, glow, pbr, plain, rbox, sphere, tube } from './materials';
import { M } from './models';
import { PHOT, pointLm, spotLm } from './fixtures';

/* ------------------------------ Teclados ------------------------------ */
interface KbLook { body: THREE.Material; key: THREE.Material; accent?: THREE.Material; bodyFrac: number; pitch: number }

function kbLook(brand: string): KbLook {
  if (brand === 'Apple') return { body: plain('#d4d5d7', { rough: 0.32, metal: 0.9 }), key: plain('#f5f5f3', { rough: 0.5 }), bodyFrac: 0.5, pitch: 0.0185 };
  if (brand === 'Keychron') return { body: plain('#55585c', { rough: 0.35, metal: 0.85 }), key: plain('#d8d2c4', { rough: 0.75 }), accent: plain('#3c3e42', { rough: 0.75 }), bodyFrac: 0.55, pitch: 0.019 };
  // Mode SixtyFive: aluminio anodizado grafito con teclas crema y acentos gris.
  if (brand === 'Mode Designs') return { body: plain('#2a2b2d', { rough: 0.3, metal: 0.85 }), key: plain('#d9d2c2', { rough: 0.7 }), accent: plain('#6d7074', { rough: 0.7 }), bodyFrac: 0.6, pitch: 0.019 };
  // Lofree Hyzen: unicuerpo de aluminio plata, perfil bajo, teclas gris claro y Enter en acento.
  if (brand === 'Lofree') return { body: plain('#c9cacc', { rough: 0.28, metal: 0.9 }), key: plain('#ecebe7', { rough: 0.55 }), accent: plain('#d97757', { rough: 0.6 }), bodyFrac: 0.62, pitch: 0.019 };
  return { body: plain('#2f3033', { rough: 0.55, metal: 0.25 }), key: plain('#1f2023', { rough: 0.6 }), bodyFrac: 0.5, pitch: 0.019 };
}

/** Teclado: cuña con teclas en retícula (InstancedMesh) y barra espaciadora. */
function keyboard(a: Acc, g: THREE.Group) {
  const L = kbLook(a.d.brand);
  const { w, dp, h } = a;
  const hb = h * L.bodyFrac;
  const kh = h - hb;
  const k = new THREE.Group();
  // Inclinación: el borde posterior queda más alto (perfil en cuña).
  k.rotation.x = Math.atan((h * 0.35) / dp);
  k.position.y = h * 0.12;
  g.add(k);
  rbox(w, hb, dp, Math.min(0.006, hb / 2), L.body, 0, hb / 2, 0, k);
  const p = L.pitch;
  const cols = Math.max(10, Math.floor((w - 0.014) / p));
  const rows = Math.min(6, Math.max(4, Math.floor((dp - 0.012) / p)));
  const ks = p * 0.84;
  const x0 = -((cols - 1) * p) / 2;
  const z0 = -((rows - 1) * p) / 2;
  const spaceFrom = Math.floor(cols * 0.28);
  const spaceTo = Math.min(cols - 1, spaceFrom + Math.round(cols * 0.36));
  const geo = new RoundedBoxGeometry(ks, kh, ks, 2, Math.min(0.002, kh / 2.2));
  const inst = new THREE.InstancedMesh(geo, L.key, cols * rows);
  const m4 = new THREE.Matrix4();
  let n = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (r === rows - 1 && c > spaceFrom && c <= spaceTo) continue;
    m4.makeTranslation(x0 + c * p, hb + kh / 2, z0 + r * p);
    inst.setMatrixAt(n++, m4);
  }
  inst.count = n;
  inst.castShadow = inst.receiveShadow = true;
  k.add(inst);
  // Barra espaciadora
  const sw = (spaceTo - spaceFrom) * p + ks;
  rbox(sw, kh, ks, Math.min(0.002, kh / 2.2), L.key, x0 + ((spaceFrom + spaceTo + 1) / 2) * p, hb + kh / 2, z0 + (rows - 1) * p, k);
  // Teclas de acento (Escape y Enter) en el teclado de aluminio.
  if (L.accent) {
    rbox(ks, kh * 1.02, ks, 0.002, L.accent, x0, hb + kh / 2, z0, k);
    rbox(ks * 1.6, kh * 1.02, ks, 0.002, L.accent, x0 + (cols - 1.5) * p, hb + kh / 2, z0 + 3 * p, k);
  }
}

/* ------------------------------ Mouse y trackpad ------------------------------ */
function mouse(a: Acc, g: THREE.Group) {
  const { w, dp, h } = a;
  if (a.d.brand === 'Apple') {
    const t = rbox(w, h, dp, 0.004, plain('#ecebe8', { rough: 0.22, clearcoat: 0.6 }), 0, h / 2, 0, g);
    t.rotation.x = Math.atan((h * 0.5) / dp);
    return;
  }
  // Cuerpo ergonómico: elipsoide inclinado hacia la derecha con apoyo de pulgar.
  const shell = plain('#3a3b3e', { rough: 0.55 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), shell);
  body.scale.set(w / 2, h, dp / 2);
  body.rotation.z = -0.12;
  body.castShadow = body.receiveShadow = true;
  g.add(body);
  const thumb = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), plain('#2a2b2d', { rough: 0.7 }));
  thumb.scale.set(0.018, h * 0.35, dp * 0.3);
  thumb.position.set(-w / 2 + 0.006, 0, 0.005);
  thumb.castShadow = true;
  g.add(thumb);
  const wheel = cyl(0.009, 0.009, 0.007, plain('#9a9c9f', { rough: 0.3, metal: 0.9 }), 0, h * 0.88, -dp * 0.22, g, 24);
  wheel.rotation.z = Math.PI / 2;
  box(0.0015, 0.002, dp * 0.35, plain('#151516'), 0, h * 0.97, -dp * 0.18, g);
}

/* ------------------------------ Tapete ------------------------------ */
function deskmat(a: Acc, g: THREE.Group) {
  const { w, dp, h } = a;
  if (a.d.brand === 'Orbitkey') {
    rbox(w, h, dp, 0.012, pbr('leather', a.tone ?? '#2f2c29', { rep: [w * 5, dp * 5], rough: 1, normal: 0.3, clearcoat: 0.05 }), 0, h / 2, 0, g);
  } else if (a.d.brand === 'Oakywood') {
    rbox(w, h * 0.35, dp, 0.01, pbr('felt', '#b0875c', { rep: [w * 4, dp * 4], rough: 1, normal: 0.6 }), 0, h * 0.175, 0, g);
    rbox(w - 0.002, h * 0.65, dp - 0.002, 0.01, pbr('felt', a.tone ?? '#5e5d5b', { rep: [w * 8, dp * 8], rough: 1, normal: 0.35, sheen: 0.5 }), 0, h * 0.35 + h * 0.325, 0, g);
  } else {
    rbox(w, h, dp, 0.012, pbr('felt', a.tone ?? '#47474a', { rep: [w * 8, dp * 8], rough: 1, normal: 0.35, sheen: 0.5 }), 0, h / 2, 0, g);
  }
  g.children.forEach((c) => (c.castShadow = false));
}

/* ------------------------------ Repisa de monitores ------------------------------ */
function riser(a: Acc, g: THREE.Group, st: StyleDef) {
  const { w, dp, h } = a;
  const t = 0.018;
  const balolo = a.d.brand === 'BALOLO';
  const wood = a.d.brand === 'AV Taller' ? M.oak(st, w, a.tone) : balolo ? M.walnut(w, a.tone) : pbr('wood', '#9b7a58', { rep: [w / 1.2, 0.4], rough: 1, normal: 0.6, clearcoat: 0.15 });
  if (balolo) {
    // Bandejas y portalápices en nogal colgados de la rejilla, al frente bajo la repisa.
    for (const sx of [-1, 1]) {
      const tx = sx * w * 0.28;
      rbox(0.2, 0.012, 0.09, 0.003, wood, tx, h - t - 0.03, dp / 2 - 0.06, g);
      rbox(0.2, 0.022, 0.006, 0.002, wood, tx, h - t - 0.02, dp / 2 - 0.016, g);
    }
    cyl(0.03, 0.03, 0.09, wood, w / 2 - 0.12, h + 0.045, dp / 2 - 0.05, g, 24);
    for (const [px, c] of [[-0.008, '#1b1b1b'], [0.008, '#c9a24a']] as [number, string][]) {
      const pen = cyl(0.0035, 0.0035, 0.14, plain(c, { rough: 0.3, metal: 0.5 }), w / 2 - 0.12 + px, h + 0.1, dp / 2 - 0.05, g, 10);
      pen.rotation.z = px * 6;
    }
  }
  rbox(w, t, dp, 0.003, wood, 0, h - t / 2, 0, g);
  const legX = a.d.brand === 'Oakywood' ? 0.36 : w / 2 - 0.05;
  for (const sx of [-1, 1]) {
    rbox(t, h - t, dp - 0.01, 0.003, wood, sx * legX, (h - t) / 2, 0, g);
    box(t + 0.002, 0.002, dp - 0.012, M.felt('#2a2a2a'), sx * legX, 0.001, 0, g);
  }
  // Pasacables al fondo
  if (a.d.brand === 'AV Taller') box(0.12, t + 0.001, 0.025, plain('#1e1d1b', { rough: 0.8 }), 0, h - t / 2, -dp / 2 + 0.03, g);
}

/* ------------------------------ Lámpara de escritorio ------------------------------ */
/** Hue Go: domo de luz cálida sobre base blanca, luz de acento omnidireccional. */
function hueGo(a: Acc, g: THREE.Group) {
  const r = a.w / 2;
  cyl(r * 0.92, r, a.h * 0.25, plain('#f1f0ec', { rough: 0.4 }), 0, a.h * 0.125, 0, g, 40);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r * 0.9, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glow('#ffcf9c', 2.4));
  dome.scale.y = 0.85;
  dome.position.y = a.h * 0.25;
  g.add(dome);
  const l = pointLm(0xffc890, a.d.lm ?? 300, 4);
  l.position.set(0, a.h * 0.6, 0);
  g.add(l);
}

/** FADO: esfera de vidrio opal sobre base corta; luz difusa de acento. */
function fado(a: Acc, g: THREE.Group) {
  const r = a.w / 2;
  cyl(0.05, 0.055, 0.02, plain('#e8e5de', { rough: 0.6 }), 0, 0.01, 0, g, 32);
  const ball = sphere(r * 0.97, glow('#ffe1bd', 1.5), 0, 0.02 + r * 0.93, 0, g);
  ball.castShadow = false;
  const l = pointLm(0xffc890, a.d.lm ?? 470, 4);
  l.position.set(0, 0.02 + r, 0);
  g.add(l);
}

function desklamp(a: Acc, g: THREE.Group, toward: number) {
  if (a.d.style === 'go') { hueGo(a, g); return; }
  if (a.d.style === 'fado') { fado(a, g); return; }
  const H = a.h;
  const reach = Math.min(a.d.reach ?? 0.4, 0.42);
  const arm = new THREE.Group();
  arm.rotation.y = toward;
  g.add(arm);
  const brand = a.d.brand;
  const headY = H * 0.85;
  const hx = 0;
  const hz = reach * 0.8;
  let mat: THREE.Material;
  if (brand === 'Dyson') {
    mat = plain('#2d3a4c', { rough: 0.35, metal: 0.7 });
    const cu = plain('#b87a4f', { rough: 0.3, metal: 0.95 });
    rbox(0.2, 0.025, 0.2, 0.03, mat, 0, 0.0125, 0, arm);
    cyl(0.016, 0.016, headY, cu, 0, headY / 2 + 0.02, 0, arm, 24);
    const bar = cyl(0.018, 0.018, hz + 0.05, mat, hx, headY + 0.03, hz / 2, arm, 24);
    bar.rotation.x = Math.PI / 2;
    rbox(0.05, 0.02, 0.09, 0.008, mat, hx, headY + 0.015, hz, arm);
    box(0.03, 0.002, 0.07, glow('#fff1dc', 3), hx, headY + 0.004, hz, arm);
  } else if (brand === 'Anglepoise') {
    mat = plain('#1b1b1c', { rough: 0.4, metal: 0.4 });
    cyl(0.09, 0.095, 0.035, mat, 0, 0.0175, 0, arm, 40);
    const elbow: [number, number, number] = [0, H * 0.55, hz * 0.25];
    tube([[0, 0.05, 0], elbow], 0.007, mat, arm);
    tube([elbow, [hx, headY + 0.05, hz]], 0.007, mat, arm);
    for (const sx of [-0.015, 0.015]) tube([[sx, 0.08, 0.01], [sx, H * 0.45, hz * 0.2]], 0.0035, plain('#9a9a9a', { rough: 0.3, metal: 0.9 }), arm);
    const shade = cyl(0.025, 0.065, 0.12, mat, hx, headY, hz + 0.02, arm, 40);
    shade.rotation.x = 0.5;
    sphere(0.02, glow('#fff1dc', 3), hx, headY - 0.04, hz + 0.04, arm);
  } else {
    mat = M.alu();
    cyl(0.1, 0.1, 0.02, mat, 0, 0.01, 0, arm, 48);
    const elbow: [number, number, number] = [0, H * 0.62, hz * 0.15];
    tube([[0, 0.02, 0], elbow], 0.006, mat, arm);
    tube([elbow, [hx, headY + 0.05, hz]], 0.005, mat, arm);
    tube([[0.006, 0.03, 0], [0.006, H * 0.5, hz * 0.12]], 0.0015, mat, arm);
    const shade = cyl(0.022, 0.06, 0.13, mat, hx, headY, hz + 0.02, arm, 40);
    shade.rotation.x = 0.45;
    sphere(0.018, glow('#fff1dc', 3), hx, headY - 0.045, hz + 0.04, arm);
  }
  const l = spotLm(0xffe6c8, a.d.lm ?? 500, DESK_LAMP_BEAM);
  l.position.set(hx, headY - 0.02, hz);
  l.target.position.set(hx, -headY, hz + 0.15);
  arm.add(l, l.target);
}

/* ------------------------------ Luz de fondo ------------------------------ */
function backlight(a: Acc, g: THREE.Group, rig: Rig) {
  const warm = '#ffc48a';
  const lm = a.d.lm ?? 500;
  if (a.d.style === 'deskstrip') {
    // Tira bajo el borde posterior del tablero: baña el muro de abajo hacia arriba.
    box(a.w, 0.008, 0.012, plain('#1b1b1b', { rough: 0.6 }), 0, -0.012, -0.004, g);
    box(a.w * 0.98, 0.004, 0.003, glow(warm, 3), 0, -0.012, -0.011, g);
    const l = new THREE.RectAreaLight(warm, (lm / (Math.PI * a.w * 0.05)) * PHOT, a.w, 0.05);
    l.position.set(0, 0, -0.03);
    l.rotation.x = 0.35;
    g.add(l);
    return;
  }
  if (a.d.style === 'strip') {
    // Tira en el respaldo de la pantalla central, alumbra el muro.
    const c = rig.panels[Math.floor(rig.panels.length / 2)];
    if (!c) return;
    const sg = new THREE.Group();
    sg.position.set(0, c.y - a.y, -0.005);
    g.add(sg);
    const w = c.w * 0.92;
    const hh = c.h * 0.88;
    for (const [bw, bh, x, y] of [[w, 0.008, 0, hh / 2], [w, 0.008, 0, -hh / 2], [0.008, hh, -w / 2, 0], [0.008, hh, w / 2, 0]] as number[][])
      box(bw, bh, 0.004, glow(warm, 2.5), x, y, 0, sg);
    const l = new THREE.RectAreaLight(warm, (lm / (Math.PI * w * hh)) * PHOT, w, hh);
    l.position.set(0, 0, -0.01);
    sg.add(l);
    return;
  }
  // Barra Hue Play de pie, girada hacia el muro.
  rbox(0.05, 0.006, 0.05, 0.003, plain('#1a1a1a', { rough: 0.6 }), 0, 0.003, 0, g);
  const bar = new THREE.Group();
  bar.position.set(0, 0.006 + a.w / 2, 0);
  bar.rotation.x = -0.25;
  g.add(bar);
  rbox(a.dp, a.w, a.h, 0.008, plain('#161616', { rough: 0.45 }), 0, 0, 0, bar);
  box(a.dp * 0.8, a.w * 0.92, 0.002, glow(warm, 3), 0, 0, -a.h / 2 - 0.001, bar);
  const l = new THREE.RectAreaLight(warm, (lm / (Math.PI * a.w * 0.04)) * PHOT, 0.04, a.w);
  l.position.set(0, 0, -a.h / 2 - 0.004);
  bar.add(l);
}

/* ------------------------------ Cargador, organizador y planta ------------------------------ */
function charger(a: Acc, g: THREE.Group) {
  const { w, dp, h } = a;
  const m = plain('#2b2b2c', { rough: 0.35, metal: 0.8 });
  rbox(w, 0.012, dp, 0.006, m, 0, 0.006, 0, g);
  cyl(0.02, 0.02, 0.006, plain('#141414', { rough: 0.4 }), 0, 0.015, dp / 2 - 0.03, g, 32);
  const back = new THREE.Group();
  back.position.set(0, 0.012, -dp / 2 + 0.03);
  back.rotation.x = -0.28;
  g.add(back);
  rbox(w * 0.9, h, 0.012, 0.005, m, 0, h / 2, 0, back);
  // Celular en carga
  rbox(0.0715, 0.147, 0.008, 0.008, plain('#0e0e10', { rough: 0.08, clearcoat: 1 }), 0, h * 0.35 + 0.073, 0.011, back);
}

function organizer(a: Acc, g: THREE.Group) {
  const { w, dp, h } = a;
  if (a.d.brand === 'Orbitkey') {
    rbox(w, h, dp, 0.012, plain('#1c1c1d', { rough: 0.6 }), 0, h / 2, 0, g);
    box(w * 0.3, 0.001, dp * 0.6, plain('#2c2c2e', { rough: 0.9 }), w * 0.28, h + 0.0005, 0, g);
    return;
  }
  const wal = M.walnut(w, a.tone);
  const t = 0.008;
  rbox(w, 0.006, dp, 0.002, wal, 0, 0.003, 0, g);
  rbox(w, h, t, 0.002, wal, 0, h / 2, -dp / 2 + t / 2, g);
  rbox(w, h, t, 0.002, wal, 0, h / 2, dp / 2 - t / 2, g);
  rbox(t, h, dp, 0.002, wal, -w / 2 + t / 2, h / 2, 0, g);
  rbox(t, h, dp, 0.002, wal, w / 2 - t / 2, h / 2, 0, g);
  rbox(t, h * 0.8, dp - 0.01, 0.002, wal, -w * 0.18, h * 0.4, 0, g);
  box(w - 0.02, 0.002, dp - 0.02, M.leather('#6b4a35'), 0, 0.007, 0, g);
  // Contenido: libreta y lápiz
  rbox(w * 0.55, 0.012, dp * 0.7, 0.002, plain('#d9d2c3', { rough: 0.85 }), w * 0.15, 0.014, 0, g);
  const pen = cyl(0.004, 0.004, w * 0.28, plain('#1b1b1b', { rough: 0.3, metal: 0.6 }), -w * 0.34, 0.012, 0, g, 12);
  pen.rotation.z = Math.PI / 2;
  pen.rotation.y = 0.15;
}

function plant(a: Acc, g: THREE.Group) {
  const { w, h } = a;
  const potH = h * 0.32;
  cyl(w / 2, w * 0.4, potH, plain('#d8d2c7', { rough: 0.7 }), 0, potH / 2, 0, g, 40);
  cyl(w / 2 - 0.006, w / 2 - 0.006, 0.004, plain('#3a2e24', { rough: 1 }), 0, potH - 0.008, 0, g, 32);
  const leafM = [plain('#4c6a3b', { rough: 0.6, side: THREE.DoubleSide }), plain('#5d7c47', { rough: 0.6, side: THREE.DoubleSide }), plain('#3f5a33', { rough: 0.6, side: THREE.DoubleSide })];
  const geo = new THREE.SphereGeometry(1, 16, 8);
  const N = 16;
  for (let i = 0; i < N; i++) {
    const ang = i * 2.399963;
    const lift = 0.35 + ((i * 37) % 10) / 20;
    const len = (h - potH) * (0.35 + ((i * 53) % 10) / 30);
    const stem = new THREE.Group();
    stem.position.set(0, potH - 0.01, 0);
    stem.rotation.y = ang;
    g.add(stem);
    const tip = new THREE.Vector3(0, len * Math.sin(lift + 0.4), len * Math.cos(lift + 0.4) * 0.6);
    tube([[0, 0, 0], [0, tip.y * 0.6, tip.z * 0.4], [tip.x, tip.y, tip.z]], 0.0018, plain('#4a5e35', { rough: 0.7 }), stem);
    const leaf = new THREE.Mesh(geo, leafM[i % 3]);
    leaf.scale.set(0.022 + (i % 4) * 0.003, 0.0025, 0.055 + (i % 3) * 0.01);
    leaf.position.copy(tip);
    leaf.rotation.x = -lift * 0.8;
    leaf.castShadow = true;
    stem.add(leaf);
  }
}

/** Stream Deck: cuerpo inclinado con 15 teclas iluminadas sobre su base. */
function streamDeck(a: Acc, g: THREE.Group) {
  const base = plain('#161616', { rough: 0.5 });
  rbox(a.w * 0.7, 0.012, a.dp * 0.8, 0.004, base, 0, 0.006, -0.01, g);
  const body = new THREE.Group();
  body.position.set(0, 0.04, 0);
  body.rotation.x = -0.6;
  g.add(body);
  rbox(a.w, 0.022, a.dp, 0.008, base, 0, 0, 0, body);
  const cols = ['#3d5a80', '#d97757', '#788c5d', '#f2e9dc', '#6a9bcc'];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++)
    rbox(0.016, 0.004, 0.016, 0.002, glow(cols[(r * 5 + c) % cols.length], 0.9), (c - 2) * 0.021, 0.012, (r - 1) * 0.021, body);
}

/** Soporte de audífonos en nogal con audífonos de diadema. */
function headphoneStand(a: Acc, g: THREE.Group) {
  const wal = M.walnut(0.3, a.tone);
  rbox(a.w, 0.016, a.dp, 0.006, wal, 0, 0.008, 0, g);
  rbox(0.022, a.h - 0.03, 0.022, 0.004, wal, 0, (a.h - 0.03) / 2 + 0.016, 0, g);
  rbox(0.1, 0.02, 0.03, 0.008, wal, 0, a.h - 0.01, 0, g);
  const dark = plain('#1d1d1e', { rough: 0.5 });
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 12, 40, Math.PI), dark);
  band.position.set(0, a.h - 0.08, 0);
  band.castShadow = true;
  g.add(band);
  for (const sx of [-1, 1]) {
    const cup = cyl(0.045, 0.045, 0.035, M.leather('#242424'), sx * 0.085, a.h - 0.1, 0, g, 28);
    cup.rotation.z = Math.PI / 2;
  }
}

/* ------------------------------ Impresoras ------------------------------ */
interface PrnLook { body: THREE.Material; trim: THREE.Material; dark: THREE.Material }

function prnLook(brand: string, style: Product['style']): PrnLook {
  const white = brand === 'HP' || brand === 'Kyocera' || (brand === 'Brother' && style === 'mfp');
  const body = white ? plain('#e7e6e2', { rough: 0.5 }) : plain(style === 'tank' ? '#1c1c1e' : '#3a3c3f', { rough: 0.55 });
  return { body, trim: white ? plain('#4a4c50', { rough: 0.5 }) : plain('#141415', { rough: 0.45 }), dark: plain('#0e0e0f', { rough: 0.6 }) };
}

/** Panel de control: pantalla inclinada con botones o fila de botones con LED. */
function prnPanel(g: THREE.Group, w: number, y: number, z: number, x: number, L: PrnLook, screen: boolean) {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  p.rotation.x = -0.5;
  g.add(p);
  rbox(w, 0.012, 0.075, 0.004, L.trim, 0, 0, 0, p);
  if (screen) box(w * 0.55, 0.002, 0.05, glow('#8fb7d9', 0.5), -w * 0.12, 0.007, 0, p);
  for (let i = 0; i < 3; i++) cyl(0.006, 0.006, 0.004, L.dark, w * 0.28 + (i - 1) * 0.018, 0.007, 0.012, p, 16);
  sphere(0.0025, glow('#7cd67c', 1.5), w * 0.42, 0.008, -0.02, p);
}

/** Impresora con medidas reales: láser compacta, de tanques de tinta o multifunción con alimentador. */
function printer(a: Acc, g: THREE.Group) {
  const { w, dp, h } = a;
  const L = prnLook(a.d.brand, a.d.style);
  const st = a.d.style;
  const f = dp / 2;
  if (st === 'laser') {
    // Cuerpo con bandeja de salida hundida arriba y casete de papel abajo.
    rbox(w, h, dp, 0.012, L.body, 0, h / 2, 0, g);
    const tray = rbox(w * 0.7, 0.01, dp * 0.55, 0.004, L.dark, 0, h - 0.006, -dp * 0.08, g);
    tray.rotation.x = 0.08;
    box(w - 0.02, 0.003, 0.004, L.dark, 0, 0.065, f + 0.001, g); // junta del casete
    rbox(w * 0.32, 0.012, 0.012, 0.004, L.trim, 0, 0.04, f + 0.004, g); // agarradera
    box(w - 0.04, 0.002, 0.004, L.dark, 0, h - 0.045, f + 0.001, g); // tapa frontal del tóner
    prnPanel(g, w * 0.32, h - 0.01, f - 0.05, w * 0.3, L, false);
    return;
  }
  if (st === 'tank') {
    // Cuerpo bajo, tapa de escáner y tanques de tinta visibles al frente.
    rbox(w, h * 0.78, dp, 0.01, L.body, 0, h * 0.39, 0, g);
    rbox(w - 0.004, h * 0.2, dp - 0.004, 0.008, L.body, 0, h * 0.88, 0, g);
    box(w - 0.01, 0.002, dp - 0.01, L.dark, 0, h * 0.78, 0, g); // junta de la tapa
    box(w * 0.55, 0.006, 0.004, L.dark, -w * 0.05, h * 0.22, f + 0.001, g); // ranura de salida
    const inks = ['#111111', '#16a3d8', '#d23c8c', '#f2d21b'];
    const tx = a.d.brand === 'Epson' ? 0 : w / 2 - 0.06;
    inks.forEach((c, i) => {
      const x = tx + (i - 1.5) * 0.018;
      box(0.014, h * 0.32, 0.004, plain('#cfd3d6', { rough: 0.1, opacity: 0.6 }), x, h * 0.42, f + 0.002, g);
      box(0.01, h * 0.22, 0.003, plain(c, { rough: 0.3 }), x, h * 0.37, f + 0.001, g);
    });
    prnPanel(g, w * 0.3, h * 0.72, f - 0.03, -w * 0.3, L, a.d.brand === 'Canon');
    return;
  }
  // Multifunción: cuerpo de impresión, escáner con alimentador automático y pantalla táctil.
  const bodyH = h * 0.66;
  rbox(w, bodyH, dp, 0.012, L.body, 0, bodyH / 2, 0, g);
  const nDr = h > 0.5 ? 2 : 1;
  for (let k = 0; k < nDr; k++) box(w - 0.03, 0.003, 0.004, L.dark, 0, 0.09 + k * 0.1, f + 0.001, g);
  rbox(w * 0.3, 0.012, 0.012, 0.004, L.trim, 0, 0.05, f + 0.004, g);
  // Hueco de salida entre cuerpo y escáner.
  box(w * 0.75, 0.05, dp * 0.6, L.dark, -w * 0.05, bodyH + 0.025, 0.02, g);
  rbox(w, h * 0.12, dp, 0.008, L.body, 0, bodyH + 0.05 + h * 0.06, 0, g); // escáner
  const top = bodyH + 0.05 + h * 0.12;
  // Alimentador de documentos con bandeja inclinada.
  rbox(w * 0.85, 0.05, dp * 0.75, 0.01, L.trim, -w * 0.04, top + 0.025, -dp * 0.08, g);
  const adf = rbox(w * 0.5, 0.008, dp * 0.4, 0.004, L.dark, -w * 0.04, top + 0.06, -dp * 0.1, g);
  adf.rotation.x = 0.18;
  prnPanel(g, w * 0.45, top - 0.02, f + 0.02, w * 0.18, L, true);
}

/** Dibuja un accesorio de escritorio en coordenadas locales del anfitrión. */
export function buildDeskAcc(a: Acc, parent: THREE.Object3D, rig: Rig, st: StyleDef): void {
  const g = new THREE.Group();
  g.position.set(a.x, a.y, a.z);
  g.rotation.y = a.yaw;
  parent.add(g);
  switch (a.d.kind) {
    case 'keyboard': keyboard(a, g); break;
    case 'mouse': mouse(a, g); break;
    case 'deskmat': deskmat(a, g); break;
    case 'riser': riser(a, g, st); break;
    case 'desklamp': {
      // La cabeza apunta hacia la zona del teclado.
      const kb = rig.acc.find((x) => x.d.kind === 'keyboard');
      const tx = kb ? kb.x - kb.w / 2 : -0.2;
      const tz = kb ? kb.z - 0.1 : 0;
      desklamp(a, g, Math.atan2(tx - a.x, tz - a.z));
      break;
    }
    case 'backlight': backlight(a, g, rig); break;
    case 'charger': charger(a, g); break;
    case 'organizer': organizer(a, g); break;
    case 'plant': plant(a, g); break;
    case 'printer': printer(a, g); break;
    case 'gadget': (a.d.style === 'headphones' ? headphoneStand : streamDeck)(a, g); break;
    default: break;
  }
}
