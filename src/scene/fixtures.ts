import * as THREE from 'three';
import { product } from '../data/catalog';
import type { Rig } from '../core/rig';
import type { AppState, Placed, Product, StyleDef } from '../core/types';
import { box, cyl, glow, pbr, plain, rbox, tube } from './materials';
import { group, M } from './models';
import { CEILINGS, wallFinish } from '../data/styles';
import { wallFrame } from '../core/geometry';
import { buildDeskAcc } from './desk';
import { modernPalette, wallShelfDecor } from './decor';
import { artTex, spanTex, wallArt, WALLPAPER_URL } from './art';
import { wallpaperOf, type Wallpaper } from '../data/wallpapers';
import { lathe, micBoom, speaker, webcam } from './gear';
import { slatMesh } from './slats';
import { BOISERIE_H, coverBox, openingsOn, panelBox, venetianState, wallBox, wallPieces, zocaloH } from '../core/walls';
import { COVERS } from '../data/covers';
import { DOOR_LACQUER, DOORS } from '../data/tones';
import { TRACK_DEFAULT, TRACK_MODS } from '../data/track';
import { spansOverlap, wallSpan } from '../core/coexist';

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
  // El grupo se pone en la cara interior del muro con su +z hacia el cuarto.
  const fr = wallFrame(R, it.wall ?? 'back');
  const along = fr.len;
  g.position.set(fr.o.x, 0, fr.o.z);
  g.rotation.y = fr.rotY;
  const inner = new THREE.Group();
  inner.name = 'inner';
  g.add(inner);
  // En los muros izquierdo y frontal el +x local va contra el sentido de w.
  inner.position.x = fr.sign * (it.w ?? 0);

  if (d.kind === 'panel') {
    // Medidas recortadas por el usuario (o las de catálogo), limitadas al muro.
    const { pw, ph, y0 } = panelBox(s, it);
    if (d.style === 'slat') {
      // Listones de 27 mm con separación de 13 mm sobre fieltro acústico (InstancedMesh).
      box(pw, ph, 0.012, M.felt(it.tone2 ?? '#1d1c1b'), 0, y0 + ph / 2, 0.006, inner);
      const sw = 0.027, gap = 0.013;
      const n = Math.max(1, Math.round(pw / (sw + gap)));
      // Roble o chapa real: veta distinta en cada listón. WPC: color parejo y ranurado repetido.
      const woodC = it.tone ?? (d.wpc ? '#7b5f4a' : d.brand === 'AV Taller' ? (st.key === 'motor' ? '#7a5236' : '#b98a5c') : '#9c7650');
      const x0 = -((n - 1) * (sw + gap)) / 2;
      inner.add(slatMesh(Array.from({ length: n }, (_, i) => x0 + i * (sw + gap)), sw, ph, 0.02, y0, 0.022, woodC, !!d.wpc));
    } else if (d.style === 'hex') {
      // Hexágonos de fieltro PET de 30 × 26 cm, canto biselado, junta de 4 mm, en panal; con
      // un segundo color, uno de cada cuatro queda de acento.
      const F = 0.26, R = F / Math.sqrt(3);
      const c1 = it.tone ?? '#6b6966';
      const geo = new THREE.CylinderGeometry(R * 0.985 - 0.006, R * 0.985, 0.009, 6);
      geo.rotateX(Math.PI / 2);
      geo.rotateZ(Math.PI / 6);
      const pts: [number, number][] = [];
      const cols = Math.max(1, Math.floor((pw - 2 * R) / (1.5 * R)) + 1);
      for (let c = 0; c < cols; c++) {
        const x = -pw / 2 + R + c * 1.5 * R;
        for (let y = y0 + F / 2 + (c % 2) * F / 2; y + F / 2 <= y0 + ph + 1e-6; y += F) pts.push([x, y]);
      }
      const acc = (i: number) => !!it.tone2 && ((i * 7 + Math.floor(i / 3)) % 4 === 0);
      for (const [cc, pick] of [[c1, false], [it.tone2 ?? c1, true]] as const) {
        const sel = pts.filter((_, i) => acc(i) === pick);
        if (!sel.length) continue;
        const inst = new THREE.InstancedMesh(geo, pbr('felt', cc, { rep: [1.5, 1.5], rough: 1, normal: 0.6, sheen: 0.4 }), sel.length);
        const m4 = new THREE.Matrix4();
        sel.forEach(([x, y], i) => { m4.makeTranslation(x, y, 0.0045); inst.setMatrixAt(i, m4); });
        inst.castShadow = inst.receiveShadow = true;
        inner.add(inst);
      }
    } else if (d.style === 'groove') {
      // Fieltro PET de 12 mm con ranuras en V cada 4 cm (2 cm de ancho al frente, 6 mm de hondo).
      const c1 = it.tone ?? '#5f5d59';
      const n = Math.max(1, Math.round(pw / 0.04));
      const geo = new THREE.PlaneGeometry(pw, ph, n * 8, 1);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = ((p.getX(i) + pw / 2) / 0.04) % 1;
        const dV = Math.abs(u - 0.5) * 0.04;
        p.setZ(i, dV < 0.006 ? 0.012 - (0.006 - dV) : 0.012);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, pbr('felt', c1, { rep: [pw * 5, ph * 5], rough: 1, normal: 0.3, sheen: 0.4, side: THREE.DoubleSide }));
      m.position.y = y0 + ph / 2;
      m.castShadow = m.receiveShadow = true;
      inner.add(m);
      // Cantos del tablero.
      box(pw, ph, 0.006, pbr('felt', c1, { rep: [pw * 5, ph * 5], rough: 1 }), 0, y0 + ph / 2, 0.003, inner);
    } else {
      // Espuma en cuñas: módulos de 30 × 30 cm alternando orientación.
      // Módulos de 30 cm: se recorta en número entero de módulos.
      const cols = Math.max(1, Math.round(pw / 0.3));
      const rows = Math.max(1, Math.round(ph / 0.3));
      const mw = pw / cols;
      const mh = ph / rows;
      const foamC = it.tone ?? (st.key === 'motor' ? '#8e5a43' : '#3b3a37');
      // Módulo de espuma: 5 cuñas de crestas redondeadas (4 cm) que se suavizan hacia el borde,
      // con junta apretada entre módulos y base continua de 1,2 cm.
      const S = 0.299;
      const geo = new THREE.PlaneGeometry(S, S, 80, 20);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i);
        const u = (x + S / 2) / S;
        const wave = Math.pow(0.5 - 0.5 * Math.cos(2 * Math.PI * 5 * u), 0.85);
        const edge = Math.min(1, (S / 2 - Math.abs(x)) / 0.012, (S / 2 - Math.abs(y)) / 0.012);
        const soft = edge * edge * (3 - 2 * edge);
        p.setZ(i, 0.012 + 0.04 * wave * soft + 0.0008 * Math.sin(x * 400 + y * 330));
      }
      geo.computeVertexNormals();
      const mat = pbr('foam', foamC, { rep: [1, 1], rough: 1, normal: 1.3 });
      const baseM = pbr('foam', foamC, { rep: [1, 1], rough: 1, normal: 1 });
      const inst = new THREE.InstancedMesh(geo, mat, rows * cols);
      const base = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.3, 0.012), baseM, rows * cols);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const tint = new THREE.Color();
      let k = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        // Cuñas alternadas en damero, como se instala.
        q.setFromEuler(new THREE.Euler(0, 0, (r + c) % 2 ? Math.PI / 2 : 0));
        const pos = new THREE.Vector3(-pw / 2 + (c + 0.5) * mw, y0 + (r + 0.5) * mh, 0);
        const sc = new THREE.Vector3(mw / 0.3, mh / 0.3, 1);
        m4.compose(pos, q, sc);
        inst.setMatrixAt(k, m4);
        m4.compose(pos.clone().setZ(0.006), q, sc);
        base.setMatrixAt(k, m4);
        // Cada módulo con un tono apenas distinto (lotes de espuma).
        const v = 0.93 + ((r * 7 + c * 13) % 10) / 90;
        tint.setRGB(v, v, v);
        inst.setColorAt(k, tint);
        base.setColorAt(k, tint);
        k++;
      }
      base.castShadow = base.receiveShadow = true;
      inner.add(base);
      inst.castShadow = inst.receiveShadow = true;
      inner.add(inst);
    }
    it.len = pw;
  } else if (d.kind === 'opening') {
    buildOpening(s, it, d, inner, st);
    it.len = wallBox(s, it).pw;
  } else if (d.kind === 'walldecor') {
    const b = wallBox(s, it);
    // Si cuelga sobre un panel de listones, se adelanta lo que mide el panel.
    const me = wallSpan(s, it);
    const onPanel = !!me && s.items.some((o) => o.wall === it.wall && product(o.id).kind === 'panel' && spansOverlap(me, wallSpan(s, o) ?? me));
    const dec = new THREE.Group();
    dec.position.set(0, b.y0, onPanel ? 0.034 : 0);
    inner.add(dec);
    if (d.style === 'vestaboard') vestaboard(b.pw, b.ph, dec);
    else if (d.style === 'wallshelf') wallShelf(b.pw, b.ph, dec, st, it.tone);
    else if (d.style === 'donut') donut(b.pw, d.lm ?? 400, dec);
    else if (d.style === 'eket') eket(b.pw, b.ph, dec, it.tone);
    else if (d.style === 'poster') wallArt(d.id, b.pw, b.ph, dec, it.tone);
    it.len = b.pw;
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
    // Altura elegida por el usuario (por defecto 90 cm); arranca sobre el zócalo si lo hay.
    const hh = it.ph ?? BOISERIE_H;
    const z0 = zocaloH(s);
    // El friso se interrumpe en las puertas y en las ventanas que bajan hasta él.
    const holes = openingsOn(s, it.wall ?? 'back').filter((h) => h.y0 < hh + 0.04);
    const lx = (u: number) => fr.sign * u;
    for (const r of wallPieces(-along / 2 + 0.01, along / 2 - 0.01, hh, holes)) box(r.a1 - r.a0, r.y1 - r.y0, 0.012, pm, lx((r.a0 + r.a1) / 2), (r.y0 + r.y1) / 2, 0.006, inner);
    // Moldura de cornisa del friso con perfil escalonado
    for (const r of wallPieces(-along / 2 + 0.01, along / 2 - 0.01, hh + 0.04, holes).filter((r) => r.y0 <= hh && r.y1 >= hh + 0.03)) {
      rbox(r.a1 - r.a0, 0.035, 0.03, 0.006, pm, lx((r.a0 + r.a1) / 2), hh, 0.015, inner);
      rbox(r.a1 - r.a0, 0.015, 0.04, 0.004, pm, lx((r.a0 + r.a1) / 2), hh + 0.02, 0.02, inner);
    }
    const n = Math.max(2, Math.round(along / 0.7));
    const pwd = (along - 0.1) / n;
    for (let i = 0; i < n; i++) {
      const cx = -along / 2 + 0.05 + pwd * (i + 0.5);
      const fw = pwd - 0.14;
      if (holes.some((h) => fr.sign * cx + fw / 2 > h.a0 && fr.sign * cx - fw / 2 < h.a1)) continue;
      const fh = Math.max(0.12, hh - z0 - 0.28);
      const yc = z0 + 0.12 + fh / 2;
      for (const [w, h, x, y] of [[fw, 0.022, 0, yc - fh / 2], [fw, 0.022, 0, yc + fh / 2], [0.022, fh, -fw / 2, yc], [0.022, fh, fw / 2, yc]] as number[][])
        rbox(w, h, 0.02, 0.006, pm, cx + x, y, 0.02, inner);
    }
    it.len = along;
  }
  return g;
}

