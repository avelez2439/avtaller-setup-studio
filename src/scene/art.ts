import * as THREE from 'three';
import { box, pbr, plain } from './materials';
import fotoParque from '../assets/art/foto-circuito-parque.jpg';
import fotoBosque from '../assets/art/foto-circuito-bosque.jpg';
import fotoPuerto from '../assets/art/foto-circuito-puerto.jpg';
import fotoMonoplaza from '../assets/art/foto-monoplaza.jpg';
import cineHorizonte from '../assets/art/cine-horizonte.jpg';
import cineNegro from '../assets/art/cine-negro.jpg';
import cineWestern from '../assets/art/cine-western.jpg';
import cineEspacio from '../assets/art/cine-espacio.jpg';
import wpOndas from '../assets/wallpapers/ondas.jpg';
import wpMontanas from '../assets/wallpapers/montanas.jpg';
import wpBosque from '../assets/wallpapers/bosque.jpg';
import wpTokio from '../assets/wallpapers/tokio.jpg';
import wpAurora from '../assets/wallpapers/aurora.jpg';
import wpSynthwave from '../assets/wallpapers/synthwave.jpg';
import wpCockpit from '../assets/wallpapers/cockpit.jpg';

/** Imágenes de los fondos de pantalla (ver data/wallpapers). */
export const WALLPAPER_URL: Record<string, string> = { ondas: wpOndas, montanas: wpMontanas, bosque: wpBosque, tokio: wpTokio, aurora: wpAurora, synthwave: wpSynthwave, cockpit: wpCockpit };

/**
 * Arte de pared. Serie de circuitos: fotografías de autor generadas con IA para AV Taller (sin
 * logos ni publicidad), presentadas como edición limitada con paspartú de galería y placa de latón
 * grabada con título y numeración. Serie de cine: ilustraciones originales en estilo serigrafía.
 * Cada imagen se recorta al formato de su marco sin deformarse. Frente hacia +z, base en y = 0.
 */

interface Work {
  url: string;
  /** Placa de edición limitada: título, línea de serie y número de ejemplar. */
  plaque?: { title: string; sub: string; ed: string };
}

const SERIE = 'Serie Circuitos · AV Taller';
/** Obras de cada producto, una por marco. */
const WORKS: Record<string, Work[]> = {
  'wd-circuits': [
    { url: fotoParque, plaque: { title: 'Nº I · EL PARQUE', sub: SERIE, ed: '07 / 50' } },
    { url: fotoBosque, plaque: { title: 'Nº II · EL BOSQUE', sub: SERIE, ed: '07 / 50' } },
    { url: fotoPuerto, plaque: { title: 'Nº III · EL PUERTO', sub: SERIE, ed: '07 / 50' } },
  ],
  'wd-racecar': [{ url: fotoMonoplaza, plaque: { title: 'VELOCIDAD', sub: 'Edición limitada · AV Taller', ed: '12 / 50' } }],
  'wd-movie': [{ url: cineHorizonte }],
  'wd-cinema': [{ url: cineNegro }, { url: cineWestern }, { url: cineEspacio }],
};

/** Placa de latón cepillado con el texto grabado (canvas). */
const plaqueCache = new Map<string, THREE.MeshStandardMaterial>();
function plaqueMat(p: NonNullable<Work['plaque']>): THREE.MeshStandardMaterial {
  const key = p.title + p.ed;
  const hit = plaqueCache.get(key);
  if (hit) return hit;
  const W = 640;
  const H = 120;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d') as CanvasRenderingContext2D;
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#b8934f');
  g.addColorStop(0.5, '#e2c27f');
  g.addColorStop(1, '#a8833f');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // Cepillado horizontal.
  for (let y = 0; y < H; y++) { c.fillStyle = `rgba(255,255,255,${0.04 + ((y * 37) % 7) / 100})`; c.fillRect(0, y, W, 1); }
  c.strokeStyle = 'rgba(70,50,20,0.5)';
  c.lineWidth = 3;
  c.strokeRect(6, 6, W - 12, H - 12);
  c.fillStyle = '#3b2a12';
  c.textAlign = 'center';
  c.font = '600 34px Poppins, Arial, sans-serif';
  c.fillText(p.title, W / 2, 50);
  c.font = 'italic 22px Lora, Georgia, serif';
  c.fillText(`${p.sub}  ·  Ejemplar ${p.ed}`, W / 2, 88);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, metalness: 0.85, roughness: 0.32 });
  plaqueCache.set(key, m);
  return m;
}

/** Aviso para redibujar la escena cuando termina de cargar una imagen. */
export const artLoaded = new EventTarget();
const loader = new THREE.TextureLoader();
const base = new Map<string, THREE.Texture>();

