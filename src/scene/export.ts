import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { itemInfo, sceneInfo, uniqueNames, WALL_NAMES } from '../core/exportInfo';
import type { AppState } from '../core/types';
import { finishTextures } from './materials';

/**
 * Exporta la escena a GLB (glTF 2.0 binario): un solo archivo con geometría, materiales PBR,
 * texturas y la información de cada objeto. Lo abren Unreal Engine (Interchange), D5 Render,
 * Twinmotion, Blender y SketchUp con su importador.
 *
 * Para que llegue igual a cualquier programa, la copia que se exporta se simplifica:
 *  - Solo lo construido: sin cotas, retícula, sombras auxiliares, cortes de muro ni el paisaje de la ventana.
 *  - Sin luces: cada motor ilumina a su manera (las lámparas conservan su material emisivo).
 *  - Las repeticiones y giros de textura se pasan a las coordenadas UV (no todos leen KHR_texture_transform).
 *  - Los objetos repetidos (libros, teclas, listones) se vuelven piezas normales (D5 no lee instancias).
 *  - Rugosidad en el canal G y metal en el B, como pide glTF; hojas con su recorte en el alfa del color.
 */

/** Partes que no se exportan. */
const DROP = new Set(['cut', 'ghost', 'shadowproxy', 'grid', 'exterior', 'daylight', 'dims']);
const TEX_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'clearcoatNormalMap', 'sheenColorMap'] as const;
type TexKey = (typeof TEX_KEYS)[number];
type AnyMat = THREE.MeshStandardMaterial & Partial<Record<TexKey, THREE.Texture | null>>;

const isIdentity = (m: THREE.Matrix3) => {
  const e = m.elements;
  const id = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  return e.every((v, i) => Math.abs(v - id[i]) < 1e-6);
};
const matKey = (m: THREE.Matrix3) => m.elements.map((v) => v.toFixed(5)).join(',');

/** Lienzo con la imagen de una textura (canvas, imagen o ImageBitmap). */
function canvasOf(img: CanvasImageSource & { width: number; height: number }, w = img.width, h = img.height) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  x.drawImage(img, 0, 0, w, h);
  return { c, x };
}

class Prep {
  private tex = new Map<string, THREE.Texture>();
  private mats = new Map<string, THREE.Material>();
  private geos = new Map<string, THREE.BufferGeometry>();

  /** Textura sin repetición ni giro (la transformación ya va en las UV), con su formato de salida. */
  private plainTex(t: THREE.Texture, mime: 'image/jpeg' | 'image/png'): THREE.Texture {
    const k = `${t.source.uuid}|${t.colorSpace}|${mime}`;
    let out = this.tex.get(k);
    if (!out) {
      out = t.clone();
      out.offset.set(0, 0);
      out.repeat.set(1, 1);
      out.rotation = 0;
      out.center.set(0, 0);
      out.updateMatrix();
      out.userData = { mimeType: mime };
      this.tex.set(k, out);
    }
    return out;
  }

  /** Rugosidad (G) y metal (B) en una sola imagen, como la lee glTF. El factor de metal del material manda. */
  private metalRough(r: THREE.Texture): THREE.Texture {
    const k = `mr|${r.source.uuid}`;
    let out = this.tex.get(k);
    if (!out) {
      const img = r.image as HTMLCanvasElement;
      const { c, x } = canvasOf(img);
      const d = x.getImageData(0, 0, c.width, c.height);
      for (let i = 0; i < d.data.length; i += 4) { d.data[i] = 255; d.data[i + 2] = 255; }
      x.putImageData(d, 0, 0);
      out = new THREE.CanvasTexture(c);
      out.wrapS = r.wrapS; out.wrapT = r.wrapT; out.flipY = r.flipY;
      out.userData = { mimeType: 'image/jpeg' };
      this.tex.set(k, out);
    }
    return out;
  }

