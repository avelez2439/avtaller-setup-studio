import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Acc, Rig } from '../core/rig';
import type { Product, StyleDef } from '../core/types';
import { DESK_LAMP_BEAM } from '../core/lighting';
import { box, cyl, glow, pbr, plain, rbox, sphere } from './materials';
import { M } from './models';
import { pot, zz } from './flora';
import { PHOT, pointLm, spotLm } from './fixtures';
import { deskLamp } from './gear';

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
  // MX Master: cuerpo esculpido (más alto atrás, cae hacia la derecha), ala de pulgar a la izquierda,
  // rueda metálica, rueda de pulgar y línea de botones. El frente (rueda) mira a −z, lejos del usuario.
  const geo = new THREE.SphereGeometry(1, 56, 36);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    // Lomo más plano que una esfera (potencia < 1) y piso plano.
    let y = Math.pow(Math.max(0, p.getY(i)), 0.65);
    const z = p.getZ(i);
    const back = 1 - 0.38 * Math.pow((z - 0.3) / 1.3, 2);
    const slope = 1 - 0.32 * Math.max(0, x);
    y *= back * slope;
    // Ala del pulgar: se abre abajo a la izquierda.
    if (x < -0.3 && y < 0.45) x -= 0.32 * (1 - y / 0.45) * Math.min(1, (-x - 0.3) / 0.5) * (1 - Math.abs(z) * 0.6);
    p.setXYZ(i, x * (w / 2) * 0.86, y * h, z * (dp / 2));
  }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, plain('#2c2d30', { rough: 0.55 }));
  body.castShadow = body.receiveShadow = true;
  g.add(body);
  // Base oscura y patines.
  rbox(w * 0.55, 0.002, dp * 0.7, 0.001, plain('#141414', { rough: 0.8 }), 0, 0.001, 0, g);
  // Rueda principal en metal, hundida en su ranura.
  const wheel = cyl(0.0095, 0.0095, 0.007, plain('#9a9c9f', { rough: 0.25, metal: 0.95 }), 0.002, h * 0.8 - 0.004, -dp * 0.2, g, 32);
  wheel.rotation.z = Math.PI / 2;
  // Rueda de pulgar y botones laterales.
  cyl(0.007, 0.007, 0.004, plain('#5a5b5e', { rough: 0.4, metal: 0.6 }), -w * 0.37, h * 0.45, -dp * 0.02, g, 24);
  for (const dz of [0.012, 0.03]) rbox(0.004, 0.004, 0.014, 0.0015, plain('#2b2c2e', { rough: 0.5 }), -w * 0.43, h * 0.3, dz, g);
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
  const reach = Math.min(a.d.reach ?? 0.4, 0.5);
  const arm = new THREE.Group();
  arm.rotation.y = toward;
  g.add(arm);
  const { head, aim } = deskLamp(a.d.brand, H, reach, arm);
  const l = spotLm(0xffe6c8, a.d.lm ?? 500, DESK_LAMP_BEAM);
  l.position.copy(head);
  l.target.position.copy(aim);
  // Sombra propia: el teclado, el mouse y las manos dibujan su sombra en el charco de luz.
  l.castShadow = true;
  l.shadow.mapSize.set(512, 512);
  l.shadow.camera.near = 0.02;
  l.shadow.camera.far = 2;
  l.shadow.bias = -0.0006;
  l.shadow.radius = 3;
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
  // Celular en carga: marco de titanio, pantalla negra con brillo y la isla de la cámara frontal.
  const py = h * 0.35 + 0.073;
  rbox(0.0715, 0.147, 0.0082, 0.009, plain('#8d8a85', { rough: 0.3, metal: 0.9 }), 0, py, 0.011, back);
  rbox(0.0685, 0.144, 0.001, 0.008, plain('#060708', { rough: 0.04, clearcoat: 1 }), 0, py, 0.0155, back);
  rbox(0.018, 0.005, 0.0004, 0.0025, plain('#000000', { rough: 0.3 }), 0, py + 0.064, 0.0162, back);
  // Cargador de reloj en la base.
  cyl(0.016, 0.016, 0.004, plain('#efefef', { rough: 0.3 }), 0, 0.02, dp / 2 - 0.03, g, 32);
}