/**
 * Tramo de una imagen extendida sobre varias pantallas en fila: el conjunto mide totalW × h y esta
 * pantalla ocupa de x0 a x0 + w (m). La imagen se recorta al aspecto del conjunto y cada pantalla
 * muestra su parte, como un fondo continuo de punta a punta.
 */
export function spanTex(url: string, totalW: number, h: number, x0: number, w: number): THREE.Texture {
  const t = artTex(url, totalW / h);
  const apply = () => {
    const sx = t.repeat.x;
    const ox = t.offset.x;
    t.repeat.x = sx * (w / totalW);
    t.offset.x = ox + sx * (x0 / totalW);
    t.needsUpdate = true;
  };
  const img = t.image as HTMLImageElement | undefined;
  if (img?.width) apply();
  else artLoaded.addEventListener('load', () => setTimeout(apply), { once: true });
  return t;
}

/** Carga todas las láminas (para las miniaturas del catálogo). */
export function preloadArt(): Promise<void> {
  const urls = [...Object.values(WORKS).flat().map((w) => w.url), ...Object.values(WALLPAPER_URL)];
  return Promise.all(urls.map((u) => new Promise<void>((res) => {
    const t = base.get(u);
    if ((t?.image as HTMLImageElement | undefined)?.width) { res(); return; }
    const tex = loader.load(u, () => res(), undefined, () => res());
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    base.set(u, tex);
  }))).then(() => undefined);
}

/** Textura recortada al centro para llenar un área de aspecto a = ancho / alto (como object-fit: cover). */
export function artTex(url: string, a: number): THREE.Texture {
  let src = base.get(url);
  if (!src) {
    src = loader.load(url, () => artLoaded.dispatchEvent(new Event('load')));
    src.colorSpace = THREE.SRGBColorSpace;
    src.anisotropy = 8;
    base.set(url, src);
  }
  const t = src.clone();
  const fit = () => {
    const img = t.image as HTMLImageElement | undefined;
    const ia = img && img.width ? img.width / img.height : 0.75;
    if (a < ia) { t.repeat.set(a / ia, 1); t.offset.set((1 - a / ia) / 2, 0); }
    else { t.repeat.set(1, ia / a); t.offset.set(0, (1 - ia / a) / 2); }
    t.needsUpdate = true;
  };
  fit();
  if (!(src.image as HTMLImageElement | undefined)?.width) artLoaded.addEventListener('load', () => { t.image = src.image; fit(); }, { once: true });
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
  const glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.04, transparent: true, opacity: 0.02, clearcoat: 0.6, depthWrite: false });
  works.forEach((_, k) => {
    const cx = -pw / 2 + fw / 2 + k * (fw + gap);
    const cy = ph / 2;
    // Marco: cuatro listones.
    for (const [w, h, x, y] of [[fw, fb, 0, ph / 2 - fb / 2], [fw, fb, 0, -ph / 2 + fb / 2], [fb, ph - 2 * fb, -fw / 2 + fb / 2, 0], [fb, ph - 2 * fb, fw / 2 - fb / 2, 0]] as number[][])
      box(w, h, prof, frameM, cx + x, cy + y, prof / 2, g);
    // Paspartú y obra. Con placa, el paspartú de abajo es más ancho (proporción de galería).
    box(fw - 2 * fb, ph - 2 * fb, 0.004, plain('#f6f3ec', { rough: 0.9 }), cx, cy, 0.006, g);
    const wk = works[k];
    const low = wk.plaque ? mat * 2.6 : mat;
    const aw = fw - 2 * fb - 2 * mat;
    const ah = ph - 2 * fb - mat - low;
    const ay = cy + (low - mat) / 2;
    const art = new THREE.Mesh(new THREE.PlaneGeometry(aw, ah), new THREE.MeshStandardMaterial({ map: artTex(wk.url, aw / ah), roughness: 0.6 }));
    art.position.set(cx, ay, 0.0085);
    if (wk.plaque) {
      // Placa de latón centrada en el paspartú inferior, con su sombra.
      const pw2 = Math.min(aw * 0.62, 0.16);
      const ph2 = pw2 * (120 / 640);
      const py = cy - ph / 2 + fb + low / 2;
      box(pw2, ph2, 0.0015, plaqueMat(wk.plaque), cx, py, 0.009, g);
    }
    art.receiveShadow = true;
    g.add(art);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(fw - 2 * fb, ph - 2 * fb), glass);
    gl.position.set(cx, cy, prof - 0.003);
    g.add(gl);
  });
}
