import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Product } from '../core/types';
import { cyl, pbr, plain, rbox, sphere, tube } from './materials';
import { lathe } from './gear';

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
interface CushionOpts {
  /** Cuánto se infla el centro de las caras grandes (fracción del grosor). */
  puff: number;
  /** Eje delgado del cojín: y (asiento) o z (respaldo). */
  axis: 'y' | 'z';
  /** Botones de capitoneado en la cara +z, en coordenadas normalizadas (−1 a 1). */
  tufts?: [number, number][];
  tuftDepth?: number;
  /** Canales en la cara +y: número de rodillos de adelante hacia atrás y su hondura (m). */
  rolls?: number;
  rollDepth?: number;
  /** Los costados se adelantan (m en los extremos): respaldo envolvente. */
  wrap?: number;
}

/**
 * Cojín tapizado con malla densa: caja redondeada (radio r), inflada en el eje delgado, con
 * capitoneado hundido, canales y curvatura envolvente. UV en metros (una repetición cada 13 cm,
 * la pana queda de ~4 mm por canal) proyectadas según la cara.
 */
function cushion(w: number, h: number, d: number, r: number, o: CushionOpts, m: THREE.Material): THREE.Mesh {
  let geo: THREE.BufferGeometry = new THREE.BoxGeometry(w, h, d, 40, 28, 24);
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  geo = mergeVertices(geo, 1e-5);
  const P = geo.attributes.position;
  const ix = w / 2 - r, iy = h / 2 - r, iz = d / 2 - r;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  const uv: number[] = [];
  const TILE = 0.13;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    c.set(THREE.MathUtils.clamp(v.x, -ix, ix), THREE.MathUtils.clamp(v.y, -iy, iy), THREE.MathUtils.clamp(v.z, -iz, iz));
    const n = v.clone().sub(c);
    if (n.lengthSq() > 1e-12) n.normalize();
    v.copy(c).addScaledVector(n, r);
    const nx = v.x / (w / 2), ny = v.y / (h / 2), nz = v.z / (d / 2);
    // Inflado: más en el centro de las caras grandes.
    if (o.axis === 'y') v.y *= 1 + o.puff * (1 - nx * nx) * (1 - nz * nz);
    else v.z *= 1 + o.puff * (1 - nx * nx) * (1 - ny * ny);
    // Canales: surcos entre rodillos en la cara de arriba.
    if (o.rolls && n.y > 0.3) {
      const t = Math.abs(Math.sin((Math.PI * o.rolls * (nz + 1)) / 2));
      v.y -= (o.rollDepth ?? 0.01) * Math.pow(1 - t, 4) * n.y * (1 - nx * nx * 0.6);
    }
    // Capitoneado: hoyuelos suaves alrededor de cada botón.
    if (o.tufts && n.z > 0.3) for (const [tx, ty] of o.tufts) {
      const dx = (nx - tx) * (w / 2);
      const dy = (ny - ty) * (h / 2);
      v.z -= (o.tuftDepth ?? 0.02) * Math.exp(-(dx * dx + dy * dy) / (2 * 0.035 * 0.035)) * n.z;
    }
    if (o.wrap) v.z += o.wrap * nx * nx;
    P.setXYZ(i, v.x, v.y, v.z);
    // UV según la cara dominante, con la pana corriendo a lo alto en el respaldo y a lo largo en el asiento.
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    if (az >= ax && az >= ay) uv.push(v.x / TILE, v.y / TILE);
    else if (ay >= ax) uv.push(v.x / TILE, v.z / TILE);
    else uv.push(v.z / TILE, v.y / TILE);
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, m);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Aspa plana de la base: se afina hacia la punta y baja en curva hasta el regatón. */
function spoke(L: number, m: THREE.Material): THREE.Mesh {
  const geo = new THREE.BoxGeometry(L, 0.012, 0.04, 24, 1, 2);
  const P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const t = (P.getX(i) + L / 2) / L;
    P.setZ(i, P.getZ(i) * (1 - 0.45 * t));
    P.setY(i, P.getY(i) * (1 - 0.3 * t) - 0.045 * t * t);
    P.setX(i, P.getX(i) + L / 2);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, m);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Poltrona giratoria tipo DYVLINGE, en pana: asiento de dos cuerpos (base inflada y cojín con tres
 * rodillos), rollo continuo en la unión, respaldo envolvente inclinado con cuatro botones hundidos
 * y base giratoria de cinco aspas planas cromadas. Frente hacia +z.
 */
