import * as THREE from 'three';
import { product } from '../data/catalog';
import type { Rig } from '../core/rig';
import type { AppState, Placed, Product, StyleDef } from '../core/types';
import { box, cyl, glow, pbr, plain, rbox, screenTex, sphere, tube } from './materials';
import { group, M } from './models';
import { buildDeskAcc } from './desk';
import { panelBox } from '../core/walls';

/**
 * Escala fotométrica: las luces se definen en unidades reales (lúmenes, candelas, nits)
 * y se multiplican por este factor para el render. Así quitar o poner una lámpara cambia
 * la escena en la misma proporción que el cálculo de lux.
 */
export const PHOT = 1 / 110;

/** Luz de área rectangular a partir de lúmenes (luminancia = Φ / (π·A)). */
function areaLight(color: string | number, lm: number, w: number, h: number): THREE.RectAreaLight {
  return new THREE.RectAreaLight(color, (lm / (Math.PI * w * h)) * PHOT, w, h);
}

/** Luz puntual a partir de lúmenes (I = Φ / 4π). */
export function pointLm(color: string | number, lm: number, dist = 0): THREE.PointLight {
  return new THREE.PointLight(color, (lm / (4 * Math.PI)) * PHOT, dist, 2);
}

/** Foco a partir de lúmenes (I = Φ / (2π(1 − cos θ))). */
export function spotLm(color: string | number, lm: number, angle: number): THREE.SpotLight {
  return new THREE.SpotLight(color, (lm / (2 * Math.PI * (1 - Math.cos(angle)))) * PHOT, 0, angle, 0.5, 2);
}

