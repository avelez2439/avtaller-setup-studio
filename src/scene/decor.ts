import * as THREE from 'three';
import { box, cyl, pbr, plain, rbox, sphere } from './materials';
import { lathe } from './gear';
import { pot, pothos, zz } from './flora';

/**
 * Decoración de bibliotecas y repisas: libros con lomo impreso, bloque de páginas y tapas
 * (instanciados por diseño de lomo), pilas acostadas, libros recostados, sujetalibros, cerámicas
 * torneadas, marcos con foto, piedras apiladas, velas, canastas y plantas reales.
 * Coordenadas del contenedor: x a lo ancho, y hacia arriba y el frente hacia +z.
 */

/** Generador pseudoaleatorio determinístico (mulberry32): la misma biblioteca se ve igual siempre. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tonos de tapas de editorial: sobrios, con pocos acentos. */
const COVERS = ['#1f2a3a', '#5a2a24', '#2f3d2e', '#b98f45', '#e9e1d0', '#2b2a28', '#c9b89a', '#8c4a32', '#56657a', '#f1ece1', '#6e6a5e', '#3b3f45', '#a7765a', '#d7cdb9', '#7b2f2b', '#4a5a4a'];
/** Familias de colección (lomos parecidos uno al lado del otro). */
const SERIES = [['#e9e1d0', '#e9e1d0', '#e9e1d0', '#e3d9c4'], ['#1f2a3a', '#1f2a3a', '#25324a'], ['#2b2a28', '#2b2a28', '#33312e'], ['#f1ece1', '#efe7d8', '#f1ece1']];

const TITLES = ['ARQUITECTURA', 'MATERIA Y LUZ', 'LA CASA', 'FORMA', 'OFICIO', 'MADERA', 'DETALLES', 'EL ESPACIO', 'PIEDRA', 'INTERIORES', 'DISEÑO', 'HABITAR'];
const VARIANTS = 8;
/** Lomos minimalistas: 8–9 claros (texto oscuro) y 10–11 oscuros (texto claro). */
const MIN_LIGHT = [8, 9];
const MIN_DARK = [10, 11];
const ALL_VARIANTS = 12;
/** Color del texto en los lomos oscuros (la instancia lleva este tono; el cuerpo es negro). */
const DARK_TEXT = '#e6e0d4';
let spineMats: THREE.MeshStandardMaterial[] | null = null;