export function lounge(d: Product, g: THREE.Group, tone?: string) {
  const [W, D, H] = d.dims as number[];
  const col = tone ?? '#ee6200';
  const pana = pbr('corduroy', col, { rep: [1, 1], rough: 1, normal: 0.9 });
  const deep = plain(new THREE.Color(col).multiplyScalar(0.45).getStyle(), { rough: 1 });
  const chrome = plain('#dfe1e3', { rough: 0.1, metal: 1 });
  // Base: buje, cinco aspas, regatones, fuelle negro y copa cromada bajo el asiento.
  const hubY = 0.075;
  lathe([[0, hubY + 0.02], [0.045, hubY + 0.012], [0.05, hubY - 0.008], [0.03, hubY - 0.02], [0, hubY - 0.02]], chrome, 0, 0, 0, g, 32);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 10;
    const sp = spoke(0.33, chrome);
    sp.position.set(0, hubY, 0);
    sp.rotation.y = a - Math.PI / 2;
    g.add(sp);
    const ex = Math.sin(a) * 0.36, ez = Math.cos(a) * 0.36;
    cyl(0.012, 0.014, 0.016, plain('#161616', { rough: 0.6 }), ex, 0.008, ez, g, 16);
  }
  cyl(0.03, 0.033, 0.045, plain('#121212', { rough: 0.75 }), 0, hubY + 0.04, 0, g, 24);
  cyl(0.022, 0.022, 0.1, chrome, 0, hubY + 0.11, 0, g, 24);
  lathe([[0, 0.255], [0.11, 0.255], [0.13, 0.27], [0, 0.27]], plain('#1a1a1a', { rough: 0.6 }), 0, 0, 0, g, 40);
  // Asiento: base inflada y cojín grueso con tres rodillos, levemente levantado adelante.
  const seat = new THREE.Group();
  seat.position.set(0, 0.27, 0.06);
  seat.rotation.x = -0.05;
  g.add(seat);
  const sb = cushion(W * 0.86, 0.09, D * 0.66, 0.045, { puff: 0.25, axis: 'y' }, pana);
  sb.position.set(0, 0.045, -0.01);
  seat.add(sb);
  const sc = cushion(W * 0.98, 0.14, D * 0.76, 0.068, { puff: 0.32, axis: 'y', rolls: 3, rollDepth: 0.018 }, pana);
  sc.position.set(0, 0.145, 0.0);
  seat.add(sc);
  // Respaldo: gira sobre la parte trasera del asiento; envolvente y capitoneado.
  const back = new THREE.Group();
  back.position.set(0, 0.36, -D * 0.27);
  back.rotation.x = -0.3;
  g.add(back);
  const bh = H - 0.36;
  const tufts: [number, number][] = [[-0.36, 0.38], [0.36, 0.38], [-0.36, -0.12], [0.36, -0.12]];
  const bw = W * 0.96;
  const bd = 0.17;
  const bk = cushion(bw, bh, bd, 0.08, { puff: 0.3, axis: 'z', tufts, tuftDepth: 0.024, wrap: 0.05 }, pana);
  bk.position.set(0, bh / 2, 0);
  back.add(bk);
  // Botones en el fondo de cada hoyuelo.
  for (const [tx, ty] of tufts) {
    const zf = (bd / 2) * (1 + 0.3 * (1 - tx * tx) * (1 - ty * ty)) - 0.022 + 0.05 * tx * tx;
    const b = sphere(0.011, deep, tx * (bw / 2), bh / 2 + ty * (bh / 2), zf, back, 0.6);
    b.castShadow = false;
  }
  // Rollo de unión entre respaldo y asiento (sin ranura entre las dos piezas).
  const joint = cushion(W * 0.9, 0.15, 0.16, 0.07, { puff: 0.15, axis: 'z' }, pana);
  joint.position.set(0, 0.42, -D * 0.25);
  joint.rotation.x = -0.6;
  g.add(joint);
}
