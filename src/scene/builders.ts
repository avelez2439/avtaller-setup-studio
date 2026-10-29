import * as THREE from 'three';
import { product } from '../data/catalog';
import { screenWidth } from '../core/rules';
import type { AppState, Placed, Product, StyleDef } from '../core/types';
import { box, canvasTex, cyl, glow, mat, screenTex } from './materials';

/** Cada grupo seleccionable lleva el uid del objeto en userData. */
function group(uid: number, parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  g.userData.uid = uid;
  parent.add(g);
  return g;
}

export function buildRoom(s: AppState, st: StyleDef): THREE.Group {
  const R = s.room;
  const t = 0.08;
  const g = new THREE.Group();
  const floorT = canvasTex(st.floor === 'planks' ? 'planks' : 'noise', st.floorC, R.w / 1.6, R.l / 1.6);
  const fl = new THREE.Mesh(new THREE.BoxGeometry(R.w, 0.04, R.l), new THREE.MeshStandardMaterial({ map: floorT, roughness: st.floor === 'rubber' ? 0.95 : 0.6 }));
  fl.position.y = -0.02;
  fl.receiveShadow = true;
  g.add(fl);

  let backMat: THREE.Material;
  if (st.accent) {
    const base = st.accent === 'brick' ? '#9a5841' : st.accent === 'stone' ? '#a39d92' : '#353533';
    const sc = st.accent === 'brick' ? 1.3 : 1.6;
    backMat = new THREE.MeshStandardMaterial({ map: canvasTex(st.accent, base, R.w / sc, R.h / sc), roughness: 0.9 });
  } else backMat = mat(st.wall, { roughness: 0.92 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(R.w + t, R.h, t), backMat);
  back.position.set(-t / 2, R.h / 2, -R.l / 2 - t / 2);
  back.receiveShadow = true;
  g.add(back);
  const left = new THREE.Mesh(new THREE.BoxGeometry(t, R.h, R.l), mat(st.wall, { roughness: 0.92 }));
  left.position.set(-R.w / 2 - t / 2, R.h / 2, 0);
  left.receiveShadow = true;
  g.add(left);

  const sk = mat(st.key === 'motor' ? '#1b1b1a' : '#f4f1ea');
  box(R.w, 0.08, 0.015, sk, 0, 0.04, -R.l / 2 + 0.008, g);
  box(0.015, 0.08, R.l, sk, -R.w / 2 + 0.008, 0.04, 0, g);

  // Retícula de 50 cm en el piso.
  const pts: THREE.Vector3[] = [];
  for (let x = -R.w / 2 + 0.5; x < R.w / 2; x += 0.5) pts.push(new THREE.Vector3(x, 0.002, -R.l / 2), new THREE.Vector3(x, 0.002, R.l / 2));
  for (let z = -R.l / 2 + 0.5; z < R.l / 2; z += 0.5) pts.push(new THREE.Vector3(-R.w / 2, 0.002, z), new THREE.Vector3(R.w / 2, 0.002, z));
  const dark = st.key === 'motor';
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: dark ? 0x3a3a37 : 0x000000, transparent: true, opacity: dark ? 0.5 : 0.08 })));
  return g;
}

function monitor(d: Product, g: THREE.Object3D, x: number, y: number, z: number, ang: number) {
  const wM = screenWidth(d);
  const ar = d.ar ?? 16 / 9;
  const hM = ((d.diag ?? 27) * 0.0254) / Math.sqrt(1 + ar * ar);
  const p = new THREE.Group();
  p.position.set(x, y, z);
  p.rotation.y = ang;
  g.add(p);
  box(wM + 0.02, hM + 0.02, 0.035, mat('#1a1a19', { roughness: 0.4 }), 0, 0, 0, p);
  const tex = screenTex();
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM),
    new THREE.MeshStandardMaterial({ map: tex, emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.6, roughness: 0.3 }));
  scr.position.z = 0.019;
  p.add(scr);
  return { wM, hM };
}