/* ------------------------------ Puertas y ventanas ------------------------------ */
/** Espesor de los muros (igual al de la escena del cuarto). */
const WALL_T = 0.12;
/** Luz natural difusa que entra por m² de vidrio (lm), valor de diseño para un día nublado claro. */
export const DAY_LM_M2 = 1500;

let outTex: THREE.CanvasTexture | null = null;
/** Exterior visto por el vidrio: cielo claro, línea de árboles y fachada lejana. */
function exterior(): THREE.CanvasTexture {
  if (outTex) return outTex;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#9fc3dd'); g.addColorStop(0.55, '#dfe9ee'); g.addColorStop(0.56, '#6f8a5e'); g.addColorStop(1, '#4c6340');
  x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  // Copas de árboles y una fachada clara a lo lejos.
  x.fillStyle = '#e8e2d6'; x.fillRect(300, 200, 150, 90);
  for (let i = 0; i < 26; i++) {
    x.fillStyle = ['#557a45', '#4a6b3b', '#62874f'][i % 3];
    x.beginPath(); x.arc((i * 47) % 540, 270 + ((i * 13) % 20), 34 + (i % 4) * 8, 0, Math.PI * 2); x.fill();
  }
  outTex = new THREE.CanvasTexture(c);
  outTex.colorSpace = THREE.SRGBColorSpace;
  return outTex;
}

const glassM = () => new THREE.MeshPhysicalMaterial({ color: '#d6e6ea', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, clearcoat: 1, depthWrite: false });

/** Perfil rectangular (marco) de ancho pw y alto ph centrado en (x, y0 + ph/2), de sección a × e, en z. */
function frameRect(pw: number, ph: number, x: number, y0: number, z: number, a: number, e: number, m: THREE.Material, g: THREE.Object3D, bottom = true) {
  box(a, ph, e, m, x - pw / 2 + a / 2, y0 + ph / 2, z, g);
  box(a, ph, e, m, x + pw / 2 - a / 2, y0 + ph / 2, z, g);
  box(pw, a, e, m, x, y0 + ph - a / 2, z, g);
  if (bottom) box(pw, a, e, m, x, y0 + a / 2, z, g);
}

/**
 * Vano en el muro (coordenadas del muro: x a lo largo, y arriba, z hacia el cuarto; el muro va de
 * z = −espesor a 0). Revestimiento del vano, carpintería, vidrio, alféizar, arco de giro de la
 * puerta, exterior detrás del vidrio y la luz natural que entra.
 */
/**
 * Cortina o persiana de un vano. Cortinas: riel de onda perfecta al techo y dos paños con pliegues
 * que se recogen a los lados al abrir. Enrollable: cajón y tela que sube. Veneciana: lamas de
 * madera inclinadas que se recogen arriba.
 */