  /** Color con el recorte del alphaMap en su canal alfa (hojas de plantas). */
  private withAlpha(map: THREE.Texture | null | undefined, alpha: THREE.Texture, color: THREE.Color): THREE.Texture {
    const k = `al|${map?.source.uuid ?? color.getHexString()}|${alpha.source.uuid}`;
    let out = this.tex.get(k);
    if (!out) {
      const a = alpha.image as HTMLCanvasElement;
      const { c, x } = map ? canvasOf(map.image as HTMLCanvasElement, a.width, a.height) : canvasOf(a);
      if (!map) { x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); }
      const d = x.getImageData(0, 0, c.width, c.height);
      const ad = canvasOf(a).x.getImageData(0, 0, a.width, a.height).data;
      for (let i = 0; i < d.data.length; i += 4) d.data[i + 3] = ad[i + 1];
      x.putImageData(d, 0, 0);
      out = new THREE.CanvasTexture(c);
      out.colorSpace = THREE.SRGBColorSpace;
      out.wrapS = alpha.wrapS; out.wrapT = alpha.wrapT; out.flipY = alpha.flipY;
      out.userData = { mimeType: 'image/png' };
      this.tex.set(k, out);
    }
    return out;
  }

  /** Transformación común de las texturas del material (null si no tiene o si no coinciden). */
  uvMatrix(m: THREE.Material): THREE.Matrix3 | null {
    let mx: THREE.Matrix3 | null = null;
    for (const key of TEX_KEYS) {
      const t = (m as AnyMat)[key];
      if (!t) continue;
      t.updateMatrix();
      if (!mx) mx = t.matrix.clone();
      else if (matKey(mx) !== matKey(t.matrix)) return null;
    }
    return mx && !isIdentity(mx) ? mx : null;
  }

  /** Copia del material lista para glTF; `tint` multiplica el color (instancias de color propio). */
  material(m: THREE.Material, baked: boolean, tint?: THREE.Color): THREE.Material {
    const k = `${m.uuid}|${baked}|${tint?.getHexString() ?? ''}`;
    let out = this.mats.get(k);
    if (out) return out;
    const src = m as AnyMat;
    const has = TEX_KEYS.some((key) => src[key]);
    if (!has && !tint) { this.mats.set(k, m); return m; }
    const c = m.clone() as AnyMat;
    c.name = m.name;
    // glTF admite color base hasta 1 por canal (los libros se aclaran un poco con su instancia).
    if (tint && c.color) { c.color.multiply(tint); c.color.setRGB(Math.min(1, c.color.r), Math.min(1, c.color.g), Math.min(1, c.color.b)); }
    const fix = (t: THREE.Texture, mime: 'image/jpeg' | 'image/png') => (baked ? this.plainTex(t, mime) : (t.userData = { ...t.userData, mimeType: mime }, t));
    if (src.alphaMap) {
      const a = this.withAlpha(src.map, src.alphaMap, src.color);
      c.map = baked ? this.plainTex(a, 'image/png') : a;
      c.alphaMap = null;
      if (!c.transparent && !c.alphaTest) c.alphaTest = 0.5;
    } else if (src.map) c.map = fix(src.map, 'image/jpeg');
    if (src.normalMap) c.normalMap = fix(src.normalMap, 'image/jpeg');
    if (src.emissiveMap) c.emissiveMap = fix(src.emissiveMap, 'image/jpeg');
    if (src.roughnessMap) {
      const mr = this.metalRough(src.roughnessMap);
      let t = mr;
      if (baked) t = this.plainTex(mr, 'image/jpeg');
      else { t = mr.clone(); t.repeat.copy(src.roughnessMap.repeat); t.offset.copy(src.roughnessMap.offset); t.rotation = src.roughnessMap.rotation; t.center.copy(src.roughnessMap.center); }
      c.roughnessMap = t;
      c.metalnessMap = t;
    } else if (src.metalnessMap) c.metalnessMap = fix(src.metalnessMap, 'image/jpeg');
    this.mats.set(k, c);
    return c;
  }

  /** Geometría con la transformación de textura aplicada a sus UV. */
  geometry(g: THREE.BufferGeometry, mx: THREE.Matrix3): THREE.BufferGeometry {
    const k = `${g.uuid}|${matKey(mx)}`;
    let out = this.geos.get(k);
    if (!out) {
      out = g.clone();
      const uv = out.getAttribute('uv') as THREE.BufferAttribute | undefined;
      if (uv) {
        const v = new THREE.Vector2();
        for (let i = 0; i < uv.count; i++) { v.fromBufferAttribute(uv, i).applyMatrix3(mx); uv.setXY(i, v.x, v.y); }
      }
      this.geos.set(k, out);
    }
    return out;
  }

  /** Prepara una malla: UV horneadas cuando todas sus texturas comparten transformación. */
  mesh(src: THREE.Mesh, tint?: THREE.Color): THREE.Mesh {
    const list = Array.isArray(src.material) ? src.material : [src.material];
    const mxs = list.map((m) => this.uvMatrix(m));
    const first = mxs.find((x) => x) ?? null;
    // Se hornea solo si todos los materiales con textura usan la misma transformación.
    const bake = first && list.every((m, i) => !TEX_KEYS.some((k) => (m as AnyMat)[k]) || (mxs[i] && matKey(mxs[i] as THREE.Matrix3) === matKey(first)));
    const geo = bake ? this.geometry(src.geometry, first as THREE.Matrix3) : src.geometry;
    const mats = list.map((m) => this.material(m, !!bake, tint));
    const out = new THREE.Mesh(geo, Array.isArray(src.material) ? mats : mats[0]);
    out.name = src.name;
    return out;
  }
}