export function buildFloorItem(it: Placed, parent: THREE.Object3D, st: StyleDef): THREE.Group {
  const d = product(it.id);
  const g = group(it.uid, parent);
  const wood = mat(st.wood, { roughness: 0.55 });
  const metal = mat(st.metal, { roughness: 0.45, metalness: 0.4 });
  const fab = mat(st.fabric, { roughness: 0.95 });
  const alu = mat('#a9adb0', { roughness: 0.35, metalness: 0.7 });
  const D = d.dims ?? [0, 0, 0];
  const avt = d.brand === 'AV Taller';

  switch (d.kind) {
    case 'desk': {
      const top = avt ? 0.04 : 0.025;
      box(D[0], top, D[1], avt ? wood : mat(d.brand === 'UPLIFT' ? st.wood : '#d9d4c8', { roughness: 0.5 }), 0, D[2] - top / 2, 0, g);
      if (avt) {
        box(0.05, D[2] - top, D[1] - 0.04, wood, -D[0] / 2 + 0.05, (D[2] - top) / 2, 0, g);
        box(0.05, D[2] - top, D[1] - 0.04, wood, D[0] / 2 - 0.05, (D[2] - top) / 2, 0, g);
        box(D[0] - 0.1, 0.12, 0.02, wood, 0, D[2] - 0.1, -D[1] / 2 + 0.06, g);
      } else {
        for (const sgn of [-1, 1]) {
          box(0.07, D[2] - 0.05, 0.07, metal, sgn * (D[0] / 2 - 0.15), (D[2] - 0.05) / 2, 0, g);
          box(0.07, 0.03, D[1] - 0.05, metal, sgn * (D[0] / 2 - 0.15), 0.015, 0, g);
        }
        box(D[0] - 0.3, 0.05, 0.05, metal, 0, D[2] - 0.06, 0, g);
      }
      break;
    }
    case 'cockpit': {
      const [W, , ] = D;
      const L = D[1];
      const fr = avt ? alu : metal;
      for (const sgn of [-1, 1]) box(0.06, 0.06, L, fr, sgn * (W / 2 - 0.03), 0.03, 0, g);
      box(W, 0.06, 0.06, fr, 0, 0.03, -L / 2 + 0.03, g);
      box(W, 0.06, 0.06, fr, 0, 0.03, L / 2 - 0.03, g);
      if (avt) box(W - 0.12, 0.03, L * 0.45, wood, 0, 0.075, L * 0.22, g);
      const seat = avt ? mat('#2a2522', { roughness: 0.8 }) : fab;
      box(0.5, 0.1, 0.48, seat, 0, 0.3, L / 2 - 0.36, g);
      box(0.5, 0.62, 0.1, seat, 0, 0.62, L / 2 - 0.12, g).rotation.x = -0.35;
      box(0.06, 0.25, 0.3, seat, -0.22, 0.4, L / 2 - 0.33, g);
      box(0.06, 0.25, 0.3, seat, 0.22, 0.4, L / 2 - 0.33, g);
      box(0.3, 0.2, 0.3, fr, 0, 0.16, L / 2 - 0.36, g);
      box(W - 0.06, 0.06, 0.06, fr, 0, 0.62, -L / 2 + 0.32, g);
      for (const sgn of [-1, 1]) box(0.06, 0.6, 0.06, fr, sgn * (W / 2 - 0.06), 0.32, -L / 2 + 0.32, g);
      box(0.3, 0.03, 0.25, avt ? wood : fr, 0, 0.66, -L / 2 + 0.36, g);
      box(0.13, 0.13, 0.22, mat('#111110'), 0, 0.74, -L / 2 + 0.42, g);
      const wh = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 10, 36), mat('#151514', { roughness: 0.6 }));
      wh.position.set(0, 0.8, -L / 2 + 0.55);
      wh.rotation.x = 0.25;
      wh.castShadow = true;
      g.add(wh);
      box(0.42, 0.03, 0.3, fr, 0, 0.16, -L / 2 + 0.2, g);
      for (const px of [-0.1, 0, 0.1]) box(0.05, 0.15, 0.03, alu, px, 0.24, -L / 2 + 0.22, g);
      break;
    }
    case 'chair': {
      const prem = d.tier === 'Premium';
      const sm = prem ? mat(st.key === 'minimal' ? '#3b3b39' : '#232322', { roughness: 0.8 }) : fab;
      cyl(0.025, 0.025, 0.4, metal, 0, 0.25, 0, g);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        box(0.32, 0.03, 0.04, metal, Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15, g).rotation.y = -a;
      }
      box(0.5, 0.07, 0.48, sm, 0, 0.47, 0.02, g);
      box(0.48, 0.56, 0.05, sm, 0, 0.82, 0.27, g).rotation.x = 0.12;
      for (const sgn of [-1, 1]) {
        box(0.04, 0.22, 0.04, metal, sgn * 0.26, 0.6, 0.05, g);
        box(0.07, 0.03, 0.24, mat('#1f1f1e'), sgn * 0.26, 0.71, 0.05, g);
      }
      if (D[2] > 1.1) box(0.3, 0.16, 0.06, sm, 0, 1.18, 0.32, g);
      break;
    }
    case 'shelf': {
      const [W, Dp, H] = D;
      const m = d.style === 'lib' ? mat('#5b3a26', { roughness: 0.55 }) : mat(st.key === 'motor' ? '#232322' : '#f2efe8', { roughness: 0.6 });
      box(W, 0.03, Dp, m, 0, 0.015, 0, g);
      box(W, 0.03, Dp, m, 0, H - 0.015, 0, g);
      box(0.03, H, Dp, m, -W / 2 + 0.015, H / 2, 0, g);
      box(0.03, H, Dp, m, W / 2 - 0.015, H / 2, 0, g);
      box(W, H, 0.015, m, 0, H / 2, -Dp / 2 + 0.008, g);
      const rows = d.style === 'lib' ? 6 : 4;
      const cols = d.style === 'lib' ? 3 : 2;
      for (let r = 1; r < rows; r++) box(W - 0.04, 0.025, Dp - 0.02, m, 0, (r * H) / rows, 0, g);
      for (let c = 1; c < cols; c++) box(0.025, H - 0.04, Dp - 0.02, m, -W / 2 + (c * W) / cols, H / 2, 0, g);
      const bc = ['#8e5b3e', '#3f5b73', '#7a7f5c', '#c9b79a', '#2f2f2d'];
      let k = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if ((r + c) % 3 === 2) continue;
        const cw = W / cols - 0.06;
        let bx = -W / 2 + (c * W) / cols + 0.04;
        const n = 3 + ((r * cols + c) % 4);
        for (let b = 0; b < n; b++) {
          const bw = cw / (n + 1);
          box(bw * 0.85, (H / rows) * 0.62, Dp * 0.6, mat(bc[k++ % 5], { roughness: 0.8 }), bx + bw / 2, (r * H) / rows + 0.03 + (H / rows) * 0.31, 0.02, g);
          bx += bw;
        }
      }
      if (d.style === 'lib') { const l = new THREE.PointLight(0xffd29a, 1.2, 2.5); l.position.set(0, H - 0.2, 0.2); g.add(l); }
      break;
    }
    case 'tower':
      box(D[0], D[2], D[1], mat('#161615', { roughness: 0.4, metalness: 0.3 }), 0, D[2] / 2, 0, g);
      box(0.01, D[2] * 0.8, 0.02, glow(st.led, 1.2), D[0] / 2, D[2] / 2, D[1] / 2 - 0.03, g);
      break;
    case 'ups':
      box(D[0], D[2], D[1], mat('#1d1d1c', { roughness: 0.5 }), 0, D[2] / 2, 0, g);
      break;
    case 'lamp': {
      cyl(0.14, 0.16, 0.03, metal, 0, 0.015, 0, g);
      cyl(0.012, 0.012, D[2] - 0.25, metal, 0, (D[2] - 0.25) / 2, 0, g);
      cyl(0.2, 0.12, 0.25, mat('#f0e6d4', { roughness: 0.9, emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 0.35 }), 0, D[2] - 0.12, 0, g, 28).castShadow = false;
      const l = new THREE.PointLight(0xffd6a0, 4, 6);
      l.position.set(0, D[2] - 0.05, 0);
      g.add(l);
      break;
    }
    case 'acport':
      box(D[0], D[2], D[1], mat('#f1f0ec', { roughness: 0.5 }), 0, D[2] / 2, 0, g);
      box(D[0] * 0.8, 0.06, 0.01, mat('#2a2a28'), 0, D[2] - 0.08, D[1] / 2 + 0.002, g);
      break;
    case 'fan':
      cyl(0.14, 0.15, 0.03, mat('#e8e6df'), 0, 0.015, 0, g);
      cyl(0.11, 0.11, D[2] - 0.05, mat('#efeee9', { roughness: 0.6 }), 0, D[2] / 2 + 0.02, 0, g);
      break;
    case 'rug': {
      const outer = st.key === 'motor' ? '#3a3936' : st.key === 'ladrillo' ? '#6f6a60' : '#cfc4b1';
      const inner = st.key === 'motor' ? '#2c2b29' : st.key === 'ladrillo' ? '#5d584f' : '#bdb09a';
      const a = new THREE.Mesh(new THREE.BoxGeometry(D[0], 0.012, D[1]), mat(outer, { roughness: 1 }));
      a.position.y = 0.006; a.receiveShadow = true; g.add(a);
      const b = new THREE.Mesh(new THREE.BoxGeometry(D[0] - 0.16, 0.013, D[1] - 0.16), mat(inner, { roughness: 1 }));
      b.position.y = 0.007; b.receiveShadow = true; g.add(b);
      break;
    }
    default:
      break;
  }
  return g;
}

