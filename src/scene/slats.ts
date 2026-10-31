import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pbr } from './materials';

/**
 * Listones de muro en una sola malla: cada listón toma una de las ocho vetas de la textura y un
 * corrimiento a lo largo, con un leve cambio de tono, para que ninguno se repita (madera real).
 * El WPC usa una textura pareja que sí se repite, como el producto.
 */
const rnd = (i: number, k: number) => { const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return v - Math.floor(v); };

export function slatMesh(xs: number[], sw: number, ph: number, depth: number, y0: number, z: number, color: string, wpc = false): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  xs.forEach((x, i) => {
    const g = new THREE.BoxGeometry(sw, ph, depth);
    const col = Math.floor(rnd(i, 1) * 8);
    const off = rnd(i, 2);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k) * 0.9 + 0.05) / 8, off + uv.getY(k) * (ph / 2.4));
    // Tono por listón (en madera real; el WPC es parejo).
    const tint = wpc ? 1 : 0.9 + rnd(i, 3) * 0.18;
    const cols = new Float32Array(g.attributes.position.count * 3).fill(tint);
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.translate(x, y0 + ph / 2, z);
    parts.push(g);
  });
  const geo = mergeGeometries(parts) as THREE.BufferGeometry;
  parts.forEach((p) => p.dispose());
  const m = pbr(wpc ? 'wpc' : 'oakslat', color, { rep: [1, 1], rough: 1, normal: wpc ? 0.4 : 0.7, clearcoat: wpc ? 0.3 : 0.06 }).clone();
  m.vertexColors = true;
  const mesh = new THREE.Mesh(geo, m);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
