import * as THREE from 'three';
import { pbr, plain, tube } from './materials';

/**
 * Plantas con hojas reales: cada especie tiene su silueta, nervaduras y perforaciones dibujadas
 * en una textura con transparencia, sobre una hoja curvada (doblada en la vena central y caída
 * hacia la punta). Las materas son de revolución con labio, tierra y piedras.
 */

type LeafKind = 'monstera' | 'fiddle' | 'heart' | 'oval';

const texCache = new Map<LeafKind, { map: THREE.CanvasTexture; alpha: THREE.CanvasTexture }>();

/** Silueta de la hoja en un lienzo de S × S: base abajo al centro y punta arriba. */
function silhouette(x: CanvasRenderingContext2D, k: LeafKind, S: number) {
  const c = S / 2;
  x.beginPath();
  if (k === 'monstera') {
    // Corazón ancho con la escotadura de la base.
    x.moveTo(c, S * 0.9);
    x.bezierCurveTo(S * 0.18, S * 1.0, S * 0.0, S * 0.55, S * 0.12, S * 0.3);
    x.bezierCurveTo(S * 0.22, S * 0.08, S * 0.42, S * 0.02, c, S * 0.04);
    x.bezierCurveTo(S * 0.58, S * 0.02, S * 0.78, S * 0.08, S * 0.88, S * 0.3);
    x.bezierCurveTo(S * 1.0, S * 0.55, S * 0.82, S * 1.0, c, S * 0.9);
  } else if (k === 'fiddle') {
    // Violín: ancha arriba, cintura y base angosta.
    x.moveTo(c, S * 0.98);
    x.bezierCurveTo(S * 0.36, S * 0.92, S * 0.3, S * 0.72, S * 0.24, S * 0.55);
    x.bezierCurveTo(S * 0.1, S * 0.3, S * 0.2, S * 0.04, c, S * 0.03);
    x.bezierCurveTo(S * 0.8, S * 0.04, S * 0.9, S * 0.3, S * 0.76, S * 0.55);
    x.bezierCurveTo(S * 0.7, S * 0.72, S * 0.64, S * 0.92, c, S * 0.98);
  } else if (k === 'heart') {
    x.moveTo(c, S * 0.86);
    x.bezierCurveTo(S * 0.2, S * 1.0, S * 0.04, S * 0.6, S * 0.2, S * 0.4);
    x.bezierCurveTo(S * 0.32, S * 0.22, S * 0.44, S * 0.12, c, S * 0.02);
    x.bezierCurveTo(S * 0.56, S * 0.12, S * 0.68, S * 0.22, S * 0.8, S * 0.4);
    x.bezierCurveTo(S * 0.96, S * 0.6, S * 0.8, S * 1.0, c, S * 0.86);
  } else {
    x.moveTo(c, S * 0.98);
    x.bezierCurveTo(S * 0.18, S * 0.8, S * 0.18, S * 0.2, c, S * 0.02);
    x.bezierCurveTo(S * 0.82, S * 0.2, S * 0.82, S * 0.8, c, S * 0.98);
  }
  x.closePath();
}

/**
 * Texturas de la hoja: color en todo el lienzo (sin bordes transparentes que dejen halo al filtrar)
 * y un mapa de transparencia aparte con la silueta y las perforaciones de la monstera.
 */