/** Lomos en escala de grises (el color de cada libro lo pone la instancia). */
function spines(): THREE.MeshStandardMaterial[] {
  if (spineMats) return spineMats;
  spineMats = [];
  for (let v = 0; v < VARIANTS; v++) {
    const W = 64;
    const H = 320;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const c = cv.getContext('2d') as CanvasRenderingContext2D;
    const base = 184;
    c.fillStyle = `rgb(${base},${base},${base})`;
    c.fillRect(0, 0, W, H);
    // Grano de tela o papel.
    const r = rng(v * 97 + 5);
    for (let i = 0; i < 900; i++) {
      const g = base + (r() - 0.5) * 22;
      c.fillStyle = `rgb(${g},${g},${g})`;
      c.fillRect(r() * W, r() * H, 1 + r() * 2, 1);
    }
    const light = '#ffffff';
    const dark = 'rgb(60,60,60)';
    const band = (y: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(0, y, W, h); };
    if (v % 4 === 0) { band(14, 4, light); band(H - 18, 4, light); }
    if (v % 4 === 1) band(0, H * 0.22, dark);
    if (v % 4 === 2) { band(H * 0.72, H * 0.28, dark); }
    if (v % 4 === 3) for (const y of [24, 40, H - 44, H - 28]) band(y, 3, 'rgb(236,226,190)');
    // Título vertical y sello de la editorial.
    c.save();
    c.translate(W / 2 + 7, v % 4 === 1 ? H * 0.3 : 30);
    c.rotate(Math.PI / 2);
    c.fillStyle = v % 4 === 1 || v % 4 === 2 ? light : v % 3 === 0 ? dark : light;
    c.font = `${v % 2 ? 600 : 400} 19px ${v % 2 ? 'Poppins, Arial' : 'Lora, Georgia'}, sans-serif`;
    c.fillText(TITLES[(v * 5) % TITLES.length], 0, 0, H * 0.58);
    c.restore();
    c.fillStyle = v % 4 === 2 ? light : dark;
    c.beginPath();
    c.arc(W / 2, H - 34 - (v % 4 === 3 ? 18 : 0), 6, 0, Math.PI * 2);
    c.fill();
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    spineMats.push(new THREE.MeshStandardMaterial({ map: tex, roughness: v % 4 === 3 ? 0.75 : 0.6 }));
  }
  // Minimalistas: solo un título pequeño y el sello, sin bandas.
  for (let v = 8; v < ALL_VARIANTS; v++) {
    const W = 64;
    const H = 320;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const c = cv.getContext('2d') as CanvasRenderingContext2D;
    const darkBook = v >= 10;
    const base = darkBook ? 40 : 184;
    c.fillStyle = `rgb(${base},${base},${base})`;
    c.fillRect(0, 0, W, H);
    const r = rng(v * 131 + 9);
    for (let i = 0; i < 700; i++) {
      const g = base + (r() - 0.5) * (darkBook ? 10 : 16);
      c.fillStyle = `rgb(${g},${g},${g})`;
      c.fillRect(r() * W, r() * H, 1 + r() * 2, 1);
    }
    const ink = darkBook ? 'rgb(255,255,255)' : 'rgb(70,70,70)';
    c.save();
    c.translate(W / 2 + 5, v % 2 ? H * 0.28 : 26);
    c.rotate(Math.PI / 2);
    c.fillStyle = ink;
    c.font = `${v % 2 ? 400 : 600} 15px Poppins, Arial, sans-serif`;
    c.fillText(TITLES[(v * 7) % TITLES.length], 0, 0, H * 0.5);
    c.restore();
    c.fillStyle = ink;
    c.fillRect(W / 2 - 4, H - 30, 8, 8);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    spineMats.push(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
  }
  return spineMats;
}

const coverMat = () => new THREE.MeshStandardMaterial({ color: '#b8b8b8', roughness: 0.62 });
const coverDark = () => new THREE.MeshStandardMaterial({ color: '#1f1f1e', roughness: 0.55 });
const pagesMat = () => new THREE.MeshStandardMaterial({ color: '#ece4d2', roughness: 0.95 });

interface BookInst { x: number; y: number; z: number; w: number; h: number; d: number; rz: number; flat: boolean; color: string; v: number }

/** Junta los libros de un mueble y los dibuja en pocas mallas instanciadas. */
export class Books {
  private list: BookInst[] = [];

  /** Libro de pie (lomo al frente) con la base en (x, y) y el lomo en z. rz: inclinación. */
  stand(x: number, y: number, zSpine: number, w: number, h: number, d: number, color: string, v: number, rz = 0) {
    this.list.push({ x, y, z: zSpine - d / 2, w, h, d, rz, flat: false, color, v });
  }

  /** Libro acostado (lomo al frente): largo L a lo ancho, grosor t. */
  flat(x: number, y: number, zSpine: number, L: number, t: number, d: number, color: string, v: number) {
    this.list.push({ x, y, z: zSpine - d / 2, w: L, h: t, d, rz: 0, flat: true, color, v });
  }

  flush(g: THREE.Object3D) {
    if (!this.list.length) return;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const sp = spines();
    const cm = coverMat();
    const cd = coverDark();
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    for (let v = 0; v < ALL_VARIANTS; v++) {
      const L = this.list.filter((b) => b.v === v);
      if (!L.length) continue;
      // Caras: +x, −x, +y, −y, +z (lomo), −z. Los lomos oscuros llevan tapas negras.
      const c = MIN_DARK.includes(v) ? cd : cm;
      const mesh = new THREE.InstancedMesh(geo, [c, c, c, c, sp[v], c], L.length);
      L.forEach((b, i) => {
        if (b.flat) {
          // Acostado: el lomo (cara +z de la caja de pie) sigue al frente; se gira 90° sobre z.
          q.setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
          m4.compose(new THREE.Vector3(b.x, b.y + b.h / 2, b.z), q, new THREE.Vector3(b.h, b.w, b.d));
        } else {
          q.setFromEuler(new THREE.Euler(0, 0, b.rz));
          // Inclinado: gira sobre la esquina inferior del lado hacia donde cae.
          const px = b.x - Math.sin(b.rz) * b.h / 2;
          const py = b.y + Math.cos(b.rz) * b.h / 2 + Math.abs(Math.sin(b.rz)) * b.w / 2;
          m4.compose(new THREE.Vector3(px, py, b.z), q, new THREE.Vector3(b.w, b.h, b.d));
        }
        mesh.setMatrixAt(i, m4);
        // El lomo es gris medio: se aclara el color para compensar (en los oscuros, es el del texto).
        mesh.setColorAt(i, col.set(b.color).multiplyScalar(MIN_DARK.includes(v) ? 1 : 1.3));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
    }
    // Bloque de páginas: asoma por arriba entre las tapas.
    const pg = new THREE.InstancedMesh(geo, pagesMat(), this.list.length);
    this.list.forEach((b, i) => {
      if (b.flat) {
        q.setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
        m4.compose(new THREE.Vector3(b.x, b.y + b.h / 2, b.z - 0.003), q, new THREE.Vector3(b.h * 0.8, b.w + 0.0012, b.d - 0.004));
      } else {
        q.setFromEuler(new THREE.Euler(0, 0, b.rz));
        const px = b.x - Math.sin(b.rz) * b.h / 2;
        const py = b.y + Math.cos(b.rz) * b.h / 2 + Math.abs(Math.sin(b.rz)) * b.w / 2;
        m4.compose(new THREE.Vector3(px, py, b.z - 0.003), q, new THREE.Vector3(b.w * 0.8, b.h + 0.0012, b.d - 0.004));
      }
      pg.setMatrixAt(i, m4);
    });
    pg.receiveShadow = true;
    g.add(pg);
    this.list = [];
  }
}

/** Luminancia relativa aproximada de un color (0 negro, 1 blanco). */
function lum(hex: string): number {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

/** Color y diseño de lomo de un libro: clásico (editorial) o moderno (paleta de la escena). */
function look(o: { palette?: string[] }, r: () => number, color?: string): { color: string; v: number } {
  if (!o.palette) return { color: color ?? COVERS[Math.floor(r() * COVERS.length)], v: Math.floor(r() * VARIANTS) };
  const c = color ?? o.palette[Math.floor(r() * o.palette.length)];
  if (lum(c) < 0.12) return { color: DARK_TEXT, v: MIN_DARK[Math.floor(r() * 2)] };
  return { color: c, v: MIN_LIGHT[Math.floor(r() * 2)] };
}

/**
 * Paleta moderna para libros y objetos: blancos, negros y tonos del estilo (tela, muro y madera
 * apagados). Los blancos y negros pesan más.
 */
export function modernPalette(st: { wall: string; wood: string; fabric: string }): string[] {
  const mute = (hex: string, toward: string, k: number) => '#' + new THREE.Color(hex).lerp(new THREE.Color(toward), k).getHexString();
  const wallTone = lum(st.wall) > 0.5 ? mute(st.wall, '#6b665e', 0.45) : mute(st.wall, '#d9d4ca', 0.2);
  return ['#f3f0ea', '#eeeae2', '#f6f4ef', '#e7e2d8', '#ece8df', '#161616', '#1e1e1d', '#262524', '#1a1a19', mute(st.fabric, '#8a8680', 0.25), wallTone, mute(st.wood, '#9a948b', 0.55)];
}

/* ------------------------------ Objetos ------------------------------ */
const CERAMIC = ['#e4ddd0', '#2b2a28', '#b5653f', '#8d9a80', '#cfc5b3', '#6b625a'];

/** Jarrón o florero torneado de cerámica mate; devuelve el alto. */
export function vase(g: THREE.Object3D, x: number, y: number, z: number, maxH: number, r: () => number, palette?: string[]): number {
  const kind = Math.floor(r() * 4);
  const H = Math.min(maxH, [0.22, 0.14, 0.18, 0.1][kind] * (0.85 + r() * 0.3));
  const R = [0.045, 0.065, 0.04, 0.075][kind] * (0.9 + r() * 0.2);
  const prof: [number, number][] = kind === 0
    // Botella: cuerpo redondo y cuello largo.
    ? [[0, 0], [R * 0.7, 0], [R, H * 0.25], [R * 0.9, H * 0.5], [R * 0.32, H * 0.7], [R * 0.28, H * 0.95], [R * 0.34, H], [R * 0.26, H * 0.97]]
    : kind === 1
      // Ánfora redonda.
      ? [[0, 0], [R * 0.6, 0], [R, H * 0.45], [R * 0.75, H * 0.85], [R * 0.5, H], [R * 0.44, H * 0.97]]
      : kind === 2
        // Cilindro alto con hombro.
        ? [[0, 0], [R, 0], [R, H * 0.8], [R * 0.6, H * 0.95], [R * 0.6, H], [R * 0.5, H * 0.98]]
        // Cuenco bajo.
        : [[0, 0], [R * 0.5, 0], [R * 0.9, H * 0.6], [R, H], [R * 0.92, H], [R * 0.82, H * 0.6], [R * 0.2, H * 0.12]];
  // Moderno: blancos, negros y tonos de la escena (sin terracota ni salvia sueltos).
  const cols = palette ? ['#f1eee8', '#ece8e0', '#1c1c1b', '#262524', ...palette.slice(-3)] : CERAMIC;
  const col = cols[Math.floor(r() * cols.length)];
  lathe(prof, pbr('plaster', col, { rep: [2, 1], rough: 0.9, normal: 0.3, clearcoat: r() < 0.4 ? 0.5 : 0 }), x, y, z, g, 40);
  return H;
}

/** Pieza escultórica: esfera sobre bloque, aro de pie o par de conos, en blanco y negro mate. */
export function sculpture(g: THREE.Object3D, x: number, y: number, z: number, maxH: number, r: () => number) {
  const white = plain('#efece6', { rough: 0.85 });
  const black = plain('#1b1b1a', { rough: 0.7 });
  const k = Math.floor(r() * 3);
  const [a, b] = r() < 0.5 ? [white, black] : [black, white];
  if (k === 0) {
    rbox(0.07, 0.05, 0.07, 0.004, a, x, y + 0.025, z, g);
    sphere(0.035, b, x, y + 0.085, z, g);
  } else if (k === 1) {
    const R = Math.min(0.07, maxH / 2 - 0.02);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.012, 16, 48), a);
    ring.position.set(x, y + R + 0.024, z);
    ring.castShadow = true;
    g.add(ring);
    rbox(0.05, 0.012, 0.04, 0.003, b, x, y + 0.006, z, g);
  } else {
    lathe([[0, 0], [0.035, 0], [0.004, Math.min(0.16, maxH - 0.03)], [0, Math.min(0.16, maxH - 0.03)]], a, x - 0.025, y, z, g, 32);
    lathe([[0, 0], [0.03, 0], [0.004, Math.min(0.11, maxH - 0.03)], [0, Math.min(0.11, maxH - 0.03)]], b, x + 0.03, y, z + 0.01, g, 32);
  }
}

/** Piedras apiladas (canto rodado). */
export function stones(g: THREE.Object3D, x: number, y: number, z: number, _maxH: number, r: () => number) {
  let yy = y;
  const n = 3 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const R = 0.035 * (1 - i * 0.18);
    const s = sphere(R, pbr('concrete', ['#8a847a', '#4d4a45', '#b9b1a3'][i % 3], { rep: [1, 1], rough: 0.8, normal: 0.4 }), x + (r() - 0.5) * 0.008, yy + R * 0.42, z, g, 0.42);
    s.rotation.y = r() * 3;
    yy += R * 0.8;
  }
}

/** Marco con foto, recostado contra el fondo. */
export function frame(g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, r: () => number, modern = false) {
  const fg = new THREE.Group();
  fg.position.set(x, y, z);
  fg.rotation.x = -0.12;
  g.add(fg);
  const wood = modern || r() < 0.5 ? plain('#1c1b1a', { rough: 0.5 }) : pbr('wood', '#b08a62', { rep: [0.3, 0.3], rough: 1, normal: 0.4 });
  const t = 0.012;
  rbox(w, h, 0.018, 0.002, wood, 0, h / 2, 0, fg);
  box(w - 2 * t, h - 2 * t, 0.002, plain('#f4f1ea', { rough: 0.9 }), 0, h / 2, 0.0095, fg);
  // Foto: paisaje sobrio en canvas (cielo, montaña y horizonte).
  const cv = document.createElement('canvas');
  cv.width = 96;
  cv.height = 128;
  const c = cv.getContext('2d') as CanvasRenderingContext2D;
  const sky = c.createLinearGradient(0, 0, 0, 128);
  const tones = modern ? [['#d9d9d6', '#efefec', '#3a3a39'], ['#bfbfbc', '#e2e2df', '#1e1e1e']][Math.floor(r() * 2)] : [['#c9d3d6', '#e8dccb', '#7d8a86'], ['#e6d2b8', '#c99a77', '#5e5048'], ['#b9c2c9', '#dfe2e0', '#3e4a4f']][Math.floor(r() * 3)];
  sky.addColorStop(0, tones[0]);
  sky.addColorStop(0.6, tones[1]);
  c.fillStyle = sky;
  c.fillRect(0, 0, 96, 128);
  c.fillStyle = tones[2];
  c.beginPath();
  c.moveTo(0, 90);
  for (let i = 0; i <= 8; i++) c.lineTo(i * 12, 70 + Math.sin(i * 1.7 + r() * 2) * 14);
  c.lineTo(96, 128);
  c.lineTo(0, 128);
  c.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.62, h * 0.62), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }));
  photo.position.set(0, h / 2, 0.0108);
  fg.add(photo);
  // Pata de apoyo.
  const leg = box(0.01, h * 0.6, 0.004, wood, 0, h * 0.3, -0.03, fg);
  leg.rotation.x = 0.5;
}

