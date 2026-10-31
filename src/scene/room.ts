import * as THREE from 'three';
import type { AppState, StyleDef } from '../core/types';
import { finishesOf } from '../data/styles';
import { box, pbr, plain, repFor, type TexKind } from './materials';
import { ZOCALO_H, zocaloRuns } from '../core/walls';

export type WallSide = 'back' | 'left' | 'right' | 'front';
/** Altura del muro cortado cuando queda entre la cámara y el espacio (m). */
export const WALL_CUT = 0.3;

/** Piso, cuatro muros (el de fondo con su acabado), zócalo y retícula de 50 cm. */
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

  /**
   * Cuatro muros, cada uno en tres versiones que la escena alterna según la cámara: completo,
   * cortado a WALL_CUT con el canto de corte, y transparente. Los muros nuevos (derecho y frontal)
   * no proyectan sombra, igual que los otros, para no tapar la luz que entra por la ventana.
   */
  const capC = darkWall ? '#cfc8bb' : '#2e2c29';
  const capM = plain(st.key === 'motor' ? '#111110' : '#d8d3c8', { rough: 0.9 });
  const cutM = plain(capC, { rough: 0.85 });
  const walls: Record<WallSide, THREE.Group> = {} as Record<WallSide, THREE.Group>;
  const wall = (side: WallSide, sx: number, sz: number, cx: number, cz: number, m: THREE.Material) => {
    const wg = new THREE.Group();
    wg.userData.wall = side;
    g.add(wg);
    const full = new THREE.Group();
    full.name = 'full';
    const cut = new THREE.Group();
    cut.name = 'cut';
    const ghost = new THREE.Group();
    ghost.name = 'ghost';
    wg.add(full, cut, ghost);
    box(sx, R.h, sz, m, cx, R.h / 2, cz, full).castShadow = false;
    box(sx, 0.01, sz, capM, cx, R.h + 0.005, cz, full).castShadow = false;
    box(sx, WALL_CUT, sz, m, cx, WALL_CUT / 2, cz, cut).castShadow = false;
    box(sx, 0.012, sz, cutM, cx, WALL_CUT + 0.006, cz, cut).castShadow = false;
    const gm = (m as THREE.MeshPhysicalMaterial).clone();
    Object.assign(gm, { transparent: true, opacity: 0.16, depthWrite: false });
    const gh = box(sx, R.h, sz, gm, cx, R.h / 2, cz, ghost);
    gh.castShadow = gh.receiveShadow = false;
    cut.visible = ghost.visible = false;
    walls[side] = full;
  };
  wall('back', R.w + 2 * t, t, 0, -R.l / 2 - t / 2, backM);
  wall('left', t, R.l + t, -R.w / 2 - t / 2, t / 2, wallM);
  wall('right', t, R.l + t, R.w / 2 + t / 2, t / 2, wallM);
  wall('front', R.w, t, 0, R.l / 2 + t / 2, wallM);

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
    walls.back.add(inst);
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

  if (!s.noZocalo) {
    box(0.014, ZOCALO_H, R.l, skM, R.w / 2 - 0.007, ZOCALO_H / 2, 0, g);
    box(R.w, ZOCALO_H, 0.014, skM, 0, ZOCALO_H / 2, R.l / 2 - 0.007, g);
  }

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
