import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Product } from '../core/types';
import { cyl, pbr, plain, rbox, sphere, tube } from './materials';

/**
 * Sillas de oficina modeladas por referencia. Convención: quien se sienta mira hacia −z
 * (el escritorio); el respaldo queda en +z. Todas las medidas en metros.
 */

const mat = {
  graphite: () => plain('#2a2a2b', { rough: 0.45, metal: 0.35 }),
  black: () => plain('#161616', { rough: 0.5 }),
  nylon: () => plain('#121212', { rough: 0.6 }),
  polished: () => plain('#c9ccd0', { rough: 0.18, metal: 1 }),
  chrome: () => plain('#9a9a9a', { rough: 0.22, metal: 0.95 }),
  pellicle: (c = '#232324') => pbr('fabric', c, { rep: [14, 14], rough: 1, normal: 1.6, opacity: 0.82, side: THREE.DoubleSide }),
  knit: (c: string) => pbr('fabric', c, { rep: [6, 6], rough: 1, normal: 1, sheen: 0.7, side: THREE.DoubleSide }),
  fabric: (c: string) => pbr('fabric', c, { rep: [3, 3], rough: 1, normal: 0.8, sheen: 0.6 }),
  mesh: (c: string) => pbr('fabric', c, { rep: [10, 10], rough: 1, normal: 1.4, opacity: 0.85, side: THREE.DoubleSide }),
};

/**
 * Superficie curva (asiento o respaldo) en el plano XY, con normal hacia +z:
 * ancho w arriba y w·taper abajo, alto h, los bordes se curvan hacia −z (envuelven a quien se sienta).
 */
function surface(w: number, h: number, taper: number, wrap: number, m: THREE.Material, bulge = 0): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(1, 1, 28, 20);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i);
    const v = p.getY(i) + 0.5;
    const ww = w * (taper + (1 - taper) * v);
    const x = u * ww;
    // Envolvente lateral y abombado vertical (apoyo lumbar o borde en cascada).
    const z = -wrap * (2 * u) ** 2 + bulge * Math.sin(Math.PI * v);
    p.setXYZ(i, x, (v - 0.5) * h, z);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, m);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Contorno de una superficie hecha con `surface`, para el marco perimetral. */
function outline(w: number, h: number, taper: number, wrap: number, bulge = 0): [number, number, number][] {
  const pts: [number, number, number][] = [];
  const at = (u: number, v: number): [number, number, number] => {
    const ww = w * (taper + (1 - taper) * v);
    return [u * ww, (v - 0.5) * h, -wrap * (2 * u) ** 2 + bulge * Math.sin(Math.PI * v)];
  };
  for (let k = 0; k <= 8; k++) pts.push(at(-0.5 + k / 8, 1));
  for (let k = 1; k <= 8; k++) pts.push(at(0.5, 1 - k / 8));
  for (let k = 1; k <= 8; k++) pts.push(at(0.5 - k / 8, 0));
  for (let k = 1; k < 8; k++) pts.push(at(-0.5, k / 8));
  return pts;
}

/** Base de cinco radios con rodachinas encapuchadas y pistón con fuelle. */
function base(g: THREE.Group, seatH: number, m: THREE.Material, r = 0.33, curved = false) {
  cyl(0.04, 0.034, 0.07, m, 0, 0.105, 0, g, 28);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 10;
    const leg = new THREE.Group();
    leg.rotation.y = -a;
    g.add(leg);
    // Radio afinado hacia la punta (o curvo, como el de la Aeron).
    const pts: [number, number, number][] = curved
      ? [[0.03, 0.11, 0], [r * 0.45, 0.1, 0], [r * 0.8, 0.075, 0], [r - 0.02, 0.06, 0]]
      : [[0.03, 0.11, 0], [r * 0.5, 0.095, 0], [r - 0.02, 0.07, 0]];
    tube(pts, 0.017, m, leg);
    // Rodachina: horquilla y dos ruedas bajo una capucha.
    const cx = r - 0.02;
    cyl(0.006, 0.006, 0.03, mat.chrome(), cx, 0.05, 0, leg, 10);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat.nylon());
    hood.scale.set(1, 0.7, 0.75);
    hood.position.set(cx, 0.03, 0);
    hood.castShadow = true;
    leg.add(hood);
    for (const sz of [-0.011, 0.011]) {
      const w = cyl(0.026, 0.026, 0.01, mat.nylon(), cx, 0.026, sz, leg, 24);
      w.rotation.x = Math.PI / 2;
    }
  }
  const gas = seatH - 0.2;
  cyl(0.014, 0.014, gas, mat.chrome(), 0, 0.14 + gas / 2, 0, g, 20);
  // Fuelle plegado sobre el cilindro.
  for (let k = 0; k < 6; k++) cyl(0.024, 0.024, gas * 0.06, mat.nylon(), 0, 0.15 + k * gas * 0.07, 0, g, 20);
}