/** Vela en vaso de vidrio ámbar o vela de pilar. */
export function candle(g: THREE.Object3D, x: number, y: number, z: number, _maxH: number, r: () => number) {
  if (r() < 0.5) {
    const glass = new THREE.MeshPhysicalMaterial({ color: '#8a5a2b', roughness: 0.1, transparent: true, opacity: 0.55, clearcoat: 1 });
    cyl(0.035, 0.035, 0.08, glass, x, y + 0.04, z, g, 32);
    cyl(0.032, 0.032, 0.05, plain('#efe7d6', { rough: 0.8 }), x, y + 0.025, z, g, 24);
  } else {
    cyl(0.03, 0.03, 0.1, plain('#efe7d6', { rough: 0.85 }), x, y + 0.05, z, g, 24);
    cyl(0.001, 0.001, 0.01, plain('#1a1a1a'), x, y + 0.105, z, g, 6);
  }
}

/** Sujetalibros en L de acero negro. */
export function bookend(g: THREE.Object3D, x: number, y: number, z: number, h: number, side: 1 | -1) {
  const m = plain('#1b1b1b', { rough: 0.45, metal: 0.6 });
  box(0.003, h, 0.11, m, x, y + h / 2, z, g);
  box(0.06, 0.002, 0.11, m, x - side * 0.03, y + 0.001, z, g);
}

