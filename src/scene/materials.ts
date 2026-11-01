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

export type TexKind =
  | 'wood' | 'planks' | 'chevron' | 'brick' | 'stone' | 'concrete' | 'microcement' | 'travertine' | 'limewash'
  | 'plaster' | 'fabric' | 'felt' | 'leather' | 'brushed' | 'rubber' | 'panel' | 'carpet' | 'ledge' | 'formwork' | 'oakslat' | 'wpc' | 'foam' | 'porc120' | 'porc60' | 'corduroy' | 'veneer';

/**
 * Tamaño real (m) que cubre una repetición de la textura en u y v.
 * Sirve para calcular las repeticiones de piso y muros: rep = medida / TEX_M.
 */
export const TEX_M: Partial<Record<TexKind, [number, number]>> = {
  planks: [4.8, 2.4], // 12 hiladas de tablas de 20 cm, de 1,6 a 2,4 m de largo (casi sin repetición)
  chevron: [3.2, 3.2], // espiga húngara: 8 columnas de 40 cm, tabla de 9,4 × 56,6 cm a 45°
  porc120: [2.4, 2.4], // porcelanato 120 × 120 tipo piedra, junta de 2 mm
  porc60: [2.4, 1.8], // porcelanato 60 × 120 tipo cemento, trabado a un tercio
  microcement: [2, 2],
  travertine: [2.4, 1.2], // placas de 120 × 60 cm
  limewash: [3, 3],
  stone: [2.4, 1.2], // caliza en sillares: hiladas de 30 cm, piezas de 40 a 80 cm
  ledge: [1.2, 0.6], // piedra laja: tiras de 4 a 9 cm de alto
  formwork: [2.4, 1.2], // concreto a la vista: tableros de 120 × 60 cm con pasadores
  veneer: [1.2, 1.2], // chapa de madera cortada en plano: una hoja con catedrales, veta a lo largo de u
  oakslat: [0.32, 2.4], // 8 listones de 4 cm × 2,4 m, cada uno con su veta (se reparten al azar)
  wpc: [0.32, 2.4], // 8 listones de WPC (compuesto de madera y plástico)
  foam: [0.3, 0.3], // espuma de celda abierta: un módulo
  brick: [2.04, 1.04], // ladrillo tolete 24,5 × 5,5 cm con junta de 1 cm
  concrete: [2, 2],
  plaster: [2, 2],
  rubber: [1, 1],
};

/** Resolución por tipo: más texeles donde la cámara se acerca (pisos y cubiertas). */
const TEX_SIZE: Partial<Record<TexKind, number>> = { planks: 2048, chevron: 2048, porc120: 1024, porc60: 1024, wood: 1024, veneer: 1024, travertine: 1024, stone: 1024, ledge: 1024, formwork: 1024, brick: 1024, oakslat: 1024, wpc: 512 };

export const repFor = (kind: TexKind, w: number, h: number): [number, number] => {
  const m = TEX_M[kind] ?? [1, 1];
  return [w / m[0], h / m[1]];
};

const texCache = new Map<string, TexSet>();

function makeTex(c: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const frac = (x: number) => x - Math.floor(x);
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const iq = (x: number) => Math.max(1, Math.round(x));

/**
 * Veta de una tabla de roble en coordenadas locales: a (0–1 a lo largo), c (0–1 a lo ancho).
 * Combina anillos de crecimiento ondulados (madera tardía), fibra larga y poros abiertos.
 * Devuelve el oscurecimiento (0–1), el relieve y la rugosidad extra.
 */
function oakGrain(a: number, c: number, lenM: number, widM: number, seed: number): { dark: number; h: number; r: number } {
  const warp = fbm(a, c, iq(lenM * 1.6), 2, 3, seed) - 0.5;
  const wave = Math.sin(2 * Math.PI * (a * iq(lenM * 0.8) + seed * 0.37)) * 0.9;
  const ringVal = c * widM * 95 + warp * 7 + wave + seed * 13.7;
  const late = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * ringVal), 6);
  const fiber = fbm(a, c, iq(lenM * 5), iq(widM * 500), 3, seed + 3);
  const poreN = fbm(a, c, iq(lenM * 260), iq(widM * 1100), 1, seed + 5);
  const pore = poreN > 0.74 ? (poreN - 0.74) * 3.8 : 0;
  const blotch = fbm(a, c, iq(lenM * 1.2), 1, 2, seed + 9) - 0.5;
  return {
    dark: late * 0.55 + (fiber - 0.5) * 0.5 + pore * 0.6 + blotch * 0.5,
    h: 0.55 + late * 0.12 + fiber * 0.25 - pore * 0.35,
    r: late * 0.06 + pore * 0.25,
  };
}

