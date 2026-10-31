import * as THREE from 'three';
import type { Product } from '../core/types';
import { box, cyl, glow, plain, rbox, sphere, tube } from './materials';

/**
 * Equipos con detalle de producto real: parlantes (woofer con suspensión, cono y tapa; tweeter
 * con guía de onda), lámparas articuladas (resortes, tensores y pantallas torneadas), brazo de
 * micrófono y cámara web. Todo en metros; el frente de cada pieza mira hacia +z.
 */

const DS = THREE.DoubleSide;

const ds = new WeakMap<THREE.Material, THREE.Material>();
function twoSided(m: THREE.Material): THREE.Material {
  if (m.side === DS) return m;
  let c = ds.get(m);
  if (!c) { c = m.clone(); c.side = DS; ds.set(m, c); }
  return c;
}

/** Sólido de revolución sobre el eje y a partir de un perfil [radio, altura]. */
export function lathe(pts: [number, number][], m: THREE.Material, x: number, y: number, z: number, g: THREE.Object3D, seg = 40): THREE.Mesh {
  const geo = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(Math.max(0, r), h)), seg);
  // Los perfiles van en cualquier sentido: se dibujan por las dos caras.
  const mesh = new THREE.Mesh(geo, twoSided(m));
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

/** Grupo cuyo eje y local apunta hacia +z del padre (para tornear piezas que miran al frente). */
function facing(x: number, y: number, z: number, g: THREE.Object3D): THREE.Group {
  const f = new THREE.Group();
  f.position.set(x, y, z);
  f.rotation.x = Math.PI / 2;
  g.add(f);
  return f;
}

const arc = (n: number, f: (t: number) => [number, number]) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

/* ------------------------------ Parlantes ------------------------------ */
export interface DriverLook { cone: THREE.Material; surround?: THREE.Material; trim?: THREE.Material; cap?: THREE.Material }

/** Woofer: aro, suspensión de caucho en media caña, cono curvo y tapa de polvo. */
export function woofer(g: THREE.Object3D, R: number, x: number, y: number, z: number, L: DriverLook): THREE.Group {
  // El cono va hundido 0,14 R: el grupo se adelanta lo mismo para que no lo tape el frente del gabinete.
  const f = facing(x, y, z + R * 0.14, g);
  const trim = L.trim ?? plain('#141414', { rough: 0.55, side: DS });
  const sur = L.surround ?? plain('#151515', { rough: 0.85, side: DS });
  // Aro exterior plano, un poco elevado sobre el frente.
  lathe([[R * 1.08, 0.0005], [R * 1.06, 0.002], [R * 0.93, 0.002], [R * 0.92, 0]], trim, 0, 0, 0, f, 56);
  // Suspensión: media caña entre 0,92 R y 0,78 R.
  lathe(arc(10, (t) => [R * (0.92 - 0.14 * t), Math.sin(t * Math.PI) * R * 0.07]), sur, 0, 0, 0, f, 56);
  // Cono: curva cóncava hacia adentro.
  lathe(arc(12, (t) => [R * (0.78 - 0.5 * t), -R * 0.13 * Math.pow(t, 0.8)]), L.cone, 0, 0, 0, f, 56);
  // Tapa de polvo.
  lathe(arc(8, (t) => [R * 0.28 * Math.cos((t * Math.PI) / 2), -R * 0.13 + R * 0.08 * Math.sin((t * Math.PI) / 2)]), L.cap ?? L.cone, 0, 0, 0, f, 40);
  return f;
}

/** Tweeter de domo: placa, guía de onda poco profunda y domo. */
export function tweeter(g: THREE.Object3D, R: number, x: number, y: number, z: number, dome: THREE.Material, plate?: THREE.Material): THREE.Group {
  const f = facing(x, y, z + R * 0.2, g);
  const pm = plate ?? plain('#111111', { rough: 0.5, side: DS });
  lathe([[R * 1.25, 0], [R * 1.22, 0.0015], [R * 1.05, 0.0015], [R * 0.62, -R * 0.18], [R * 0.6, -R * 0.2]], pm, 0, 0, 0, f, 48);
  lathe(arc(8, (t) => [R * 0.6 * Math.cos((t * Math.PI) / 2), -R * 0.2 + R * 0.42 * Math.sin((t * Math.PI) / 2)]), dome, 0, 0, 0, f, 32);
  return f;
}