/** Canasta o caja tejida (para cubos tipo Kallax), con agarradera. */
export function basket(g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, r: () => number) {
  const woven = r() < 0.5;
  const col = woven ? ['#b89a6e', '#8e7350', '#cdb894'][Math.floor(r() * 3)] : ['#9a8f80', '#3d3b38', '#c9c1b2'][Math.floor(r() * 3)];
  rbox(w, h, d, 0.008, pbr(woven ? 'carpet' : 'fabric', col, { rep: [w * (woven ? 14 : 6), h * (woven ? 14 : 6)], rough: 1, normal: woven ? 2.4 : 0.8, sheen: woven ? 0 : 0.5 }), x, y + h / 2, z, g);
  rbox(w * 0.3, 0.028, 0.004, 0.012, plain('#1a1714', { rough: 1 }), x, y + h * 0.78, z + d / 2 + 0.001, g);
}

/** Planta de repisa: pothos que cae por el borde o zamioculca. */
export function shelfPlant(g: THREE.Object3D, x: number, y: number, zFront: number, maxH: number, trailing: boolean, r: () => number, modern = false) {
  const pg = new THREE.Group();
  const R = 0.05;
  pg.position.set(x, y, zFront - R - 0.008);
  g.add(pg);
  const style = modern ? (['ceramic', 'black'] as const)[Math.floor(r() * 2)] : (['ceramic', 'terracotta', 'black', 'concrete'] as const)[Math.floor(r() * 4)];
  const soil = pot(pg, R, Math.min(0.09, maxH * 0.35), style);
  if (trailing) pothos(pg, R, soil, 0.35 + r() * 0.25);
  else zz(pg, Math.min(maxH - 0.02, 0.3), soil);
}