/** Mecanismo bajo el asiento con palancas laterales. */
function mechanism(g: THREE.Group, seatH: number, m: THREE.Material) {
  rbox(0.2, 0.05, 0.24, 0.012, m, 0, seatH - 0.075, 0.02, g);
  for (const sx of [-1, 1]) {
    const lever = rbox(0.06, 0.012, 0.018, 0.005, m, sx * 0.13, seatH - 0.08, -0.05, g);
    lever.rotation.y = sx * 0.3;
  }
}

/* ------------------------------ Herman Miller Aeron ------------------------------ */
function aeron(g: THREE.Group, seatH: number) {
  const fr = mat.graphite();
  base(g, seatH, fr, 0.34, true);
  mechanism(g, seatH, fr);
  // Asiento: marco de 3 cm con malla Pellicle tensada (ligeramente hundida en el centro).
  const seat = new THREE.Group();
  seat.position.set(0, seatH - 0.02, 0.0);
  seat.rotation.x = -Math.PI / 2 + 0.05;
  g.add(seat);
  seat.add(surface(0.49, 0.44, 0.84, 0.0, mat.pellicle(), -0.018));
  tube(outline(0.5, 0.45, 0.84, 0.0, -0.005), 0.016, fr, seat, true);
  // Borde frontal en cascada.
  const fall = rbox(0.4, 0.03, 0.05, 0.014, fr, 0, seatH - 0.035, -0.22, g);
  fall.rotation.x = 0.4;
  // Respaldo: más ancho arriba, con malla y marco; unido por dos brazos en Y.
  const back = new THREE.Group();
  back.position.set(0, seatH + 0.33, 0.3);
  back.rotation.x = 0.16;
  g.add(back);
  const bw = 0.45, bh = 0.6;
  back.add(surface(bw, bh, 0.72, 0.06, mat.pellicle(), -0.02));
  tube(outline(bw + 0.015, bh + 0.015, 0.72, 0.06, -0.02), 0.014, fr, back, true);
  // PostureFit SL: dos almohadillas en la zona sacra.
  for (const sx of [-1, 1]) {
    const pad = rbox(0.09, 0.07, 0.018, 0.012, fr, sx * 0.07, -bh * 0.32, -0.02, back);
    pad.rotation.y = sx * -0.25;
  }
  for (const sx of [-1, 1]) tube([[sx * 0.08, seatH - 0.06, 0.12], [sx * 0.13, seatH + 0.02, 0.25], [sx * 0.15, seatH + 0.08, 0.29]], 0.016, fr, g);
  // Brazos: poste curvo desde atrás y apoyabrazos ajustable.
  for (const sx of [-1, 1]) {
    tube([[sx * 0.15, seatH - 0.05, 0.18], [sx * 0.26, seatH + 0.02, 0.2], [sx * 0.27, seatH + 0.18, 0.12]], 0.015, fr, g);
    rbox(0.075, 0.028, 0.24, 0.012, mat.black(), sx * 0.27, seatH + 0.2, 0.04, g);
  }
}