/* ------------------------------ Muros ------------------------------ */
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
  // En el muro izquierdo el grupo gira 90°: x local = −w equivale a z = w en el cuarto.
  inner.position.x = it.wall === 'back' ? (it.w ?? 0) : -(it.w ?? 0);

  if (d.kind === 'panel') {
    // Medidas recortadas por el usuario (o las de catálogo), limitadas al muro.
    const { pw, ph, y0 } = panelBox(s, it);
    if (d.style === 'slat') {
      // Listones de 27 mm con separación de 13 mm sobre fieltro acústico (InstancedMesh).
      box(pw, ph, 0.012, M.felt(it.tone2 ?? '#1d1c1b'), 0, y0 + ph / 2, 0.006, inner);
      const sw = 0.027, gap = 0.013;
      const n = Math.max(1, Math.round(pw / (sw + gap)));
      const woodC = it.tone ?? (d.brand === 'AV Taller' ? (st.key === 'motor' ? '#7a5236' : '#b98a5c') : '#9c7650');
      const geo = new THREE.BoxGeometry(sw, ph, 0.02);
      const mat = pbr('wood', woodC, { rep: [0.12, ph / 1.2], rot: Math.PI / 2, rough: 1, normal: 0.6, clearcoat: 0.15 });
      const inst = new THREE.InstancedMesh(geo, mat, n);
      const m4 = new THREE.Matrix4();
      const x0 = -((n - 1) * (sw + gap)) / 2;
      for (let i = 0; i < n; i++) { m4.makeTranslation(x0 + i * (sw + gap), y0 + ph / 2, 0.022); inst.setMatrixAt(i, m4); }
      inst.castShadow = inst.receiveShadow = true;
      inner.add(inst);
    } else {
      // Espuma en cuñas: módulos de 30 × 30 cm alternando orientación.
      // Módulos de 30 cm: se recorta en número entero de módulos.
      const cols = Math.max(1, Math.round(pw / 0.3));
      const rows = Math.max(1, Math.round(ph / 0.3));
      const mw = pw / cols;
      const mh = ph / rows;
      const foamC = it.tone ?? (st.key === 'motor' ? '#b8613f' : '#2e2d2b');
      const wedge = new THREE.Shape();
      for (let k = 0; k < 5; k++) { wedge.lineTo(k * 0.06 + 0.03, 0.045); wedge.lineTo((k + 1) * 0.06, 0.005); }
      wedge.lineTo(0.3, 0); wedge.lineTo(0, 0);
      const geo = new THREE.ExtrudeGeometry(wedge, { depth: 0.295, bevelEnabled: false });
      geo.translate(-0.15, 0, -0.1475);
      geo.rotateX(Math.PI / 2);
      const mat = pbr('felt', foamC, { rep: [1, 1], rough: 1, normal: 2 });
      const inst = new THREE.InstancedMesh(geo, mat, rows * cols);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      let k = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        q.setFromEuler(new THREE.Euler(0, 0, (r + c) % 2 ? Math.PI / 2 : 0));
        m4.compose(new THREE.Vector3(-pw / 2 + (c + 0.5) * mw, y0 + (r + 0.5) * mh, 0.0), q, new THREE.Vector3(mw / 0.3, mh / 0.3, 1));
        inst.setMatrixAt(k++, m4);
      }
      inst.castShadow = inst.receiveShadow = true;
      inner.add(inst);
    }
    it.len = pw;
  } else if (d.kind === 'split') {
    const pw = d.pw ?? 0.8;
    const ph = d.ph ?? 0.28;
    rbox(pw, ph, 0.2, 0.04, plain('#f5f4f0', { rough: 0.35 }), 0, R.h - 0.32, 0.1, inner);
    const louver = rbox(pw * 0.9, 0.025, 0.06, 0.01, plain('#e3e1db', { rough: 0.4 }), 0, R.h - 0.45, 0.19, inner);
    louver.rotation.x = 0.4;
    box(0.04, 0.008, 0.002, glow('#7fd3ff', 0.8), pw / 2 - 0.08, R.h - 0.36, 0.201, inner);
    it.len = pw;
  } else if (d.kind === 'led') {
    inner.position.x = 0;
    // Perfil de aluminio con difusor; la luz lava el muro hacia abajo.
    rbox(along - 0.06, 0.03, 0.04, 0.004, M.alu(), 0, R.h - 0.05, 0.03, inner);
    box(along - 0.08, 0.006, 0.02, glow(st.led, 3), 0, R.h - 0.066, 0.035, inner);
    const l = areaLight(st.led, d.lm ?? 600, along - 0.1, 0.04);
    l.position.set(0, R.h - 0.07, 0.06);
    l.lookAt(new THREE.Vector3(0, R.h * 0.3, -0.05).applyMatrix4(new THREE.Matrix4()));
    l.rotation.set(-Math.PI / 2 - 0.35, 0, 0);
    inner.add(l);
    it.len = along;
  } else if (d.kind === 'molding') {
    inner.position.x = 0;
    const pm = plain(it.tone ?? (st.key === 'motor' ? '#242423' : st.key === 'ladrillo' ? '#e3ddd2' : st.wall), { rough: 0.7 });
    const hh = 1.0;
    box(along - 0.02, hh, 0.012, pm, 0, hh / 2, 0.006, inner);
    // Moldura de cornisa del friso con perfil escalonado
    rbox(along - 0.02, 0.035, 0.03, 0.006, pm, 0, hh, 0.015, inner);
    rbox(along - 0.02, 0.015, 0.04, 0.004, pm, 0, hh + 0.02, 0.02, inner);
    const n = Math.max(2, Math.round(along / 0.7));
    const pwd = (along - 0.1) / n;
    for (let i = 0; i < n; i++) {
      const cx = -along / 2 + 0.05 + pwd * (i + 0.5);
      const fw = pwd - 0.14;
      const fh = hh - 0.36;
      const yc = 0.17 + fh / 2 + 0.04;
      for (const [w, h, x, y] of [[fw, 0.022, 0, yc - fh / 2], [fw, 0.022, 0, yc + fh / 2], [0.022, fh, -fw / 2, yc], [0.022, fh, fw / 2, yc]] as number[][])
        rbox(w, h, 0.02, 0.006, pm, cx + x, y, 0.02, inner);
    }
    it.len = along;
  }
  return g;
}

/* ------------------------------ Cielo raso ------------------------------ */
export function buildCeilingItem(s: AppState, it: Placed, parent: THREE.Object3D): THREE.Group {
  const d = product(it.id);
  const g = group(it.uid, parent);
  const h = s.room.h;
  rbox(0.6, 0.025, 0.6, 0.008, plain('#f2f0ea', { rough: 0.5 }), 0, h - 0.0125, 0, g).castShadow = false;
  box(0.56, 0.002, 0.56, glow('#fff6e8', 4), 0, h - 0.026, 0, g);
  const l = areaLight(0xfff1de, d.lm ?? 3000, 0.56, 0.56);
  l.position.set(0, h - 0.03, 0);
  l.rotation.x = -Math.PI / 2;
  g.add(l);
  // Fuente puntual tenue para las sombras de contacto bajo los muebles.
  const p = pointLm(0xfff1de, (d.lm ?? 3000) * 0.25, 9);
  p.position.set(0, h - 0.2, 0);
  p.castShadow = true;
  p.shadow.mapSize.set(1024, 1024);
  p.shadow.radius = 6;
  p.shadow.bias = -0.002;
  g.add(p);
  return g;
}