/** Copia limpia de la escena para exportar, con nombres e información por objeto. */
export function exportScene(s: AppState, roomG: THREE.Object3D, itemG: THREE.Object3D): THREE.Group {
  finishTextures();
  const prep = new Prep();
  const root = new THREE.Group();
  root.name = 'AV Taller · setup';
  root.userData = sceneInfo(s, __APP_VERSION__);

  const copy = (src: THREE.Object3D): THREE.Object3D | null => {
    if (DROP.has(src.name)) return null;
    const o = src as THREE.Object3D & { isLight?: boolean; isLine?: boolean; isPoints?: boolean; isSprite?: boolean; isCSS2DObject?: boolean };
    if (o.isLight || o.isLine || o.isPoints || o.isSprite || o.isCSS2DObject) return null;
    let out: THREE.Object3D;
    if ((src as THREE.InstancedMesh).isInstancedMesh) {
      // Cada instancia como pieza propia, con su color si lo tiene.
      const im = src as THREE.InstancedMesh;
      out = new THREE.Group();
      const mtx = new THREE.Matrix4();
      const col = new THREE.Color();
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, mtx);
        if (im.instanceColor) im.getColorAt(i, col);
        const m = prep.mesh(im, im.instanceColor ? col.clone() : undefined);
        m.applyMatrix4(mtx);
        m.name = `${src.name || 'pieza'} ${i + 1}`;
        out.add(m);
      }
    } else if ((src as THREE.Mesh).isMesh) {
      const mesh = src as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      // Mallas auxiliares que no pintan (sombras, zonas de selección).
      if (mats.every((m) => !m.visible || m.colorWrite === false)) return null;
      out = prep.mesh(mesh);
    } else {
      out = new THREE.Object3D();
      if ((src as THREE.Group).isGroup) out = new THREE.Group();
    }
    out.name = out.name || src.name;
    out.position.copy(src.position);
    out.quaternion.copy(src.quaternion);
    out.scale.copy(src.scale);
    out.userData = {};
    for (const c of src.children) { const k = copy(c); if (k) out.add(k); }
    if (!(out as THREE.Mesh).isMesh && out.children.length === 0) return null;
    // La información del objeto va en su grupo.
    if (src.userData.uid != null) out.userData.uid = src.userData.uid;
    if (src.userData.wall) out.userData.wall = src.userData.wall;
    if (src.userData.surface) out.userData.surface = src.userData.surface;
    return out;
  };

  const room = copy(roomG) ?? new THREE.Group();
  room.name = 'Cuarto';
  room.traverse((o) => {
    if (o.userData.surface === 'floor') o.name = 'Piso';
    else if (o.userData.surface === 'ceiling' || o.name === 'ceiling') o.name = 'Techo';
    else if (o.userData.wall) o.name = WALL_NAMES[o.userData.wall as string] ?? 'Muro';
    else if (o.name === 'full') o.name = 'Muro';
  });
  const items = copy(itemG) ?? new THREE.Group();
  items.name = 'Mobiliario y equipos';

  // Nombre e información de cada producto (también los accesorios dentro del escritorio).
  const byUid = new Map(s.items.map((it) => [it.uid, it]));
  const nodes: THREE.Object3D[] = [];
  items.traverse((o) => { if (o.userData.uid != null && byUid.has(o.userData.uid as number)) nodes.push(o); });
  const infos = nodes.map((o) => itemInfo(s, byUid.get(o.userData.uid as number)!));
  const names = uniqueNames(infos.map((i) => i.name));
  nodes.forEach((o, k) => { o.name = names[k]; o.userData = infos[k].extras; });

  // Nombres de piezas: el material dice qué es (Unreal crea un asset por malla).
  const all = [room, items];
  all.forEach((g) => g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !m.name) m.name = (Array.isArray(m.material) ? m.material[0] : m.material).name || 'Pieza';
    if (!m.isMesh) for (const k of Object.keys(o.userData)) if (k === 'uid' || k === 'wall' || k === 'surface') delete o.userData[k];
  }));
  root.add(room, items);
  return root;
}

/** Archivo GLB listo para descargar. */
export async function exportGlb(s: AppState, roomG: THREE.Object3D, itemG: THREE.Object3D): Promise<Blob> {
  const root = exportScene(s, roomG, itemG);
  root.updateMatrixWorld(true);
  const ex = new GLTFExporter();
  const buf = (await ex.parseAsync(root, { binary: true, onlyVisible: false, maxTextureSize: 2048 })) as ArrayBuffer;
  return new Blob([buf], { type: 'model/gltf-binary' });
}