function buildCover(s: AppState, it: Placed, g: THREE.Object3D, pw: number, ph: number, y0: number) {
  if (!it.cover) return;
  const c = COVERS[it.cover];
  const open = Math.max(0, Math.min(1, it.coverOpen ?? 0));
  const color = it.tone2 ?? c.color;
  if (c.ceiling) {
    const cb = coverBox(s, it);
    if (!cb) return;
    const W = cb.w, top = s.room.h - 0.03, H = top - 0.012;
    rbox(W + 0.1, 0.022, 0.035, 0.004, plain('#d9d6cf', { rough: 0.4, metal: 0.5 }), 0, s.room.h - 0.011, 0.11, g);
    const fab = pbr('fabric', color, { rep: [W * 2, H * 2], rough: 1, normal: 0.6, sheen: 0.7, side: THREE.DoubleSide, opacity: it.cover === 'lino' ? 0.9 : 1 });
    for (const sx of [-1, 1]) {
      const closedW = W / 2;
      const w = closedW * (0.18 + 0.82 * (1 - open));
      const waves = Math.max(3, Math.round(closedW / 0.1));
      const geo = new THREE.PlaneGeometry(w, H, waves * 8, 1);
      const p = geo.attributes.position;
      // Onda perfecta: pliegues regulares, más hondos cuanto más recogida está la cortina.
      const amp = 0.025 + 0.045 * (1 - w / closedW);
      for (let i = 0; i < p.count; i++) p.setZ(i, amp * Math.sin((2 * Math.PI * waves * (p.getX(i) + w / 2)) / w));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, fab);
      m.position.set(sx * (W / 2 - w / 2), 0.012 + H / 2, 0.11);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    return;
  }
  // Persianas montadas sobre la cara del muro, delante del vano: cubren 3 cm a cada lado, con su
  // cajón arriba, y bajan hasta la alfajía sin tocarla (la alfajía sobresale solo 2 cm del muro).
  const PZ = 0.045;
  const bw = pw + 0.06;
  const top = Math.min(y0 + ph + 0.06, s.room.h - 0.01);
  if (it.cover === 'enrollable') {
    const drop = top - 0.07 - y0;
    const hh = drop * (1 - open);
    rbox(bw + 0.02, 0.08, 0.08, 0.012, plain('#e6e3dc', { rough: 0.5 }), 0, top - 0.04, PZ, g);
    if (hh > 0.02) {
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(bw - 0.01, hh), pbr('fabric', color, { rep: [bw * 6, hh * 6], rough: 1, normal: 0.4, side: THREE.DoubleSide, opacity: 0.88 }));
      sheet.position.set(0, top - 0.08 - hh / 2, PZ);
      sheet.castShadow = true;
      g.add(sheet);
      box(bw - 0.01, 0.02, 0.015, plain('#c9c6bf', { rough: 0.4, metal: 0.4 }), 0, top - 0.08 - hh, PZ, g);
    }
    return;
  }
  // Veneciana de lamas de 50 mm cada 45 mm: primero giran (cerradas casi verticales y traslapadas →
  // horizontales) y después la persiana sube y las lamas se apilan bajo el cabezal.
  const v = venetianState(open);
  const pitch = 0.045;
  const wood = M.walnut(0.6, color);
  const rail = top - 0.045;
  rbox(bw, 0.045, 0.06, 0.006, wood, 0, top - 0.0225, PZ, g);
  const drop = rail - y0 - 0.02;
  const total = Math.max(1, Math.floor(drop / pitch));
  const hanging = Math.round(total * (1 - v.lift));
  const stacked = total - hanging;
  const STACK = 0.0045; // grueso de cada lama apilada
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(bw - 0.01, 0.003, 0.05), wood, total);
  const m4 = new THREE.Matrix4();
  const flat = new THREE.Quaternion();
  const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(v.angle));
  let y = rail - 0.012;
  for (let i = 0; i < total; i++) {
    const inStack = i < stacked;
    m4.compose(new THREE.Vector3(0, y, PZ), inStack ? flat : tilt, new THREE.Vector3(1, 1, 1));
    inst.setMatrixAt(i, m4);
    y -= inStack ? STACK : pitch;
  }
  inst.castShadow = inst.receiveShadow = true;
  g.add(inst);
  // Barra inferior (más pesada) bajo la última lama y escalerillas de cinta a los lados.
  const bottom = y + (stacked === total ? STACK : pitch) - 0.016;
  box(bw - 0.01, 0.012, 0.05, wood, 0, bottom, PZ, g);
  const tape = plain('#3a3530', { rough: 0.9 });
  for (const sx of [-0.33, 0.33]) {
    const h = rail - bottom;
    box(0.012, h, 0.002, tape, sx * bw, bottom + h / 2, PZ + 0.026, g);
    box(0.012, h, 0.002, tape, sx * bw, bottom + h / 2, PZ - 0.026, g);
  }
  // Cordón de subida y varilla de giro.
  box(0.003, Math.max(0.3, (rail - bottom) * 0.6), 0.003, tape, bw / 2 - 0.03, rail - Math.max(0.3, (rail - bottom) * 0.6) / 2, PZ + 0.035, g);
  cyl(0.004, 0.004, 0.5, plain('#d9d4c9', { rough: 0.3 }), -bw / 2 + 0.03, rail - 0.25, PZ + 0.035, g, 8);
}

