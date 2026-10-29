import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/* ------------------------------------------------------------------ *
 * Ruido periódico (se repite sin costuras) para texturas procedurales *
 * ------------------------------------------------------------------ */
function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x: number, y: number, px: number, py: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const m = (a: number, p: number) => ((a % p) + p) % p;
  const a = hash(m(xi, px), m(yi, py), seed);
  const b = hash(m(xi + 1, px), m(yi, py), seed);
  const c = hash(m(xi, px), m(yi + 1, py), seed);
  const d = hash(m(xi + 1, px), m(yi + 1, py), seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** fBm periódico en [0,1]: (u,v) en [0,1), frecuencia base fx, fy. */
function fbm(u: number, v: number, fx: number, fy: number, oct: number, seed: number): number {
  let t = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < oct; o++) {
    const k = 2 ** o;
    t += amp * vnoise(u * fx * k, v * fy * k, fx * k, fy * k, seed + o * 17);
    norm += amp;
    amp *= 0.5;
  }
  return t / norm;
}

export interface TexSet { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }

type Kind = 'wood' | 'planks' | 'brick' | 'stone' | 'concrete' | 'plaster' | 'fabric' | 'felt' | 'leather' | 'brushed' | 'rubber' | 'panel' | 'carpet';

const texCache = new Map<string, TexSet>();

