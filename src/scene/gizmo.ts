import * as THREE from 'three';

/**
 * Manipulador tipo D5: flechas por eje, disco central para mover libre, anillo para girar
 * y, en paneles de muro, agarraderas en los bordes para recortarlos.
 * Se dibuja encima de todo (sin prueba de profundidad) y cada parte lleva su nombre en userData.h.
 */
export type Handle =
  | 'x' | 'z' | 'xz' | 'rot' // piso y escritorio (ejes del objeto anfitrión)
  | 'w' | 'v' | 'wv' // muro: a lo largo, en altura, libre en el plano del muro
  | 'L' | 'R' | 'T' | 'B'; // bordes del panel

export const AXIS_COLORS = { x: '#d0503f', z: '#3f78c9', v: '#4f9a5a', ring: '#d97757', free: '#faf9f5' };

const mat = (c: string, o = 0.95) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, depthWrite: false, transparent: true, opacity: o, side: THREE.DoubleSide });

function tag<T extends THREE.Object3D>(o: T, h: Handle): T {
  o.userData.h = h;
  o.renderOrder = 20;
  o.traverse((c) => { c.userData.h = h; c.renderOrder = 20; });
  return o;
}

/** Flecha en el plano: eje a lo largo de +x local del grupo, con cono en la punta y zona de agarre gruesa. */
function arrow(len: number, c: string, h: Handle): THREE.Group {
  const g = new THREE.Group();
  const m = mat(c);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, len, 12), m);
  shaft.rotation.z = -Math.PI / 2;
  shaft.position.x = len / 2;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 20), m);
  tip.rotation.z = -Math.PI / 2;
  tip.position.x = len + 0.04;
  // Zona invisible más gruesa para que sea fácil de tomar con el dedo.
  const grab = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len + 0.1, 8), mat(c, 0));
  grab.rotation.z = -Math.PI / 2;
  grab.position.x = (len + 0.1) / 2;
  g.add(shaft, tip, grab);
  return tag(g, h);
}

function disk(r: number, h: Handle): THREE.Mesh {
  const d = new THREE.Mesh(new THREE.CircleGeometry(r, 32), mat(AXIS_COLORS.free, 0.55));
  const rim = new THREE.Mesh(new THREE.RingGeometry(r * 0.86, r, 32), mat(AXIS_COLORS.ring, 0.95));
  d.add(rim);
  return tag(d, h);
}

/** Gizmo horizontal (piso o tablero): ejes x / z locales, disco libre y anillo de giro de radio r. */
export function floorGizmo(r: number, size: number): THREE.Group {
  const g = new THREE.Group();
  const len = Math.max(0.25, r + 0.12) * size;
  const ax = arrow(len, AXIS_COLORS.x, 'x');
  const az = arrow(len, AXIS_COLORS.z, 'z');
  az.rotation.y = -Math.PI / 2; // +x local → +z
  const ring = tag(new THREE.Mesh(new THREE.RingGeometry(r + 0.04 * size, r + 0.075 * size, 64), mat(AXIS_COLORS.ring, 0.85)), 'rot');
  const ringGrab = tag(new THREE.Mesh(new THREE.RingGeometry(r + 0.01 * size, r + 0.11 * size, 48), mat(AXIS_COLORS.ring, 0)), 'rot');
  const d = disk(0.07 * size, 'xz');
  for (const m of [ring, ringGrab, d]) m.rotation.x = -Math.PI / 2;
  g.add(ring, ringGrab, ax, az, d);
  return g;
}

/**
 * Gizmo de muro, en coordenadas del muro (x a lo largo, y hacia arriba, z hacia el cuarto):
 * flechas a lo largo y en altura, disco libre y, si se puede recortar, cuatro agarraderas de borde.
 */
export function wallGizmo(pw: number, ph: number, size: number, resizable: boolean, vertical: boolean): THREE.Group {
  const g = new THREE.Group();
  // Flechas cortas para no tapar las agarraderas de los bordes.
  const len = Math.min(Math.max(0.18, Math.min(pw, ph) * 0.3) * size, Math.min(pw, ph) / 2 - 0.06);
  const aw = arrow(len, AXIS_COLORS.x, 'w');
  g.add(aw);
  if (vertical) {
    const av = arrow(len, AXIS_COLORS.v, 'v');
    av.rotation.z = Math.PI / 2; // +x local → +y
    g.add(av);
  }
  g.add(disk(0.07 * size, vertical ? 'wv' : 'w'));
  if (resizable) {
    const s = 0.07 * size;
    const edge = (h: Handle, x: number, y: number) => {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(s, s), mat(AXIS_COLORS.free, 0.95));
      const rim = new THREE.Mesh(new THREE.RingGeometry(s * 0.45, s * 0.62, 4, 1), mat(AXIS_COLORS.ring));
      rim.rotation.z = Math.PI / 4;
      q.add(rim);
      q.position.set(x, y, 0);
      g.add(tag(q, h));
    };
    edge('L', -pw / 2, 0);
    edge('R', pw / 2, 0);
    edge('T', 0, ph / 2);
    edge('B', 0, -ph / 2);
    // Contorno del panel
    const pts = [[-pw / 2, -ph / 2], [pw / 2, -ph / 2], [pw / 2, ph / 2], [-pw / 2, ph / 2], [-pw / 2, -ph / 2]].map(([x, y]) => new THREE.Vector3(x, y, 0));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: AXIS_COLORS.ring, dashSize: 0.05, gapSize: 0.03, depthTest: false, transparent: true }));
    line.computeLineDistances();
    line.renderOrder = 19;
    g.add(line);
  }
  return g;
}