function buildOpening(s: AppState, it: Placed, d: Product, g: THREE.Object3D, st: StyleDef) {
  const { pw, ph, y0 } = wallBox(s, it);
  buildCover(s, it, g, pw, ph, y0);
  const T = WALL_T;
  const st2 = d.style;
  const glassy = st2 !== 'door' || d.id === 'op-puerta-v';
  // Marco: color elegido (aluminio pintado o madera de roble) o el de referencia.
  const frameOf = (fallback: THREE.Material) => {
    if (!it.tone || st2 === 'door' && d.id !== 'op-puerta-v') return fallback;
    if (it.tone === '#b08a62') return M.oak(st, 1, it.tone);
    return plain(it.tone, { rough: 0.38, metal: it.tone === '#c9b896' ? 0.7 : 0.35 });
  };
  const alu = frameOf(plain('#1c1c1c', { rough: 0.35, metal: 0.6 }));
  const whiteAlu = frameOf(plain('#ecebe6', { rough: 0.4, metal: 0.3 }));
  // El espesor del vano va revocado y pintado como el muro (no un marco blanco aparte).
  const lining = st2 === 'door' && !glassy ? (it.tone && DOOR_LACQUER.includes(it.tone) ? plain(it.tone, { rough: 0.4 }) : M.veneer(it.tone ?? st.wood, T, ph, true)) : plain(new THREE.Color(wallFinish(s, it.wall ?? 'back').color).multiplyScalar(0.9).getStyle(), { rough: 1 });
  const cy = y0 + ph / 2;
  // Revestimiento del vano en el espesor del muro. En ventanas y puertas-ventana termina detrás del
  // marco (que va cerca de la cara interior): así no asoma una franja clara por delante del perfil.
  const lz = st2 === 'door' ? 0 : -0.075;
  const lt = T + lz;
  box(0.015, ph, lt, lining, -pw / 2 + 0.0075, cy, -T + lt / 2, g);
  box(0.015, ph, lt, lining, pw / 2 - 0.0075, cy, -T + lt / 2, g);
  box(pw, 0.015, lt, lining, 0, y0 + ph - 0.0075, -T + lt / 2, g);
  if (y0 > 0) box(pw, 0.015, lt, lining, 0, y0 + 0.0075, -T + lt / 2, g);
  if (glassy) {
    // El paisaje y la luz de día los ajusta la escena según la hora (Viewer.applySun).
    const ext = new THREE.Mesh(new THREE.PlaneGeometry(pw + 1.2, ph + 1.2), new THREE.MeshBasicMaterial({ map: exterior(), toneMapped: false }));
    ext.position.set(0, cy, -T - 0.9);
    ext.name = 'exterior';
    g.add(ext);
    // Luz natural hacia el cuarto (la luz de área emite hacia su −z local).
    const lm = pw * ph * DAY_LM_M2 * (coverBox(s, it)?.light ?? 1);
    const l = new THREE.RectAreaLight(0xeaf2ff, (lm / (Math.PI * pw * ph)) * PHOT, pw, ph);
    // Delante del marco: la luz de área solo alumbra lo que tiene enfrente, así no quema los cantos
    // de los perfiles con franjas blancas.
    l.position.set(0, cy, 0.008);
    l.rotation.y = Math.PI;
    l.name = 'daylight';
    l.userData.base = l.intensity;
    g.add(l);
  }
  if (st2 === 'door') {
    const sideX = it.flip ? -1 : 1; // lado de la bisagra
    const glassDoor = d.id === 'op-puerta-v';
    const tone = it.tone && !glassDoor ? it.tone : st.wood;
    const lacquer = DOOR_LACQUER.includes(tone) || !!(it.tone && !DOORS.some((t) => t.c === it.tone));
    // Madera en chapa (veta continua) o lacado satinado; vertical para largueros y tableros.
    const woodV = (w: number, h: number) => (lacquer ? plain(tone, { rough: 0.38, clearcoat: 0.35 }) : M.veneer(tone, w, h, true));
    const woodH = (w: number, h: number) => (lacquer ? plain(tone, { rough: 0.38, clearcoat: 0.35 }) : M.veneer(tone, w, h, false));
    const steel = pbr('brushed', '#a9acaf', { rep: [0.3, 0.3], rough: 1, metal: 1, normal: 0.4 });
    // Contramarco perfilado: tabla de 7 cm con un bocel en el canto interior, a los dos lados y arriba.
    const casing = glassDoor ? alu : woodV(0.07, ph);
    const cw = 0.07;
    for (const sx of [-1, 1]) {
      box(cw, ph + cw, 0.016, casing, sx * (pw / 2 + cw / 2), (ph + cw) / 2, 0.008, g);
      box(0.012, ph, 0.022, casing, sx * (pw / 2 + 0.006), ph / 2, 0.011, g);
    }
    box(pw + 2 * cw, cw, 0.016, glassDoor ? alu : woodH(pw + 2 * cw, cw), 0, ph + cw / 2, 0.008, g);
    box(pw + 0.024, 0.012, 0.022, glassDoor ? alu : woodH(pw, 0.012), 0, ph + 0.006, 0.011, g);
    const leaf = new THREE.Group();
    leaf.position.set(0, 0, -0.03);
    g.add(leaf);
    const LW = pw - 0.02;
    const LH = ph - 0.01;
    if (glassDoor) {
      frameRect(LW, LH, 0, 0, 0, 0.06, 0.04, alu, leaf);
      // Travesaño medio y vidrio templado en dos paños.
      box(LW - 0.1, 0.05, 0.04, alu, 0, 1.0, 0, leaf);
      for (const [y0g, hg] of [[0.06, 0.915], [1.025, LH - 1.085]] as const) {
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(LW - 0.1, hg + 0.01), glassM());
        gl.position.set(0, y0g + hg / 2, 0);
        leaf.add(gl);
      }
    } else {
      // Hoja de entablerado: largueros y travesaños de 4 cm de grueso; tableros rehundidos con
      // un bisel alrededor (alma de 2,4 cm).
      const T4 = 0.04;
      const sw = 0.12;
      const rails: [number, number][] = [[0, 0.22], [0.98, 0.16], [LH - 0.12, 0.12]];
      box(LW - 0.02, LH - 0.02, 0.016, woodV(LW, LH), 0, LH / 2, 0, leaf);
      for (const sx of [-1, 1]) box(sw, LH, T4, woodV(sw, LH), sx * (LW / 2 - sw / 2), LH / 2, 0, leaf);
      for (const [ry, rh] of rails) box(LW - 2 * sw, rh, T4, woodH(LW, rh), 0, ry + rh / 2, 0, leaf);
      // Moldura escalonada alrededor de cada tablero, entre el travesaño y el tablero rehundido.
      const bev = woodV(0.02, LH);
      for (let k = 0; k < 2; k++) {
        const y0p = k ? 0.98 + 0.16 : 0.22;
        const y1p = k ? LH - 0.12 : 0.98;
        const pwid = LW - 2 * sw;
        const ph2 = y1p - y0p;
        for (const sz of [-1, 1]) {
          for (const [bw2, bh2, bx, by, rz] of [[pwid, 0.022, 0, y0p + 0.011, 0], [pwid, 0.022, 0, y1p - 0.011, 0], [0.022, ph2, -pwid / 2 + 0.011, y0p + ph2 / 2, 0], [0.022, ph2, pwid / 2 - 0.011, y0p + ph2 / 2, 0]] as number[][]) {
            void rz;
            // Las horizontales un pelo más adentro: no se pisan con las verticales en las esquinas.
            box(bw2, bh2, bh2 < 0.03 ? 0.0056 : 0.006, bev, bx, by, sz * (bh2 < 0.03 ? 0.0118 : 0.012), leaf);
          }
        }
      }
    }
    // Tres bisagras de cazoleta vistas del lado del giro.
    for (const hy of [0.22, LH / 2 + 0.1, LH - 0.2]) {
      const k = cyl(0.007, 0.007, 0.1, steel, sideX * (LW / 2 + 0.002), hy, 0.021, leaf, 16);
      k.castShadow = true;
      cyl(0.0075, 0.0075, 0.006, steel, sideX * (LW / 2 + 0.002), hy + 0.053, 0.021, leaf, 16);
    }
    // Manija de palanca sobre roseta redonda y bocallave, del lado contrario a la bisagra.
    const hx = -sideX * (LW / 2 - 0.065);
    const hy = 1.0;
    const handle = glassDoor ? alu : steel;
    for (const zf of [1, -1]) {
      const zz = zf * 0.02;
      const rose = cyl(0.026, 0.026, 0.008, handle, hx, hy, zz + zf * 0.004, leaf, 32);
      rose.rotation.x = Math.PI / 2;
      const key = cyl(0.016, 0.016, 0.006, handle, hx, hy - 0.085, zz + zf * 0.003, leaf, 24);
      key.rotation.x = Math.PI / 2;
      box(0.004, 0.012, 0.002, plain('#111'), hx, hy - 0.085, zz + zf * 0.0065, leaf);
      const neck = cyl(0.008, 0.008, 0.05, handle, hx, hy, zz + zf * 0.03, leaf, 16);
      neck.rotation.x = Math.PI / 2;
      const lever = rbox(0.13, 0.017, 0.017, 0.008, handle, hx + sideX * 0.06, hy, zz + zf * 0.052, leaf);
      lever.castShadow = true;
    }
    // Arco de giro en el piso, como en un plano.
    const arc = new THREE.Mesh(new THREE.RingGeometry(pw - 0.012, pw - 0.004, 40, 1, sideX > 0 ? Math.PI / 2 : 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#9a958b', transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    arc.rotation.x = -Math.PI / 2;
    arc.position.set(sideX * (pw / 2), 0.004, 0);
    arc.scale.set(1, -1, 1);
    g.add(arc);
    return;
  }
  if (st2 === 'window') {
    // Ventana corrediza o proyectante en aluminio: marco, dos naves y alféizar. El marco va cerca
    // de la cara interior del muro: el espesor del vano casi no se ve desde el cuarto.
    const fz = -0.032;
    const fm = st.key === 'moody' || st.key === 'motor' ? alu : whiteAlu;
    frameRect(pw, ph, 0, y0, fz, 0.05, 0.06, fm, g);
    const half = (pw - 0.1) / 2;
    for (const [sx, dz] of [[-1, -0.012], [1, 0.012]] as const) {
      const xc = sx * (half / 2 + 0.005);
      // Las naves montan 1 cm sobre el marco arriba y abajo (quedan metidas en su riel): sin rendijas.
      frameRect(half + 0.03, ph - 0.08, xc, y0 + 0.04, fz + dz, 0.045, 0.025, fm, g);
      // El vidrio entra 6 mm en el perfil por cada lado: sin rendijas por donde se vea el exterior.
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(half - 0.028, ph - 0.158), glassM());
      gl.position.set(xc, cy, fz + dz);
      g.add(gl);
    }
    // Alfajía interior: piedra clara por defecto; mármol, travertino, granito, roble o pintada.
    // Sobresale 2 cm de la cara del muro (no choca con cortinas ni persianas) y llega hasta el marco.
    rbox(pw + 0.06, 0.025, 0.085, 0.004, sillMat(it.sillTone, st), 0, y0 - 0.0125, -0.0225, g);
    return;
  }
  // Puerta-ventana: dos naves batientes (french) o una fija y una corrediza (slider), cerca de la
  // cara interior del muro.
  const fz = -0.037;
  frameRect(pw, ph, 0, 0, fz, 0.05, 0.07, alu, g, false);
  box(pw, 0.02, 0.1, alu, 0, 0.01, fz, g); // umbral
  const n = 2;
  const lw = (pw - 0.1) / n;
  for (let k = 0; k < n; k++) {
    const xc = -pw / 2 + 0.05 + lw * (k + 0.5);
    const dz = st2 === 'slider' ? (k ? 0.02 : -0.02) : 0;
    const w = st2 === 'slider' ? lw + 0.04 : lw;
    // Las hojas montan 5 mm sobre el marco y el vidrio entra en el perfil: sin rendijas.
    frameRect(w + 0.01, ph - 0.062, xc, 0.016, fz + dz + 0.002, 0.04, 0.035, alu, g);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.068, ph - 0.138), glassM());
    gl.position.set(xc, (ph - 0.07) / 2 + 0.02, fz + dz);
    g.add(gl);
    if (st2 === 'french') rbox(0.016, 0.14, 0.02, 0.006, M.alu(), xc + (k ? -1 : 1) * (lw / 2 - 0.05), 1.05, fz + 0.04, g);
  }
  if (st2 === 'slider') rbox(0.02, 0.3, 0.025, 0.008, alu, -0.04, 1.05, fz + 0.04, g);
}