export function buildWallItem(s: AppState, it: Placed, parent: THREE.Object3D, st: StyleDef): THREE.Group {
  const d = product(it.id);
  const R = s.room;
  const g = group(it.uid, parent);
  const along = it.wall === 'back' ? R.w : R.l;
  if (it.wall === 'back') g.position.set(0, 0, -R.l / 2);
  else { g.position.set(-R.w / 2, 0, 0); g.rotation.y = Math.PI / 2; }
  const inner = new THREE.Group();
  inner.name = 'inner';
  g.add(inner);
  inner.position.x = it.wall === 'back' ? (it.w ?? 0) : -(it.w ?? 0);

  if (d.kind === 'panel') {
    const pw = Math.min(d.pw ?? 1, along - 0.2);
    const ph = Math.min(d.ph ?? 2, R.h - 0.15);
    const y0 = Math.max(0.12, (R.h - ph) / 2 + 0.05);
    if (d.style === 'slat') {
      box(pw, ph, 0.012, mat('#262524', { roughness: 1 }), 0, y0 + ph / 2, 0.006, inner);
      const sw = 0.027, gap = 0.013;
      const n = Math.floor(pw / (sw + gap));
      const sm = d.brand === 'AV Taller' ? mat(st.key === 'motor' ? '#6b4a33' : '#b48558', { roughness: 0.55 }) : mat('#9c7650', { roughness: 0.6 });
      for (let i = 0; i < n; i++) box(sw, ph, 0.02, sm, -pw / 2 + gap + i * (sw + gap) + sw / 2, y0 + ph / 2, 0.022, inner);
    } else {
      const cols = Math.max(1, Math.round(pw / 0.3));
      const rows = Math.max(1, Math.round(ph / 0.3));
      const a = mat(st.key === 'motor' ? '#d97757' : '#3d3c39', { roughness: 1 });
      const b = mat('#2b2a28', { roughness: 1 });
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) box(0.29, 0.29, 0.05, (r + c) % 2 ? a : b, -pw / 2 + c * 0.3 + 0.15, y0 + r * 0.3 + 0.15, 0.025, inner);
    }
    it.len = pw;
  } else if (d.kind === 'split') {
    box(d.pw ?? 0.8, d.ph ?? 0.28, 0.2, mat('#f4f3ef', { roughness: 0.4 }), 0, R.h - 0.32, 0.1, inner);
    box((d.pw ?? 0.8) * 0.9, 0.02, 0.02, mat('#d7d5ce'), 0, R.h - 0.44, 0.2, inner);
    it.len = d.pw;
  } else if (d.kind === 'led') {
    inner.position.x = 0;
    const c = new THREE.Color(st.led);
    box(along - 0.06, 0.02, 0.02, glow(st.led, 2.2), 0, R.h - 0.06, 0.03, inner);
    for (const [px, i] of [[0, 3], [along / 3, 2], [-along / 3, 2]] as [number, number][]) {
      const pl = new THREE.PointLight(c, i, 4.5);
      pl.position.set(px, R.h - 0.25, 0.35);
      inner.add(pl);
    }
    it.len = along;
  } else if (d.kind === 'molding') {
    inner.position.x = 0;
    const pm = mat(st.key === 'motor' ? '#232322' : st.key === 'ladrillo' ? '#e3ddd2' : st.wall, { roughness: 0.8 });
    const hh = 1.0;
    box(along - 0.04, hh, 0.012, pm, 0, hh / 2, 0.006, inner);
    box(along - 0.04, 0.04, 0.03, pm, 0, hh, 0.015, inner);
    const n = Math.max(2, Math.round(along / 0.7));
    const pwd = (along - 0.1) / n;
    for (let i = 0; i < n; i++) {
      const cx = -along / 2 + 0.05 + pwd * (i + 0.5);
      const fw = pwd - 0.14;
      for (const a of [[fw, 0.02, 0, 0.22], [fw, 0.02, 0, hh - 0.2], [0.02, hh - 0.42, -fw / 2, hh / 2 + 0.01], [0.02, hh - 0.42, fw / 2, hh / 2 + 0.01]])
        box(a[0], a[1], 0.018, pm, cx + a[2], a[3], 0.02, inner);
    }
    it.len = along;
  }
  return g;
}