/** Puerto de bajos (tubo oscuro con borde). */
function port(g: THREE.Object3D, r: number, x: number, y: number, z: number, dir: 1 | -1) {
  const f = facing(x, y, z, g);
  f.rotation.x = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  lathe([[r * 1.35, 0], [r * 1.3, 0.002], [r, 0], [r, -0.04]], plain('#0b0b0b', { rough: 0.7, side: DS }), 0, 0, 0, f, 32);
}

/**
 * Un parlante del par, con su origen en la base y el frente hacia +z.
 * side: −1 izquierdo, 1 derecho (el izquierdo lleva los controles cuando el modelo los tiene).
 */
export function speaker(d: Product, sg: THREE.Object3D, side: number): void {
  const [sw, sd, sh] = d.spk ?? [0.1, 0.1, 0.15];
  const front = sd / 2;
  const feet = (m: THREE.Material) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.008, 0.008, 0.003, m, sx * (sw / 2 - 0.018), 0.0015, sz * (sd / 2 - 0.02), sg, 16);
  };
  const rubber = plain('#121212', { rough: 0.9 });
  if (d.brand === 'KEF') {
    // LSX II: gabinete blanco satinado con frente en el mismo tono y Uni-Q de 4,5" (tweeter al centro
    // del woofer con aletas "tangerine"); puerto atrás.
    const body = plain('#ecebe6', { rough: 0.42, clearcoat: 0.25 });
    rbox(sw, sh - 0.003, sd, 0.012, body, 0, (sh - 0.003) / 2 + 0.003, 0, sg);
    box(sw - 0.006, sh - 0.012, 0.004, plain('#e4e3dd', { rough: 0.5 }), 0, sh / 2 + 0.002, front - 0.001, sg);
    const R = sw * 0.36;
    const cy = sh * 0.56;
    woofer(sg, R, 0, cy, front + 0.002, { cone: plain('#b9bbbd', { rough: 0.3, metal: 0.85, side: DS }), surround: plain('#d9d8d3', { rough: 0.8, side: DS }), trim: plain('#d0cfca', { rough: 0.35, metal: 0.4, side: DS }), cap: plain('#c9cbcd', { rough: 0.25, metal: 0.9, side: DS }) });
    // Tweeter coaxial con aletas radiales.
    const tw = facing(0, cy, front + 0.002 + R * 0.01, sg);
    lathe(arc(8, (t) => [R * 0.24 * Math.cos((t * Math.PI) / 2), R * 0.12 * Math.sin((t * Math.PI) / 2)]), plain('#d8d8d8', { rough: 0.2, metal: 0.9 }), 0, 0, 0, tw, 32);
    const fin = plain('#9c9fa3', { rough: 0.3, metal: 0.8 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const m = box(0.002, R * 0.12, R * 0.07, fin, Math.cos(a) * R * 0.3, R * 0.06, Math.sin(a) * R * 0.3, tw);
      m.rotation.y = -a;
    }
    port(sg, 0.012, 0, sh * 0.25, -front - 0.001, -1);
    feet(rubber);
    // Luz de estado al pie del frente.
    sphere(0.0018, glow('#ffffff', 1.5), 0, sh * 0.12, front + 0.001, sg);
    return;
  }
  if (d.brand === 'Audioengine' || d.brand === 'Kanto' || d.brand === 'Anker') {
    // Gabinete satinado: Audioengine A2+ (aristas casi rectas, woofer de kevlar), Kanto YU4 (cantos
    // verticales redondeados, woofer de aramida amarilla y perilla en el izquierdo), Anker (rejilla).
    const kanto = d.brand === 'Kanto';
    const anker = d.brand === 'Anker';
    const body = plain(kanto ? '#1f1f20' : '#18181a', { rough: kanto ? 0.65 : 0.45, clearcoat: kanto ? 0 : 0.35 });
    rbox(sw, sh - 0.002, sd, kanto ? 0.02 : 0.008, body, 0, (sh - 0.002) / 2 + 0.002, 0, sg);
    if (anker) {
      const grill = plain('#2a2a2b', { rough: 0.8 });
      const f = facing(0, sh * 0.5, front + 0.0005, sg);
      lathe([[sw * 0.42, 0], [sw * 0.42, 0.002], [0, 0.003]], grill, 0, 0, 0, f, 40);
      lathe([[sw * 0.44, 0], [sw * 0.43, 0.003], [sw * 0.41, 0.003], [sw * 0.4, 0]], plain('#5c5c5e', { rough: 0.3, metal: 0.8, side: DS }), 0, 0, 0, f, 40);
      feet(rubber);
      return;
    }
    const kev = plain(kanto ? '#c9a33b' : '#b39b67', { rough: 0.55, side: DS });
    const wR = sw * (kanto ? 0.36 : 0.37);
    const wy = sh * (kanto ? 0.4 : 0.36);
    woofer(sg, wR, 0, wy, front, { cone: kev, cap: plain('#171717', { rough: 0.5, side: DS }) });
    tweeter(sg, sw * 0.1, 0, sh * (kanto ? 0.8 : 0.79), front, plain('#2a2a2a', { rough: 0.85 }));
    if (kanto) {
      // Puerto frontal en ranura y, en el izquierdo, perilla de volumen con luz.
      rbox(sw * 0.5, 0.012, 0.004, 0.005, plain('#060606', { rough: 0.8 }), 0, sh * 0.1, front - 0.0015, sg);
      if (side < 0) {
        const k = cyl(0.011, 0.011, 0.012, plain('#2e2e2f', { rough: 0.3, metal: 0.8 }), sw * 0.33, sh * 0.1, front + 0.005, sg, 32);
        k.rotation.x = Math.PI / 2;
        sphere(0.0015, glow('#7fd3ff', 2), sw * 0.33 - 0.017, sh * 0.1, front + 0.001, sg);
      }
    } else {
      // A2+: insignia metálica bajo el woofer, perilla atrás en el izquierdo.
      box(0.022, 0.004, 0.001, plain('#9a9a9a', { rough: 0.3, metal: 0.9 }), 0, sh * 0.1, front + 0.0006, sg);
      if (side < 0) {
        const k = cyl(0.009, 0.009, 0.01, plain('#3a3a3a', { rough: 0.3, metal: 0.8 }), 0, sh * 0.72, -front - 0.005, sg, 24);
        k.rotation.x = Math.PI / 2;
      }
    }
    port(sg, kanto ? 0.011 : 0.01, 0, sh * 0.62, -front - 0.001, -1);
    feet(rubber);
    return;
  }
  if (d.brand === 'Edifier') {
    // QR65: cuerpo grafito redondeado, woofer con anillo de luz tenue y tweeter arriba.
    rbox(sw, sh, sd, 0.03, plain('#2b2c2e', { rough: 0.55, metal: 0.2 }), 0, sh / 2, 0, sg);
    const wy = sh * 0.36;
    woofer(sg, sw * 0.34, 0, wy, front, { cone: plain('#1b1b1c', { rough: 0.6, side: DS }), trim: plain('#3a3b3d', { rough: 0.3, metal: 0.7, side: DS }) });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(sw * 0.395, 0.0015, 10, 64), glow('#f2d6b4', 0.25));
    ring.position.set(0, wy, front + 0.001);
    sg.add(ring);
    tweeter(sg, sw * 0.09, 0, sh * 0.79, front, plain('#8a8b8d', { rough: 0.25, metal: 0.8 }));
    if (side < 0) {
      const k = cyl(0.012, 0.012, 0.01, plain('#45464a', { rough: 0.3, metal: 0.8 }), 0, sh * 0.1, front + 0.003, sg, 32);
      k.rotation.x = Math.PI / 2;
    }
    feet(rubber);
    return;
  }
  if (d.brand === 'Creative') {
    // Pebble: esfera blanca con el driver inclinado hacia arriba en un aro dorado.
    const body = sphere(sw / 2, plain('#ece9e2', { rough: 0.45 }), 0, sh / 2, 0, sg, 0.95);
    body.scale.z = 0.95;
    const dg = new THREE.Group();
    dg.position.set(0, sh / 2 + 0.012, sw / 2 - 0.022);
    dg.rotation.x = -0.7;
    sg.add(dg);
    woofer(dg, 0.03, 0, 0, 0.004, { cone: plain('#c8a24a', { rough: 0.3, metal: 0.8, side: DS }), trim: plain('#d8d4ca', { rough: 0.4, side: DS }) });
    cyl(sw * 0.3, sw * 0.32, 0.008, plain('#d8d4ca', { rough: 0.5 }), 0, 0.004, 0, sg, 32);
    return;
  }
  // Genérico: caja negra con woofer y tweeter.
  rbox(sw, sh, sd, 0.012, plain('#1c1c1d', { rough: 0.5 }), 0, sh / 2, 0, sg);
  woofer(sg, sw * 0.34, 0, sh * 0.38, front, { cone: plain('#222222', { rough: 0.6, side: DS }) });
  tweeter(sg, sw * 0.09, 0, sh * 0.78, front, plain('#cfcfcf', { rough: 0.2, metal: 0.9 }));
}