function makeTex(c: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Genera color, relieve (normal) y rugosidad para un tipo de material.
 * Todo es procedural: no se descarga ninguna imagen.
 */
export function texSet(kind: Kind, base: string, size = 512): TexSet {
  const key = `${kind}|${base}|${size}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const N = size;
  const col = new THREE.Color(base);
  const height = new Float32Array(N * N);
  const rgb = new Uint8ClampedArray(N * N * 4);
  const rough = new Uint8ClampedArray(N * N * 4);
  const hsl = { h: 0, s: 0, l: 0 };
  col.getHSL(hsl);
  const tmp = new THREE.Color();
  const put = (i: number, dl: number, r: number, h: number, ds = 0) => {
    tmp.setHSL(hsl.h, Math.min(1, Math.max(0, hsl.s + ds)), Math.min(1, Math.max(0, hsl.l + dl)));
    rgb[i * 4] = tmp.r * 255; rgb[i * 4 + 1] = tmp.g * 255; rgb[i * 4 + 2] = tmp.b * 255; rgb[i * 4 + 3] = 255;
    const rv = Math.min(255, Math.max(0, r * 255));
    rough[i * 4] = rough[i * 4 + 1] = rough[i * 4 + 2] = rv; rough[i * 4 + 3] = 255;
    height[i] = h;
  };

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const v = y / N;
      const i = y * N + x;
      switch (kind) {
        case 'wood': {
          // Veta a lo largo de u: anillos casi rectos (corte radial) y fibra fina.
          const warp = fbm(u, v, 2, 3, 4, 3) * 1.4;
          const ring = Math.sin((v * 16 + warp) * Math.PI * 2) * 0.5 + 0.5;
          const fiber = fbm(u, v, 3, 220, 3, 9);
          const g = Math.pow(ring, 4) * 0.65 + fiber * 0.35;
          put(i, -0.06 * g + (fiber - 0.5) * 0.04, 0.45 + g * 0.15, g * 0.5 + fiber * 0.5, -0.1);
          break;
        }
        case 'planks': {
          const rows = 6;
          const r = Math.floor(v * rows);
          const off = hash(r, 0, 5);
          const pu = (u + off) % 1;
          const plankLen = 0.5;
          const pi = Math.floor(pu / plankLen);
          const tone = (hash(r, pi, 11) - 0.5) * 0.08;
          const lv = (v * rows) % 1;
          const lu = (pu % plankLen) / plankLen;
          // Veta recta y larga a lo largo de la tabla, con poca ondulación.
          const warp = fbm(u, v, 2, 6, 3, 4) * 0.9;
          const ring = Math.pow(Math.sin((lv * 4 + warp + pi * 0.37) * Math.PI * 2) * 0.5 + 0.5, 4);
          const fiber = fbm(u, v, 4, 192, 3, 8);
          const edge = Math.min(lv, 1 - lv) * N / rows < 1.4 || Math.min(lu, 1 - lu) * N * plankLen < 1.4;
          put(i, tone - ring * 0.045 + (fiber - 0.5) * 0.05 - (edge ? 0.1 : 0), edge ? 0.85 : 0.5 + ring * 0.12, edge ? 0 : 0.55 + ring * 0.15 + fiber * 0.3, -0.12);
          break;
        }
        case 'brick': {
          const rows = 16;
          const r = Math.floor(v * rows);
          const bu = (u * 8 + (r % 2) * 0.5) % 8;
          const bi = Math.floor(bu);
          const lu = bu - bi;
          const lv = v * rows - r;
          const mortar = lu < 0.035 || lv < 0.09;
          const n = fbm(u, v, 32, 32, 4, 2);
          const tone = (hash(r, bi, 21) - 0.5) * 0.12;
          if (mortar) put(i, 0.22 + (n - 0.5) * 0.05, 0.95, 0.1, -0.25);
          else put(i, tone + (n - 0.5) * 0.08, 0.85, 0.75 + n * 0.25);
          break;
        }
        case 'stone': {
          const rows = 4;
          const r = Math.floor(v * rows);
          const bu = (u * 3 + (r % 2) * 0.5) % 3;
          const bi = Math.floor(bu);
          const lu = bu - bi;
          const lv = v * rows - r;
          const joint = lu < 0.012 || lv < 0.02;
          const n = fbm(u, v, 24, 24, 5, 6);
          const tone = (hash(r, bi, 31) - 0.5) * 0.06;
          put(i, joint ? -0.12 : tone + (n - 0.5) * 0.1, joint ? 0.95 : 0.7 + n * 0.2, joint ? 0 : 0.6 + n * 0.4);
          break;
        }
        case 'concrete':
        case 'plaster':
        case 'rubber': {
          const n = fbm(u, v, kind === 'plaster' ? 16 : 8, kind === 'plaster' ? 16 : 8, 5, 12);
          const pores = fbm(u, v, 96, 96, 2, 7);
          const amp = kind === 'plaster' ? 0.03 : kind === 'rubber' ? 0.02 : 0.08;
          put(i, (n - 0.5) * amp * 2 - (kind === 'concrete' && pores > 0.78 ? 0.08 : 0), kind === 'rubber' ? 0.92 : kind === 'plaster' ? 0.9 : 0.8 + (n - 0.5) * 0.2, n * 0.7 + pores * 0.3);
          break;
        }
        case 'fabric':
        case 'carpet':
        case 'felt': {
          const f = kind === 'fabric' ? 128 : 64;
          const warpT = Math.sin(u * f * Math.PI * 2) * 0.5 + 0.5;
          const weftT = Math.sin(v * f * Math.PI * 2) * 0.5 + 0.5;
          const n = fbm(u, v, 64, 64, 3, 15);
          const weave = kind === 'felt' ? n : (((Math.floor(u * f) + Math.floor(v * f)) % 2 ? warpT : weftT) * 0.6 + n * 0.4);
          put(i, (weave - 0.5) * (kind === 'felt' ? 0.05 : 0.09), 0.95, weave);
          break;
        }
        case 'leather': {
          const n = fbm(u, v, 40, 40, 4, 19);
          const cell = fbm(u, v, 90, 90, 1, 23);
          const h = Math.abs(cell - 0.5) * 2;
          put(i, (n - 0.5) * 0.05, 0.5 + h * 0.2, 1 - h * 0.7 + n * 0.3);
          break;
        }
        case 'brushed': {
          const n = fbm(u, v, 1, 256, 3, 27);
          put(i, (n - 0.5) * 0.06, 0.28 + n * 0.12, n * 0.3);
          break;
        }
        case 'panel': {
          const slats = 24;
          const lu = (u * slats) % 1;
          const gap = lu < 0.18;
          const n = fbm(u, v, 3, 2, 4, 5);
          const ring = Math.pow(Math.sin((u * 60 + n * 4) * Math.PI) * 0.5 + 0.5, 3);
          put(i, gap ? -0.2 : -ring * 0.05, gap ? 1 : 0.55, gap ? 0 : 0.8);
          break;
        }
      }
    }
  }

  // Normal map por diferencias finitas (Sobel) del mapa de alturas.
  const strength = ({ wood: 1.2, planks: 3, brick: 6, stone: 4, concrete: 2, plaster: 1.5, fabric: 2.5, carpet: 3, felt: 1.5, leather: 2, brushed: 0.6, rubber: 1, panel: 6 } as Record<Kind, number>)[kind];
  const nrm = new Uint8ClampedArray(N * N * 4);
  const H = (x: number, y: number) => height[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x - 1, y) - H(x - 1, y + 1)) * strength;
    const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x, y - 1) - H(x + 1, y - 1)) * strength;
    const len = Math.hypot(dx, dy, 1);
    const i = (y * N + x) * 4;
    nrm[i] = (-dx / len * 0.5 + 0.5) * 255;
    nrm[i + 1] = (dy / len * 0.5 + 0.5) * 255;
    nrm[i + 2] = (1 / len * 0.5 + 0.5) * 255;
    nrm[i + 3] = 255;
  }
  const canvas = (data: Uint8ClampedArray) => {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    (c.getContext('2d') as CanvasRenderingContext2D).putImageData(new ImageData(data, N, N), 0, 0);
    return c;
  };
  const set: TexSet = { map: makeTex(canvas(rgb), true), normalMap: makeTex(canvas(nrm), false), roughnessMap: makeTex(canvas(rough), false) };
  texCache.set(key, set);
  return set;
}

/* ------------------------------------------------------------------ *
 * Fábrica de materiales                                               *
 * ------------------------------------------------------------------ */
const matCache = new Map<string, THREE.Material>();

export interface MatOpts {
  /** Repeticiones de la textura en u y v. */
  rep?: [number, number];
  rot?: number;
  normal?: number;
  rough?: number;
  metal?: number;
  clearcoat?: number;
  sheen?: number;
  opacity?: number;
  emissive?: string;
  emissiveIntensity?: number;
  side?: THREE.Side;
}

/** Material físico con texturas procedurales del tipo indicado. */
export function pbr(kind: Kind | 'plain', color: string, o: MatOpts = {}): THREE.MeshPhysicalMaterial {
  const key = JSON.stringify([kind, color, o]);
  const hit = matCache.get(key);
  if (hit) return hit as THREE.MeshPhysicalMaterial;
  const m = new THREE.MeshPhysicalMaterial({
    color: kind === 'plain' ? new THREE.Color(color) : new THREE.Color('#ffffff'),
    roughness: o.rough ?? 1,
    metalness: o.metal ?? 0,
    clearcoat: o.clearcoat ?? 0,
    clearcoatRoughness: 0.25,
    sheen: o.sheen ?? 0,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.3),
    side: o.side ?? THREE.FrontSide,
  });
  if (kind !== 'plain') {
    const t = texSet(kind, color, kind === 'planks' ? 1024 : 512);
    const rep = o.rep ?? [1, 1];
    const clone = (tx: THREE.Texture) => { const c = tx.clone(); c.repeat.set(rep[0], rep[1]); c.rotation = o.rot ?? 0; c.needsUpdate = true; return c; };
    m.map = clone(t.map);
    m.normalMap = clone(t.normalMap);
    m.normalScale.set(o.normal ?? 1, o.normal ?? 1);
    m.roughnessMap = clone(t.roughnessMap);
  }
  if (o.opacity != null && o.opacity < 1) { m.transparent = true; m.opacity = o.opacity; m.depthWrite = false; }
  if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.emissiveIntensity ?? 1; }
  matCache.set(key, m);
  return m;
}

export const plain = (color: string, o: MatOpts = {}) => pbr('plain', color, o);
export const glow = (color: string, intensity = 2) => plain(color, { emissive: color, emissiveIntensity: intensity, rough: 0.4 });

/* ------------------------------------------------------------------ *
 * Primitivas                                                          *
 * ------------------------------------------------------------------ */
function finish<T extends THREE.Object3D>(m: T, g: THREE.Object3D, x: number, y: number, z: number): T {
  m.position.set(x, y, z);
  m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.add(m);
  return m;
}

export function box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, g: THREE.Object3D): THREE.Mesh {
  return finish(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), g, x, y, z);
}

/** Caja con aristas redondeadas (radio r). */
export function rbox(w: number, h: number, d: number, r: number, m: THREE.Material, x: number, y: number, z: number, g: THREE.Object3D): THREE.Mesh {
  const rr = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  return finish(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.max(0.0005, rr)), m), g, x, y, z);
}

export function cyl(r1: number, r2: number, h: number, m: THREE.Material, x: number, y: number, z: number, g: THREE.Object3D, seg = 32): THREE.Mesh {
  return finish(new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m), g, x, y, z);
}

export function sphere(r: number, m: THREE.Material, x: number, y: number, z: number, g: THREE.Object3D, sy = 1): THREE.Mesh {
  const s = finish(new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), m), g, x, y, z);
  s.scale.y = sy;
  return s;
}

/** Tubo que sigue una curva por los puntos dados. */
export function tube(pts: [number, number, number][], r: number, m: THREE.Material, g: THREE.Object3D, closed = false): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', 0.2);
  return finish(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(24, pts.length * 12), r, 14, closed), m), g, 0, 0, 0);
}

/** Extrusión de un perfil 2D (en el plano xy) a lo largo de z, centrada. */
export function extrude(shape: THREE.Shape, depth: number, m: THREE.Material, g: THREE.Object3D, bevel = 0.002): THREE.Mesh {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 16 });
  geo.translate(0, 0, -depth / 2);
  return finish(new THREE.Mesh(geo, m), g, 0, 0, 0);
}

/** Rectángulo de esquinas redondeadas como Shape. */
export function roundRect(w: number, h: number, r: number, cx = 0, cy = 0): THREE.Shape {
  const s = new THREE.Shape();
  const x = cx - w / 2;
  const y = cy - h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Perfil de aluminio 40×80 con ranuras en T (sección para extruir). */
export function profile4080(): THREE.Shape {
  const s = roundRect(0.04, 0.08, 0.002);
  const slot = (cx: number, cy: number, horiz: boolean) => {
    const h = new THREE.Path();
    const w = horiz ? 0.008 : 0.006;
    const d = horiz ? 0.006 : 0.008;
    h.moveTo(cx - w / 2, cy - d / 2); h.lineTo(cx + w / 2, cy - d / 2); h.lineTo(cx + w / 2, cy + d / 2); h.lineTo(cx - w / 2, cy + d / 2);
    s.holes.push(h);
  };
  slot(0, 0.037, true); slot(0, -0.037, true);
  slot(-0.017, 0.02, false); slot(-0.017, -0.02, false); slot(0.017, 0.02, false); slot(0.017, -0.02, false);
  const core = new THREE.Path();
  core.absarc(0, 0.02, 0.0035, 0, Math.PI * 2, false);
  s.holes.push(core);
  const core2 = new THREE.Path();
  core2.absarc(0, -0.02, 0.0035, 0, Math.PI * 2, false);
  s.holes.push(core2);
  return s;
}

/* ------------------------------------------------------------------ *
 * Imagen de pantalla                                                  *
 * ------------------------------------------------------------------ */
const screens = new Map<string, THREE.CanvasTexture>();
/** Contenido de pantalla según el uso: pista de carreras, juego o escritorio de trabajo. */
export function screenTex(kind: 'sim' | 'gamer' | 'office'): THREE.CanvasTexture {
  const hit = screens.get(kind);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  if (kind === 'office') {
    x.fillStyle = '#f4f2ec'; x.fillRect(0, 0, 1024, 512);
    x.fillStyle = '#22221f'; x.fillRect(0, 0, 1024, 28);
    x.fillStyle = '#e6e2d8'; x.fillRect(0, 28, 200, 484);
    // Plano arquitectónico de ejemplo
    x.strokeStyle = '#1d1d1b'; x.lineWidth = 6; x.strokeRect(300, 90, 560, 330);
    x.lineWidth = 3; x.beginPath(); x.moveTo(560, 90); x.lineTo(560, 300); x.moveTo(300, 260); x.lineTo(470, 260); x.stroke();
    x.strokeStyle = '#d97757'; x.lineWidth = 2; x.beginPath(); x.arc(560, 300, 60, Math.PI, Math.PI * 1.5); x.stroke();
    x.fillStyle = '#6a9bcc'; for (let i = 0; i < 9; i++) x.fillRect(20, 50 + i * 40, 150, 18);
  } else {
    const g = x.createLinearGradient(0, 0, 0, 512);
    if (kind === 'sim') { g.addColorStop(0, '#4f78a6'); g.addColorStop(0.5, '#c9d9e6'); g.addColorStop(0.51, '#4b5a3a'); g.addColorStop(1, '#2a2a28'); }
    else { g.addColorStop(0, '#1b1530'); g.addColorStop(0.5, '#5a3a7a'); g.addColorStop(0.51, '#1c2a3a'); g.addColorStop(1, '#0e0f14'); }
    x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
    // Pista en perspectiva
    x.fillStyle = kind === 'sim' ? '#3a3a38' : '#202838';
    x.beginPath(); x.moveTo(500, 256); x.lineTo(530, 256); x.lineTo(900, 512); x.lineTo(130, 512); x.closePath(); x.fill();
    x.strokeStyle = '#f2efe6'; x.lineWidth = 4; x.setLineDash([28, 22]);
    x.beginPath(); x.moveTo(515, 258); x.lineTo(515, 512); x.stroke(); x.setLineDash([]);
    x.strokeStyle = '#d97757'; x.lineWidth = 10;
    x.beginPath(); x.moveTo(500, 256); x.lineTo(130, 512); x.moveTo(530, 256); x.lineTo(900, 512); x.stroke();
    x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(40, 440, 200, 52);
    x.fillStyle = '#ffffff'; x.font = 'bold 34px sans-serif'; x.fillText('214 km/h', 54, 478);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  screens.set(kind, t);
  return t;
}
