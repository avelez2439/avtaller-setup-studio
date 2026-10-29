import * as THREE from 'three';

const cache = new Map<string, THREE.MeshStandardMaterial>();

/** Material estándar con caché por color y opciones. */
export function mat(color: string, o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const key = color + JSON.stringify(o, (_k, v) => (v instanceof THREE.Color ? '#' + v.getHexString() : v));
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.7, metalness: 0, ...o });
    cache.set(key, m);
  }
  return m;
}

export function glow(color: string, intensity = 1.5): THREE.MeshStandardMaterial {
  return mat(color, { emissive: new THREE.Color(color), emissiveIntensity: intensity });
}

export function box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, g: THREE.Object3D): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

export function cyl(r1: number, r2: number, h: number, m: THREE.Material, x: number, y: number, z: number, g: THREE.Object3D, seg = 20): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

export type TexKind = 'planks' | 'brick' | 'stone' | 'panel' | 'noise';

/** Texturas procedurales (sin descargar imágenes): duela, ladrillo, piedra, paneles y ruido. */
export function canvasTex(kind: TexKind, base: string, repX: number, repY: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  const col = new THREE.Color(base);
  const shade = (f: number) => '#' + col.clone().offsetHSL(0, 0, f).getHexString();
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  x.fillStyle = base;
  x.fillRect(0, 0, 512, 512);

  if (kind === 'planks') {
    for (let r = 0; r < 8; r++) {
      const off = rnd() * 512;
      for (let p = -1; p < 3; p++) {
        x.fillStyle = shade((rnd() - 0.5) * 0.08);
        x.fillRect(off + p * 256, r * 64, 256, 64);
        x.strokeStyle = shade(-0.12);
        x.lineWidth = 2;
        x.strokeRect(off + p * 256, r * 64, 256, 64);
      }
      for (let g = 0; g < 14; g++) {
        x.strokeStyle = shade(-0.05 + rnd() * 0.03);
        x.lineWidth = 1;
        const yy = r * 64 + rnd() * 64;
        x.beginPath();
        x.moveTo(0, yy);
        x.bezierCurveTo(170, yy + rnd() * 6 - 3, 340, yy + rnd() * 6 - 3, 512, yy);
        x.stroke();
      }
    }
  } else if (kind === 'brick') {
    for (let r = 0; r < 16; r++) {
      const off = (r % 2) * 32;
      for (let b = -1; b < 9; b++) { x.fillStyle = shade((rnd() - 0.5) * 0.1); x.fillRect(off + b * 64 + 2, r * 32 + 2, 60, 28); }
    }
  } else if (kind === 'stone') {
    for (let r = 0; r < 4; r++) {
      const off = (r % 2) * 96;
      for (let b = -1; b < 4; b++) { x.fillStyle = shade((rnd() - 0.5) * 0.06); x.fillRect(off + b * 192 + 3, r * 128 + 3, 186, 122); }
    }
    for (let i = 0; i < 4000; i++) { x.fillStyle = shade((rnd() - 0.5) * 0.12); x.fillRect(rnd() * 512, rnd() * 512, 1.5, 1.5); }
  } else if (kind === 'panel') {
    for (let b = 0; b < 16; b++) { x.fillStyle = shade(b % 2 ? 0.03 : -0.02); x.fillRect(b * 32, 0, 30, 512); }
  } else {
    for (let i = 0; i < 9000; i++) { x.fillStyle = shade((rnd() - 0.5) * 0.1); x.fillRect(rnd() * 512, rnd() * 512, 2, 2); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repX, repY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let screen: THREE.CanvasTexture | null = null;
/** Imagen de pantalla: pista vista desde el cockpit. */
export function screenTex(): THREE.CanvasTexture {
  if (screen) return screen;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#2e4b6e');
  g.addColorStop(0.55, '#7fa3c6');
  g.addColorStop(0.56, '#3a3a36');
  g.addColorStop(1, '#1d1d1b');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 128);
  x.strokeStyle = '#e9e5da';
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(128, 72); x.lineTo(60, 128);
  x.moveTo(128, 72); x.lineTo(196, 128);
  x.stroke();
  screen = new THREE.CanvasTexture(c);
  screen.colorSpace = THREE.SRGBColorSpace;
  return screen;
}