/* ------------------------------ Lámparas articuladas ------------------------------ */
/** Resorte helicoidal entre dos puntos. */
export function spring(a: THREE.Vector3, b: THREE.Vector3, r: number, wire: number, turns: number, m: THREE.Material, g: THREE.Object3D) {
  const ax = b.clone().sub(a);
  const len = ax.length();
  const pts: THREE.Vector3[] = [];
  const n = Math.max(24, turns * 12);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(new THREE.Vector3(Math.cos(t * turns * Math.PI * 2) * r, t * len, Math.sin(t * turns * Math.PI * 2) * r));
  }
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, wire, 6), m);
  mesh.position.copy(a);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax.normalize());
  mesh.castShadow = true;
  g.add(mesh);
}

/** Varilla recta entre dos puntos. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, g: THREE.Object3D, seg = 16): THREE.Mesh {
  const ax = b.clone().sub(a);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, ax.length(), seg), m);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax.normalize());
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

/** Articulación: disco con perilla a cada lado, sobre el eje x del brazo. */
function joint(p: THREE.Vector3, r: number, w: number, m: THREE.Material, knob: THREE.Material, g: THREE.Object3D) {
  const j = cyl(r, r, w, m, p.x, p.y, p.z, g, 24);
  j.rotation.z = Math.PI / 2;
  for (const sx of [-1, 1]) {
    const k = cyl(r * 0.75, r * 0.75, w * 0.35, knob, p.x + sx * (w / 2 + w * 0.17), p.y, p.z, g, 20);
    k.rotation.z = Math.PI / 2;
  }
}