/* ------------------------------ Pantallas y accesorios ------------------------------ */
/** Pantallas con carcasa de aluminio (Apple, Samsung ViewFinity). */
const aluShell = (d: Product) => d.brand === 'Apple' || d.id === 'mon-s9';

function monitorPanel(d: Product, g: THREE.Object3D, w: number, h: number, kind: 'sim' | 'gamer' | 'office') {
  const tex = screenTex(kind);
  const screenM = new THREE.MeshPhysicalMaterial({ map: tex, emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.9, roughness: 0.2, clearcoat: 0.6 });
  const shell = aluShell(d) ? plain('#c7c8ca', { rough: 0.35, metal: 0.9 }) : plain('#151515', { rough: 0.45 });
  const bodyW = Math.max(w + 0.01, d.bodyW ?? w + 0.016);
  const bodyH = Math.max(h + 0.01, (d.bodyH ?? h + 0.03) - 0.0);
  if (!d.curve) {
    rbox(bodyW, bodyH, 0.012, 0.004, shell, 0, 0, -0.006, g);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenM);
    scr.position.z = 0.0005;
    g.add(scr);
    rbox(w * 0.55, h * 0.6, 0.04, 0.02, shell, 0, -h * 0.05, -0.03, g);
  } else {
    const R = d.curve;
    const phi = Math.asin(Math.min(1, w / 2 / R));
    const phiB = Math.asin(Math.min(1, bodyW / 2 / (R + 0.012)));
    const scrGeo = new THREE.CylinderGeometry(R, R, h, 96, 1, true, Math.PI - phi, 2 * phi);
    const scr = new THREE.Mesh(scrGeo, screenM);
    scr.material = screenM.clone();
    (scr.material as THREE.MeshPhysicalMaterial).side = THREE.BackSide;
    scr.scale.x = -1;
    scr.position.z = R;
    g.add(scr);
    const backGeo = new THREE.CylinderGeometry(R + 0.012, R + 0.012, bodyH, 96, 1, true, Math.PI - phiB, 2 * phiB);
    const back = new THREE.Mesh(backGeo, plain('#151515', { rough: 0.45, side: THREE.DoubleSide }));
    back.position.z = R;
    back.castShadow = true;
    g.add(back);
    rbox(w * 0.45, h * 0.55, Math.min(0.12, (d.bodyD ?? 0.1) * 0.5), 0.03, shell, 0, -h * 0.05, -0.012 - R * (1 - Math.cos(phi)) * 0.15 - 0.03, g);
  }
}