/** Material de la alfajía según el tono elegido. */
function sillMat(tone: string | undefined, st: StyleDef): THREE.Material {
  switch (tone) {
    case undefined:
    case '#d9d4c9': return pbr('stone', '#d9d4c9', { rep: [1, 0.3], rough: 1, normal: 0.3 });
    case '#ece9e3': return pbr('travertine', '#ece9e3', { rep: [1, 0.3], rough: 0.5, normal: 0.2, clearcoat: 0.6 });
    case '#d6c7ab': return pbr('travertine', '#d6c7ab', { rep: [1, 0.3], rough: 1, normal: 0.4 });
    case '#2a2a2a': return pbr('stone', '#2a2a2a', { rep: [1, 0.3], rough: 0.4, normal: 0.2, clearcoat: 0.8 });
    case '#b08a62': return M.oak(st, 1, tone);
    default: return plain(tone, { rough: 0.55 });
  }
}

/* ------------------------------ Decoración de muro ------------------------------ */
let flapTex: THREE.CanvasTexture | null = null;

/** Tablero split-flap de 15 × 3 fichas (Vestaboard Note) con el mensaje de AV Taller. */
function vestaboard(pw: number, ph: number, g: THREE.Group) {
  const D = 0.099;
  rbox(pw, ph, D, 0.004, plain('#141414', { rough: 0.45, metal: 0.3 }), 0, ph / 2, D / 2, g);
  if (!flapTex) {
    const cols = 15, rows = 3, cw = 64, ch = 96;
    const c = document.createElement('canvas');
    c.width = cols * cw;
    c.height = rows * ch;
    const x = c.getContext('2d') as CanvasRenderingContext2D;
    x.fillStyle = '#0b0b0b';
    x.fillRect(0, 0, c.width, c.height);
    const lines = ['', '   AV TALLER   ', '  DISEÑO VIVO  '];
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '600 60px Poppins, sans-serif';
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const x0 = k * cw, y0 = r * ch;
      x.fillStyle = '#1a1a1a';
      x.fillRect(x0 + 4, y0 + 4, cw - 8, ch - 8);
      // Línea de la ficha partida (split-flap).
      x.fillStyle = '#050505';
      x.fillRect(x0 + 4, y0 + ch / 2 - 1, cw - 8, 2);
      const chr = (lines[r] ?? '')[k] ?? ' ';
      if (chr !== ' ') { x.fillStyle = '#f1efe9'; x.fillText(chr, x0 + cw / 2, y0 + ch / 2 + 3); }
    }
    // Fichas de color en la fila superior, como suele usarse el tablero.
    ['#d97757', '#e8c26a', '#f1efe9'].forEach((col, i) => { x.fillStyle = col; x.fillRect((6 + i) * cw + 4, 4, cw - 8, ch - 8); });
    flapTex = new THREE.CanvasTexture(c);
    flapTex.colorSpace = THREE.SRGBColorSpace;
    flapTex.anisotropy = 8;
  }
  const face = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.03, ph - 0.03), new THREE.MeshStandardMaterial({ map: flapTex, roughness: 0.55 }));
  face.position.set(0, ph / 2, D + 0.0005);
  g.add(face);
}

/** Repisa flotante de madera con libros, una planta y un jarrón de cerámica. */
function wallShelf(pw: number, ph: number, g: THREE.Group, st: StyleDef, tone?: string) {
  const t = 0.03, dp = 0.2;
  rbox(pw, t, dp, 0.003, M.walnut(pw, tone), 0, t / 2, dp / 2, g);
  // Soportes ocultos: solo se ve la tabla flotante con su decoración.
  wallShelfDecor(g, pw, t, dp, Math.max(0.12, ph - t + 0.03), Math.round(pw * 1000), modernPalette(st));
}

/**
 * EKET: cubo de 35 cm colgado de su riel, con cantos frontales suavizados y la puerta embutida
 * (apertura a presión, sin manija). Nogal con la veta horizontal en la puerta o blanco mate.
 */
function eket(pw: number, ph: number, g: THREE.Group, tone?: string) {
  const col = tone ?? '#8a5f3e';
  const white = col === '#f2f0eb';
  // Nogal: chapa satinada con la veta horizontal en todas las caras (como el EKET). Blanco: lacado mate.
  const m = white ? plain(col, { rough: 0.5, clearcoat: 0.12 }) : M.veneer(col, pw, ph, false);
  const edge = white ? plain('#e9e6df', { rough: 0.55 }) : plain(new THREE.Color(col).multiplyScalar(0.82).getStyle(), { rough: 0.5, clearcoat: 0.2 });
  const dp = 0.35;
  const t = 0.018;
  // Riel de suspensión oculto detrás.
  box(pw * 0.9, 0.03, 0.01, plain('#9a9a9a', { rough: 0.4, metal: 0.8 }), 0, ph - 0.05, 0.005, g);
  // Caja: costados, techo, piso y fondo; cantos frontales suavizados.
  for (const sx of [-1, 1]) rbox(t, ph, dp, 0.004, m, sx * (pw / 2 - t / 2), ph / 2, dp / 2, g);
  for (const yy of [t / 2, ph - t / 2]) rbox(pw - 2 * t + 0.004, t, dp, 0.004, m, 0, yy, dp / 2, g);
  box(pw - 2 * t, ph - 2 * t, 0.006, plain('#1d1b19', { rough: 1 }), 0, ph / 2, 0.012, g);
  // Sombra de la junta alrededor de la puerta.
  box(pw - 2 * t, ph - 2 * t, 0.002, plain('#141210', { rough: 1 }), 0, ph / 2, dp - t - 0.004, g);
  // Puerta embutida 2 mm, con su canto de 1 mm más oscuro (tapacanto) y apertura a presión.
  const dw = pw - 2 * t - 0.004;
  const dh = ph - 2 * t - 0.004;
  rbox(dw, dh, t, 0.0015, edge, 0, ph / 2, dp - t / 2 - 0.002, g);
  box(dw - 0.002, dh - 0.002, 0.001, m, 0, ph / 2, dp - 0.0015, g);
}

/** Lámpara de pared en anillo de vidrio opal (VARMBLIXT). */
function donut(pw: number, lm: number, g: THREE.Group) {
  const r = pw / 2;
  const tubeR = r * 0.24;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r - tubeR, tubeR, 24, 64), glow('#ffd9b0', 1.6));
  ring.position.set(0, r, tubeR + 0.01);
  g.add(ring);
  cyl(0.03, 0.03, 0.02, plain('#e9e4da', { rough: 0.5 }), 0, r, 0.01, g, 24).rotation.x = Math.PI / 2;
  const l = pointLm(0xffc890, lm, 4);
  l.position.set(0, r, tubeR + 0.06);
  g.add(l);
}