/**
 * Pantalla torneada de lámpara, colgada en el punto p y apuntando hacia abajo y al frente.
 * Devuelve la posición de la fuente de luz (boca de la pantalla) en coordenadas de g.
 */
function shade(g: THREE.Object3D, p: THREE.Vector3, tilt: number, prof: [number, number][], outer: THREE.Material, inner: THREE.Material, bulb: number): THREE.Vector3 {
  const sg = new THREE.Group();
  sg.position.copy(p);
  sg.rotation.x = Math.PI - tilt;
  g.add(sg);
  lathe(prof, outer, 0, 0, 0, sg, 48);
  // Interior claro (reflector) un poco adentro.
  lathe(prof.map(([r, h]) => [r * 0.9, h + 0.004] as [number, number]), inner, 0, 0, 0, sg, 48);
  const mouth = prof[prof.length - 1][1];
  sphere(bulb, glow('#fff1dc', 3.2), 0, mouth - bulb * 1.6, 0, sg).castShadow = false;
  // Disco difusor apenas visible.
  const dif = lathe([[0, mouth - 0.002], [prof[prof.length - 1][0] * 0.9, mouth - 0.002]], glow('#fff4e4', 1.4), 0, 0, 0, sg, 40);
  dif.castShadow = false;
  sg.updateMatrix();
  return new THREE.Vector3(0, mouth, 0).applyMatrix4(sg.matrix);
}