/* ------------------------------ Composición de un entrepaño ------------------------------ */
export interface CellOpts {
  /** Altura libre del entrepaño (m). */
  h: number;
  /** Fondo útil (m). */
  d: number;
  /** z del frente del entrepaño. */
  zFront: number;
  /** Se permiten canastas (cubos). */
  baskets?: boolean;
  /** Pothos colgante permitido (hay espacio abajo para que caiga). */
  trail?: boolean;
  /** Proporción de entrepaños con objetos en vez de libros (0–1). */
  decor?: number;
  /** Decoración moderna: libros y objetos con esta paleta (blancos, negros y tonos de la escena). */
  palette?: string[];
}

/** Fila de libros de pie entre x0 y x1; devuelve hasta dónde llegó. */
function bookRun(B: Books, x0: number, x1: number, y: number, o: CellOpts, r: () => number, lean = true): number {
  let x = x0;
  // Moderno: casi siempre una colección (todo blanco, todo negro o un tono), con un contraste.
  const series = o.palette ? [o.palette[Math.floor(r() * o.palette.length)]] : r() < 0.35 ? SERIES[Math.floor(r() * SERIES.length)] : null;
  const zSpine = o.zFront - 0.012 - r() * 0.02;
  const baseH = Math.min(o.h - 0.025, 0.2 + r() * 0.1);
  const l0 = look(o, r, series?.[0]);
  while (x < x1 - 0.06) {
    const w = 0.014 + r() * 0.03;
    const h = Math.min(o.h - 0.02, baseH * (series ? 0.97 + r() * 0.04 : 0.78 + r() * 0.3));
    const d = Math.min(o.d - 0.02, h * (0.62 + r() * 0.15));
    const odd = o.palette && r() < 0.15;
    const { color, v } = odd ? look(o, r) : series ? (o.palette ? l0 : { color: series[Math.floor(r() * series.length)], v: l0.v }) : look(o, r);
    B.stand(x + w / 2, y, zSpine - (series ? 0 : r() * 0.008), w, h, d, color, v);
    x += w + 0.0015;
    if (!series && r() < 0.05) break;
  }
  // El último del grupo, recostado sobre los demás.
  if (lean && x < x1 - 0.08 && r() < 0.6) {
    const w = 0.022;
    const h = Math.min(o.h - 0.03, baseH);
    // Gira hacia la hilera: la punta toca el último libro y la base queda separada.
    const a = 0.32;
    const lk = look(o, r);
    B.stand(x + Math.sin(a) * h + w / 2, y, zSpine, w, h, Math.min(o.d - 0.02, h * 0.7), lk.color, lk.v, a);
    x += Math.sin(a) * h + w;
  }
  return x;
}