function organizer(a: Acc, g: THREE.Group) {
  const { w, dp, h } = a;
  if (a.d.brand === 'Orbitkey') {
    // Nest: caja con tapa de tela y zona de carga inalámbrica, junta de la tapa y luz de carga.
    rbox(w, h * 0.78, dp, 0.012, plain('#1c1c1d', { rough: 0.55 }), 0, h * 0.39, 0, g);
    rbox(w, h * 0.24, dp, 0.012, pbr('fabric', '#2a2a2c', { rep: [w * 20, dp * 20], rough: 1, normal: 0.6 }), 0, h * 0.86, 0, g);
    box(w * 0.995, 0.0015, dp * 0.995, plain('#0c0c0c', { rough: 0.9 }), 0, h * 0.775, 0, g);
    const pad = cyl(0.03, 0.03, 0.0008, plain('#3a3a3c', { rough: 0.7 }), w * 0.26, h + 0.0004, 0, g, 40);
    pad.receiveShadow = true;
    box(0.004, 0.0015, 0.001, glow('#8ad35f', 1.2), w * 0.4, h * 0.6, dp / 2 + 0.0006, g);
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

/** Planta de escritorio: zamioculca en matera de cerámica. */
function plant(a: Acc, g: THREE.Group) {
  const { w, h } = a;
  zz(g, h, pot(g, w / 2, h * 0.32, 'ceramic'));
}

/** Stream Deck MK.2: cuerpo inclinado hacia el usuario sobre su soporte, 15 teclas LCD con íconos. */
function streamDeck(a: Acc, g: THREE.Group) {
  const base = plain('#161616', { rough: 0.5 });
  // Soporte en cuña.
  rbox(a.w * 0.62, 0.01, a.dp * 0.7, 0.004, base, 0, 0.005, -0.01, g);
  rbox(a.w * 0.5, 0.05, 0.012, 0.004, base, 0, 0.03, -0.03, g).rotation.x = -0.35;
  const body = new THREE.Group();
  body.position.set(0, 0.045, 0.004);
  body.rotation.x = 1.0;
  g.add(body);
  rbox(a.w, 0.022, a.dp, 0.008, base, 0, 0, 0, body);
  const cols = ['#3d5a80', '#d97757', '#788c5d', '#e9e2d4', '#6a9bcc', '#c9a33b', '#8a6bbd'];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
    const x = (c - 2) * 0.021;
    const z = (r - 1) * 0.021;
    rbox(0.0175, 0.003, 0.0175, 0.0025, plain('#0c0c0d', { rough: 0.25, clearcoat: 0.8 }), x, 0.0115, z, body);
    // Ícono: cuadro de color con un punto claro al centro.
    box(0.011, 0.0005, 0.011, glow(cols[(r * 5 + c * 3) % cols.length], 0.55), x, 0.0131, z, body);
    box(0.004, 0.0006, 0.004, glow('#ffffff', 0.5), x, 0.0134, z, body);
  }
}

/** Soporte de audífonos en nogal con audífonos de diadema (tipo Sony WH-1000XM): copas ovaladas,
 * almohadillas de cuero, deslizadores metálicos y diadema acolchada. */
function headphoneStand(a: Acc, g: THREE.Group) {
  const wal = M.walnut(0.3, a.tone);
  rbox(a.w, 0.016, a.dp, 0.006, wal, 0, 0.008, 0, g);
  rbox(0.022, a.h - 0.03, 0.022, 0.004, wal, 0, (a.h - 0.03) / 2 + 0.016, 0, g);
  rbox(0.11, 0.02, 0.034, 0.009, wal, 0, a.h - 0.01, 0, g);
  const dark = plain('#1d1d1e', { rough: 0.55 });
  const leather = M.leather('#1f1f20');
  const top = a.h + 0.002;
  // Diadema: arco exterior y cojín inferior.
  const R = 0.085;
  const band = new THREE.Mesh(new THREE.TorusGeometry(R, 0.009, 12, 48, Math.PI), dark);
  band.scale.z = 1.6;
  band.position.set(0, top - R + 0.012, 0);
  band.castShadow = true;
  g.add(band);
  const pad = new THREE.Mesh(new THREE.TorusGeometry(R - 0.011, 0.007, 10, 40, Math.PI * 0.5), leather);
  pad.rotation.z = Math.PI * 0.25;
  pad.scale.z = 2.2;
  pad.position.copy(band.position);
  g.add(pad);
  const steel = plain('#a7a9ad', { rough: 0.25, metal: 1 });
  for (const sx of [-1, 1]) {
    const x = sx * R;
    const yc = top - R - 0.05;
    // Deslizador.
    box(0.003, 0.04, 0.012, steel, x, top - R - 0.008, 0, g);
    // Copa ovalada con almohadilla hacia adentro.
    const cup = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), dark);
    cup.scale.set(0.02, 0.05, 0.039);
    cup.position.set(x + sx * 0.008, yc, 0);
    cup.castShadow = true;
    g.add(cup);
    const cush = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.011, 12, 32), leather);
    cush.rotation.y = Math.PI / 2;
    cush.scale.set(1, 1.3, 1);
    cush.position.set(x - sx * 0.01, yc, 0);
    cush.castShadow = true;
    g.add(cush);
    // Sensor de toque / logo.
    box(0.0008, 0.006, 0.02, plain('#8b8c8f', { rough: 0.3, metal: 0.8 }), x + sx * 0.0285, yc - 0.02, 0, g);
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