function leafTex(k: LeafKind) {
  const hit = texCache.get(k);
  if (hit) return hit;
  const S = 512;
  const c = S / 2;
  const mk = () => { const cv = document.createElement('canvas'); cv.width = cv.height = S; return { cv, x: cv.getContext('2d') as CanvasRenderingContext2D }; };
  const col = mk();
  const x = col.x;
  const base = k === 'fiddle' ? ['#2f4c22', '#4f7337'] : k === 'oval' ? ['#1c3518', '#33592b'] : k === 'heart' ? ['#3f6a2c', '#6a9440'] : ['#1a3a1f', '#2f5a2c'];
  const gr = x.createLinearGradient(0, S, S, 0);
  gr.addColorStop(0, base[0]);
  gr.addColorStop(1, base[1]);
  x.fillStyle = gr;
  x.fillRect(0, 0, S, S);
  // Moteado sutil para que no se vea plástica.
  for (let i = 0; i < 900; i++) {
    x.fillStyle = `rgba(${i % 2 ? '255,255,220' : '0,20,0'},${0.03 + (i % 5) * 0.008})`;
    x.beginPath(); x.arc(rnd(i, 11) * S, rnd(i, 12) * S, 2 + rnd(i, 13) * 6, 0, Math.PI * 2); x.fill();
  }
  // Nervaduras: vena central y laterales arqueadas hacia la punta.
  x.strokeStyle = k === 'fiddle' ? 'rgba(215,225,160,0.55)' : 'rgba(190,215,150,0.35)';
  x.lineWidth = S * 0.012;
  x.beginPath(); x.moveTo(c, S * 0.97); x.quadraticCurveTo(c + S * 0.01, S * 0.5, c, S * 0.04); x.stroke();
  x.lineWidth = S * 0.005;
  const n = k === 'monstera' ? 7 : k === 'fiddle' ? 8 : 5;
  for (let i = 0; i < n; i++) {
    const y = S * (0.85 - (i / n) * 0.72);
    for (const sg of [-1, 1]) {
      x.beginPath();
      x.moveTo(c, y);
      x.quadraticCurveTo(c + sg * S * 0.2, y - S * 0.04, c + sg * S * 0.42, y - S * 0.14);
      x.stroke();
    }
  }
  // Borde algo más oscuro.
  silhouette(x, k, S);
  x.lineWidth = S * 0.02;
  x.strokeStyle = 'rgba(10,30,10,0.35)';
  x.stroke();
  // Transparencia: silueta blanca y perforaciones en negro.
  const al = mk();
  const y = al.x;
  y.fillStyle = '#000';
  y.fillRect(0, 0, S, S);
  silhouette(y, k, S);
  y.fillStyle = '#fff';
  y.fill();
  if (k === 'monstera') {
    y.strokeStyle = y.fillStyle = '#000';
    y.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const yy = S * (0.8 - i * 0.115);
      for (const sg of [-1, 1]) {
        // Cortes desde el borde hasta cerca de la vena central.
        y.beginPath();
        y.moveTo(c + sg * S * 0.52, yy - S * 0.08);
        y.quadraticCurveTo(c + sg * S * 0.32, yy - S * 0.025, c + sg * S * (0.1 + (i % 2) * 0.04), yy);
        y.lineWidth = S * (0.04 + (i % 3) * 0.012);
        y.stroke();
        // Agujeros ovalados junto a la vena.
        if (i % 2 === 0 && i < 5) {
          y.beginPath();
          y.ellipse(c + sg * S * 0.07, yy - S * 0.055, S * 0.018, S * 0.04, sg * 0.5, 0, Math.PI * 2);
          y.fill();
        }
      }
    }
  }
  const tex = (cv: HTMLCanvasElement, srgb: boolean) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const out = { map: tex(col.cv, true), alpha: tex(al.cv, false) };
  texCache.set(k, out);
  return out;
}