/** Pila de libros acostados; devuelve la altura de la pila. */
function bookStack(B: Books, cx: number, y: number, o: CellOpts, r: () => number): number {
  const n = 2 + Math.floor(r() * 4);
  let yy = y;
  for (let i = 0; i < n; i++) {
    const L = 0.17 + r() * 0.08 - i * 0.012;
    const t = 0.014 + r() * 0.022;
    const lk = look(o, r);
    B.flat(cx + (r() - 0.5) * 0.012, yy, o.zFront - 0.015 - r() * 0.01, L, t, Math.min(o.d - 0.02, L * 0.72), lk.color, lk.v);
    yy += t;
  }
  return yy - y;
}

/** Un objeto decorativo centrado en x. */
function ornament(g: THREE.Object3D, x: number, y: number, o: CellOpts, r: () => number) {
  const z = o.zFront - Math.min(o.d, 0.2) / 2;
  const k = r();
  if (o.palette) {
    // Moderno: cerámica, piezas escultóricas en blanco y negro y fotos en blanco y negro.
    if (k < 0.4) vase(g, x, y, z, o.h - 0.03, r, o.palette);
    else if (k < 0.72) sculpture(g, x, y, z, o.h, r);
    else if (k < 0.88) frame(g, x, y, z - 0.03, 0.13, Math.min(o.h - 0.04, 0.18), r, true);
    else stones(g, x, y, z + 0.02, 0, r);
    return;
  }
  if (k < 0.45) vase(g, x, y, z, o.h - 0.03, r);
  else if (k < 0.65) stones(g, x, y, z + 0.02, 0, r);
  else if (k < 0.85) frame(g, x, y, z - 0.03, 0.13, Math.min(o.h - 0.04, 0.18), r);
  else candle(g, x, y, z + 0.02, 0, r);
}

