import * as THREE from 'three';
import type { AppState, StyleDef } from '../core/types';
import { finishesOf } from '../data/styles';
import { box, pbr, plain, repFor, type TexKind } from './materials';
import { ZOCALO_H, zocaloRuns } from '../core/walls';

/** Piso, muro de fondo (acento), muro lateral, guardaescobas y retícula de 50 cm. */
export function buildRoom(s: AppState, st: StyleDef): THREE.Group {
  const R = s.room;
  const t = 0.12;
  const g = new THREE.Group();

  const f = finishesOf(s);

  // Piso: cada acabado con su escala real, rugosidad y laca.
  const fk: TexKind = f.floor;
  const wood = fk === 'planks' || fk === 'chevron';
  const floorM = pbr(fk, f.floorC, {
    rep: repFor(fk, R.w, R.l), rough: 1,
    normal: wood ? 0.7 : fk === 'travertine' ? 0.6 : 0.45,
    clearcoat: wood ? 0.12 : fk === 'microcement' ? 0.2 : 0,
  });
  const fl = box(R.w, 0.05, R.l, floorM, 0, -0.025, 0, g);
  fl.castShadow = false;

  const sideKind: TexKind = f.accent === 'limewash' ? 'limewash' : 'plaster';
  // Pintura mate: en tonos oscuros el relieve del pañete se exagera, así que se suaviza.
  const darkWall = new THREE.Color(f.wallC).getHSL({ h: 0, s: 0, l: 0 }).l < 0.3;
  const wallM = pbr(sideKind, f.wallC, { rep: repFor(sideKind, R.l, R.h), rough: 1, normal: sideKind === 'plaster' ? (darkWall ? 0.08 : 0.25) : 0.5 });
  let backM: THREE.Material;
  switch (f.accent) {
    case 'brick': backM = pbr('brick', f.accentC, { rep: repFor('brick', R.w, R.h), rough: 1, normal: 1 }); break;
    case 'stone': backM = pbr('stone', f.accentC, { rep: repFor('stone', R.w, R.h), rough: 1, normal: 0.9 }); break;
    case 'panel': backM = pbr('panel', f.accentC, { rep: [R.w / 2.4, 1], rough: 1, normal: 1 }); break;
    case 'travertine': backM = pbr('travertine', f.accentC, { rep: repFor('travertine', R.w, R.h), rough: 1, normal: 0.6 }); break;
    case 'microcement': backM = pbr('microcement', f.accentC, { rep: repFor('microcement', R.w, R.h), rough: 1, normal: 0.5, clearcoat: 0.1 }); break;
    case 'limewash': backM = pbr('limewash', f.accentC, { rep: repFor('limewash', R.w, R.h), rough: 1, normal: 0.6 }); break;
    case 'slats': backM = pbr('felt', '#2a2826', { rep: [R.w, R.h], rough: 1 }); break;
    default: backM = pbr('plaster', f.wallC, { rep: repFor('plaster', R.w, R.h), rough: 1, normal: darkWall ? 0.08 : 0.25 });
  }

  const back = box(R.w + t, R.h, t, backM, -t / 2, R.h / 2, -R.l / 2 - t / 2, g);
  const left = box(t, R.h, R.l, wallM, -R.w / 2 - t / 2, R.h / 2, 0, g);
  back.castShadow = left.castShadow = false;

  if (f.accent === 'slats') {
    // Muro completo de listones de roble 45 × 20 mm cada 6,5 cm sobre fieltro oscuro.
    const sw = 0.045, gap = 0.02, depth = 0.02;
    const n = Math.floor(R.w / (sw + gap));
    const geo = new THREE.BoxGeometry(sw, R.h, depth);
    const mat = pbr('wood', f.accentC, { rep: [0.15, R.h / 1.2], rot: Math.PI / 2, rough: 1, normal: 0.6, clearcoat: 0.1 });
    const inst = new THREE.InstancedMesh(geo, mat, n);
    const m4 = new THREE.Matrix4();
    const x0 = -((n - 1) * (sw + gap)) / 2;
    for (let i = 0; i < n; i++) { m4.makeTranslation(x0 + i * (sw + gap), R.h / 2, -R.l / 2 + depth / 2); inst.setMatrixAt(i, m4); }
    inst.receiveShadow = true;
    inst.castShadow = false;
    g.add(inst);
  }

  // Zócalo de 8 cm con bisel, cortado donde un panel arranca desde el piso.
  const skM = plain(st.key === 'motor' ? '#1b1b1a' : st.key === 'ladrillo' ? '#2a2928' : st.key === 'moody' ? '#262b27' : '#f3f0e8', { rough: 0.55 });
  for (const [a0, a1] of zocaloRuns(s, 'back')) {
    const L = a1 - a0, c = (a0 + a1) / 2;
    box(L, ZOCALO_H, 0.014, skM, c, ZOCALO_H / 2, -R.l / 2 + 0.007, g);
    box(L, 0.006, 0.006, skM, c, ZOCALO_H + 0.003, -R.l / 2 + 0.01, g);
  }
  for (const [a0, a1] of zocaloRuns(s, 'left')) {
    const L = a1 - a0, c = (a0 + a1) / 2;
    box(0.014, ZOCALO_H, L, skM, -R.w / 2 + 0.007, ZOCALO_H / 2, c, g);
    box(0.006, 0.006, L, skM, -R.w / 2 + 0.01, ZOCALO_H + 0.003, c, g);
  }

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