/**
 * Lámpara de escritorio con modelo por marca. Base en el origen; el brazo mira a +z. k escala base,
 * pantalla y grosores (versión de piso). Devuelve la boca de la pantalla y hacia dónde apunta.
 */
export function deskLamp(brand: string, H: number, reach: number, arm: THREE.Group, k = 1): { head: THREE.Vector3; aim: THREE.Vector3 } {
  if (brand === 'Dyson') {
    // Solarcycle Morph: base redonda, columna, brazo horizontal con tubo de cobre a la vista y cabeza plana.
    const body = plain('#24272c', { rough: 0.35, metal: 0.6 });
    const cu = plain('#b87a4f', { rough: 0.28, metal: 0.95 });
    lathe([[0, 0.028], [0.085, 0.028], [0.095, 0.022], [0.098, 0.004], [0.096, 0]], body, 0, 0, 0, arm, 56);
    cyl(0.02, 0.02, 0.006, glow('#fff6ea', 0.6), 0, 0.03, 0, arm, 24).castShadow = false;
    const top = H - 0.02;
    cyl(0.017, 0.019, top - 0.03, body, 0, (top - 0.03) / 2 + 0.03, 0, arm, 28);
    const hz = Math.max(0.25, reach * 0.85);
    sphere(0.021, body, 0, top, 0, arm);
    const bar = rod(new THREE.Vector3(0, top, 0), new THREE.Vector3(0, top, hz), 0.011, cu, arm, 24);
    bar.castShadow = true;
    rod(new THREE.Vector3(0, top + 0.012, 0.01), new THREE.Vector3(0, top + 0.012, hz - 0.02), 0.009, body, arm, 20);
    const head = new THREE.Vector3(0, top - 0.018, hz);
    rbox(0.065, 0.024, 0.11, 0.011, body, 0, top - 0.004, hz - 0.01, arm);
    rbox(0.04, 0.002, 0.075, 0.001, glow('#fff1dc', 3.2), 0, top - 0.0165, hz - 0.01, arm).castShadow = false;
    return { head, aim: new THREE.Vector3(0, -top, hz + 0.08) };
  }
  if (brand === 'Anglepoise') {
    // Type 75: base de dos pisos, brazo inferior de doble varilla con cuatro resortes, brazo superior
    // sencillo y pantalla en domo con perilla atrás.
    const m = plain('#1b1b1c', { rough: 0.38, metal: 0.35 });
    const chrome = plain('#c9c9c9', { rough: 0.15, metal: 1 });
    lathe([[0, 0.032], [0.07, 0.032], [0.075, 0.028], [0.075, 0.02], [0.095, 0.018], [0.1, 0.012], [0.1, 0.002], [0.098, 0]], m, 0, 0, 0, arm, 56);
    const pivot = new THREE.Vector3(0, 0.07, -0.01);
    cyl(0.012, 0.016, 0.04, m, 0, 0.05, -0.01, arm, 20);
    const elbow = new THREE.Vector3(0, H * 0.62, reach * 0.12);
    const head = new THREE.Vector3(0, H * 0.82, reach * 0.62);
    for (const sx of [-0.011, 0.011]) rod(pivot.clone().setX(sx), elbow.clone().setX(sx), 0.0042, m, arm);
    // Resortes: dos a cada lado, del pie hacia el tercio del brazo.
    const third = pivot.clone().lerp(elbow, 0.42);
    for (const sx of [-0.022, 0.022]) for (const dz of [-0.008, 0.008]) spring(new THREE.Vector3(sx, 0.045, -0.02 + dz), new THREE.Vector3(sx, third.y, third.z - 0.012 + dz), 0.0035, 0.0007, 26, chrome, arm);
    joint(pivot, 0.013, 0.03, m, chrome, arm);
    joint(elbow, 0.011, 0.026, m, chrome, arm);
    rod(elbow, head, 0.0042, m, arm);
    rod(elbow.clone().add(new THREE.Vector3(0, 0.012, -0.006)), head.clone().add(new THREE.Vector3(0, 0.012, -0.004)), 0.0018, m, arm);
    const mouth = shade(arm, head, 0.75, [[0.012, 0], [0.022, 0.006], [0.035, 0.025], [0.052, 0.07], [0.06, 0.1], [0.062, 0.104]], m, plain('#f2efe8', { rough: 0.6, side: DS }), 0.016);
    sphere(0.009, chrome, head.x, head.y + 0.012, head.z - 0.02, arm);
    return { head: mouth, aim: mouth.clone().add(new THREE.Vector3(0, -1, 0.35)) };
  }
  // Tolomeo (y genéricas): base redonda pesada, brazos de aluminio con tensores de acero sobre
  // los brazos, resortes en los codos y pantalla parabólica con perilla.
  const alu = plain('#c7c9cb', { rough: 0.28, metal: 0.95 });
  const steel = plain('#8e9195', { rough: 0.3, metal: 1 });
  lathe(([[0, 0.026], [0.085, 0.026], [0.095, 0.02], [0.1, 0.008], [0.1, 0.002], [0.098, 0]] as [number, number][]).map(([r, h]) => [r * k, h * Math.min(k, 1.3)] as [number, number]), alu, 0, 0, 0, arm, 56);
  cyl(0.012 * k, 0.014 * k, 0.05, alu, 0, 0.05, 0, arm, 20);
  const pivot = new THREE.Vector3(0, 0.075, 0);
  const elbow = new THREE.Vector3(0, H * 0.78, -reach * 0.08);
  const head = new THREE.Vector3(0, H * 0.86, reach * 0.62);
  rod(pivot, elbow, 0.0055 * k, alu, arm, 20);
  rod(elbow, head, 0.0048 * k, alu, arm, 20);
  joint(pivot, 0.011 * k, 0.022 * k, alu, alu, arm);
  joint(elbow, 0.01 * k, 0.02 * k, alu, alu, arm);
  // Tensores: cable delgado por encima de cada brazo, con resorte en el extremo.
  const up = new THREE.Vector3(0, 0.03, 0);
  const lowA = pivot.clone().lerp(elbow, 0.08).add(new THREE.Vector3(0, 0, -0.02));
  const lowB = elbow.clone().add(new THREE.Vector3(0, -0.01, -0.025));
  rod(lowA, lowA.clone().lerp(lowB, 0.75), 0.0008, steel, arm, 6);
  spring(lowA.clone().lerp(lowB, 0.75), lowB, 0.0025, 0.0006, 14, steel, arm);
  const upA = elbow.clone().add(up);
  const upB = head.clone().add(new THREE.Vector3(0, 0.02, -0.03));
  rod(upA, upA.clone().lerp(upB, 0.8), 0.0008, steel, arm, 6);
  spring(upA.clone().lerp(upB, 0.8), upB, 0.0022, 0.0005, 12, steel, arm);
  rod(elbow, upA, 0.0025, alu, arm, 10);
  const prof = ([[0.006, 0], [0.016, 0.004], [0.026, 0.02], [0.04, 0.06], [0.05, 0.1], [0.052, 0.104]] as [number, number][]).map(([r, h]) => [r * k, h * k] as [number, number]);
  const mouth = shade(arm, head, 0.6, prof, alu, plain('#e9e9e9', { rough: 0.35, metal: 0.6, side: DS }), 0.014 * k);
  sphere(0.008 * k, alu, head.x, head.y + 0.01, head.z - 0.015, arm);
  return { head: mouth, aim: mouth.clone().add(new THREE.Vector3(0, -1, 0.3)) };
}