/* ------------------------------ Herman Miller Embody ------------------------------ */
function embody(g: THREE.Group, seatH: number, color = '#2b2d30') {
  const fr = mat.black();
  base(g, seatH, fr, 0.33);
  mechanism(g, seatH, fr);
  // Asiento de capas con borde frontal flexible.
  const seat = new THREE.Group();
  seat.position.set(0, seatH - 0.01, 0.0);
  seat.rotation.x = -Math.PI / 2 + 0.04;
  g.add(seat);
  const top = surface(0.47, 0.45, 0.9, 0.01, mat.knit(color), 0.012);
  seat.add(top);
  const pan = surface(0.49, 0.47, 0.9, 0.01, fr);
  pan.position.z = -0.03;
  seat.add(pan);
  // Columna vertebral central con costillas.
  const spineB: [number, number, number][] = [[0, seatH - 0.05, 0.2], [0, seatH + 0.1, 0.33], [0, seatH + 0.35, 0.34], [0, seatH + 0.62, 0.36]];
  tube(spineB, 0.02, fr, g);
  const back = new THREE.Group();
  back.position.set(0, seatH + 0.36, 0.3);
  back.rotation.x = 0.12;
  g.add(back);
  const bw = 0.42, bh = 0.56;
  for (let k = 0; k < 9; k++) {
    const v = k / 8;
    const w = bw * (0.7 + 0.3 * Math.sin(Math.PI * (0.25 + v * 0.6)));
    const y = (v - 0.5) * bh;
    tube([[-w / 2, y, -0.05], [-w / 4, y, -0.01], [0, y, 0.0], [w / 4, y, -0.01], [w / 2, y, -0.05]], 0.006, fr, back);
  }
  // Matriz de "píxeles" bajo la tela tejida.
  const px = new THREE.InstancedMesh(new THREE.BoxGeometry(0.032, 0.032, 0.01), plain('#3a3c40', { rough: 0.6 }), 11 * 14);
  const m4 = new THREE.Matrix4();
  let n = 0;
  for (let i = 0; i < 11; i++) for (let j = 0; j < 14; j++) {
    const u = (i - 5) / 11;
    m4.makeTranslation(u * bw, (j / 13 - 0.5) * bh * 0.95, -0.06 * (2 * u) ** 2 - 0.012);
    px.setMatrixAt(n++, m4);
  }
  px.castShadow = true;
  back.add(px);
  back.add(surface(bw, bh, 0.82, 0.06, mat.knit(color), -0.01));
  // Brazos en poste con apoyabrazos plano.
  for (const sx of [-1, 1]) {
    tube([[sx * 0.12, seatH - 0.06, 0.1], [sx * 0.25, seatH - 0.04, 0.12], [sx * 0.26, seatH + 0.17, 0.1]], 0.016, fr, g);
    rbox(0.07, 0.022, 0.22, 0.01, fr, sx * 0.26, seatH + 0.19, 0.03, g);
  }
}

/* ------------------------------ Steelcase Gesture ------------------------------ */
function gesture(g: THREE.Group, seatH: number, color = '#3f4448') {
  const fr = mat.black();
  base(g, seatH, mat.polished(), 0.34);
  mechanism(g, seatH, fr);
  // Asiento tapizado ancho con borde redondeado.
  const seat = rbox(0.5, 0.08, 0.48, 0.035, mat.fabric(color), 0, seatH - 0.02, -0.01, g);
  seat.castShadow = true;
  rbox(0.48, 0.03, 0.46, 0.012, fr, 0, seatH - 0.065, -0.01, g);
  // Respaldo: tapizado al frente y carcasa trasera con costillas flexibles.
  const back = new THREE.Group();
  back.position.set(0, seatH + 0.33, 0.29);
  back.rotation.x = 0.13;
  g.add(back);
  const bw = 0.44, bh = 0.55;
  back.add(surface(bw, bh, 0.9, 0.05, mat.fabric(color), -0.025));
  const shell = surface(bw + 0.01, bh + 0.01, 0.9, 0.05, fr, -0.025);
  shell.position.z = 0.03;
  back.add(shell);
  tube([[0, seatH - 0.05, 0.18], [0, seatH + 0.05, 0.31], [0, seatH + 0.16, 0.33]], 0.03, fr, g);
  // Apoyabrazos 360°: poste, articulación y almohadilla que pivota.
  for (const sx of [-1, 1]) {
    tube([[sx * 0.14, seatH - 0.06, 0.12], [sx * 0.24, seatH - 0.05, 0.13], [sx * 0.25, seatH + 0.12, 0.13]], 0.018, fr, g);
    sphere(0.022, fr, sx * 0.25, seatH + 0.14, 0.13, g);
    const arm = rbox(0.03, 0.02, 0.14, 0.008, fr, sx * 0.25, seatH + 0.155, 0.07, g);
    arm.rotation.y = sx * 0.15;
    const pad = rbox(0.08, 0.025, 0.16, 0.012, mat.fabric('#2c2e30'), sx * 0.26, seatH + 0.175, 0.0, g);
    pad.rotation.y = sx * 0.25;
  }
}

