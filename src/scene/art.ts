import * as THREE from 'three';
import { box, pbr, plain } from './materials';

/**
 * Arte de pared original (sin marcas ni afiches con derechos): trazados estilizados de circuitos,
 * póster de carreras vintage y afiches de cine minimalistas con títulos inventados. Cada obra se
 * dibuja en canvas y va enmarcada con paspartú y vidrio. Frente hacia +z, base en y = 0.
 */

const PX = 900; // píxeles por metro de obra

type Painter = (c: CanvasRenderingContext2D, w: number, h: number, i: number) => void;

/** Curva suave que pasa por los puntos (normalizados 0–1) y se cierra. */
function smoothPath(c: CanvasRenderingContext2D, pts: [number, number][], w: number, h: number, x0: number, y0: number) {
  const P = pts.map(([x, y]) => [x0 + x * w, y0 + y * h]);
  const n = P.length;
  const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m0 = mid(P[n - 1], P[0]);
  c.beginPath();
  c.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const m = mid(P[i], P[(i + 1) % n]);
    c.quadraticCurveTo(P[i][0], P[i][1], m[0], m[1]);
  }
  c.closePath();
}

/** Trazados estilizados (aproximados) de tres circuitos clásicos. */
const TRACKS: { name: string; info: string; pts: [number, number][] }[] = [
  {
    name: 'MONZA', info: 'Italia · 5,793 km · 11 curvas',
    pts: [[0.12, 0.82], [0.6, 0.86], [0.66, 0.83], [0.7, 0.86], [0.88, 0.84], [0.95, 0.72], [0.9, 0.6], [0.82, 0.5], [0.86, 0.38], [0.8, 0.22], [0.66, 0.12], [0.55, 0.16], [0.58, 0.26], [0.5, 0.3], [0.36, 0.34], [0.22, 0.46], [0.12, 0.62], [0.08, 0.74]],
  },
  {
    name: 'SPA-FRANCORCHAMPS', info: 'Bélgica · 7,004 km · 19 curvas',
    pts: [[0.1, 0.3], [0.16, 0.14], [0.24, 0.2], [0.42, 0.12], [0.62, 0.24], [0.82, 0.2], [0.92, 0.32], [0.84, 0.5], [0.9, 0.66], [0.78, 0.8], [0.6, 0.72], [0.5, 0.86], [0.36, 0.78], [0.4, 0.6], [0.28, 0.52], [0.2, 0.62], [0.08, 0.5]],
  },
  {
    name: 'SUZUKA', info: 'Japón · 5,807 km · 18 curvas',
    pts: [[0.12, 0.72], [0.2, 0.86], [0.36, 0.84], [0.42, 0.7], [0.5, 0.56], [0.62, 0.42], [0.76, 0.34], [0.9, 0.24], [0.86, 0.12], [0.72, 0.14], [0.62, 0.26], [0.5, 0.44], [0.4, 0.58], [0.28, 0.56], [0.24, 0.42], [0.14, 0.4], [0.08, 0.56]],
  },
];

const circuits: Painter = (c, w, h, i) => {
  const t = TRACKS[i % TRACKS.length];
  c.fillStyle = '#f1ece2';
  c.fillRect(0, 0, w, h);
  // Trazado: sombra suave, asfalto y línea de meta roja.
  const pad = w * 0.12;
  c.lineJoin = c.lineCap = 'round';
  c.strokeStyle = 'rgba(0,0,0,0.08)';
  c.lineWidth = w * 0.05;
  smoothPath(c, t.pts, w - 2 * pad, h * 0.6, pad + 8, h * 0.1 + 8);
  c.stroke();
  c.strokeStyle = '#151515';
  c.lineWidth = w * 0.038;
  smoothPath(c, t.pts, w - 2 * pad, h * 0.6, pad, h * 0.1);
  c.stroke();
  const [sx, sy] = t.pts[0];
  c.fillStyle = '#c8321e';
  c.fillRect(pad + sx * (w - 2 * pad) - w * 0.004, h * 0.1 + sy * h * 0.6 - w * 0.03, w * 0.008, w * 0.06);
  // Rótulos.
  c.fillStyle = '#1c1c1b';
  c.font = `700 ${w * 0.09}px Poppins, Arial, sans-serif`;
  c.textAlign = 'center';
  c.fillText(t.name, w / 2, h * 0.82, w * 0.88);
  c.font = `400 ${w * 0.05}px Lora, Georgia, serif`;
  c.fillStyle = '#4a4944';
  c.fillText(t.info, w / 2, h * 0.88);
  c.fillStyle = '#c8321e';
  c.fillRect(w / 2 - w * 0.06, h * 0.915, w * 0.12, h * 0.004);
};