/* ------------------------------ Micrófono y cámara ------------------------------ */
/**
 * Brazo de micrófono de estudio: prensa al canto del escritorio, columna, dos tramos de doble varilla
 * con resortes y micrófono en araña antichoque apuntando a la boca.
 */
export function micBoom(g: THREE.Object3D, base: THREE.Vector3, at: THREE.Vector3, mouth: THREE.Vector3, deskTop: number | null): void {
  const m = plain('#1a1a1b', { rough: 0.45, metal: 0.5 });
  const steel = plain('#9a9ca0', { rough: 0.3, metal: 1 });
  if (deskTop != null) {
    // Prensa en C bajo el tablero.
    rbox(0.05, 0.012, 0.07, 0.003, m, base.x, deskTop + 0.006, base.z, g);
    rbox(0.012, 0.07, 0.05, 0.003, m, base.x, deskTop - 0.022, base.z - 0.03, g);
    rbox(0.05, 0.01, 0.06, 0.003, m, base.x, deskTop - 0.055, base.z, g);
    cyl(0.004, 0.004, 0.03, steel, base.x, deskTop - 0.04, base.z + 0.01, g, 10);
  } else {
    cyl(0.1, 0.11, 0.02, m, base.x, base.y + 0.01, base.z, g, 40);
  }
  const p0 = base.clone().add(new THREE.Vector3(0, 0.012, 0));
  const p1 = p0.clone().add(new THREE.Vector3(0, 0.07, 0));
  cyl(0.009, 0.011, 0.07, m, p1.x, (p0.y + p1.y) / 2, p1.z, g, 20);
  // Codo: alto, a medio camino; el brazo forma un triángulo con la cabeza.
  const tip = at.clone().add(new THREE.Vector3(0, 0.08, 0));
  const elbow = p1.clone().lerp(tip, 0.45).add(new THREE.Vector3(0, 0.26, 0));
  const side = new THREE.Vector3().subVectors(tip, p1).cross(new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(0.008);
  for (const s of [-1, 1]) {
    rod(p1.clone().addScaledVector(side, s), elbow.clone().addScaledVector(side, s), 0.0045, m, g, 12);
    rod(elbow.clone().addScaledVector(side, s), tip.clone().addScaledVector(side, s), 0.004, m, g, 12);
  }
  // Resortes paralelos a cada tramo, separados del brazo.
  const off = new THREE.Vector3(0, 0.025, 0);
  spring(p1.clone().lerp(elbow, 0.1).add(off), p1.clone().lerp(elbow, 0.65).add(off), 0.004, 0.0008, 22, steel, g);
  spring(elbow.clone().lerp(tip, 0.12).add(off), elbow.clone().lerp(tip, 0.6).add(off), 0.0035, 0.0007, 18, steel, g);
  for (const p of [p1, elbow, tip]) sphere(0.012, m, p.x, p.y, p.z, g);
  rod(tip, at.clone().add(new THREE.Vector3(0, 0.03, 0)), 0.005, m, g);
  // Cable a lo largo del brazo.
  tube([[p1.x, p1.y, p1.z], [elbow.x, elbow.y - 0.015, elbow.z], [tip.x, tip.y - 0.012, tip.z]], 0.0022, plain('#0d0d0d', { rough: 0.7 }), g);
  // Araña: aro alrededor del micrófono colgando de la punta.
  const mg = new THREE.Group();
  mg.position.copy(at);
  // +z del grupo hacia la boca (en coordenadas del padre; lookAt usaría las del mundo).
  mg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), mouth.clone().sub(at).normalize());
  g.add(mg);
  // En el grupo, +z apunta a la boca: el micrófono queda casi vertical, levemente inclinado.
  const body = new THREE.Group();
  body.rotation.x = Math.PI / 2 - 0.5;
  mg.add(body);
  for (const y of [-0.025, 0.02]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.003, 8, 40), m);
    r.rotation.x = Math.PI / 2;
    r.position.y = y;
    body.add(r);
  }
  cyl(0.024, 0.022, 0.1, plain('#1c1c1d', { rough: 0.35, metal: 0.5 }), 0, 0, 0, body, 32);
  const grill = new THREE.MeshPhysicalMaterial({ color: '#2a2a2b', roughness: 0.6, metalness: 0.6, wireframe: false });
  lathe(arc(10, (t) => [0.025 * Math.cos(t * Math.PI / 2), 0.05 + 0.03 * Math.sin(t * Math.PI / 2)]), grill, 0, 0, 0, body, 32);
  for (let i = 0; i < 4; i++) {
    const rr = new THREE.Mesh(new THREE.TorusGeometry(0.0245 - i * 0.003, 0.0008, 6, 32), plain('#555', { rough: 0.3, metal: 0.9 }));
    rr.rotation.x = Math.PI / 2;
    rr.position.y = 0.055 + i * 0.006;
    body.add(rr);
  }
  sphere(0.0015, glow('#ff5a3a', 2), 0, 0.02, 0.0235, body);
}