/* ------------------------------ Cielo raso ------------------------------ */
export function buildCeilingItem(s: AppState, it: Placed, parent: THREE.Object3D): THREE.Group {
  const d = product(it.id);
  const g = group(it.uid, parent);
  g.position.set(it.x ?? 0, 0, it.z ?? 0);
  g.rotation.y = (it.rot * Math.PI) / 180;
  // Se apoya en la cara inferior del techo (más baja en el cielo con buña).
  const h = s.room.h - CEILINGS[s.ceiling ?? 'liso'].drop;
  if (d.style === 'track') { trackLight(it, h, g); return g; }
  if (d.style) { downlight(d, it, h, g); return g; }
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

/** Aro del color elegido para la luminaria (tone): blanco por defecto o negro. */
const trimOf = (it: Placed) => plain(it.tone ?? '#f2f1ec', { rough: 0.45 });

/**
 * Ojos de buey empotrados: aro a ras del cielo, cámara antideslumbrante con la lente hundida y luz de
 * foco hacia abajo. El orientable inclina el cabezal 25°; el sin marco solo deja ver la luz; el
 * bañador de pared tiene óptica asimétrica hacia el muro (frente del objeto, +z).
 */
function downlight(d: Product, it: Placed, h: number, g: THREE.Group) {
  const st = d.style;
  const R = st === 'trimless' ? 0.03 : 0.045;
  const yc = h - 0.0015;
  if (st !== 'trimless') lathe([[R * 0.72, 0], [R, 0], [R, 0.003], [R * 0.72, 0.003]], trimOf(it), 0, yc - 0.0015, 0, g, 40);
  // Cámara: anillo interior oscuro (reflector negro mate) y la lente al fondo.
  const inner = st === 'trimless' ? R : R * 0.72;
  const cam = new THREE.Mesh(new THREE.CircleGeometry(inner, 40), plain('#141414', { rough: 0.9 }));
  cam.rotation.x = Math.PI / 2;
  cam.position.y = yc - 0.0002;
  g.add(cam);
  const head = new THREE.Group();
  head.position.set(0, yc - 0.0004, 0);
  // Orientable: el cabezal y la luz se inclinan hacia el frente.
  if (st === 'orient') head.rotation.x = -0.42;
  g.add(head);
  if (st === 'orient') lathe([[0, 0], [inner * 0.95, 0], [inner * 0.95, -0.012], [0, -0.012]], plain('#1b1b1b', { rough: 0.6 }), 0, 0.006, 0, head, 32);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(inner * (st === 'washer' ? 0.85 : 0.42), 32), glow('#fff4e4', 3));
  lens.rotation.x = Math.PI / 2;
  lens.position.y = st === 'orient' ? -0.012 : -0.0003;
  head.add(lens);
  if (st === 'washer') {
    // Visera que tapa media lente: la luz sale hacia el muro.
    const v = new THREE.Mesh(new THREE.CircleGeometry(inner * 0.86, 32, 0, Math.PI), plain('#141414', { rough: 0.9 }));
    v.rotation.x = Math.PI / 2;
    v.position.y = -0.0006;
    head.add(v);
  }
  const angle = st === 'orient' ? 0.24 : st === 'trimless' ? 0.28 : st === 'washer' ? 0.75 : 0.33;
  const l = spotLm(0xfff1de, d.lm ?? 800, angle);
  l.penumbra = 0.6;
  l.position.set(0, -0.01, 0);
  l.target.position.set(0, -2, st === 'washer' ? 1.2 : st === 'orient' ? 0.9 : 0);
  head.add(l, l.target);
}

/**
 * Riel magnético empotrado: perfil en U a ras del cielo (negro o blanco) con los módulos encajados y
 * repartidos a lo largo (eje x local): spots orientables, lineales difusos, rejillas de 6 focos y
 * colgantes cilíndricos. Cada módulo lleva su luz.
 */
function trackLight(it: Placed, h: number, g: THREE.Group) {
  const d = product(it.id);
  const L = d.dims?.[0] ?? 1;
  const body = plain(it.tone ?? '#141414', { rough: 0.45 });
  const yc = h - 0.0015;
  // Perfil: dos labios a ras y el canal oscuro al fondo.
  for (const sz of [-1, 1]) box(L, 0.003, 0.006, body, 0, yc - 0.0015, sz * 0.0145, g);
  box(L, 0.002, 0.023, plain('#050505', { rough: 1 }), 0, yc + 0.0005, 0, g);
  for (const sx of [-1, 1]) box(0.006, 0.003, 0.035, body, sx * (L / 2 - 0.003), yc - 0.0015, 0, g);
  const mods = it.mods ?? TRACK_DEFAULT[d.id] ?? [];
  const n = mods.length;
  const glowM = glow('#fff4e4', 3);
  mods.forEach((m, i) => {
    const x = -L / 2 + (L * (i + 0.5)) / Math.max(1, n);
    const def = TRACK_MODS[m];
    const mg = new THREE.Group();
    mg.position.set(x, yc - 0.003, 0);
    g.add(mg);
    if (m === 'spot') {
      // Adaptador magnético, horquilla y cilindro inclinado 20° con la lente hundida.
      box(0.03, 0.012, 0.02, body, 0, -0.006, 0, mg);
      const head = new THREE.Group();
      head.position.set(0, -0.045, 0);
      head.rotation.x = -0.35;
      mg.add(head);
      cyl(0.024, 0.024, 0.075, body, 0, 0, 0, head, 28);
      const ln = new THREE.Mesh(new THREE.CircleGeometry(0.012, 24), glowM);
      ln.rotation.x = Math.PI / 2;
      ln.position.y = -0.0378;
      head.add(ln);
      const l = spotLm(0xfff1de, def.lm, 0.21);
      l.penumbra = 0.5;
      l.position.set(0, -0.04, 0);
      l.target.position.set(0, -2, 0);
      head.add(l, l.target);
    } else if (m === 'line') {
      box(0.3, 0.022, 0.022, body, 0, -0.011, 0, mg);
      box(0.29, 0.002, 0.016, glowM, 0, -0.0225, 0, mg);
      const l = new THREE.RectAreaLight(0xfff1de, (def.lm / (Math.PI * 0.29 * 0.016)) * PHOT, 0.29, 0.016);
      l.position.set(0, -0.024, 0);
      l.rotation.x = -Math.PI / 2;
      mg.add(l);
    } else if (m === 'grid') {
      box(0.22, 0.026, 0.024, body, 0, -0.013, 0, mg);
      for (let k = 0; k < 6; k++) {
        const c = cyl(0.008, 0.008, 0.002, glowM, -0.09 + k * 0.036, -0.0265, 0, mg, 16);
        c.castShadow = false;
      }
      const l = spotLm(0xfff1de, def.lm, 0.38);
      l.position.set(0, -0.03, 0);
      l.target.position.set(0, -2, 0);
      mg.add(l, l.target);
    } else {
      // Colgante: cable de 60 cm y cilindro con difusor abajo.
      box(0.02, 0.01, 0.02, body, 0, -0.005, 0, mg);
      cyl(0.0012, 0.0012, 0.6, plain('#111'), 0, -0.31, 0, mg, 6);
      cyl(0.03, 0.03, 0.14, body, 0, -0.68, 0, mg, 32);
      const df = new THREE.Mesh(new THREE.CircleGeometry(0.026, 24), glowM);
      df.rotation.x = Math.PI / 2;
      df.position.y = -0.751;
      mg.add(df);
      const l = spotLm(0xfff1de, def.lm, 0.5);
      l.position.set(0, -0.76, 0);
      l.target.position.set(0, -2, 0);
      mg.add(l, l.target);
    }
  });
}

/* ------------------------------ Pantallas y accesorios ------------------------------ */
/** Pantallas con carcasa de aluminio (Apple, Samsung ViewFinity). */
const aluShell = (d: Product) => d.brand === 'Apple' || d.id === 'mon-s9';