/* ------------------------------ Ergonómica con cabecero (Marsail) ------------------------------ */
function meshHeadrest(g: THREE.Group, seatH: number, total: number) {
  const fr = mat.black();
  base(g, seatH, mat.nylon(), 0.33);
  mechanism(g, seatH, fr);
  rbox(0.5, 0.07, 0.48, 0.03, mat.fabric('#232323'), 0, seatH - 0.02, 0, g);
  const back = new THREE.Group();
  const bh = total - seatH - 0.25;
  back.position.set(0, seatH + 0.08 + bh / 2, 0.29);
  back.rotation.x = 0.14;
  g.add(back);
  back.add(surface(0.46, bh, 0.78, 0.05, mat.mesh('#1e1e1e')));
  tube(outline(0.47, bh + 0.01, 0.78, 0.05), 0.013, fr, back, true);
  // Lumbar regulable y cabecero.
  const lum = rbox(0.28, 0.08, 0.04, 0.018, fr, 0, -bh * 0.25, -0.035, back);
  lum.rotation.x = -0.1;
  for (const sx of [-1, 1]) cyl(0.008, 0.008, 0.12, mat.chrome(), sx * 0.1, bh / 2 + 0.05, 0.02, back, 12);
  const head = new THREE.Group();
  head.position.set(0, bh / 2 + 0.13, -0.01);
  back.add(head);
  head.add(surface(0.28, 0.13, 0.9, 0.03, mat.mesh('#1e1e1e')));
  tube(outline(0.29, 0.14, 0.9, 0.03), 0.01, fr, head, true);
  tube([[0, seatH - 0.05, 0.18], [0, seatH + 0.05, 0.3], [0, seatH + 0.15, 0.32]], 0.025, fr, g);
  // Brazos abatibles.
  for (const sx of [-1, 1]) {
    rbox(0.03, 0.2, 0.05, 0.01, fr, sx * 0.26, seatH + 0.06, 0.1, g);
    rbox(0.075, 0.025, 0.22, 0.01, fr, sx * 0.265, seatH + 0.17, 0.05, g);
  }
}

/* ------------------------------ Básica de malla ------------------------------ */
function basicMesh(g: THREE.Group, seatH: number, total: number, fabric: string) {
  const fr = mat.black();
  base(g, seatH, mat.nylon(), 0.3);
  mechanism(g, seatH, fr);
  rbox(0.47, 0.07, 0.45, 0.03, mat.fabric(fabric), 0, seatH - 0.02, 0, g);
  const back = new THREE.Group();
  const bh = Math.min(0.5, total - seatH - 0.06);
  back.position.set(0, seatH + 0.12 + bh / 2, 0.27);
  back.rotation.x = 0.12;
  g.add(back);
  back.add(surface(0.43, bh, 0.85, 0.04, mat.mesh('#1c1c1c')));
  tube(outline(0.44, bh + 0.01, 0.85, 0.04), 0.012, fr, back, true);
  // Marco en S que une respaldo y asiento.
  for (const sx of [-1, 1]) tube([[sx * 0.18, seatH - 0.05, 0.12], [sx * 0.2, seatH + 0.02, 0.26], [sx * 0.2, seatH + 0.12, 0.28]], 0.012, fr, g);
  // Brazos en arco.
  for (const sx of [-1, 1]) tube([[sx * 0.22, seatH - 0.02, -0.12], [sx * 0.26, seatH + 0.18, -0.05], [sx * 0.26, seatH + 0.18, 0.12], [sx * 0.22, seatH + 0.02, 0.2]], 0.013, fr, g);
}

/** Silla de oficina según la referencia: cada modelo tiene su forma, materiales y mecanismo. */
export function officeChair(d: Product, g: THREE.Group, seatH: number, fabric: string) {
  const total = (d.dims as number[])[2];
  if (d.id.startsWith('ch-aeron')) aeron(g, seatH);
  else if (d.id.startsWith('ch-embody')) embody(g, seatH);
  else if (d.id.startsWith('ch-gesture')) gesture(g, seatH);
  else if (d.brand === 'Marsail' || total > 1.15) meshHeadrest(g, seatH, total);
  else basicMesh(g, seatH, total, fabric);
}