/** Cámara web tipo Logitech: cuerpo en cápsula, frente de vidrio negro, lente y pinza sobre el borde. */
export function webcam(g: THREE.Object3D, x: number, y: number, z: number, back: number): void {
  const m = plain('#121213', { rough: 0.45 });
  const W = 0.094;
  const Hh = 0.029;
  const D = 0.026;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(Hh / 2, W - Hh, 8, 24), m);
  body.rotation.z = Math.PI / 2;
  body.scale.set(1, 1, D / Hh);
  body.position.set(x, y + Hh / 2 + 0.03, z + 0.005);
  body.castShadow = true;
  g.add(body);
  const glass = new THREE.Mesh(new THREE.CapsuleGeometry(Hh / 2 - 0.002, W - Hh - 0.004, 8, 24), plain('#050608', { rough: 0.05, clearcoat: 1 }));
  glass.rotation.z = Math.PI / 2;
  glass.scale.set(1, 1, 0.08);
  glass.position.set(x, y + Hh / 2 + 0.03, z + 0.005 + D / 2 - 0.0005);
  g.add(glass);
  const lens = facing(x, y + Hh / 2 + 0.03, z + 0.005 + D / 2, g);
  lathe([[0.0085, 0], [0.008, 0.0012], [0.0055, 0.0012], [0.004, 0], [0, -0.002]], plain('#2b2f36', { rough: 0.1, metal: 0.7, side: DS }), 0, 0, 0, lens, 32);
  sphere(0.0038, plain('#0a1830', { rough: 0.02, metal: 0.4, clearcoat: 1 }), 0, 0, -0.001, lens);
  for (const sx of [-1, 1]) sphere(0.0011, glow(sx < 0 ? '#ffffff' : '#7fd3ff', 0.8), x + sx * 0.032, y + Hh / 2 + 0.03, z + 0.005 + D / 2, g);
  // Pinza: pie con bisagra que apoya arriba del monitor y pata que baja por detrás.
  rbox(0.03, 0.02, 0.012, 0.004, m, x, y + 0.02, z + 0.004, g);
  rbox(0.028, 0.008, back + 0.01, 0.003, m, x, y + 0.006, z - back / 2 + 0.004, g);
  rbox(0.026, 0.05, 0.007, 0.003, m, x, y - 0.02, z - back, g);
}