function monitorPanel(d: Product, g: THREE.Object3D, w: number, h: number, wp: Wallpaper, span?: { total: number; x0: number }) {
  // Fondo de pantalla recortado al formato del panel; con varias pantallas, extendido entre todas.
  const tex = span ? spanTex(WALLPAPER_URL[wp.id], span.total, h, span.x0, w) : artTex(WALLPAPER_URL[wp.id], w / h);
  const screenM = new THREE.MeshPhysicalMaterial({ map: tex, emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.9, roughness: 0.2, clearcoat: 0.6 });
  const alum = aluShell(d);
  const shell = alum ? pbr('brushed', '#c7c8ca', { rep: [1, 1], rough: 1, metal: 1, normal: 0.3 }) : plain('#141415', { rough: 0.55 });
  const backC = alum ? shell : plain(d.brand === 'LG' ? '#1d1d20' : d.brand === 'Dell' ? '#2b2c2f' : '#18181a', { rough: 0.62 });
  const bodyW = Math.max(w + 0.01, d.bodyW ?? w + 0.016);
  const bodyH = Math.max(h + 0.01, (d.bodyH ?? h + 0.03) - 0.0);
  // Vidrio frontal negro (borde inactivo del panel) y bisel fino de 2 mm alrededor.
  const black = plain('#050506', { rough: 0.08, clearcoat: 1 });
  const bezel = alum ? plain('#0b0b0c', { rough: 0.3 }) : plain('#0e0e0f', { rough: 0.4 });
  const chin = Math.max(0, bodyH - h - 0.012);
  if (!d.curve) {
    // Frente: marco delgado; el mentón (si lo hay) abajo.
    rbox(bodyW, bodyH, 0.008, 0.003, bezel, 0, -chin / 2, -0.004, g);
    box(w + 0.006, h + 0.006, 0.001, black, 0, 0, 0.0001, g);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenM);
    scr.position.z = 0.0008;
    g.add(scr);
    if (chin > 0.005) {
      // Logo discreto en el mentón y luz de encendido.
      box(0.022, 0.003, 0.0008, plain(alum ? '#9a9c9f' : '#5a5a5d', { rough: 0.3, metal: 0.8 }), 0, -h / 2 - chin / 2 - 0.004, 0.0002, g);
      box(0.003, 0.0015, 0.0008, glow('#f2f2f2', 0.5), bodyW / 2 - 0.03, -h / 2 - chin / 2 - 0.004, 0.0002, g);
    }
    // Carcasa trasera: plana en los bordes y con un lomo redondeado al centro, con la montura
    // VESA, ranuras de ventilación y el hueco de los puertos.
    const depth = Math.min(0.06, d.bodyD ?? 0.05);
    const backGeo = new THREE.BoxGeometry(bodyW, bodyH, 0.012, 1, 1, 1);
    const bk = new THREE.Mesh(backGeo, backC);
    bk.position.set(0, -chin / 2, -0.014);
    bk.castShadow = true;
    g.add(bk);
    // Lomo trasero redondeado (electrónica) un poco más bajo que el centro, como en los monitores reales.
    const hd = depth - 0.012;
    const hump = rbox(bodyW * 0.62, bodyH * 0.62, hd, Math.min(0.025, hd / 2 - 0.001), backC, 0, -chin / 2 - bodyH * 0.06, -0.02 - hd / 2, g);
    hump.castShadow = true;
    const pad = rbox(0.13, 0.13, 0.012, 0.01, backC, 0, -chin / 2 - bodyH * 0.06, -0.012 - depth + 0.002, g);
    pad.castShadow = true;
    for (const [vx, vy] of [[-0.05, -0.05], [0.05, -0.05], [-0.05, 0.05], [0.05, 0.05]]) cyl(0.003, 0.003, 0.004, plain('#555', { rough: 0.3, metal: 0.9 }), vx, -chin / 2 - bodyH * 0.06 + vy, -0.012 - depth - 0.003, g, 10).rotation.x = Math.PI / 2;
    const slot = plain('#0a0a0a', { rough: 1 });
    for (let k = -6; k <= 6; k++) box(0.004, 0.05, 0.002, slot, k * 0.012, bodyH * 0.34 - chin / 2, -0.021, g);
    box(bodyW * 0.3, 0.035, 0.004, slot, 0, -bodyH * 0.32 - chin / 2, -0.021, g);
  } else {
    const R = d.curve;
    const phi = Math.asin(Math.min(1, w / 2 / R));
    const phiB = Math.asin(Math.min(1, bodyW / 2 / (R + 0.012)));
    const scrGeo = new THREE.CylinderGeometry(R, R, h, 96, 1, true, Math.PI - phi, 2 * phi);
    // Se ve por dentro del cilindro: normales hacia el usuario, triángulos invertidos y textura
    // sin espejo. Así la pantalla es opaca y refleja el cuarto, no lo que tiene detrás.
    const nrm = scrGeo.attributes.normal;
    for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i));
    const uv = scrGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    const idx = scrGeo.index as THREE.BufferAttribute;
    for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 2)); idx.setX(i + 2, a); }
    const scr = new THREE.Mesh(scrGeo, screenM);
    scr.position.z = R;
    g.add(scr);
    // Bisel curvo: franjas negras arriba y abajo del panel, siguiendo la curva.
    for (const sy of [-1, 1]) {
      const bz = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.001, R + 0.001, 0.006, 96, 1, true, Math.PI - phiB, 2 * phiB), plain('#0b0b0c', { rough: 0.4, side: THREE.DoubleSide }));
      bz.position.set(0, sy * (h / 2 + 0.003), R);
      g.add(bz);
    }
    const backGeo = new THREE.CylinderGeometry(R + 0.012, R + 0.012, bodyH, 96, 1, true, Math.PI - phiB, 2 * phiB);
    const back = new THREE.Mesh(backGeo, plain(d.brand === 'LG' ? '#1d1d20' : '#f0efeb', { rough: 0.55, side: THREE.DoubleSide }));
    back.position.z = R;
    back.castShadow = true;
    g.add(back);
    // Tapas laterales de la carcasa curva.
    for (const sx of [-1, 1]) {
      const a = Math.PI - phiB + (sx > 0 ? 2 * phiB : 0);
      box(0.014, bodyH, 0.014, plain('#141415', { rough: 0.5 }), R * Math.sin(a) + sx * 0.002, 0, R + (R + 0.006) * Math.cos(a), g).rotation.y = sx * phiB;
    }
    const z0 = -0.012 - R * (1 - Math.cos(phi)) * 0.15;
    rbox(w * 0.42, h * 0.55, Math.min(0.1, (d.bodyD ?? 0.1) * 0.45), 0.035, backC, 0, -h * 0.05, z0 - 0.03, g);
    // Anillo de luz trasero de los Odyssey.
    if (d.brand === 'Samsung') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.004, 8, 40), glow('#6aa8ff', 0.8));
      ring.position.set(0, -h * 0.02, z0 - 0.08);
      g.add(ring);
    }
  }
  // La pantalla también alumbra: luz de área con la luminancia media del contenido (cd/m²),
  // que baña el teclado, el tablero y la cara del usuario (se nota sobre todo de noche).
  const l = new THREE.RectAreaLight(wp.tint, wp.nits * PHOT, w * 0.96, h * 0.96);
  l.position.z = 0.004;
  l.rotation.y = Math.PI;
  g.add(l);
}