/**
 * Llena un entrepaño entre x0 y x1 (base en y) con una composición creíble: hileras de libros con
 * sujetalibros, pilas acostadas con un objeto encima, cerámicas, marcos, plantas o canastas.
 */
export function fillCell(g: THREE.Object3D, B: Books, x0: number, x1: number, y: number, o: CellOpts, seed: number) {
  const r = rng(seed);
  const W = x1 - x0;
  const k = r();
  const dec = o.decor ?? 0.35;
  if (o.baskets && k < 0.22) { basket(g, (x0 + x1) / 2, y, o.zFront - o.d / 2, W - 0.012, Math.min(o.h - 0.01, 0.33), o.d - 0.02, r); return; }
  const modern = !!o.palette;
  if (k < 1 - dec) {
    // Libros: la hilera ocupa casi todo, a veces con sujetalibros y un objeto al final.
    // En moderno, la hilera es corta y deja aire para una pieza.
    const end = modern ? x0 + W * (0.38 + r() * 0.25) : r() < 0.55 ? x1 - Math.min(0.14, W * 0.35) : x1;
    const x = bookRun(B, x0 + 0.006, end, y, o, r, end === x1);
    if (end < x1) {
      if (r() < 0.5) bookend(g, x + 0.003, y, o.zFront - 0.07, Math.min(0.16, o.h * 0.6), 1);
      ornament(g, (x + x1) / 2 + 0.01, y, o, r);
    }
    return;
  }
  const k2 = r();
  if (k2 < (modern ? 0.5 : 0.35) && W > 0.3) {
    // Pila acostada con objeto encima y libros de pie al lado.
    const cx = x0 + 0.13;
    const sh = bookStack(B, cx, y, o, r);
    if (o.h - sh > 0.08) (modern ? (r() < 0.6 ? sculpture : stones) : r() < 0.5 ? stones : candle)(g, cx, y + sh, o.zFront - 0.08, o.h - sh, r);
    if (modern) ornament(g, x0 + W * 0.7, y, o, r);
    else bookRun(B, x0 + 0.27, x1 - 0.01, y, o, r);
  } else if (k2 < (modern ? 0.68 : 0.65)) {
    // Planta.
    shelfPlant(g, x0 + W * (0.3 + r() * 0.4), y, o.zFront, o.h, !!o.trail && r() < 0.7, r, modern);
    if (W > 0.32) ornament(g, x0 + 0.08, y, o, r);
  } else {
    // Bodegón: cerámicas y un marco.
    const n = W > 0.4 && !modern ? 3 : 2;
    for (let i = 0; i < n; i++) ornament(g, x0 + (W * (i + 0.5)) / n + (r() - 0.5) * 0.03, y, o, r);
  }
}

/** Repisa de pared: libros con sujetalibros, pila con piedras, cerámica y pothos que cae por el borde. */
export function wallShelfDecor(g: THREE.Object3D, pw: number, y: number, dp: number, h: number, seed: number, palette?: string[]) {
  const r = rng(seed);
  const B = new Books();
  const o: CellOpts = { h, d: dp, zFront: dp - 0.005, palette };
  const x0 = -pw / 2 + 0.02;
  const xb = bookRun(B, x0, x0 + pw * 0.36, y, o, r, false);
  bookend(g, xb + 0.003, y, o.zFront - 0.07, Math.min(0.15, h * 0.7), 1);
  const cx = xb + 0.13;
  const sh = bookStack(B, cx, y, o, r);
  (palette ? sculpture : stones)(g, cx, y + sh, o.zFront - 0.08, h - sh, r);
  vase(g, cx + 0.17, y, o.zFront - 0.09, h, r, palette);
  B.flush(g);
  shelfPlant(g, pw / 2 - 0.08, y, o.zFront, h + 0.15, true, r, !!palette);
}