/* ------------------------------ Equipos de piso ------------------------------ */
/** Ventilador de PC de lado L (m): marco cuadrado, siete aspas, buje y anillo de luz opcional; mira a +z. */
export function pcFan(g: THREE.Object3D, L: number, x: number, y: number, z: number, led?: string, body = '#151515', ledK = 2.2): THREE.Group {
  const f = new THREE.Group();
  f.position.set(x, y, z);
  g.add(f);
  const frame = plain(body, { rough: 0.55 });
  const t = L * 0.08;
  for (const [w, h, px, py] of [[L, t, 0, L / 2 - t / 2], [L, t, 0, -L / 2 + t / 2], [t, L, L / 2 - t / 2, 0], [t, L, -L / 2 + t / 2, 0]] as number[][])
    box(w, h, L * 0.2, frame, px, py, 0, f);
  const R = L * 0.44;
  if (led) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R + L * 0.02, L * 0.012, 8, 48), glow(led, ledK));
    ring.position.z = L * 0.09;
    f.add(ring);
  }
  // Aspas translúcidas que toman la luz del anillo (si la hay).
  const blade = led ? new THREE.MeshStandardMaterial({ color: body, emissive: new THREE.Color(led), emissiveIntensity: 0.18, roughness: 0.4, transparent: true, opacity: 0.85, side: DS }) : plain('#1d1d1e', { rough: 0.5, side: DS });
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(R * 0.75, R * 0.42), blade);
    const a = (i / 7) * Math.PI * 2;
    b.position.set(Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55, 0);
    b.rotation.set(0, 0.55, a);
    f.add(b);
  }
  const hub = cyl(R * 0.3, R * 0.3, L * 0.18, frame, 0, 0, 0, f, 24);
  hub.rotation.x = Math.PI / 2;
  return f;
}