/**
 * Poltrona giratoria tipo DYVLINGE: cojín de asiento grueso con canales, respaldo inclinado con
 * cuatro botones de capitoneado, todo en pana; base de estrella cromada de cinco aspas.
 * Frente hacia +z.
 */
/**
 * Cojín: caja redondeada "inflada" en el eje delgado (como una almohada llena), con el centro de
 * las caras grandes más abombado que los bordes.
 */
function pillow(w: number, h: number, dp: number, r: number, puff: number, m: THREE.Material, x: number, y: number, z: number, g: THREE.Object3D): THREE.Mesh {
  const geo = new RoundedBoxGeometry(w, h, dp, 5, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, dp / 2 - 1e-3));
  const p = geo.attributes.position;
  const thinY = h <= dp;
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i) / (w / 2);
    const vy = p.getY(i) / (h / 2);
    const vz = p.getZ(i) / (dp / 2);
    if (thinY) p.setY(i, p.getY(i) * (1 + puff * (1 - vx * vx) * (1 - vz * vz)));
    else p.setZ(i, p.getZ(i) * (1 + puff * (1 - vx * vx) * (1 - vy * vy)));
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

export function lounge(d: Product, g: THREE.Group, tone?: string) {
  const [W, D, H] = d.dims as number[];
  const col = tone ?? '#d4470b';
  const pana = pbr('corduroy', col, { rep: [5, 5], rough: 1, normal: 1, sheen: 0.35 });
  const chrome = plain('#d6d8da', { rough: 0.12, metal: 1 });
  // Base: buje, cinco aspas que bajan hacia los regatones y columna con fuelle negro.
  sphere(0.045, chrome, 0, 0.07, 0, g, 0.6);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 10;
    const L = 0.36;
    const ex = Math.sin(a) * L;
    const ez = Math.cos(a) * L;
    tube([[0, 0.07, 0], [ex * 0.5, 0.055, ez * 0.5], [ex, 0.025, ez]], 0.013, chrome, g);
    const glide = cyl(0.016, 0.018, 0.016, plain('#1b1b1b', { rough: 0.6 }), ex, 0.008, ez, g, 16);
    glide.castShadow = true;
  }
  cyl(0.032, 0.035, 0.03, plain('#141414', { rough: 0.7 }), 0, 0.105, 0, g, 24);
  cyl(0.024, 0.024, 0.13, chrome, 0, 0.18, 0, g, 24);
  cyl(0.09, 0.06, 0.03, chrome, 0, 0.255, 0, g, 32);
  // Asiento: rollo inferior y cojín grueso, muy redondeados.
  const sy = 0.27;
  pillow(W * 0.9, 0.08, D * 0.72, 0.04, 0.25, pana, 0, sy + 0.045, 0.03, g);
  pillow(W, 0.12, D * 0.78, 0.06, 0.45, pana, 0, sy + 0.125, 0.05, g);
  // Canales del asiento: dos costuras hundidas de lado a lado.
  const seam = plain(new THREE.Color(col).multiplyScalar(0.55).getStyle(), { rough: 1 });
  for (const dz of [-0.07, 0.13]) rbox(W * 0.8, 0.004, 0.008, 0.002, seam, 0, sy + 0.2, 0.05 + dz, g);
  // Respaldo: gira sobre el borde trasero del asiento, inclinado hacia atrás.
  const back = new THREE.Group();
  back.position.set(0, sy + 0.12, -D * 0.3);
  back.rotation.x = -0.32;
  g.add(back);
  const bh = H - sy - 0.12;
  pillow(W * 0.94, bh, 0.15, 0.07, 0.5, pana, 0, bh / 2, 0, back);
  // Rollo superior del respaldo.
  pillow(W * 0.9, 0.12, 0.17, 0.06, 0.2, pana, 0, bh - 0.07, -0.01, back);
  // Cuatro botones de capitoneado en el frente del respaldo.
  for (const [bx, by] of [[-0.12, 0.62], [0.12, 0.62], [-0.12, 0.34], [0.12, 0.34]]) {
    const b = sphere(0.012, seam, bx * (W / 0.73), bh * by, 0.105, back, 0.7);
    b.castShadow = false;
  }
}
