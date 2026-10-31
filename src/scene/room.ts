import * as THREE from 'three';
import type { AccentKind, AppState, StyleDef } from '../core/types';
import { finishesOf, wallFinish } from '../data/styles';
import { box, glow, pbr, plain, repFor, type TexKind } from './materials';
import { CEILINGS } from '../data/styles';
import { product } from '../data/catalog';
import { PHOT } from './fixtures';
import { slatMesh } from './slats';
import { openingsOn, wallPieces, ZOCALO_H, zocaloRuns, type WallRect } from '../core/walls';
import { onWall, WALLS, wallFrame } from '../core/geometry';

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
    normal: wood ? 0.7 : fk === 'travertine' ? 0.6 : fk.startsWith('porc') ? 0.3 : 0.45,
    // Porcelanato satinado: refleja suave las luces y la ventana.
    clearcoat: wood ? 0.12 : fk === 'microcement' ? 0.2 : fk.startsWith('porc') ? 0.35 : 0,
  });
  const fl = box(R.w, 0.05, R.l, floorM, 0, -0.025, 0, g);
  fl.castShadow = false;
  fl.userData.surface = 'floor';

  // Pintura mate: en tonos oscuros el relieve del pañete se exagera, así que se suaviza.
  const darkWall = new THREE.Color(f.wallC).getHSL({ h: 0, s: 0, l: 0 }).l < 0.3;
  /** Material de un muro según su acabado, con la escala real de la textura en su largo. */
  const wallMat = (kind: AccentKind, c: string, len: number): THREE.Material => {
    const dark = new THREE.Color(c).getHSL({ h: 0, s: 0, l: 0 }).l < 0.3;
    switch (kind) {
      case 'brick': return pbr('brick', c, { rep: repFor('brick', len, R.h), rough: 1, normal: 0.8 });
      case 'stone': return pbr('stone', c, { rep: repFor('stone', len, R.h), rough: 1, normal: 0.6 });
      case 'ledge': return pbr('ledge', c, { rep: repFor('ledge', len, R.h), rough: 1, normal: 1 });
      case 'formwork': return pbr('formwork', c, { rep: repFor('formwork', len, R.h), rough: 1, normal: 0.6 });
      case 'panel': return pbr('panel', c, { rep: [len / 2.4, 1], rough: 1, normal: 1 });
      case 'travertine': return pbr('travertine', c, { rep: repFor('travertine', len, R.h), rough: 1, normal: 0.5 });
      case 'microcement': return pbr('microcement', c, { rep: repFor('microcement', len, R.h), rough: 1, normal: 0.4, clearcoat: 0.1 });
      case 'limewash': return pbr('limewash', c, { rep: repFor('limewash', len, R.h), rough: 1, normal: 0.6 });
      // Fieltro acústico detrás de los listones: fibra fina, sin relieve grueso.
      case 'slats': return pbr('felt', '#232120', { rep: [len * 4, R.h * 4], rough: 1, normal: 0.35 });
      default: return pbr('plaster', c, { rep: repFor('plaster', len, R.h), rough: 1, normal: dark ? 0.08 : 0.25 });
    }
  };

  /**
   * Cuatro muros, cada uno en tres versiones que la escena alterna según la cámara: completo,
   * cortado a WALL_CUT con el canto de corte, y transparente. Los muros nuevos (derecho y frontal)
   * no proyectan sombra, igual que los otros, para no tapar la luz que entra por la ventana.
   */
  const capC = darkWall ? '#cfc8bb' : '#2e2c29';
  const capM = plain(st.key === 'motor' ? '#111110' : '#d8d3c8', { rough: 0.9 });
  const cutM = plain(capC, { rough: 0.85 });
  const walls: Record<WallSide, THREE.Group> = {} as Record<WallSide, THREE.Group>;
  /** Hay vidrios por donde entra el sol: los muros y el techo proyectan sombra (invisibles para la cámara). */
  const daylight = s.items.some((i) => { const d = product(i.id); return d.kind === 'opening' && (d.style !== 'door' || i.id === 'op-puerta-v'); });
  const shadowM = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  if (daylight) {
    const roof = box(R.w + 0.4, 0.05, R.l + 0.4, shadowM, 0, R.h + 0.03, 0, g);
    roof.castShadow = true;
    roof.receiveShadow = false;
    roof.name = 'shadowproxy';
  }
  const wall = (side: WallSide, u0: number, u1: number, m: THREE.Material) => {
    const fr = wallFrame(R, side);
    const wg = new THREE.Group();
    wg.userData.wall = side;
    g.add(wg);
    const mk = (name: string) => { const p = new THREE.Group(); p.name = name; p.position.set(fr.o.x - (fr.n.x * t) / 2, 0, fr.o.z - (fr.n.z * t) / 2); p.rotation.y = fr.rotY; wg.add(p); return p; };
    const full = mk('full');
    const cut = mk('cut');
    const ghost = mk('ghost');
    const gm = (m as THREE.MeshPhysicalMaterial).clone();
    Object.assign(gm, { transparent: true, opacity: 0.16, depthWrite: false });
    // Pieza del muro con coordenadas de textura del muro completo: la escala no cambia por los vanos.
    const piece = (r: WallRect, mat: THREE.Material, parent: THREE.Object3D) => {
      const geo = new THREE.BoxGeometry(r.a1 - r.a0, r.y1 - r.y0, t);
      geo.translate((fr.sign * (r.a0 + r.a1)) / 2, (r.y0 + r.y1) / 2, 0);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (fr.sign * pos.getX(i) - u0) / (u1 - u0), pos.getY(i) / R.h);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = mat === shadowM;
      mesh.receiveShadow = mat !== gm && mat !== shadowM;
      parent.add(mesh);
    };
    const holes = openingsOn(s, side);
    // Con ventanas, una copia invisible del muro (con sus vanos) proyecta sombra aunque el muro
    // esté cortado para la cámara: el sol solo entra por los vidrios.
    let proxy: THREE.Group | null = null;
    if (daylight) { proxy = new THREE.Group(); proxy.name = 'shadowproxy'; proxy.position.copy(full.position); proxy.rotation.copy(full.rotation); g.add(proxy); }
    for (const r of wallPieces(u0, u1, R.h, holes)) { piece(r, m, full); piece(r, gm, ghost); if (proxy) piece(r, shadowM, proxy); }
    piece({ a0: u0, a1: u1, y0: R.h, y1: R.h + 0.01 }, capM, full);
    for (const r of wallPieces(u0, u1, WALL_CUT, holes)) {
      piece(r, m, cut);
      if (r.y1 >= WALL_CUT - 1e-6) piece({ ...r, y0: WALL_CUT, y1: WALL_CUT + 0.012 }, cutM, cut);
    }
    cut.visible = ghost.visible = false;
    walls[side] = full;
  };
  const range: Record<WallSide, [number, number]> = { back: [-R.w / 2 - t, R.w / 2 + t], left: [-R.l / 2, R.l / 2 + t], right: [-R.l / 2, R.l / 2 + t], front: [-R.w / 2, R.w / 2] };
  for (const side of WALLS) {
    const wf = wallFinish(s, side);
    const [u0, u1] = range[side];
    wall(side, u0, u1, wallMat(wf.kind, wf.color, u1 - u0));
  }

  // Listones de roble 45 × 20 mm cada 6,5 cm sobre fieltro, en los muros con ese acabado.
  for (const side of WALLS) {
    const wf = wallFinish(s, side);
    if (wf.kind !== 'slats') continue;
    const len = wallFrame(R, side).len;
    const sw = 0.045, gap = 0.02, depth = 0.02;
    const n = Math.floor(len / (sw + gap));
    const x0 = -((n - 1) * (sw + gap)) / 2;
    // Sin listones donde hay puertas o ventanas; roble macizo de AV Taller con veta real.
    const holes = openingsOn(s, side);
    const sign = wallFrame(R, side).sign;
    const xs: number[] = [];
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (sw + gap);
      if (!holes.some((h) => x > h.a0 - sw && x < h.a1 + sw)) xs.push(sign * x);
    }
    if (xs.length) walls[side].add(slatMesh(xs, sw, R.h, depth, 0, t / 2 + depth / 2, wf.color));
  }

  // Zócalo de 8 cm con bisel, cortado donde un panel arranca desde el piso.
  const skM = plain(st.key === 'motor' ? '#1b1b1a' : st.key === 'ladrillo' ? '#2a2928' : st.key === 'moody' ? '#262b27' : '#f3f0e8', { rough: 0.55 });
  for (const side of WALLS) {
    const fr = wallFrame(R, side);
    for (const [a0, a1] of zocaloRuns(s, side)) {
      const zg = new THREE.Group();
      const c = onWall(fr, (a0 + a1) / 2, 0);
      zg.position.set(c.x, 0, c.z);
      zg.rotation.y = fr.rotY;
      g.add(zg);
      box(a1 - a0, ZOCALO_H, 0.014, skM, 0, ZOCALO_H / 2, 0.007, zg);
      box(a1 - a0, 0.006, 0.006, skM, 0, ZOCALO_H + 0.003, 0.01, zg);
    }
  }

  // Techo: liso, listones de madera, concreto a la vista o cielo con buña y luz indirecta.
  // La escena lo muestra solo cuando la cámara está bajo él (vista del usuario, recorrido o muy cerca).
  const ceil = new THREE.Group();
  ceil.name = 'ceiling';
  ceil.userData.surface = 'ceiling';
  g.add(ceil);
  const ck = s.ceiling ?? 'liso';
  const slab = (m: THREE.Material, y = R.h) => { const b = box(R.w, 0.06, R.l, m, 0, y + 0.03, 0, ceil); b.castShadow = false; return b; };
  if (ck === 'concreto') slab(pbr('concrete', s.ceilingTone ?? '#9c9890', { rep: repFor('concrete', R.w, R.l), rough: 1, normal: 0.7 }));
  else if (ck === 'madera') {
    slab(plain('#2a2826', { rough: 1 }));
    // Listones de 9 cm con junta de 1,5 cm, a lo largo del cuarto.
    const sw = 0.09, gap = 0.015;
    const n = Math.floor(R.w / (sw + gap));
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(sw, 0.02, R.l - 0.02), pbr('wood', s.ceilingTone ?? st.wood, { rep: [0.2, R.l / 1.2], rot: Math.PI / 2, rough: 1, normal: 0.6, clearcoat: 0.1 }), n);
    const m4 = new THREE.Matrix4();
    const x0 = -((n - 1) * (sw + gap)) / 2;
    for (let i = 0; i < n; i++) { m4.makeTranslation(x0 + i * (sw + gap), R.h - 0.01, 0); inst.setMatrixAt(i, m4); }
    inst.receiveShadow = true;
    ceil.add(inst);
  } else {
    const white = plain(s.ceilingTone ?? '#f4f2ec', { rough: 0.9 });
    if (ck === 'buna') {
      // Cielo falso 12 cm más bajo, separado 10 cm de los muros; en la buña, la tira de luz.
      const drop = CEILINGS.buna.drop, gapW = 0.1;
      slab(white);
      box(R.w - 2 * gapW, drop, R.l - 2 * gapW, white, 0, R.h - drop / 2, 0, ceil).castShadow = false;
      const led = glow('#ffd9ad', 2.2);
      for (const [w, l, x, z] of [[R.w - 2 * gapW, 0.012, 0, -R.l / 2 + gapW + 0.006], [R.w - 2 * gapW, 0.012, 0, R.l / 2 - gapW - 0.006], [0.012, R.l - 2 * gapW, -R.w / 2 + gapW + 0.006, 0], [0.012, R.l - 2 * gapW, R.w / 2 - gapW - 0.006, 0]] as number[][])
        box(w, 0.01, l, led, x, R.h - 0.015, z, ceil);
      // Luz rasante sobre los muros, desde la buña.
      const lmM = CEILINGS.buna.coveLm;
      for (const side of WALLS) {
        const fr = wallFrame(R, side);
        const c = onWall(fr, 0, gapW / 2);
        const l = new THREE.RectAreaLight(0xffd9ad, ((lmM * fr.len) / (Math.PI * fr.len * 0.05)) * PHOT, fr.len, 0.05);
        l.position.set(c.x, R.h - drop - 0.01, c.z);
        l.rotation.x = -Math.PI / 2;
        ceil.add(l);
      }
    } else slab(white);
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
