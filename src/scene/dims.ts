import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { itemProduct, product } from '../data/catalog';
import { toWorld } from '../core/geometry';
import { outline, wallGaps } from '../core/layout';
import type { Rig } from '../core/rig';
import type { AppState } from '../core/types';

const cm = (m: number) => `${Math.round(m * 100)} cm`;

function label(text: string, pos: THREE.Vector3, cls = 'dim'): CSS2DObject {
  const el = document.createElement('div');
  el.className = cls;
  el.textContent = text;
  const o = new CSS2DObject(el);
  o.position.copy(pos);
  return o;
}

/** Cota: línea con remates y etiqueta centrada. */
function dimLine(g: THREE.Group, a: THREE.Vector3, b: THREE.Vector3, text: string, color: number, tick = 0.06) {
  const dir = b.clone().sub(a);
  if (dir.length() < 0.005) return;
  const n = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(tick / 2);
  if (Math.abs(dir.y) > Math.abs(dir.x) + Math.abs(dir.z)) n.set(tick / 2, 0, 0);
  const pts = [a, b, a.clone().add(n), a.clone().sub(n), b.clone().add(n), b.clone().sub(n)];
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  geo.setIndex([0, 1, 2, 3, 4, 5]);
  const line = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }));
  line.renderOrder = 10;
  g.add(line);
  g.add(label(text, a.clone().add(b).multiplyScalar(0.5)));
}

/** Cotas del cuarto, del objeto seleccionado y de la distancia ojo–pantalla. */
export function buildDims(s: AppState, rig: Rig | null): THREE.Group {
  const g = new THREE.Group();
  g.name = 'dims';
  const R = s.room;
  const c = 0xd97757;
  const y = 0.012;
  // Cuarto: ancho al frente, largo a la derecha.
  dimLine(g, new THREE.Vector3(-R.w / 2, y, R.l / 2 + 0.25), new THREE.Vector3(R.w / 2, y, R.l / 2 + 0.25), cm(R.w), c);
  dimLine(g, new THREE.Vector3(R.w / 2 + 0.25, y, -R.l / 2), new THREE.Vector3(R.w / 2 + 0.25, y, R.l / 2), cm(R.l), c);
  dimLine(g, new THREE.Vector3(R.w / 2 + 0.05, 0, -R.l / 2 + 0.02), new THREE.Vector3(R.w / 2 + 0.05, R.h, -R.l / 2 + 0.02), cm(R.h), c);

  const it = s.items.find((i) => i.uid === s.sel);
  if (it && product(it.id).mount === 'floor') {
    const d = itemProduct(it);
    const pts = outline(it);
    const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p.x, 0.015, p.z))),
      new THREE.LineDashedMaterial({ color: c, dashSize: 0.04, gapSize: 0.03, depthTest: false }));
    ring.computeLineDistances();
    ring.renderOrder = 10;
    g.add(ring);
    const gaps = wallGaps(s, it);
    const minX = Math.min(...pts.map((p) => p.x));
    const minZ = Math.min(...pts.map((p) => p.z));
    if (gaps.left > 0.01) dimLine(g, new THREE.Vector3(-R.w / 2, y, it.z), new THREE.Vector3(minX, y, it.z), cm(gaps.left), 0x6a9bcc);
    if (gaps.back > 0.01) dimLine(g, new THREE.Vector3(it.x, y, -R.l / 2), new THREE.Vector3(it.x, y, minZ), cm(gaps.back), 0x6a9bcc);
    const [W, D, H] = d.dims ?? [0, 0, 0];
    const top = rig && rig.host === it && rig.isDesk ? rig.top : H;
    g.add(label(`${Math.round(W * 100)} × ${Math.round(D * 100)} × ${Math.round(top * 100)} cm`, new THREE.Vector3(it.x, top + 0.18, it.z), 'dim dim-strong'));
  }

  // Línea ojo–pantalla y altura del ojo.
  if (rig && rig.panels.length) {
    const center = rig.panels[Math.floor(rig.panels.length / 2)];
    const e = toWorld(rig.host, rig.eye.x, rig.eye.z);
    const p = toWorld(rig.host, center.x, center.z);
    const eye = new THREE.Vector3(e.x, rig.eye.y, e.z);
    const scr = new THREE.Vector3(p.x, rig.eye.y, p.z);
    dimLine(g, eye, scr, `ojo–pantalla ${cm(rig.dist)}`, 0x788c5d, 0.03);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 12), new THREE.MeshBasicMaterial({ color: 0x788c5d, depthTest: false }));
    dot.position.copy(eye);
    dot.renderOrder = 11;
    g.add(dot);
    dimLine(g, new THREE.Vector3(e.x + 0.35, 0, e.z), new THREE.Vector3(e.x + 0.35, rig.eye.y, e.z), `ojo ${cm(rig.eye.y)}`, 0x788c5d, 0.03);
  }
  return g;
}