/** Pantallas, bases o brazos y accesorios, en coordenadas locales del escritorio o cockpit. */
export function buildRig(s: AppState, rig: Rig, hostG: THREE.Object3D, _st?: StyleDef): void {
  const wp = wallpaperOf(s);
  // Pantallas de la misma altura en fila: el fondo se extiende de punta a punta (con el marco entre ellas).
  const P = rig.panels;
  const sameH = P.length > 1 && P.every((p) => Math.abs(p.h - P[0].h) < 0.01);
  const gap = 0.02;
  const total = P.reduce((t, p) => t + p.w, 0) + gap * (P.length - 1);
  let acc = 0;
  const spans = P.map((p) => { const sp = sameH ? { total, x0: acc } : undefined; acc += p.w + gap; return sp; });
  const st = _st;
  const metal = plain('#1e1e1d', { rough: 0.35, metal: 0.6 });
  const alu = M.alu();
  const D = rig.hd.dims ?? [1, 1, 1];
  const groups = new Map<number, THREE.Group>();
  const gOf = (uid: number) => { let g = groups.get(uid); if (!g) { g = group(uid, hostG); groups.set(uid, g); } return g; };

  const arms = s.items.filter((i) => product(i.id).kind === 'arm');
  /** Pantallas que alcanzan los brazos; las que sobran llevan su propia base. */
  const armCap = arms.reduce((t, a) => t + (product(a.id).arms ?? 1), 0);
  rig.panels.forEach((p, i) => {
    const g = gOf(p.uid);
    const pg = new THREE.Group();
    pg.position.set(p.x, p.y, p.z);
    pg.rotation.y = p.yaw;
    // Cada pantalla de la cadena se selecciona por separado.
    pg.userData.panel = i;
    g.add(pg);
    monitorPanel(p.d, pg, p.w, p.h, wp, spans[i]);
    if (rig.mountKind === 'base' || (rig.mountKind === 'brazo' && i >= armCap)) {
      // Base propia: cuello regulable y pie en V sobre el tablero o la repisa.
      const bm = aluShell(p.d) ? alu : metal;
      const neckH = p.y - rig.standY;
      // Cuello con canal de cables y articulación de inclinación detrás de la carcasa.
      rbox(0.055, neckH, 0.028, 0.01, bm, 0, -neckH / 2 + 0.03, -0.085, pg);
      box(0.018, neckH * 0.55, 0.004, plain('#0b0b0b', { rough: 1 }), 0, -neckH * 0.45, -0.1, pg);
      const hinge = cyl(0.016, 0.016, 0.07, bm, 0, 0.02, -0.072, pg, 20);
      hinge.rotation.z = Math.PI / 2;
      const foot = new THREE.Group();
      foot.position.set(0, rig.standY - p.y + 0.006, -0.08);
      pg.add(foot);
      if (aluShell(p.d)) rbox(0.2, 0.008, 0.2, 0.02, bm, 0, -0.002, 0.06, foot);
      else if (p.d.brand === 'Dell' || p.d.brand === 'Samsung') rbox(0.24, 0.012, 0.19, 0.04, bm, 0, 0, 0.05, foot);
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
  // Cada brazo va en un poste en el borde de atrás, alineado con sus pantallas, y llega a cada una
  // por detrás del arco (a un radio mayor que el de las pantallas): nunca cruza por delante de otra.
  if (rig.mountKind === 'brazo') {
    const e = rig.eye;
    let next = 0;
    arms.forEach((a) => {
      const ad = product(a.id);
      const g = gOf(a.uid);
      const targets = rig.panels.slice(next, next + (ad.arms ?? 1));
      next += ad.arms ?? 1;
      if (!targets.length) return;
      const mean = targets.reduce((t, p) => t - p.yaw, 0) / targets.length;
      const pz = -D[1] / 2 + 0.05;
      const lim = D[0] / 2 - 0.06;
      const px = Math.max(-lim, Math.min(lim, e.x + (e.z - pz) * Math.tan(Math.max(-1.2, Math.min(1.2, mean)))));
      const poleH = 0.45;
      cyl(0.016, 0.016, poleH, alu, px, rig.top + poleH / 2, pz, g, 24);
      rbox(0.07, 0.06, 0.09, 0.008, metal, px, rig.top - 0.02, pz, g);
      const cp = Math.atan2(px - e.x, e.z - pz);
      const rb = Math.max(rig.dist + 0.14, Math.hypot(px - e.x, e.z - pz));
      targets.forEach((p) => {
        const c = -p.yaw;
        const back = new THREE.Vector3(0, 0, -0.06).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw).add(new THREE.Vector3(p.x, p.y, p.z));
        const y0 = Math.min(rig.top + poleH - 0.04, p.y + 0.06);
        const pts: [number, number, number][] = [[px, y0, pz]];
        const n = Math.max(1, Math.ceil(Math.abs(c - cp) / 0.25));
        for (let k = 1; k <= n; k++) {
          const ang = cp + ((c - cp) * k) / n;
          pts.push([e.x + rb * Math.sin(ang), y0, e.z - rb * Math.cos(ang)]);
        }
        pts.push([back.x, back.y, back.z]);
        tube(pts, 0.014, alu, g);
        rbox(0.1, 0.1, 0.012, 0.004, metal, back.x, back.y, back.z, g).rotation.y = p.yaw;
      });
    });
  }

  const center = rig.panels[Math.floor(rig.panels.length / 2)];
  const att = s.items.filter((i) => product(i.id).mount === 'desk' && !i.free);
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
      const standTone = att.find((x) => product(x.id).kind === 'spkstand')?.tone;
      rig.speakers.forEach((sp) => {
        const sg = new THREE.Group();
        const [sw, sd] = d.spk ?? [0.1, 0.1, 0.15];
        sg.position.set(sp.x, sp.y, sp.z);
        sg.rotation.y = sp.yaw;
        // Cada parlante del par se selecciona y se mueve por separado.
        sg.userData.side = sp.side;
        g.add(sg);
        if (!rig.isDesk) cyl(0.012, 0.012, sp.y, metal, 0, -sp.y / 2, 0, sg, 12);
        if (sp.stand > 0) {
          // Soporte BALOLO: bandeja de nogal sobre patas de acero negro.
          const H = sp.stand;
          const wal = M.walnut(0.3, standTone);
          rbox(sw + 0.01, 0.018, sd + 0.01, 0.004, wal, 0, -0.009, 0, sg);
          const steel = M.powder('#161615');
          for (const sx of [-1, 1]) {
            rbox(0.008, H - 0.018, sd * 0.8, 0.002, steel, sx * (sw / 2 - 0.01), -0.018 - (H - 0.018) / 2, 0, sg);
            rbox(0.03, 0.006, sd * 0.8, 0.002, steel, sx * (sw / 2 - 0.022), -H + 0.003, 0, sg);
          }
        }
        speaker(d, sg, sp.side);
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
      // Al lado derecho de la barra de luz, con la pinza por detrás del monitor.
      webcam(cg, 0.16, -0.025, 0, 0.03);
    } else if (d.kind === 'mic') {
      if (d.brand === 'DJI') {
        rbox(0.05, 0.02, 0.03, 0.006, plain('#1a1a1a'), (rig.isDesk ? 0.35 : 0.3), rig.isDesk ? rig.top + 0.01 : 0.7, rig.eye.z - 0.5, g);
      } else {
        // Prensa en la esquina posterior derecha; el micrófono queda frente a la boca, un poco abajo y a un lado.
        const bx = rig.isDesk ? D[0] / 2 - 0.1 : 0.36;
        const bz = rig.isDesk ? -D[1] / 2 + 0.06 : rig.eye.z - 0.3;
        const by = rig.isDesk ? rig.top : 0.6;
        const mouth = new THREE.Vector3(rig.eye.x, rig.eye.y - 0.1, rig.eye.z);
        const at = new THREE.Vector3(rig.eye.x + 0.1, rig.eye.y - 0.16, rig.eye.z - 0.22);
        micBoom(g, new THREE.Vector3(bx, by, bz), at, mouth, rig.isDesk ? rig.top : null);
      }
    } else if (d.kind === 'tray' && rig.isDesk) {
      rbox(D[0] * 0.6, 0.07, 0.12, 0.004, plain('#262626', { rough: 0.6, metal: 0.3 }), 0, rig.top - 0.1, -D[1] / 2 + 0.09, g);
    }
  }
}
