import * as THREE from 'three';
import { box, pbr, plain } from './materials';
import circuitoBosque from '../assets/art/circuito-bosque.jpg';
import circuitoArdenas from '../assets/art/circuito-ardenas.jpg';
import circuitoOcho from '../assets/art/circuito-ocho.jpg';
import carrerasVintage from '../assets/art/carreras-vintage.jpg';
import cineHorizonte from '../assets/art/cine-horizonte.jpg';
import cineNegro from '../assets/art/cine-negro.jpg';
import cineWestern from '../assets/art/cine-western.jpg';
import cineEspacio from '../assets/art/cine-espacio.jpg';

/**
 * Arte de pared: ilustraciones originales generadas para AV Taller con Magnific (sin texto, marcas
 * ni logos), en estilo de lámina serigrafiada. Cada obra se recorta al formato de su marco sin
 * deformarse y va enmarcada con paspartú y vidrio. Frente hacia +z, base en y = 0.
 */

/** Obras de cada producto, una por marco. */
const WORKS: Record<string, string[]> = {
  'wd-circuits': [circuitoBosque, circuitoArdenas, circuitoOcho],
  'wd-racecar': [carrerasVintage],
  'wd-movie': [cineHorizonte],
  'wd-cinema': [cineNegro, cineWestern, cineEspacio],
};

/** Aviso para redibujar la escena cuando termina de cargar una imagen. */
export const artLoaded = new EventTarget();
const loader = new THREE.TextureLoader();
const base = new Map<string, THREE.Texture>();

/** Carga todas las láminas (para las miniaturas del catálogo). */
export function preloadArt(): Promise<void> {
  const urls = Object.values(WORKS).flat();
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
function artTex(url: string, a: number): THREE.Texture {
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
    const art = new THREE.Mesh(new THREE.PlaneGeometry(aw, ah), new THREE.MeshStandardMaterial({ map: artTex(works[k], aw / ah), roughness: 0.75 }));
    art.position.set(cx, cy, 0.0085);
    art.receiveShadow = true;
    g.add(art);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(fw - 2 * fb, ph - 2 * fb), glass);
    gl.position.set(cx, cy, prof - 0.003);
    g.add(gl);
  });
}