const racecar: Painter = (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#e9a54a');
  g.addColorStop(0.55, '#d9653b');
  g.addColorStop(1, '#2a2522');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  // Sol y líneas de velocidad.
  c.fillStyle = 'rgba(255,236,200,0.85)';
  c.beginPath(); c.arc(w * 0.7, h * 0.3, w * 0.18, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255,240,220,0.35)';
  for (let k = 0; k < 9; k++) { c.lineWidth = 2 + (k % 3); c.beginPath(); c.moveTo(0, h * (0.5 + k * 0.025)); c.lineTo(w * (0.3 + (k % 4) * 0.08), h * (0.5 + k * 0.025)); c.stroke(); }
  // Monoplaza de los años 70 de perfil: alerón, cuerpo en cuña, toma de aire y ruedas anchas.
  const y = h * 0.62;
  const L = w * 0.84;
  const x = w * 0.08;
  c.fillStyle = '#b8261c';
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + L * 0.18, y - h * 0.035);
  c.lineTo(x + L * 0.5, y - h * 0.05);
  c.lineTo(x + L * 0.62, y - h * 0.11);
  c.lineTo(x + L * 0.72, y - h * 0.11);
  c.lineTo(x + L * 0.78, y - h * 0.06);
  c.lineTo(x + L, y - h * 0.05);
  c.lineTo(x + L, y + h * 0.015);
  c.lineTo(x, y + h * 0.015);
  c.closePath();
  c.fill();
  c.fillStyle = '#1c1c1b';
  c.fillRect(x + L * 0.9, y - h * 0.13, L * 0.1, h * 0.018);
  c.fillRect(x + L * 0.94, y - h * 0.12, L * 0.012, h * 0.07);
  c.fillRect(x - L * 0.02, y - h * 0.015, L * 0.1, h * 0.012);
  c.fillStyle = '#efe7d6';
  c.beginPath(); c.arc(x + L * 0.42, y - h * 0.018, w * 0.04, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#1c1c1b';
  c.font = `700 ${w * 0.045}px Poppins, Arial, sans-serif`;
  c.textAlign = 'center';
  c.fillText('27', x + L * 0.42, y - h * 0.004);
  for (const [fx, r] of [[0.16, 0.085], [0.8, 0.1]] as const) {
    c.fillStyle = '#121212';
    c.beginPath(); c.arc(x + L * fx, y + h * 0.02, w * r, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#6b6966';
    c.beginPath(); c.arc(x + L * fx, y + h * 0.02, w * r * 0.4, 0, Math.PI * 2); c.fill();
  }
  // Tipografía de afiche.
  c.fillStyle = '#f6efe2';
  c.textAlign = 'left';
  c.font = `700 ${w * 0.1}px Poppins, Arial, sans-serif`;
  c.fillText('GRAN', w * 0.08, h * 0.13);
  c.fillText('PREMIO', w * 0.08, h * 0.22);
  c.font = `400 ${w * 0.04}px Lora, Georgia, serif`;
  c.fillText('Temporada 1976 · Circuito de verano', w * 0.08, h * 0.27);
  c.font = `600 ${w * 0.035}px Poppins, Arial, sans-serif`;
  c.fillText('12 · 09 · 1976', w * 0.08, h * 0.9);
};

/** Bloque de créditos de afiche: líneas grises que se leen como letra menuda. */
function credits(c: CanvasRenderingContext2D, w: number, y: number, color: string) {
  c.fillStyle = color;
  for (let k = 0; k < 3; k++) {
    const lw = w * (0.7 - k * 0.12);
    c.fillRect((w - lw) / 2, y + k * w * 0.02, lw, w * 0.006);
  }
}

const scifi: Painter = (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0d1424');
  g.addColorStop(1, '#25314a');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  for (let k = 0; k < 220; k++) { c.fillStyle = `rgba(255,255,255,${0.2 + ((k * 37) % 10) / 14})`; c.fillRect((k * 97) % w, (k * 53) % (h * 0.7), 1.5, 1.5); }
  // Planeta con anillo y figura diminuta en el horizonte.
  const pg = c.createRadialGradient(w * 0.42, h * 0.36, w * 0.05, w * 0.5, h * 0.42, w * 0.36);
  pg.addColorStop(0, '#f0b27a');
  pg.addColorStop(1, '#7c3b2c');
  c.fillStyle = pg;
  c.beginPath(); c.arc(w * 0.5, h * 0.42, w * 0.32, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(240,220,190,0.75)';
  c.lineWidth = w * 0.01;
  c.beginPath(); c.ellipse(w * 0.5, h * 0.44, w * 0.5, w * 0.08, -0.25, 0, Math.PI * 2); c.stroke();
  c.fillStyle = '#05070c';
  c.beginPath(); c.moveTo(0, h * 0.72); c.quadraticCurveTo(w * 0.5, h * 0.66, w, h * 0.72); c.lineTo(w, h); c.lineTo(0, h); c.fill();
  c.fillRect(w * 0.5 - 2, h * 0.665, 4, h * 0.02);
  c.fillStyle = '#f2ece2';
  c.textAlign = 'center';
  c.font = `600 ${w * 0.11}px Poppins, Arial, sans-serif`;
  c.fillText('HORIZONTE', w / 2, h * 0.82, w * 0.9);
  c.font = `400 ${w * 0.035}px Lora, Georgia, serif`;
  c.fillText('Lo que queda más allá de la última estrella', w / 2, h * 0.86);
  credits(c, w, h * 0.9, 'rgba(242,236,226,0.45)');
};

const CLASSICS: Painter[] = [
  // Cine negro: farol, sombra alargada y sombrero.
  (c, w, h) => {
    c.fillStyle = '#1a1a1a'; c.fillRect(0, 0, w, h);
    const lg = c.createRadialGradient(w * 0.7, h * 0.25, 4, w * 0.7, h * 0.25, w * 0.6);
    lg.addColorStop(0, 'rgba(240,236,226,0.9)'); lg.addColorStop(1, 'rgba(240,236,226,0)');
    c.fillStyle = lg; c.fillRect(0, 0, w, h);
    c.fillStyle = '#0c0c0c';
    c.fillRect(w * 0.69, h * 0.27, w * 0.02, h * 0.5);
    c.beginPath(); c.ellipse(w * 0.4, h * 0.36, w * 0.06, w * 0.07, 0, 0, Math.PI * 2); c.fill();
    c.fillRect(w * 0.31, h * 0.32, w * 0.18, h * 0.012);
    c.beginPath(); c.moveTo(w * 0.3, h * 0.42); c.lineTo(w * 0.5, h * 0.42); c.lineTo(w * 0.54, h * 0.76); c.lineTo(w * 0.26, h * 0.76); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.beginPath(); c.moveTo(w * 0.26, h * 0.76); c.lineTo(w * 0.54, h * 0.76); c.lineTo(w * 0.05, h * 0.84); c.fill();
    c.fillStyle = '#efe9dc'; c.textAlign = 'center';
    c.font = `600 ${w * 0.075}px Poppins, Arial, sans-serif`; c.fillText('LA CIUDAD', w / 2, h * 0.88);
    c.fillText('DORMIDA', w / 2, h * 0.94);
  },
  // Western: atardecer, mesa y cactus.
  (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#f2c46d'); g.addColorStop(0.55, '#d7743c'); g.addColorStop(1, '#5a2e22');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,240,200,0.9)'; c.beginPath(); c.arc(w * 0.5, h * 0.48, w * 0.16, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#7a3b26';
    c.beginPath(); c.moveTo(0, h * 0.6); c.lineTo(w * 0.15, h * 0.5); c.lineTo(w * 0.42, h * 0.5); c.lineTo(w * 0.5, h * 0.6); c.lineTo(w, h * 0.6); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    c.fillStyle = '#2c1a14';
    c.fillRect(w * 0.72, h * 0.5, w * 0.04, h * 0.2);
    c.fillRect(w * 0.66, h * 0.55, w * 0.06, w * 0.03); c.fillRect(w * 0.66, h * 0.52, w * 0.025, h * 0.05);
    c.fillRect(w * 0.76, h * 0.58, w * 0.05, w * 0.03); c.fillRect(w * 0.79, h * 0.54, w * 0.025, h * 0.05);
    c.fillStyle = '#f7ecd8'; c.textAlign = 'center';
    c.font = `600 ${w * 0.085}px Poppins, Arial, sans-serif`; c.fillText('POLVO Y SOL', w / 2, h * 0.86, w * 0.9);
    credits(c, w, h * 0.9, 'rgba(247,236,216,0.5)');
  },
  // Espacio: cohete despegando.
  (c, w, h) => {
    c.fillStyle = '#e9e3d6'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#1f2a3a';
    c.beginPath(); c.moveTo(w * 0.5, h * 0.12); c.quadraticCurveTo(w * 0.6, h * 0.3, w * 0.58, h * 0.6); c.lineTo(w * 0.42, h * 0.6); c.quadraticCurveTo(w * 0.4, h * 0.3, w * 0.5, h * 0.12); c.fill();
    c.fillStyle = '#c8321e';
    c.beginPath(); c.moveTo(w * 0.42, h * 0.5); c.lineTo(w * 0.32, h * 0.64); c.lineTo(w * 0.42, h * 0.6); c.fill();
    c.beginPath(); c.moveTo(w * 0.58, h * 0.5); c.lineTo(w * 0.68, h * 0.64); c.lineTo(w * 0.58, h * 0.6); c.fill();
    c.fillStyle = '#e9e3d6'; c.beginPath(); c.arc(w * 0.5, h * 0.34, w * 0.035, 0, Math.PI * 2); c.fill();
    const f = c.createLinearGradient(0, h * 0.6, 0, h * 0.78);
    f.addColorStop(0, '#f2b14a'); f.addColorStop(1, 'rgba(242,177,74,0)');
    c.fillStyle = f; c.beginPath(); c.moveTo(w * 0.44, h * 0.6); c.lineTo(w * 0.56, h * 0.6); c.lineTo(w * 0.5, h * 0.78); c.fill();
    c.fillStyle = '#1f2a3a'; c.textAlign = 'center';
    c.font = `600 ${w * 0.11}px Poppins, Arial, sans-serif`; c.fillText('ÓRBITA', w / 2, h * 0.88);
    credits(c, w, h * 0.91, 'rgba(31,42,58,0.4)');
  },
];

/** Obras de cada producto: lista de [pintor, índice] (una por marco). */
const WORKS: Record<string, { paint: Painter; i: number }[]> = {
  'wd-circuits': [0, 1, 2].map((i) => ({ paint: circuits, i })),
  'wd-racecar': [{ paint: racecar, i: 0 }],
  'wd-movie': [{ paint: scifi, i: 0 }],
  'wd-cinema': CLASSICS.map((paint, i) => ({ paint, i })),
};

const texCache = new Map<string, THREE.CanvasTexture>();
function artTex(id: string, k: number, w: number, h: number): THREE.CanvasTexture {
  const key = `${id}|${k}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * PX);
  cv.height = Math.round(h * PX);
  const c = cv.getContext('2d') as CanvasRenderingContext2D;
  const wk = WORKS[id][k];
  wk.paint(c, cv.width, cv.height, wk.i);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  texCache.set(key, t);
  return t;
}

/** Colores de marco. */
export const FRAME_OAK = '#b08a62';

/**
 * Arte enmarcado del producto id ocupando pw × ph (m): uno o varios marcos iguales en fila con
 * 4 cm entre ellos, paspartú blanco y vidrio.
 */
export function wallArt(id: string, pw: number, ph: number, g: THREE.Object3D, frameTone?: string) {
  const works = WORKS[id] ?? WORKS['wd-movie'];
  const n = works.length;
  const gap = 0.04;
  const fw = (pw - gap * (n - 1)) / n;
  const col = frameTone ?? '#1b1b1b';
  const frameM = col === FRAME_OAK ? pbr('wood', col, { rep: [0.6, 0.6], rough: 1, normal: 0.4 }) : plain(col, { rough: 0.45 });
  const prof = 0.022;
  const fb = Math.min(0.025, fw * 0.06);
  const mat = Math.min(0.05, fw * 0.1);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.04, transparent: true, opacity: 0.035, clearcoat: 1, depthWrite: false });
  works.forEach((_, k) => {
    const cx = -pw / 2 + fw / 2 + k * (fw + gap);
    const cy = ph / 2;
    // Marco: cuatro listones.
    for (const [w, h, x, y] of [[fw, fb, 0, ph / 2 - fb / 2], [fw, fb, 0, -ph / 2 + fb / 2], [fb, ph - 2 * fb, -fw / 2 + fb / 2, 0], [fb, ph - 2 * fb, fw / 2 - fb / 2, 0]] as number[][])
      box(w, h, prof, frameM, cx + x, cy + y, prof / 2, g);
    // Paspartú y obra.
    box(fw - 2 * fb, ph - 2 * fb, 0.004, plain('#f6f3ec', { rough: 0.9 }), cx, cy, 0.006, g);
    const aw = fw - 2 * fb - 2 * mat;
    const ah = ph - 2 * fb - 2 * mat;
    const art = new THREE.Mesh(new THREE.PlaneGeometry(aw, ah), new THREE.MeshStandardMaterial({ map: artTex(id, k, aw, ah), roughness: 0.75 }));
    art.position.set(cx, cy, 0.0085);
    art.receiveShadow = true;
    g.add(art);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(fw - 2 * fb, ph - 2 * fb), glass);
    gl.position.set(cx, cy, prof - 0.003);
    g.add(gl);
  });
}