/** Variaciones de color por texel (respecto al color base) y mapas que no dependen del color. */
interface Fields { dl: Float32Array; ds: Float32Array; dh: Float32Array; normalMap: THREE.Texture; roughnessMap: THREE.Texture; size: number }
const fieldCache = new Map<string, Fields>();

const toCanvas = (data: Uint8ClampedArray, N: number) => {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  (c.getContext('2d') as CanvasRenderingContext2D).putImageData(new ImageData(data, N, N), 0, 0);
  return c;
};

/**
 * Genera color, relieve (normal) y rugosidad para un tipo de material.
 * Todo es procedural: no se descarga ninguna imagen. El ruido, el relieve y la rugosidad
 * se calculan una sola vez por tipo; cada color nuevo solo vuelve a teñir el mapa de color.
 */
export function texSet(kind: TexKind, base: string, size = 512): TexSet {
  return run(texSetGen(kind, base, size));
}

/** Corre un generador hasta el final, de una vez. */
function run<T>(g: Generator<void, T>): T {
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}

/** Igual que texSet, pero cede el turno cada tantas filas para poder repartir el trabajo en el tiempo. */
function* texSetGen(kind: TexKind, base: string, size: number): Generator<void, TexSet> {
  const key = `${kind}|${base}|${size}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const f = yield* fieldsGen(kind, size);
  const N = f.size;
  const hsl = { h: 0, s: 0, l: 0 };
  new THREE.Color(base).getHSL(hsl);
  const tmp = new THREE.Color();
  const rgb = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      tmp.setHSL(frac(hsl.h + f.dh[i]), Math.min(1, Math.max(0, hsl.s + f.ds[i])), Math.min(1, Math.max(0, hsl.l + f.dl[i])));
      rgb[i * 4] = tmp.r * 255; rgb[i * 4 + 1] = tmp.g * 255; rgb[i * 4 + 2] = tmp.b * 255; rgb[i * 4 + 3] = 255;
    }
    if ((y & 63) === 63) yield;
  }
  const again = texCache.get(key);
  if (again) return again;
  const set: TexSet = { map: makeTex(toCanvas(rgb, N), true), normalMap: f.normalMap, roughnessMap: f.roughnessMap };
  texCache.set(key, set);
  return set;
}

function* fieldsGen(kind: TexKind, size: number): Generator<void, Fields> {
  const fkey = `${kind}|${size}`;
  const hit = fieldCache.get(fkey);
  if (hit) return hit;
  const N = size;
  const height = new Float32Array(N * N);
  const dlA = new Float32Array(N * N);
  const dsA = new Float32Array(N * N);
  const dhA = new Float32Array(N * N);
  const rough = new Uint8ClampedArray(N * N * 4);
  /** dl: luminosidad, r: rugosidad, h: altura, ds: saturación, dh: tono. */
  const put = (i: number, dl: number, r: number, h: number, ds = 0, dh = 0) => {
    dlA[i] = dl; dsA[i] = ds; dhA[i] = dh;
    const rv = Math.min(255, Math.max(0, r * 255));
    rough[i * 4] = rough[i * 4 + 1] = rough[i * 4 + 2] = rv; rough[i * 4 + 3] = 255;
    height[i] = h;
  };
  const [SU, SV] = TEX_M[kind] ?? [1, 1];
  /** Tamaño de un texel (m) en u y v, para biselar juntas con ancho real. */
  const pu = SU / N;
  const pv = SV / N;

  // Cortes de las tablas de la duela: 2 o 3 tablas por hilada, juntas desfasadas.
  const plankRows = 12;
  const cuts: number[][] = [];
  if (kind === 'planks') {
    for (let r = 0; r < plankRows; r++) {
      const k = hash(r, 1, 41) < 0.5 ? 2 : 3;
      const off = hash(r, 2, 43);
      const cs: number[] = [];
      for (let j = 0; j < k; j++) cs.push(frac(off + j / k + (hash(r, j, 47) - 0.5) * 0.45 / k));
      cuts.push(cs.sort((a, b) => a - b));
    }
  }

  // Sillares: 3 a 5 piezas por hilada; laja: hiladas de alto variable y tiras de largo variable.
  const stoneCuts: number[][] = [];
  if (kind === 'stone') for (let r = 0; r < 4; r++) {
    const k = 3 + Math.floor(hash(r, 1, 141) * 3);
    const off = hash(r, 2, 143);
    const cs: number[] = [];
    for (let j = 0; j < k; j++) cs.push(frac(off + j / k + (hash(r, j, 147) - 0.5) * 0.5 / k));
    stoneCuts.push(cs.sort((a, b) => a - b));
  }
  const ledgeRows: number[] = [];
  const ledgeCuts: number[][] = [];
  if (kind === 'ledge') {
    // Alturas de 4 a 9 cm que suman exactamente el alto del módulo (para que repita sin costura).
    const hs: number[] = [];
    let tot = 0;
    for (let r = 0; tot < SV - 0.03; r++) { const h = 0.03 + Math.pow(hash(r, 0, 151), 1.5) * 0.07; hs.push(h); tot += h; }
    let acc = 0;
    for (const h of hs) { ledgeRows.push(acc / tot); acc += h; }
    hs.forEach((_, r) => {
      const cs: number[] = [];
      let x = hash(r, 1, 153);
      while (cs.length < 12) { cs.push(frac(x)); x += (0.12 + hash(r, cs.length, 155) * 0.43) / SU; if (x - hash(r, 1, 153) > 1 - 0.1 / SU) break; }
      ledgeCuts.push(cs.sort((a, b) => a - b));
    });
  }

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const v = y / N;
      const i = y * N + x;
      switch (kind) {
        case 'wood': {
          // Tablero de listones encolados de 15 cm, veta a lo largo de u.
          const staves = 4;
          const st = Math.floor(v * staves);
          const g = oakGrain(u, frac(v * staves), 1.2, SV / staves * 0.6 + 0.1, st * 7 + 1);
          const tone = (hash(st, 0, 3) - 0.5) * 0.03;
          put(i, tone - g.dark * 0.04, 0.42 + g.r * 0.6, 0.5 + (g.h - 0.5) * 0.5, -0.06 + (hash(st, 1, 3) - 0.5) * 0.04);
          break;
        }
        case 'planks': {
          const r = Math.floor(v * plankRows);
          const cs = cuts[r];
          let j = cs.findIndex((c) => c > u) - 1;
          if (j === -2 || j === -1) j = cs.length - 1;
          const start = cs[j];
          const end = j + 1 < cs.length ? cs[j + 1] : cs[0] + 1;
          const uu = u < start ? u + 1 : u;
          const a = (uu - start) / (end - start);
          const lenM = (end - start) * SU;
          const lv = v * plankRows - r;
          const id = r * 7 + j;
          const g = oakGrain(a, lv, lenM, SV / plankRows, id * 3 + 2);
          // Cada tabla con su tono; algunas con veta mineral oscura o albura más clara.
          const tone = (hash(id, 0, 11) - 0.5) * 0.1 + (hash(id, 4, 11) > 0.9 ? 0.05 : 0) - (hash(id, 5, 11) > 0.93 ? 0.06 * smooth(0.3, 0.7, fbm(a, lv, 3, 1, 2, id)) : 0);
          const sat = (hash(id, 1, 11) - 0.5) * 0.08;
          const hue = (hash(id, 2, 11) - 0.5) * 0.014;
          // Microbisel de 1,5 mm en las cuatro aristas de cada tabla.
          const dEdge = Math.min(Math.min(lv, 1 - lv) * SV / plankRows, Math.min(a, 1 - a) * lenM);
          const bev = 1 - smooth(0, Math.max(0.0015, pv * 1.2), dEdge);
          put(i, tone - g.dark * 0.075 - bev * 0.16, 0.5 + g.r + (hash(id, 3, 11) - 0.5) * 0.08 + bev * 0.3, g.h * (1 - bev), -0.1 + sat - bev * 0.05, hue);
          break;
        }
        case 'chevron': {
          // Espiga húngara: 4 columnas, tablas a 45° alternando sentido por columna.
          const cols = 8;
          const rows = 24;
          const X = u * cols;
          const c = Math.floor(X);
          const lx = X - c;
          const sgn = c % 2 ? 1 : -1;
          const runRows = (SU / cols) / (SV / rows);
          const yp = v * rows + sgn * lx * runRows;
          const r = ((Math.floor(yp) % rows) + rows) % rows;
          const across = frac(yp);
          const wM = (SV / rows) * Math.SQRT1_2;
          const lenM = (SU / cols) * Math.SQRT2;
          const id = c * 31 + r;
          const g = oakGrain(sgn > 0 ? lx : 1 - lx, across, lenM, wM, id * 5 + 4);
          const tone = (hash(id, 0, 13) - 0.5) * 0.07;
          const dEdge = Math.min(Math.min(across, 1 - across) * wM, Math.min(lx, 1 - lx) * (SU / cols));
          const bev = 1 - smooth(0, Math.max(0.0015, pu * 1.2), dEdge);
          put(i, tone - g.dark * 0.075 - bev * 0.16, 0.5 + g.r + bev * 0.3, g.h * (1 - bev), -0.1 + (hash(id, 1, 13) - 0.5) * 0.06 - bev * 0.05, (hash(id, 2, 13) - 0.5) * 0.014);
          break;
        }
        case 'brick': {
          const rows = 16;
          const r = Math.floor(v * rows);
          const bu = (u * 8 + (r % 2) * 0.5) % 8;
          const bi = Math.floor(bu);
          const lu = bu - bi;
          const lv = v * rows - r;
          // Bordes despuntados: la junta se ensancha con ruido.
          const chip = fbm(u, v, 64, 64, 3, 5) - 0.5;
          const dU = Math.min(lu, 1 - lu) * (SU / 8);
          const dV = Math.min(lv, 1 - lv) * (SV / rows);
          const d = Math.min(dU, dV) + chip * 0.004;
          const mortar = d < 0.005;
          const n = fbm(u, v, 32, 32, 4, 2);
          const pits = fbm(u, v, 160, 160, 2, 17);
          const id = r * 9 + bi;
          const tone = (hash(id, 0, 21) - 0.5) * 0.14 - (hash(id, 3, 21) > 0.88 ? 0.08 : 0);
          const hue = (hash(id, 1, 21) - 0.5) * 0.03;
          if (mortar) put(i, 0.2 + (n - 0.5) * 0.06, 0.95, 0.05 + n * 0.08, -0.28);
          else {
            const pillow = smooth(0.004, 0.014, d);
            put(i, tone + (n - 0.5) * 0.08 - (pits > 0.7 ? 0.05 : 0), 0.82 + n * 0.1, 0.45 + pillow * 0.3 + n * 0.2 - (pits > 0.7 ? 0.1 : 0), (hash(id, 2, 21) - 0.5) * 0.08, hue);
          }
          break;
        }
        case 'stone': {
          // Caliza en sillares: hiladas de 30 cm, piezas de 40 a 80 cm, cara plana aserrada con
          // grano fino, bisel de 3 mm y junta rehundida de 5 mm en mortero del mismo tono.
          const rows = 4;
          const r = Math.floor(v * rows);
          const cs = stoneCuts[r];
          let j = cs.findIndex((c) => c > u) - 1;
          if (j < 0) j = cs.length - 1;
          const start = cs[j];
          const end = j + 1 < cs.length ? cs[j + 1] : cs[0] + 1;
          const uu = u < start ? u + 1 : u;
          const lenM = (end - start) * SU;
          const a = (uu - start) / (end - start);
          const lv = v * rows - r;
          const d = Math.min(Math.min(a, 1 - a) * lenM, Math.min(lv, 1 - lv) * (SV / rows));
          const id = r * 11 + j;
          const n = fbm(u, v, 6, 3, 4, 6 + (id % 5));
          const grain = fbm(u, v, 220, 110, 2, 8);
          const speck = fbm(u, v, 300, 150, 1, 9) > 0.8 ? 1 : 0;
          const tone = (hash(id, 0, 31) - 0.5) * 0.07;
          if (d < 0.0025) put(i, 0.03 + (n - 0.5) * 0.03, 0.95, 0.05, -0.06);
          else {
            const bev = 1 - smooth(0.0025, 0.0055, d);
            put(i, tone + (n - 0.5) * 0.05 + (grain - 0.5) * 0.03 - speck * 0.05 - bev * 0.05, 0.82 + (grain - 0.5) * 0.1, 0.62 + (n - 0.5) * 0.06 + (grain - 0.5) * 0.04 - bev * 0.35, (hash(id, 1, 31) - 0.5) * 0.04, (hash(id, 2, 31) - 0.5) * 0.012);
          }
          break;
        }
        case 'veneer': {
          // Chapa en corte radial: dos hojas de 60 cm casadas, veta recta y fina a lo largo de u, con
          // leve ondulación, poro y un suave flameado de tono; relieve bajo (acabado lacado satinado).
          const leaves = 2;
          const lf = Math.floor(v * leaves);
          const lv = frac(v * leaves);
          const g = oakGrain(u, lf % 2 ? 1 - lv : lv, SU * 0.5, SV / leaves * 1.6, 41 + lf);
          const flame = fbm(u, v, 2, 3, 3, 43) - 0.5;
          put(i, flame * 0.05 - g.dark * 0.07 + (hash(lf, 0, 47) - 0.5) * 0.02, 0.48 + g.r * 0.5, 0.5 + (g.h - 0.5) * 0.25, -0.05 + flame * 0.03, flame * 0.008);
          break;
        }
        case 'oakslat': {
          // Ocho listones de roble macizo, cada uno con su propia veta (anillos, fibra y poros abiertos),
          // tono y saturación; la veta corre a lo largo del listón (v).
          const col = Math.floor(u * 8);
          const c = frac(u * 8);
          const g = oakGrain(v, c, SV, SU / 8, col * 7 + 3);
          const tone = (hash(col, 0, 61) - 0.5) * 0.09;
          const sat = (hash(col, 1, 61) - 0.5) * 0.08;
          const knot = fbm(u, v, 8, 1, 2, 63 + col) > 0.83 ? (fbm(u, v, 40, 5, 2, 65) - 0.5) * 0.12 : 0;
          put(i, tone - g.dark * 0.1 + knot, 0.55 + g.r + (hash(col, 2, 61) - 0.5) * 0.06, g.h, -0.08 + sat, (hash(col, 3, 61) - 0.5) * 0.015);
          break;
        }
        case 'porc120':
        case 'porc60': {
          // Porcelanato gran formato: 120 × 120 en retícula (tipo piedra, con vetas suaves) o 60 × 120
          // trabado a un tercio (tipo cemento, con nubes); junta de 2 mm y canto rectificado.
          const big = kind === 'porc120';
          const rows = big ? 2 : 3;
          const r = Math.floor(v * rows);
          const cols = 2;
          const off = big ? 0 : r / 3;
          const X = frac(u + off / cols) * cols;
          const c = Math.floor(X);
          const lu = X - c;
          const lv = v * rows - r;
          const d = Math.min(Math.min(lu, 1 - lu) * (SU / cols), Math.min(lv, 1 - lv) * (SV / rows));
          const id = r * 5 + c;
          const cloud = fbm(u + id * 0.37, v, 3, 3, 5, 181 + id);
          const fine = fbm(u, v, 300, 300, 1, 183);
          // Vetas finas y quebradas (deformadas por otro ruido), no bandas anchas.
          const warp = big ? fbm(u, v, 8, 8, 3, 189) * 0.12 : 0;
          const vein = big ? Math.pow(1 - Math.abs(fbm(u + id * 0.71 + warp, v + warp, 5, 5, 4, 185) - 0.5) * 2, 70) : 0;
          if (d < 0.001) put(i, -0.12, 0.8, 0.2, -0.04);
          else {
            const bev = 1 - smooth(0.001, 0.0025, d);
            put(i, (cloud - 0.5) * (big ? 0.06 : 0.09) + (fine - 0.5) * 0.025 - vein * 0.05 - bev * 0.05 + (hash(id, 0, 187) - 0.5) * 0.02, 0.32 + (cloud - 0.5) * 0.1 + bev * 0.2, 0.6 - bev * 0.4 + (fine - 0.5) * 0.04, -0.02);
          }
          break;
        }
        case 'foam': {
          // Espuma de poliuretano de celda abierta: poros finos y algo de moteado, muy mate.
          const pores = fbm(u, v, 180, 180, 2, 171);
          const cells = fbm(u, v, 70, 70, 3, 173);
          const mott = fbm(u, v, 6, 6, 3, 175);
          put(i, (cells - 0.5) * 0.06 + (mott - 0.5) * 0.04 - (pores > 0.7 ? 0.07 : 0), 1, 0.5 + (cells - 0.5) * 0.4 - (pores > 0.7 ? 0.3 : 0), -0.02);
          break;
        }
        case 'wpc': {
          // WPC: color parejo, ranurado fino estampado que se repite, brillo satinado de plástico.
          const groove = Math.pow(Math.sin(u * 8 * 24 * Math.PI) * 0.5 + 0.5, 6);
          const emb = fbm(u, v, 30, 2, 2, 67);
          put(i, -groove * 0.03 + (emb - 0.5) * 0.015, 0.42 + groove * 0.05, 0.6 - groove * 0.15 + (emb - 0.5) * 0.05, -0.03);
          break;
        }
        case 'ledge': {
          // Piedra laja: tiras apiladas de 4 a 9 cm, de 15 a 45 cm de largo, cada una a su
          // profundidad, cara partida y tonos que van del gris al ocre; sombra honda entre tiras.
          let y0 = 0;
          let r = 0;
          while (r < ledgeRows.length - 1 && v > ledgeRows[r + 1]) r++;
          y0 = ledgeRows[r];
          const y1 = ledgeRows[r + 1] ?? 1;
          const cs = ledgeCuts[r];
          let j = cs.findIndex((c) => c > u) - 1;
          if (j < 0) j = cs.length - 1;
          const start = cs[j];
          const end = j + 1 < cs.length ? cs[j + 1] : cs[0] + 1;
          const uu = u < start ? u + 1 : u;
          const a = (uu - start) / (end - start);
          const lv = (v - y0) / (y1 - y0);
          const ragged = (fbm(u, v, 40, 20, 3, 91) - 0.5) * 0.004;
          const d = Math.min(Math.min(a, 1 - a) * (end - start) * SU, Math.min(lv, 1 - lv) * (y1 - y0) * SV) + ragged;
          const id = r * 13 + j;
          const split = fbm(u, v, 60, 30, 4, 93 + (id % 7));
          const depth = 0.35 + hash(id, 0, 95) * 0.6;
          const tint = hash(id, 1, 95);
          if (d < 0.004) put(i, -0.3, 1, 0.0, -0.1);
          else {
            const edge = smooth(0.004, 0.012, d);
            // Tonos de la piedra natural: grises y arenas poco saturados, algunas piezas óxido.
            put(i, (tint - 0.5) * 0.14 + (split - 0.5) * 0.1 - (1 - edge) * 0.08, 0.9, depth * edge + (split - 0.5) * 0.22, -0.06 + (tint > 0.85 ? 0.08 : (tint - 0.5) * 0.04), tint > 0.85 ? -0.02 : 0);
          }
          break;
        }
        case 'formwork': {
          // Concreto a la vista: tableros de 120 × 60 cm con juntas finas, pasadores (huecos de
          // 2,5 cm), nubes de fraguado y pequeños poros.
          const pu2 = u * 2, pv2 = v * 2;
          const bu = frac(pu2), bv = frac(pv2);
          const dSeam = Math.min(Math.min(bu, 1 - bu) * (SU / 2), Math.min(bv, 1 - bv) * (SV / 2));
          const seam = dSeam < 0.0015;
          // Pasadores: 2 × 2 por tablero, a 30 cm de los bordes cortos y 15 cm de los largos.
          const tx = Math.min(Math.abs(bu * 1.2 - 0.3), Math.abs(bu * 1.2 - 0.9));
          const ty = Math.min(Math.abs(bv * 0.6 - 0.15), Math.abs(bv * 0.6 - 0.45));
          const tie = Math.hypot(tx, ty);
          const cloud = fbm(u, v, 4, 2, 5, 101);
          const board = (hash(Math.floor(pu2), Math.floor(pv2), 103) - 0.5) * 0.05;
          // Poros escasos y finos; textura de la madera del tablero muy suave.
          const pores = fbm(u, v, 320, 160, 1, 105) > 0.9 ? 1 : 0;
          const grainB = fbm(u, v, 3, 60, 2, 107);
          if (tie < 0.0125) put(i, -0.2 + tie * 4, 0.9, 0.1 + tie * 8);
          else if (seam) put(i, -0.04, 0.85, 0.42);
          else put(i, board + (cloud - 0.5) * 0.09 + (grainB - 0.5) * 0.015 - pores * 0.04, 0.8 + (cloud - 0.5) * 0.12, 0.5 + (cloud - 0.5) * 0.05 + (grainB - 0.5) * 0.02 - pores * 0.08, -0.03);
          break;
        }
        case 'travertine': {
          // Placas de 120 × 60 cm trabadas, vetas horizontales y poros alargados.
          const rows = 2;
          const r = Math.floor(v * rows);
          const bu = frac(u * 2 + (r % 2) * 0.5) ;
          const bi = Math.floor((u * 2 + (r % 2) * 0.5) % 2);
          const lv = v * rows - r;
          const d = Math.min(Math.min(bu, 1 - bu) * (SU / 2), Math.min(lv, 1 - lv) * (SV / rows));
          const joint = d < 0.0025;
          const warp = fbm(u, v, 3, 2, 3, 71);
          const layers = fbm(u, v + warp * 0.06, 2, 14, 4, 73);
          const bands = fbm(u, v + warp * 0.05, 1, 5, 3, 75);
          const poreN = fbm(u, v, 22, 110, 2, 77);
          const pore = smooth(0.72, 0.8, poreN);
          const id = r * 3 + bi;
          const tone = (hash(id, 0, 51) - 0.5) * 0.04;
          if (joint) put(i, 0.04, 0.9, 0.1, -0.08);
          else put(i, tone + (layers - 0.5) * 0.05 + (bands - 0.5) * 0.07 - pore * 0.12, 0.6 + pore * 0.35, 0.6 + (layers - 0.5) * 0.05 - pore * 0.5, (bands - 0.5) * 0.06 - pore * 0.02);
          break;
        }
        case 'microcement': {
          // Nubes de llana y pasadas cruzadas, acabado satinado.
          const cloud = fbm(u, v, 3, 3, 5, 61);
          const w2 = fbm(u, v, 5, 5, 2, 62);
          const stroke = fbm(u + w2 * 0.15, v - w2 * 0.1, 14, 6, 3, 63);
          const fine = fbm(u, v, 200, 200, 1, 64);
          put(i, (cloud - 0.5) * 0.09 + (stroke - 0.5) * 0.035 + (fine - 0.5) * 0.012, 0.5 + (cloud - 0.5) * 0.25 + (stroke - 0.5) * 0.1, cloud * 0.25 + stroke * 0.25 + fine * 0.1, (cloud - 0.5) * 0.03);
          break;
        }
        case 'limewash': {
          // Pintura a la cal: manchas amplias y brochazos en cruz.
          const cloud = fbm(u, v, 2, 2, 5, 81);
          const w2 = fbm(u, v, 4, 4, 2, 82);
          const s1 = fbm(u + w2 * 0.1, v, 18, 7, 3, 83);
          const s2 = fbm(u, v + w2 * 0.1, 7, 18, 3, 84);
          const strokes = (s1 + s2) / 2;
          put(i, (cloud - 0.5) * 0.11 + (strokes - 0.5) * 0.06, 0.93, cloud * 0.2 + strokes * 0.35, (cloud - 0.5) * 0.04);
          break;
        }
        case 'concrete':
        case 'plaster':
        case 'rubber': {
          const n = fbm(u, v, kind === 'plaster' ? 40 : 8, kind === 'plaster' ? 40 : 8, 4, 12);
          const pores = fbm(u, v, 96, 96, 2, 7);
          const amp = kind === 'plaster' ? 0.03 : kind === 'rubber' ? 0.02 : 0.045;
          put(i, (n - 0.5) * amp * 2 - (kind === 'concrete' && pores > 0.8 ? 0.05 : 0), kind === 'rubber' ? 0.92 : kind === 'plaster' ? 0.9 : 0.8 + (n - 0.5) * 0.2, n * 0.7 + pores * 0.3);
          break;
        }
        case 'felt': {
          // Fieltro (lana o PET): fibras finas entrecruzadas y moteado suave, sin trama.
          const fine = fbm(u, v, 220, 220, 3, 15);
          const fib1 = fbm(u, v, 420, 60, 2, 16);
          const fib2 = fbm(u, v, 60, 420, 2, 17);
          const mott = fbm(u, v, 8, 8, 3, 18);
          const f = fine * 0.5 + (fib1 + fib2) * 0.25;
          put(i, (f - 0.5) * 0.07 + (mott - 0.5) * 0.04, 0.97, 0.5 + (f - 0.5) * 0.6);
          break;
        }
        case 'corduroy': {
          // Pana: 32 canales por repetición, lomo con brillo y valle oscuro, más un leve moteado.
          const w = Math.sin(u * 32 * Math.PI * 2) * 0.5 + 0.5;
          const rib = Math.pow(w, 0.6);
          const n = fbm(u, v, 24, 96, 3, 211);
          // Los valles más oscuros y saturados, como la pana teñida en profundidad.
          put(i, (rib - 0.7) * 0.16 + (n - 0.5) * 0.05, 0.9 - rib * 0.15, rib * 0.85 + n * 0.15, 0.12 + (1 - rib) * 0.08);
          break;
        }
        case 'fabric':
        case 'carpet': {
          const f = kind === 'fabric' ? 128 : 64;
          const warpT = Math.sin(u * f * Math.PI * 2) * 0.5 + 0.5;
          const weftT = Math.sin(v * f * Math.PI * 2) * 0.5 + 0.5;
          const n = fbm(u, v, 64, 64, 3, 15);
          const weave = ((Math.floor(u * f) + Math.floor(v * f)) % 2 ? warpT : weftT) * 0.6 + n * 0.4;
          put(i, (weave - 0.5) * 0.09, 0.95, weave);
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
    if ((y & 15) === 15) yield;
  }

  // Normal map por diferencias finitas (Sobel) del mapa de alturas.
  const strength = ({ wood: 1.2, veneer: 0.6, planks: 3, chevron: 3, brick: 5, stone: 3, ledge: 7, formwork: 2.5, oakslat: 2.2, wpc: 1.2, foam: 2.5, porc120: 1.2, porc60: 1.2, concrete: 2, microcement: 1.2, travertine: 3, limewash: 1.6, plaster: 1.5, fabric: 2.5, corduroy: 3, carpet: 3, felt: 1.5, leather: 2, brushed: 0.6, rubber: 1, panel: 6 } as Record<TexKind, number>)[kind];
  const nrm = new Uint8ClampedArray(N * N * 4);
  const H = (x: number, y: number) => height[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (x === 0 && (y & 127) === 127) yield;
    const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x - 1, y) - H(x - 1, y + 1)) * strength;
    const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x, y - 1) - H(x + 1, y - 1)) * strength;
    const len = Math.hypot(dx, dy, 1);
    const i = (y * N + x) * 4;
    nrm[i] = (-dx / len * 0.5 + 0.5) * 255;
    nrm[i + 1] = (dy / len * 0.5 + 0.5) * 255;
    nrm[i + 2] = (1 / len * 0.5 + 0.5) * 255;
    nrm[i + 3] = 255;
  }
  const prev = fieldCache.get(fkey);
  if (prev) return prev;
  const out: Fields = { dl: dlA, ds: dsA, dh: dhA, normalMap: makeTex(toCanvas(nrm, N), false), roughnessMap: makeTex(toCanvas(rough, N), false), size: N };
  fieldCache.set(fkey, out);
  return out;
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

/** Nombre en español de cada textura, para los materiales exportados. */
const TEX_NAMES: Record<TexKind, string> = {
  wood: 'Madera', veneer: 'Chapa de madera', planks: 'Duela de roble', chevron: 'Espiga de roble', brick: 'Ladrillo', stone: 'Piedra',
  ledge: 'Laja', formwork: 'Concreto a la vista', oakslat: 'Listón de roble', wpc: 'Listón WPC', foam: 'Espuma acústica',
  porc120: 'Porcelanato 120', porc60: 'Porcelanato 60x120', concrete: 'Concreto', microcement: 'Microcemento', travertine: 'Travertino',
  limewash: 'Pintura a la cal', plaster: 'Pañete', fabric: 'Tela', corduroy: 'Pana', carpet: 'Alfombra', felt: 'Fieltro',
  leather: 'Cuero', brushed: 'Aluminio cepillado', rubber: 'Caucho', panel: 'Panel ranurado',
};

/** Termina de una vez las texturas definitivas pendientes (antes de exportar). */
export function finishTextures(): void {
  for (const [key, list] of [...upgrades]) {
    const [kind, color] = key.split('|') as [TexKind, string];
    const t = texSet(kind, color, TEX_SIZE[kind] ?? 512);
    list.forEach(({ m, o }) => applyTex(m, t, o));
    upgrades.delete(key);
  }
  texEvents.dispatchEvent(new Event('upgrade'));
}

/** Resolución de la primera pasada: rápida de calcular, para que la escena aparezca enseguida. */
const PREVIEW = 512;

/** Pone las texturas del juego en el material, con sus repeticiones y giro; libera las anteriores. */
function applyTex(m: THREE.MeshPhysicalMaterial, t: TexSet, o: MatOpts) {
  const rep = o.rep ?? [1, 1];
  const clone = (tx: THREE.Texture) => { const c = tx.clone(); c.repeat.set(rep[0], rep[1]); c.rotation = o.rot ?? 0; c.needsUpdate = true; return c; };
  const old = [m.map, m.normalMap, m.roughnessMap];
  m.map = clone(t.map);
  m.normalMap = clone(t.normalMap);
  m.roughnessMap = clone(t.roughnessMap);
  old.forEach((x) => x?.dispose());
}

/**
 * Mejora progresiva: los materiales que arrancaron con la versión liviana esperan aquí la definitiva.
 * Se calcula en tajadas cortas (unos 12 ms) entre cuadros, así la interfaz nunca se congela.
 */
const upgrades = new Map<string, { m: THREE.MeshPhysicalMaterial; o: MatOpts }[]>();
let upgrading = false;
let upgradeGate: () => boolean = () => true;
/** La escena dice cuándo hay calma para seguir calculando texturas definitivas. */
export function setUpgradeGate(f: () => boolean): void { upgradeGate = f; }
/** Avisa cuando una textura definitiva reemplazó a la liviana (la escena se redibuja). */
export const texEvents = new EventTarget();

function wantFull(m: THREE.MeshPhysicalMaterial, kind: TexKind, color: string, o: MatOpts) {
  const key = `${kind}|${color}`;
  const list = upgrades.get(key);
  if (list) list.push({ m, o }); else upgrades.set(key, [{ m, o }]);
  if (!upgrading) { upgrading = true; setTimeout(nextUpgrade, 400); }
}

function nextUpgrade() {
  const first = upgrades.keys().next();
  if (first.done) { upgrading = false; return; }
  const key = first.value;
  const [kind, color] = key.split('|') as [TexKind, string];
  const gen = texSetGen(kind, color, TEX_SIZE[kind] ?? 512);
  const step = () => {
    // Mientras el usuario mueve la cámara o edita, la mejora de texturas espera.
    if (!upgradeGate()) { setTimeout(step, 300); return; }
    const t0 = performance.now();
    let r = gen.next();
    while (!r.done && performance.now() - t0 < 12) r = gen.next();
    if (!r.done) { setTimeout(step, 0); return; }
    const list = upgrades.get(key) ?? [];
    upgrades.delete(key);
    list.forEach(({ m, o }) => applyTex(m, r.value as TexSet, o));
    texEvents.dispatchEvent(new Event('upgrade'));
    setTimeout(nextUpgrade, 16);
  };
  step();
}

/** Material físico con texturas procedurales del tipo indicado. */
export function pbr(kind: TexKind | 'plain', color: string, o: MatOpts = {}): THREE.MeshPhysicalMaterial {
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
    // Primero una versión liviana (si la definitiva aún no existe); la definitiva llega después.
    const full = TEX_SIZE[kind] ?? 512;
    const ready = texCache.has(`${kind}|${color}|${full}`);
    const t = texSet(kind, color, ready ? full : Math.min(full, PREVIEW));
    applyTex(m, t, o);
    m.normalScale.set(o.normal ?? 1, o.normal ?? 1);
    if (!ready && full > PREVIEW) wantFull(m, kind, color, o);
  }
  // Nombre legible al exportar (Unreal y D5 lo muestran en su lista de materiales).
  m.name = `${kind === 'plain' ? 'Color' : TEX_NAMES[kind]} ${color}`;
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
