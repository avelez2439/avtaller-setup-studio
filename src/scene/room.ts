import * as THREE from 'three';
import type { AppState, StyleDef } from '../core/types';
import { box, pbr, plain } from './materials';

/** Piso, muro de fondo (acento), muro lateral, guardaescobas y retícula de 50 cm. */
export function buildRoom(s: AppState, st: StyleDef): THREE.Group {
  const R = s.room;
  const t = 0.12;
  const g = new THREE.Group();

  const floorKind = st.floor === 'planks' ? 'planks' : st.floor === 'rubber' ? 'rubber' : 'concrete';
  // Duela: la textura cubre 1,2 m × 1,2 m (6 tablas de 20 cm).
  const floorM = pbr(floorKind, st.floorC, { rep: [R.w / 1.2, R.l / 1.2], rough: 1, normal: floorKind === 'planks' ? 0.8 : 0.5, clearcoat: floorKind === 'planks' ? 0.15 : 0 });
  const fl = box(R.w, 0.05, R.l, floorM, 0, -0.025, 0, g);
  fl.castShadow = false;

  const wallM = pbr('plaster', st.wall, { rep: [R.l / 2, R.h / 2], rough: 1, normal: 0.6 });
  let backM: THREE.Material;
  if (st.accent === 'brick') backM = pbr('brick', '#9a5841', { rep: [R.w / 2.1, R.h / 1.05], rough: 1, normal: 1 });
  else if (st.accent === 'stone') backM = pbr('stone', '#a7a196', { rep: [R.w / 2.4, R.h / 1.6], rough: 1, normal: 0.8 });
  else if (st.accent === 'panel') backM = pbr('panel', '#3a3633', { rep: [R.w / 2.4, 1], rough: 1, normal: 1 });
  else backM = pbr('plaster', st.wall, { rep: [R.w / 2, R.h / 2], rough: 1, normal: 0.6 });

  const back = box(R.w + t, R.h, t, backM, -t / 2, R.h / 2, -R.l / 2 - t / 2, g);
  const left = box(t, R.h, R.l, wallM, -R.w / 2 - t / 2, R.h / 2, 0, g);
  back.castShadow = left.castShadow = false;

  // Guardaescobas de 8 cm con bisel.
  const skM = plain(st.key === 'motor' ? '#1b1b1a' : st.key === 'ladrillo' ? '#2a2928' : '#f3f0e8', { rough: 0.55 });
  box(R.w, 0.08, 0.014, skM, 0, 0.04, -R.l / 2 + 0.007, g);
  box(0.014, 0.08, R.l, skM, -R.w / 2 + 0.007, 0.04, 0, g);
  box(R.w, 0.006, 0.006, skM, 0, 0.083, -R.l / 2 + 0.01, g);
  box(0.006, 0.006, R.l, skM, -R.w / 2 + 0.01, 0.083, 0, g);

  // Canto superior de los muros para que se lea el corte.
  const cap = plain(st.key === 'motor' ? '#111110' : '#d8d3c8', { rough: 0.9 });
  box(R.w + t, 0.01, t, cap, -t / 2, R.h + 0.005, -R.l / 2 - t / 2, g);
  box(t, 0.01, R.l + t, cap, -R.w / 2 - t / 2, R.h + 0.005, -t / 2, g);

  // Retícula de 50 cm.
  const pts: THREE.Vector3[] = [];
  for (let x = -R.w / 2 + 0.5; x < R.w / 2 - 1e-6; x += 0.5) pts.push(new THREE.Vector3(x, 0.001, -R.l / 2), new THREE.Vector3(x, 0.001, R.l / 2));
  for (let z = -R.l / 2 + 0.5; z < R.l / 2 - 1e-6; z += 0.5) pts.push(new THREE.Vector3(-R.w / 2, 0.001, z), new THREE.Vector3(R.w / 2, 0.001, z));
  const dark = st.key === 'motor';
  const grid = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: dark ? 0xffffff : 0x000000, transparent: true, opacity: dark ? 0.06 : 0.07 }));
  grid.name = 'grid';
  g.add(grid);
  return g;
}