export function buildCeilingItem(s: AppState, it: Placed, parent: THREE.Object3D): THREE.Group {
  const g = group(it.uid, parent);
  const h = s.room.h;
  box(0.6, 0.02, 0.6, glow('#fff3e2', 0.9), 0, h - 0.01, 0, g);
  const l = new THREE.PointLight(0xfff1de, 6, 9);
  l.position.set(0, h - 0.15, 0);
  g.add(l);
  return g;
}

/** Pantallas y accesorios sobre el escritorio o frente al cockpit (coordenadas locales del anfitrión). */
export function attachToHost(s: AppState, host: Placed, hostG: THREE.Object3D, st: StyleDef): void {
  const hd = product(host.id);
  const D = hd.dims ?? [1, 1, 1];
  const att = s.items.filter((i) => product(i.id).mount === 'desk');
  const mons = att.filter((i) => product(i.id).kind === 'monitor');
  const arms = att.filter((i) => product(i.id).kind === 'arm');
  const metal = mat(st.metal, { roughness: 0.45, metalness: 0.4 });
  const isDesk = hd.kind === 'desk';
  const top = isDesk ? D[2] : 0;
  const zc = isDesk ? -D[1] / 2 + 0.2 : -D[1] / 2 - 0.18;

  const panels: { m: Placed; d: Product; wM: number; k: number }[] = [];
  mons.forEach((m) => { const d = product(m.id); for (let k = 0; k < (d.n ?? 1); k++) panels.push({ m, d, wM: screenWidth(d), k }); });
  const totalW = panels.reduce((t, p) => t + p.wM + 0.02, 0);

  let x = -totalW / 2;
  let screenTop = 0;
  const groups = new Map<number, THREE.Group>();
  for (const p of panels) {
    if (!groups.has(p.m.uid)) groups.set(p.m.uid, group(p.m.uid, hostG));
    const g = groups.get(p.m.uid) as THREE.Group;
    const ar = p.d.ar ?? 16 / 9;
    const hM = ((p.d.diag ?? 27) * 0.0254) / Math.sqrt(1 + ar * ar);
    const cy = isDesk ? top + (arms.length ? 0.24 : 0.12) + hM / 2 : 1.0;
    let cx = x + p.wM / 2;
    let cz = zc;
    let ang = 0;
    if ((p.d.n ?? 1) === 3) {
      const c = p.wM / 2 + 0.01;
      const a = 0.52;
      if (p.k === 0) { ang = a; cx = -c - Math.cos(a) * c; cz = zc + Math.sin(a) * c; }
      else if (p.k === 1) { cx = 0; cz = zc; }
      else { ang = -a; cx = c + Math.cos(a) * c; cz = zc + Math.sin(a) * c; }
    }
    monitor(p.d, g, cx, cy, cz, ang);
    screenTop = Math.max(screenTop, cy + hM / 2);
    if (!arms.length || !isDesk) {
      if (isDesk) {
        cyl(0.015, 0.02, cy - top - hM / 2 + 0.02, metal, cx, top + (cy - top - hM / 2) / 2, cz - 0.03, g);
        box(0.22, 0.012, 0.16, metal, cx, top + 0.006, cz - 0.01, g);
      } else {
        const sm = mat('#1b1b1a', { metalness: 0.4, roughness: 0.4 });
        box(0.04, cy, 0.04, sm, cx, cy / 2, cz - 0.06, g);
        box(0.4, 0.03, 0.3, sm, cx, 0.015, cz - 0.06, g);
      }
    }
    x += p.wM + 0.02;
  }

  arms.forEach((a, i) => {
    const g = group(a.uid, hostG);
    const ax = arms.length === 1 ? 0 : i ? 0.35 : -0.35;
    cyl(0.02, 0.02, 0.5, metal, ax, top + 0.25, -D[1] / 2 + 0.06, g);
    box(0.08, 0.05, 0.1, metal, ax, top + 0.02, -D[1] / 2 + 0.06, g);
    box(Math.max(0.3, totalW * 0.4), 0.03, 0.04, metal, ax * 0.6, top + 0.42, -D[1] / 2 + 0.12, g);
  });

  const st0 = screenTop || top + 0.5;
  for (const a of att) {
    const d = product(a.id);
    if (d.kind === 'monitor' || d.kind === 'arm') continue;
    const g = group(a.uid, hostG);
    if (d.kind === 'speaker') {
      const sz = d.sz ?? 0.1;
      const sx = Math.min((totalW || 0.6) / 2 + sz / 2 + 0.06, isDesk ? D[0] / 2 - sz / 2 - 0.03 : 0.7);
      for (const k of [-1, 1]) {
        box(sz, sz * 1.6, sz * 1.1, mat(d.brand === 'KEF' ? '#ece9e1' : '#1c1c1b', { roughness: 0.5 }), k * sx, (isDesk ? top : 0.75) + sz * 0.8, zc + 0.04, g);
        if (!isDesk) cyl(0.015, 0.015, 0.75, metal, k * sx, 0.375, zc + 0.04, g);
      }
    } else if (d.kind === 'lightbar') {
      box(Math.min(0.5, totalW * 0.6 || 0.45), 0.025, 0.03, mat('#2a2a28', { metalness: 0.5, roughness: 0.3 }), 0, st0 + 0.03, zc + 0.01, g);
      const l = new THREE.SpotLight(0xfff4e6, 4, 2, 0.9, 0.6);
      l.position.set(0, st0 + 0.02, zc + 0.05);
      l.target.position.set(0, top, zc + 0.35);
      g.add(l);
      g.add(l.target);
    } else if (d.kind === 'cam') {
      box(0.09, 0.03, 0.03, mat('#111110'), 0.3, st0 + 0.02, zc + 0.01, g);
    } else if (d.kind === 'mic') {
      const mx = isDesk ? D[0] / 2 - 0.15 : 0.38;
      const base = isDesk ? top : 0.5;
      cyl(0.012, 0.012, 0.35, metal, mx, base + 0.17, isDesk ? -0.05 : 0.1, g);
      cyl(0.025, 0.025, 0.12, mat('#1c1c1b'), mx - 0.1, base + 0.33, isDesk ? 0.05 : 0.1, g).rotation.z = 1.2;
    } else if (d.kind === 'tray') {
      box(isDesk ? D[0] * 0.6 : 0.4, 0.06, 0.1, mat('#2a2a28'), 0, isDesk ? top - 0.12 : 0.1, isDesk ? -D[1] / 2 + 0.1 : 0, g);
    }
  }
}