const matCache = new Map<string, THREE.Material>();
/** Material de hoja con un leve tinte por variedad (hojas nuevas más claras). */
function leafMat(k: LeafKind, tint: number): THREE.Material {
  const key = `${k}|${tint}`;
  let m = matCache.get(key);
  if (!m) {
    const tints = ['#ffffff', '#e2ecd6', '#c8d4ba', '#f0f4e2'];
    const tx = leafTex(k);
    m = new THREE.MeshPhysicalMaterial({
      map: tx.map, alphaMap: tx.alpha, alphaTest: 0.5, side: THREE.DoubleSide, color: tints[tint % 4],
      roughness: k === 'oval' ? 0.3 : 0.5, clearcoat: k === 'oval' ? 0.6 : 0.25, clearcoatRoughness: 0.35, sheen: 0.12, sheenColor: new THREE.Color('#5a7a40'),
    });
    matCache.set(key, m);
  }
  return m;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
/** Hoja de 1 × 1 con la base en el origen y la punta en +y: doblez en V por la vena y caída hacia la punta. */
function leafGeo(fold: number, droop: number): THREE.BufferGeometry {
  const key = `${fold.toFixed(2)}|${droop.toFixed(2)}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.PlaneGeometry(1, 1, 10, 12);
    g.translate(0, 0.5, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i);
      const v = p.getY(i);
      p.setZ(i, fold * Math.abs(u) * 1.2 - droop * v * v + 0.06 * Math.sin(u * 9) * v * 0.3);
    }
    g.computeVertexNormals();
    geoCache.set(key, g);
  }
  return g;
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Pone una hoja en `at`, con la punta hacia `dir` y la cara mirando lo más posible hacia `face`
 * (arriba por defecto); `roll` la tuerce un poco sobre su vena.
 */
function leaf(parent: THREE.Object3D, k: LeafKind, size: [number, number], at: THREE.Vector3, dir: THREE.Vector3, roll: number, i: number, fold = 0.12, droop = 0.25, face: THREE.Vector3 = UP) {
  const m = new THREE.Mesh(leafGeo(fold, droop), leafMat(k, i));
  m.scale.set(size[0], size[1], size[0]);
  m.position.copy(at);
  const y = dir.clone().normalize();
  let z = face.clone().sub(y.clone().multiplyScalar(face.dot(y)));
  if (z.lengthSq() < 1e-6) z = new THREE.Vector3(1, 0, 0).sub(y.clone().multiplyScalar(y.x));
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  m.rotateY(roll);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Pseudoaleatorio estable por índice (la planta se ve igual cada vez). */
const rnd = (i: number, k = 1) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

/* ------------------------------ Materas ------------------------------ */
export type PotStyle = 'ceramic' | 'black' | 'terracotta' | 'concrete';

/** Matera de revolución con labio redondeado, tierra y piedras; devuelve la altura de la tierra. */
export function pot(g: THREE.Object3D, r: number, h: number, style: PotStyle, color?: string): number {
  const prof: THREE.Vector2[] = [
    new THREE.Vector2(0, 0), new THREE.Vector2(r * 0.72, 0), new THREE.Vector2(r * 0.8, 0.012),
    new THREE.Vector2(r * 0.92, h * 0.5), new THREE.Vector2(r, h - 0.012), new THREE.Vector2(r * 1.02, h),
    new THREE.Vector2(r * 0.95, h + 0.004), new THREE.Vector2(r * 0.92, h - 0.02),
  ];
  const m = style === 'black' ? plain(color ?? '#1d1d1c', { rough: 0.55 })
    : style === 'terracotta' ? pbr('plaster', color ?? '#b5653f', { rep: [2, 1], rough: 1, normal: 0.5 })
      : style === 'concrete' ? pbr('concrete', color ?? '#9a968f', { rep: [1, 1], rough: 1, normal: 0.5 })
        : pbr('plaster', color ?? '#e4ddd0', { rep: [2, 1], rough: 1, normal: 0.25, clearcoat: 0.25 });
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), m);
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  const soilY = h - 0.025;
  const soil = new THREE.Mesh(new THREE.CircleGeometry(r * 0.9, 32), pbr('concrete', '#3a2c20', { rep: [1, 1], rough: 1, normal: 1.2 }));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = soilY;
  g.add(soil);
  // Piedras decorativas sobre la tierra.
  const pebble = plain('#857d71', { rough: 0.85 });
  const pg = new THREE.SphereGeometry(1, 8, 6);
  const n = Math.round(10 + r * 60);
  const inst = new THREE.InstancedMesh(pg, pebble, n);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const a = rnd(i, 3) * Math.PI * 2;
    const d = Math.sqrt(rnd(i, 4)) * r * 0.8;
    const s = (0.004 + rnd(i, 5) * 0.005) * Math.max(0.6, r / 0.15);
    m4.compose(new THREE.Vector3(Math.cos(a) * d, soilY + s * 0.4, Math.sin(a) * d), new THREE.Quaternion(), new THREE.Vector3(s, s * 0.6, s));
    inst.setMatrixAt(i, m4);
  }
  g.add(inst);
  return soilY;
}

const stemMat = () => plain('#4d6b38', { rough: 0.6 });

/* ------------------------------ Especies ------------------------------ */
/** Monstera deliciosa: pecíolos largos en abanico y hojas grandes perforadas. */
export function monstera(g: THREE.Object3D, H: number, W: number, soilY: number) {
  const N = 15;
  for (let i = 0; i < N; i++) {
    const a = i * 2.399963 + rnd(i) * 0.4;
    const reach = W * 0.5 * (0.35 + rnd(i, 2) * 0.65);
    const top = soilY + (H - soilY) * (0.45 + rnd(i, 3) * 0.5);
    const tip = new THREE.Vector3(Math.cos(a) * reach, top, Math.sin(a) * reach);
    const mid = new THREE.Vector3(tip.x * 0.3, soilY + (top - soilY) * 0.75, tip.z * 0.3);
    tube([[0, soilY, 0], [mid.x, mid.y, mid.z], [tip.x, tip.y, tip.z]], 0.005, stemMat(), g);
    const s = 0.28 + rnd(i, 4) * 0.22;
    // Hoja hacia afuera y algo caída, mirando hacia arriba.
    const dir = new THREE.Vector3(Math.cos(a), 0.35 + rnd(i, 5) * 0.5, Math.sin(a));
    leaf(g, 'monstera', [s * 0.95, s], tip, dir, rnd(i, 6) * 0.6 - 0.3, i, 0.1, 0.3);
  }
}

/** Ficus lyrata: tronco algo curvo y hojas en violín en espiral, de la mitad hacia arriba. */
export function fiddleFig(g: THREE.Object3D, H: number, soilY: number) {
  const trunk: [number, number, number][] = [[0, soilY - 0.02, 0], [0.02, soilY + (H - soilY) * 0.4, 0.01], [-0.01, soilY + (H - soilY) * 0.75, 0.02], [0.01, H - 0.12, 0]];
  tube(trunk, 0.018, pbr('wood', '#6b5644', { rep: [0.2, 2], rough: 1, normal: 1 }), g);
  const N = 30;
  for (let i = 0; i < N; i++) {
    const v = 0.35 + (i / N) * 0.62;
    const y = soilY + (H - soilY - 0.1) * v;
    const a = i * 2.399963;
    const at = new THREE.Vector3(Math.cos(a) * 0.03, y, Math.sin(a) * 0.03);
    const s = 0.16 + rnd(i, 2) * 0.12 - v * 0.04;
    const dir = new THREE.Vector3(Math.cos(a), 0.6 + v * 0.6 + rnd(i, 3) * 0.3, Math.sin(a));
    leaf(g, 'fiddle', [s * 0.8, s], at, dir, rnd(i, 4) * 0.5 - 0.25, i, 0.06, 0.08);
  }
}

/** Zamioculca (ZZ): tallos erguidos con hojas ovaladas brillantes en pares; ideal en escritorio. */
export function zz(g: THREE.Object3D, H: number, soilY: number) {
  const N = 7;
  for (let i = 0; i < N; i++) {
    const a = i * 2.399963;
    const lean = 0.12 + rnd(i) * 0.2;
    const len = (H - soilY) * (0.65 + rnd(i, 2) * 0.35);
    const tip = new THREE.Vector3(Math.cos(a) * len * lean, soilY + len, Math.sin(a) * len * lean);
    tube([[0, soilY, 0], [tip.x * 0.4, soilY + len * 0.5, tip.z * 0.4], [tip.x, tip.y, tip.z]], 0.0035, plain('#3d5a2c', { rough: 0.4 }), g);
    const pairs = 5;
    for (let k = 1; k <= pairs; k++) {
      const t = 0.35 + (k / pairs) * 0.62;
      const p = new THREE.Vector3(tip.x * t, soilY + len * t, tip.z * t);
      const s = 0.035 + (1 - Math.abs(t - 0.7)) * 0.012;
      for (const sg of [-1, 1]) {
        const side = new THREE.Vector3(Math.cos(a + sg * 1.4), 0.6, Math.sin(a + sg * 1.4));
        leaf(g, 'oval', [s * 0.65, s], p, side, 0, i + k, 0.05, 0.05);
      }
    }
    leaf(g, 'oval', [0.02, 0.035], tip, new THREE.Vector3(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3), 0, i, 0.05, 0.05);
  }
}

/** Pothos colgante: guías que caen por el borde de la matera con hojas en corazón. */
export function pothos(g: THREE.Object3D, r: number, soilY: number, drop: number, front: THREE.Vector3 = new THREE.Vector3(0, 0, 1)) {
  // Mata sobre la tierra.
  for (let i = 0; i < 10; i++) {
    const a = i * 2.399963;
    const at = new THREE.Vector3(Math.cos(a) * r * 0.4, soilY + 0.01, Math.sin(a) * r * 0.4);
    leaf(g, 'heart', [0.045, 0.05], at, new THREE.Vector3(Math.cos(a), 0.9, Math.sin(a)), 0, i, 0.1, 0.1);
  }
  // Guías que caen hacia el frente.
  for (let v = 0; v < 3; v++) {
    const off = (v - 1) * r * 0.6;
    const side = new THREE.Vector3(-front.z, 0, front.x);
    const start = front.clone().multiplyScalar(r).add(side.clone().multiplyScalar(off)).setY(soilY + 0.01);
    const len = drop * (0.6 + rnd(v, 7) * 0.5);
    const pts: [number, number, number][] = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const p = start.clone().add(front.clone().multiplyScalar(0.02 + 0.02 * t)).add(new THREE.Vector3(0, -len * t * t, 0)).add(side.clone().multiplyScalar(Math.sin(t * 4 + v) * 0.02));
      pts.push([p.x, p.y, p.z]);
    }
    tube(pts, 0.002, stemMat(), g);
    for (let k = 1; k <= 6; k++) {
      const [x, y, z] = pts[k];
      const out = front.clone().add(side.clone().multiplyScalar(k % 2 ? 0.8 : -0.8));
      leaf(g, 'heart', [0.04, 0.045], new THREE.Vector3(x, y, z), out.setY(-0.2), 0, v * 6 + k, 0.1, 0.05, front);
    }
  }
}