/** Pantallas, bases o brazos y accesorios, en coordenadas locales del escritorio o cockpit. */
export function buildRig(s: AppState, rig: Rig, hostG: THREE.Object3D, _st?: StyleDef): void {
  const kind = s.profile === 'sim' ? 'sim' : s.profile === 'gamer' ? 'gamer' : 'office';
  const st = _st;
  const metal = plain('#1e1e1d', { rough: 0.35, metal: 0.6 });
  const alu = M.alu();
  const D = rig.hd.dims ?? [1, 1, 1];
  const groups = new Map<number, THREE.Group>();
  const gOf = (uid: number) => { let g = groups.get(uid); if (!g) { g = group(uid, hostG); groups.set(uid, g); } return g; };

  const arms = s.items.filter((i) => product(i.id).kind === 'arm');
  rig.panels.forEach((p, i) => {
    const g = gOf(p.uid);
    const pg = new THREE.Group();
    pg.position.set(p.x, p.y, p.z);
    pg.rotation.y = p.yaw;
    g.add(pg);
    monitorPanel(p.d, pg, p.w, p.h, kind);
    if (rig.mountKind === 'base') {
      // Base propia: cuello regulable y pie en V sobre el tablero o la repisa.
      const bm = aluShell(p.d) ? alu : metal;
      const neckH = p.y - rig.standY;
      rbox(0.05, neckH, 0.03, 0.008, bm, 0, -neckH / 2 + 0.03, -0.07, pg);
      const foot = new THREE.Group();
      foot.position.set(0, rig.standY - p.y + 0.006, -0.08);
      pg.add(foot);
      if (aluShell(p.d)) rbox(0.2, 0.008, 0.2, 0.02, bm, 0, -0.002, 0.06, foot);
      else for (const a of [-0.5, 0.5]) { const f = rbox(0.05, 0.012, 0.22, 0.006, bm, Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1, foot); f.rotation.y = a; }
    } else if (rig.mountKind === 'cockpit') {
      // Soporte del cockpit: parales y travesaño detrás de las pantallas.
      if (i === Math.floor(rig.panels.length / 2)) {
        const fr = rig.hd.brand === 'AV Taller' ? alu : metal;
        const span = rig.panels.length === 3 ? 1.4 : Math.max(0.6, p.w * 0.8);
        for (const sx of [-1, 1]) rbox(0.04, p.y + 0.05, 0.08, 0.004, fr, sx * span / 2, -p.y / 2 + 0.025, -0.12, pg);
        rbox(span + 0.04, 0.04, 0.08, 0.004, fr, 0, 0, -0.12, pg);
        rbox(span + 0.2, 0.03, 0.4, 0.004, fr, 0, -p.y + 0.015, -0.12, pg);
      }
      rbox(0.1, 0.1, 0.04, 0.006, metal, 0, 0, -0.08, pg);
    }
  });

  // Brazos VESA: poste con abrazadera en el borde posterior y segmentos hasta cada pantalla.
  if (rig.mountKind === 'brazo') {
    arms.forEach((a, ai) => {
      const ad = product(a.id);
      const g = gOf(a.uid);
      const px = arms.length === 1 ? 0 : (ai ? 0.3 : -0.3);
      const pz = -D[1] / 2 + 0.05;
      const poleH = 0.45;
      cyl(0.016, 0.016, poleH, alu, px, rig.top + poleH / 2, pz, g, 24);
      rbox(0.07, 0.06, 0.09, 0.008, metal, px, rig.top - 0.02, pz, g);
      const targets = rig.panels.slice(ai * (ad.arms ?? 1), ai * (ad.arms ?? 1) + (ad.arms ?? 1));
      targets.forEach((p) => {
        const back = new THREE.Vector3(0, 0, -0.06).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw).add(new THREE.Vector3(p.x, p.y, p.z));
        const y0 = Math.min(rig.top + poleH - 0.04, p.y + 0.06);
        const mid = new THREE.Vector3((px + back.x) / 2, y0 + 0.06, (pz + back.z) / 2);
        tube([[px, y0, pz], [mid.x, mid.y, mid.z], [back.x, back.y, back.z]], 0.014, alu, g);
        rbox(0.1, 0.1, 0.012, 0.004, metal, back.x, back.y, back.z, g).rotation.y = p.yaw;
      });
    });
  }

  const center = rig.panels[Math.floor(rig.panels.length / 2)];
  const att = s.items.filter((i) => product(i.id).mount === 'desk');
  for (const a of att) {
    const d = product(a.id);
    if (d.kind === 'monitor' || d.kind === 'arm') continue;
    const g = gOf(a.uid);
    const accs = rig.acc.filter((x) => x.uid === a.uid);
    if (accs.length) {
      if (st) accs.forEach((x) => buildDeskAcc(x, g, rig, st));
      continue;
    }
    if (d.kind === 'speaker') {
      rig.speakers.forEach((sp) => {
        const sg = new THREE.Group();
        const [sw, sd, sh] = d.spk ?? [0.1, 0.1, 0.15];
        sg.position.set(sp.x, sp.y, sp.z);
        sg.rotation.y = sp.yaw;
        g.add(sg);
        if (!rig.isDesk) cyl(0.012, 0.012, sp.y, metal, 0, -sp.y / 2, 0, sg, 12);
        if (d.brand === 'Creative') {
          const body = sphere(sw / 2, plain('#ece9e2', { rough: 0.5 }), 0, sh / 2, 0, sg, 0.95);
          body.scale.z = 0.95;
          const drv = cyl(0.03, 0.03, 0.006, plain('#c8a24a', { rough: 0.3, metal: 0.8 }), 0, sh / 2 + 0.015, sw / 2 - 0.02, sg, 32);
          drv.rotation.x = Math.PI / 2 - 0.7;
        } else {
          const white = d.brand === 'KEF';
          rbox(sw, sh, sd, 0.015, white ? plain('#efece6', { rough: 0.5 }) : pbr('fabric', '#202020', { rep: [1, 1], rough: 1 }), 0, sh / 2, 0, sg);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(sw * 0.33, 0.006, 12, 48), plain('#bfbfbf', { rough: 0.25, metal: 0.9 }));
          ring.position.set(0, sh * 0.42, sd / 2 + 0.002);
          sg.add(ring);
          const cone = cyl(sw * 0.31, sw * 0.08, 0.02, plain('#202020', { rough: 0.6 }), 0, sh * 0.42, sd / 2 - 0.006, sg, 40);
          cone.rotation.x = -Math.PI / 2;
          sphere(sw * 0.07, plain('#d9d9d9', { rough: 0.2, metal: 0.9 }), 0, sh * 0.42, sd / 2 - 0.002, sg);
        }
      });
    } else if (d.kind === 'lightbar' && center) {
      const lg = new THREE.Group();
      lg.position.set(center.x, center.y + center.h / 2 + 0.02, center.z);
      lg.rotation.y = center.yaw;
      g.add(lg);
      const len = d.brand === 'BenQ' ? 0.5 : 0.45;
      const bar = cyl(0.014, 0.014, len, plain('#2c2c2c', { rough: 0.3, metal: 0.6 }), 0, 0.01, 0.06, lg, 24);
      bar.rotation.z = Math.PI / 2;
      rbox(0.05, 0.04, 0.09, 0.008, plain('#2c2c2c', { rough: 0.3, metal: 0.6 }), 0, -0.005, 0.0, lg);
      box(len - 0.04, 0.003, 0.012, glow('#fff6ea', 3), 0, -0.004, 0.065, lg);
      const l = spotLm(0xfff4e6, 450, 0.9);
      l.position.set(0, 0, 0.07);
      l.target.position.set(0, -0.5, 0.45);
      lg.add(l, l.target);
    } else if (d.kind === 'cam' && center) {
      const cg = new THREE.Group();
      cg.position.set(center.x, center.y + center.h / 2 + 0.025, center.z + 0.01);
      cg.rotation.y = center.yaw;
      g.add(cg);
      const body = cyl(0.016, 0.016, 0.09, plain('#121212', { rough: 0.35 }), 0.16, 0.0, 0, cg, 24);
      body.rotation.z = Math.PI / 2;
      sphere(0.009, plain('#0a1a2a', { rough: 0.05, metal: 0.3, clearcoat: 1 }), 0.16, 0, 0.014, cg);
      rbox(0.03, 0.02, 0.05, 0.005, plain('#121212'), 0.16, -0.02, -0.01, cg);
    } else if (d.kind === 'mic') {
      if (d.brand === 'DJI') {
        rbox(0.05, 0.02, 0.03, 0.006, plain('#1a1a1a'), (rig.isDesk ? 0.35 : 0.3), rig.isDesk ? rig.top + 0.01 : 0.7, rig.eye.z - 0.5, g);
      } else {
        const bx = rig.isDesk ? D[0] / 2 - 0.12 : 0.36;
        const bz = rig.isDesk ? -D[1] / 2 + 0.08 : rig.eye.z - 0.3;
        const by = rig.isDesk ? rig.top : 0.6;
        const tip = new THREE.Vector3(rig.eye.x + 0.16, rig.eye.y - 0.22, rig.eye.z - 0.28);
        rbox(0.05, 0.05, 0.06, 0.008, metal, bx, by + 0.02, bz, g);
        const elbow = new THREE.Vector3(bx - 0.02, by + 0.38, (bz + tip.z) / 2 - 0.05);
        tube([[bx, by + 0.04, bz], [elbow.x, elbow.y, elbow.z]], 0.008, metal, g);
        tube([[elbow.x, elbow.y, elbow.z], [tip.x, tip.y + 0.06, tip.z]], 0.008, metal, g);
        const mic = cyl(0.025, 0.022, 0.13, plain('#1c1c1c', { rough: 0.4, metal: 0.4 }), tip.x, tip.y, tip.z, g, 32);
        mic.rotation.x = 0.4;
        sphere(0.026, pbr('fabric', '#2a2a2a', { rep: [1, 1], rough: 1 }), tip.x, tip.y + 0.07, tip.z - 0.02, g);
      }
    } else if (d.kind === 'tray' && rig.isDesk) {
      rbox(D[0] * 0.6, 0.07, 0.12, 0.004, plain('#262626', { rough: 0.6, metal: 0.3 }), 0, rig.top - 0.1, -D[1] / 2 + 0.09, g);
    }
  }
}
