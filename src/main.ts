import './styles.css';
import { addItem, duplicateItem, freeItem, onPlan, placeOn, anchorToWall, clampIn, collides, footprint, isDeskAcc, loadPreset, newState, removeItem, resetDeskAcc, rotateItem, setPosition, setDeskSize, setRotation, turnItem, wallToWall } from './core/layout';
import { clampAlong, clampBoiserie, panelRaw, setPanelBase, wallBox } from './core/walls';
import { keepBothLabel, replaceWith, rivalsOf } from './core/coexist';
import { computeRig, setDeskHeight } from './core/rig';
import { CITIES, dayOfYear, hourText, sunOf, sunVector } from './core/sun';
import { moveChain, resetChain, setHinge, startChain, turnScreen } from './core/screens';
import { analyze, budget } from './core/rules';
import { applyDesign, designOf, designParam, packDesign, unpackDesign, upsertSaved, type SavedDesign } from './core/share';
import { esc, money } from './core/format';
import { ANTHRO } from './core/rig';
import { n1 } from './core/format';
import { toWorld, wallFrame } from './core/geometry';
import { product } from './data/catalog';
import { TRACK_DEFAULT } from './data/track';
import { PROFILE_NAMES, wallFinish } from './data/styles';
import type { AppState, Placed, Profile, WallView } from './core/types';
import { buzz, Viewer, type ViewMode } from './scene/viewer';
import { setThumbGate, startThumbs } from './scene/thumbs';
import { saveFile } from './ui/save';
import {
  $, budgetText, renderActbar, renderBudget, renderCatalog, renderFams, renderKpis, renderSceneList,
  renderSelection, renderStyles, renderValidation, type UiActions,
} from './ui/panels';

const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } },
};

const s: AppState = newState();
const mq = matchMedia('(max-width: 900px)');
const narrow = mq.matches;
/** En celular la interfaz es de juego: 3D a pantalla completa, barra inferior y hojas deslizables. */
const mobile = () => mq.matches;
if (narrow) { s.quality = 'rapida'; s.dims = false; }

type Sheet = 'cat' | 'space' | 'val' | 'bud';

/* Paneles flotantes (pantalla grande): se mueven por su título y se cambian de tamaño desde la esquina. */
const paneKey = (p: HTMLElement) => 'avt-pane-' + (p.classList.contains('left') ? 'left' : 'right');
function placePane(p: HTMLElement, l: number, t: number) {
  const r = p.getBoundingClientRect();
  p.style.left = Math.max(8, Math.min(innerWidth - Math.min(r.width, 120), l)) + 'px';
  p.style.top = Math.max(8, Math.min(innerHeight - 60, t)) + 'px';
}
function savePane(p: HTMLElement) {
  if (mobile()) return;
  const r = p.getBoundingClientRect();
  store.set(paneKey(p), JSON.stringify({ l: r.left, t: r.top, w: r.width, h: r.height }));
}
function restorePanes() {
  document.querySelectorAll<HTMLElement>('.pane').forEach((p) => {
    if (mobile()) { p.style.left = p.style.top = p.style.width = p.style.height = ''; return; }
    try {
      const g = JSON.parse(store.get(paneKey(p)) ?? 'null') as { l: number; t: number; w: number; h: number } | null;
      if (!g) return;
      p.style.width = g.w + 'px';
      p.style.height = g.h + 'px';
      placePane(p, g.l, g.t);
    } catch { /* geometría guardada inválida */ }
  });
}
const SHEET_TITLES: Record<Sheet, string> = { cat: 'Catálogo', space: 'Espacio y estilo', val: 'Validación', bud: 'Presupuesto' };
function openSheet(k: Sheet | null) {
  const cur = document.body.dataset.sheet;
  if (k && cur === k) k = null;
  if (k) {
    document.body.dataset.sheet = k;
    if (k !== 'space') actions.setTab(k);
    $('sheetTitle').textContent = SHEET_TITLES[k];
  } else delete document.body.dataset.sheet;
  document.querySelectorAll<HTMLButtonElement>('#dock [data-sheet]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sheet === k)));
}

/** Diálogo de decisión con botones; Esc o tocar afuera cancela. */
function choose(title: string, text: string, opts: { label: string; primary?: boolean; run: () => void }[]) {
  const box = $('choice');
  $('chTitle').textContent = title;
  $('chText').textContent = text;
  const btns = $('chBtns');
  btns.innerHTML = '';
  const close = () => { box.hidden = true; removeEventListener('keydown', onKey); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  opts.forEach((o) => {
    const b = document.createElement('button');
    b.className = 'btn' + (o.primary ? ' primary' : '');
    b.textContent = o.label;
    b.onclick = () => { close(); o.run(); };
    btns.appendChild(b);
  });
  box.onclick = (e) => { if (e.target === box) close(); };
  addEventListener('keydown', onKey);
  box.hidden = false;
  (btns.firstElementChild as HTMLButtonElement | null)?.focus();
}

let toastT = 0;
function toast(msg: string) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = window.setTimeout(() => t.classList.remove('on'), 1800);
}
const st0 = Number(store.get('avt-stature'));
if (st0 >= 140 && st0 <= 210) s.stature = st0;

const actions: UiActions = {
  add(id) {
    const done = (msg: string) => { refresh(); if (mobile()) { openSheet(null); toast(msg); buzz(15); } };
    const rivals = rivalsOf(s, id);
    if (!rivals.length) { addItem(s, id); done('Agregado: ' + product(id).name); return; }
    // Ya hay uno del mismo tipo: reemplazarlo, conservar ambos (apilar si es tapete) o cancelar.
    const old = rivals[rivals.length - 1];
    const nOld = product(old.id).name;
    const nNew = product(id).name;
    choose(`Ya hay ${rivals.length > 1 ? rivals.length + ' de este tipo' : 'uno de este tipo'}: ${nOld}`, `¿Qué hacemos con ${nNew}?`, [
      { label: `Reemplazar ${nOld}`, primary: true, run: () => {
        const it = replaceWith(s, old, id);
        // Un escritorio más grande no puede salirse del cuarto; el flotante queda anclado al muro.
        if (product(id).mount === 'floor') clampIn(s, it);
        if (product(id).style === 'float') anchorToWall(s, it);
        done('Reemplazado por ' + nNew);
      } },
      { label: keepBothLabel(id), run: () => { addItem(s, id); done('Agregado: ' + nNew); } },
      { label: 'Cancelar', run: () => {} },
    ]);
  },
  remove(uid) { removeItem(s, uid); document.body.classList.remove('details'); refresh(); buzz(20); },
  duplicate(uid) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    duplicateItem(s, it);
    refresh();
    toast(`${product(it.id).name}: copia agregada.`);
    buzz(15);
  },
  select(uid) { s.sel = uid; viewer.updateSelection(); renderSelection(s, actions); renderSceneList(s, actions); renderActbar(s, actions); },
  turn(uid, d) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    if (isDeskAcc(it) && it.lx == null) pinDeskAcc(it);
    if (product(it.id).kind === 'monitor') turnScreen(s, selPanelOf(it), d);
    else turnItem(s, it, d);
    refresh();
    buzz(8);
  },
  nudge(uid, r, u) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    const d = product(it.id);
    const step = s.snap ? 0.05 : 0.01;
    const ax = viewer.screenAxes();
    const dx = (ax.right.x * r + ax.up.x * u) * step;
    const dz = (ax.right.z * r + ax.up.z * u) * step;
    if (onPlan(it)) {
      it.x += dx;
      it.z += dz;
      clampIn(s, it);
    } else if (isDeskAcc(it)) {
      // Sobre el escritorio: pasos de 1 cm en los ejes del cuarto, llevados a los del tablero.
      pinDeskAcc(it);
      const host = computeRig(s)?.host;
      const r = ((host?.rot ?? 0) * Math.PI) / 180;
      const k = 0.01 / step;
      it.lx = (it.lx ?? 0) + (dx * Math.cos(r) - dz * Math.sin(r)) * k;
      it.lz = (it.lz ?? 0) + (dx * Math.sin(r) + dz * Math.cos(r)) * k;
    } else if (d.kind === 'monitor') {
      // La cadena de pantallas se mueve completa, 1 cm en los ejes del tablero.
      const host = startChain(s);
      const r = ((host?.rot ?? 0) * Math.PI) / 180;
      const k = 0.01 / step;
      if (host?.chain) moveChain(s, host.chain.x + (dx * Math.cos(r) - dz * Math.sin(r)) * k, host.chain.z + (dx * Math.sin(r) + dz * Math.cos(r)) * k);
    } else if (d.kind === 'speaker') {
      // Parlante elegido del par: se fija donde está y se mueve 1 cm en los ejes del tablero.
      const rig = computeRig(s);
      const sp = rig?.speakers.find((x) => x.side === (s.selSide ?? -1));
      if (!rig?.isDesk || !sp) return;
      const r = (rig.host.rot * Math.PI) / 180;
      const k = 0.01 / step;
      const p: [number, number] = [sp.x + (dx * Math.cos(r) - dz * Math.sin(r)) * k, sp.z + (dx * Math.sin(r) + dz * Math.cos(r)) * k];
      if (sp.side < 0) it.spL = p; else it.spR = p;
    } else if (d.mount === 'wall') {
      const len = d.kind === 'panel' || d.kind === 'walldecor' ? wallBox(s, it).pw : it.len ?? 0.5;
      const fr = wallFrame(s.room, it.wall ?? 'back');
      it.w = clampAlong(s, it, (it.w ?? 0) + dx * fr.u.x + dz * fr.u.z, len);
    }
    refresh();
    buzz(collides(s, it) ? 35 : 5);
  },
  details() { document.body.classList.toggle('details'); },
  resetAcc(uid) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    resetDeskAcc(it);
    refresh();
  },
  setTone(uid, key, c) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    if (c) it[key] = c; else delete it[key];
    refresh();
  },
  setPanel(uid, pw, ph, y) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    Object.assign(it, { pw, ph, y });
    // Se guardan las medidas sin el recorte del boiserie (ese se calcula siempre en vivo).
    const b = panelRaw(s, it);
    Object.assign(it, { pw: b.pw, ph: b.ph, y: b.y0 });
    it.w = clampAlong(s, it, it.w ?? 0, b.pw);
    refresh();
  },
  setPanelBase(uid, base) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    setPanelBase(s, it, base);
    refresh();
  },
  setBoiserie(uid, h) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    it.ph = clampBoiserie(h);
    refresh();
  },
  setOpening(uid, pw, ph, y) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    Object.assign(it, { pw, ph });
    if (y != null) it.y = y;
    // Se guarda lo que realmente cabe en el muro.
    const b = wallBox(s, it);
    Object.assign(it, { pw: b.pw, ph: b.ph, y: b.y0 });
    it.w = clampAlong(s, it, it.w ?? 0, b.pw);
    refresh();
  },
  flipDoor(uid) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    it.flip = !it.flip;
    refresh();
  },
  trackMod(uid, add, removeAt) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    const mods = [...(it.mods ?? TRACK_DEFAULT[it.id] ?? [])];
    if (add) mods.push(add);
    else if (removeAt != null) mods.splice(removeAt, 1);
    it.mods = mods;
    refresh();
  },
  setScale(uid, k, live) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    it.scale = Math.round(k * 100) / 100;
    if (it.scale === 1) delete it.scale;
    // Al crecer, que no se salga del muro.
    const b = wallBox(s, it);
    it.w = clampAlong(s, it, it.w ?? 0, b.pw);
    if (live) refreshKeepCard(); else refresh();
  },
  putOn(uid, supUid) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    const sup = supUid == null ? null : s.items.find((i) => i.uid === supUid) ?? null;
    placeOn(s, it, sup);
    refresh();
    toast(sup ? `Sobre ${product(sup.id).name}.` : 'En el piso.');
  },
  setFree(uid, free) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    if (free) {
      // Queda en planta donde estaba sobre el tablero, y luego se lleva al primer mueble libre o al piso.
      const rig = computeRig(s);
      const a = rig?.acc.find((x) => x.uid === uid);
      const w = rig && a ? toWorld(rig.host, a.x, a.z) : { x: 0, z: 0 };
      freeItem(it, true, { x: w.x, z: w.z, rot: rig?.host.rot ?? 0 });
      placeOn(s, it, null);
    } else freeItem(it, false);
    refresh();
  },
  setWallpaper(id) {
    if (id) s.wallpaper = id; else delete s.wallpaper;
    refreshKeepCard();
    renderSelection(s, actions);
  },
  setDeskH(uid, h, live) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    setDeskHeight(it, h);
    // Mientras se arrastra el deslizador, se redibuja sin rehacer la ficha.
    if (live) refreshKeepCard(); else refresh();
  },
  setSize(uid, w, dp) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    setDeskSize(s, it, w, dp);
    refresh();
  },
  wallToWall(uid) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    wallToWall(s, it);
    refresh();
  },
  setSide(side) {
    s.selSide = side;
    viewer.updateSelection();
    renderSelection(s, actions);
  },
  resetSpeakers(uid) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    delete it.spL;
    delete it.spR;
    delete it.spLr;
    delete it.spRr;
    refresh();
  },
  setSurface(k, kind, tone) {
    // Un acabado nuevo vuelve a su tono de referencia; un tono vacío también.
    const tn = tone || undefined;
    if (k === 'floor') {
      if (kind) { s.floor = kind as AppState['floor']; s.floorTone = undefined; } else s.floorTone = tn;
    } else if (k === 'ceiling') {
      if (kind) { s.ceiling = kind === 'liso' ? undefined : (kind as AppState['ceiling']); s.ceilingTone = undefined; } else s.ceilingTone = tn;
    } else if (k === 'back') {
      if (kind) { s.accent = kind as AppState['accent']; s.accentTone = undefined; } else s.accentTone = tn;
    } else {
      const o = { ...(s.walls?.[k] ?? {}) };
      if (kind) { o.kind = kind as NonNullable<AppState['accent']>; delete o.tone; } else o.tone = tn;
      s.walls = { ...(s.walls ?? {}), [k]: o };
    }
    refresh();
  },
  surfaceToAll(w) {
    const f = wallFinish(s, w);
    const tone = w === 'back' ? s.accentTone : s.walls?.[w]?.tone;
    s.accent = f.kind; s.accentTone = tone;
    s.walls = { left: { kind: f.kind, tone }, right: { kind: f.kind, tone }, front: { kind: f.kind, tone } };
    refresh();
  },
  setCeiling(k) {
    s.ceiling = k === 'liso' ? undefined : k;
    refresh();
  },
  setZocalo(on) {
    s.noZocalo = on ? undefined : true;
    refresh();
  },
  setFinishTone(part, c) {
    s[part] = c || undefined;
    refresh();
  },
  focus(uid) { viewer.focus(uid); },
  rotate(uid) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    // Pantallas: 5° por toque (la ancla gira la cadena; las laterales, su bisagra).
    if (product(it.id).kind === 'monitor') turnScreen(s, selPanelOf(it), 5);
    else rotateItem(s, it);
    refresh();
  },
  resetScreens() { resetChain(s); refresh(); },
  setCover(uid, k) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    if (k) { if (it.cover !== k) delete it.tone2; it.cover = k; it.coverOpen ??= 0; } else { delete it.cover; delete it.coverOpen; delete it.tone2; }
    refresh();
  },
  setCoverOpen(uid, f, live) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    it.coverOpen = Math.max(0, Math.min(1, f));
    if (live) refreshKeepCard(); else refresh();
  },
  setLight(uid, patch, live) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    if (patch === null) delete it.light;
    else {
      const l = { ...(it.light ?? {}), ...patch };
      if ('rgb' in patch && !patch.rgb) delete l.rgb;
      it.light = l;
    }
    // Los deslizadores y la rueda siguen bajo el dedo; los botones redibujan la ficha.
    if (live) refreshKeepCard(); else refresh();
  },
  setHinge(uid, a) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    setHinge(s, selPanelOf(it), a);
    refresh();
  },
  setPanelSel(i) {
    // Elegir una pantalla de la cadena selecciona también el monitor al que pertenece.
    const p = computeRig(s)?.panels[i];
    s.selPanel = i;
    if (p) s.sel = p.uid;
    viewer.updateSelection(); renderSelection(s, actions); renderSceneList(s, actions); renderActbar(s, actions);
  },
  place(uid, fromLeft, fromBack, rot) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    setRotation(s, it, rot);
    const f = footprint(it);
    // Los campos indican la distancia libre del borde de la huella al muro.
    setPosition(s, it, fromLeft + f.hw, fromBack + f.hd);
    refresh();
  },
  setStyle(key) { s.style = key; s.floor = s.accent = s.floorTone = s.accentTone = s.wallTone = s.walls = s.ceilingTone = undefined; refresh(); },
  setFinish(part, value) {
    // Al cambiar el tipo de acabado, vuelve al tono de referencia de ese acabado.
    if (part === 'floor') { s.floor = (value || undefined) as AppState['floor']; s.floorTone = undefined; }
    else { s.accent = (value || undefined) as AppState['accent']; s.accentTone = undefined; }
    refresh();
  },
  setFam(f) { s.fam = f; renderFams(s, actions); renderCatalog(s, actions); },
  open(t) { if (document.body.dataset.sheet !== t) openSheet(t); },
  setTab(t) {
    s.tab = t;
    if (document.body.dataset.sheet && document.body.dataset.sheet !== 'space') {
      document.body.dataset.sheet = t;
      $('sheetTitle').textContent = SHEET_TITLES[t];
    }
    (['cat', 'val', 'bud'] as const).forEach((k) => {
      $('t-' + k).setAttribute('aria-selected', String(k === t));
      $('pn-' + k).hidden = k !== t;
    });
    store.set('avt-tab', t);
  },
};

/** Pantalla elegida de un monitor: la tocada si es de él, si no la ancla o la primera de él. */
function selPanelOf(it: AppState['items'][number]): number {
  const r = computeRig(s);
  if (!r) return 0;
  const own = r.panels.map((p, i) => ({ p, i })).filter((x) => x.p.uid === it.uid).map((x) => x.i);
  return own.includes(s.selPanel ?? -1) ? (s.selPanel as number) : own.includes(r.anchor) ? r.anchor : own[0] ?? 0;
}

/** Fija la posición actual (la ergonómica) de un accesorio antes de moverlo a mano. */
function pinDeskAcc(it: AppState['items'][number]) {
  if (it.lx != null) return;
  const a = computeRig(s)?.acc.find((x) => x.uid === it.uid);
  if (a) Object.assign(it, { lx: a.x, lz: a.z });
}

const viewer = new Viewer($('view'), s, {
  select(uid) {
    s.sel = uid;
    if (uid != null) s.selSurface = undefined;
    if (uid == null) document.body.classList.remove('details');
    viewer.updateSelection(); renderSelection(s, actions); renderSceneList(s, actions); renderActbar(s, actions);
  },
  surface(key) {
    s.sel = null;
    s.selSurface = key ?? undefined;
    viewer.updateSelection(); renderSelection(s, actions); renderSceneList(s, actions); renderActbar(s, actions);
  },
  moved() { refresh(); },
  // Durante un arrastre solo se reconstruye la escena (sin paneles ni guardado); al soltar, todo.
  live() { viewer.build(computeRig(s)); },
});

function themeBg() {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--stage').trim() || '#ece9df';
  viewer.setBackground(v);
}

function syncInputs() {
  ($('rw') as HTMLInputElement).value = String(s.room.w);
  ($('rl') as HTMLInputElement).value = String(s.room.l);
  ($('rh') as HTMLInputElement).value = String(s.room.h);
  ($('stature') as HTMLInputElement).value = String(s.stature);
  ($('tgSnap') as HTMLInputElement).checked = s.snap;
  ($('tgDims') as HTMLInputElement).checked = s.dims;
  ($('tgHq') as HTMLInputElement).checked = s.quality === 'alta';
  ($('cur') as HTMLSelectElement).value = s.cur;
  ($('trm') as HTMLInputElement).value = String(s.trm);
}

function setViewButtons(v: ViewMode) {
  document.querySelectorAll<HTMLButtonElement>('.vw').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  const walk = v === 'walk';
  document.body.classList.toggle('walking', walk);
  $('joy').hidden = !walk;
  $('walkHint').hidden = !walk;
  clearTimeout(hintT);
  if (walk) hintT = window.setTimeout(() => ($('walkHint').hidden = true), 5000);
}
let hintT = 0;

/**
 * Igual que refresh, pero sin redibujar la ficha del objeto: para controles que se arrastran
 * (deslizadores y rueda de color) y no deben perder el gesto.
 */
function refreshKeepCard() {
  const { rules, m, rig } = analyze(s);
  viewer.build(rig);
  renderValidation(rules);
  renderBudget(s);
  renderKpis(s, rules, m, actions);
  autosave();
}

function refresh() {
  document.querySelectorAll<HTMLButtonElement>('.seg').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.p === s.profile)));
  $('areaNote').textContent = `Área ${n1(s.room.w * s.room.l)} m² · volumen ${n1(s.room.w * s.room.l * s.room.h)} m³`;
  const { rules, m, rig } = analyze(s);
  viewer.build(rig);
  setViewButtons(viewer.view);
  const S = s.stature / 100;
  $('eyeOut').textContent = rig ? `${Math.round(rig.eye.y * 100)} cm` : `${Math.round((ANTHRO.popliteal + ANTHRO.eyeSeated) * S * 100)} cm`;
  $('ergoNote').textContent = `Asiento ideal ${Math.round(ANTHRO.popliteal * S * 100)} cm · tablero sentado ${Math.round((ANTHRO.popliteal + ANTHRO.elbowSeated) * S * 100)} cm · de pie ${Math.round(ANTHRO.elbowStanding * S * 100)} cm.`;
  ($('v-eye') as HTMLButtonElement).disabled = !rig || !rig.panels.length;
  renderStyles(s, actions);
  renderSceneList(s, actions);
  renderSelection(s, actions);
  renderValidation(rules);
  renderBudget(s);
  renderKpis(s, rules, m, actions);
  renderActbar(s, actions);
  autosave();
}

function preset(p: Profile) {
  loadPreset(s, p);
  syncInputs();
  refresh();
  viewer.setView('iso');
  setViewButtons('iso');
  store.set('avt-profile', p);
  $('pmName').textContent = PROFILE_NAMES[p];
  $('pmenu').classList.remove('open');
  // Centra el perfil activo en la fila deslizable (sin desplazar la página).
  const row = document.querySelector<HTMLElement>('.profiles');
  const btn = document.querySelector<HTMLElement>(`.seg[data-p="${p}"]`);
  if (row && btn && row.scrollWidth > row.clientWidth) row.scrollLeft = btn.offsetLeft - row.offsetLeft - (row.clientWidth - btn.offsetWidth) / 2;
}

// Eventos
document.querySelectorAll<HTMLButtonElement>('.seg').forEach((b) => (b.onclick = () => preset(b.dataset.p as Profile)));
(['rw', 'rl', 'rh'] as const).forEach((id) => $(id).addEventListener('change', () => {
  const v = (k: string) => { const i = $(k) as HTMLInputElement; return Math.max(+i.min, Math.min(+i.max, parseFloat(i.value) || 0)); };
  s.room = { w: v('rw'), l: v('rl'), h: v('rh') };
  syncInputs();
  refresh();
  viewer.frame();
}));
$('stature').addEventListener('change', () => {
  const i = $('stature') as HTMLInputElement;
  s.stature = Math.max(140, Math.min(210, Math.round(parseFloat(i.value) || 175)));
  store.set('avt-stature', String(s.stature));
  syncInputs();
  refresh();
});
$('tgSnap').addEventListener('change', (e) => { s.snap = (e.target as HTMLInputElement).checked; renderSelection(s, actions); });
$('tgDims').addEventListener('change', (e) => { s.dims = (e.target as HTMLInputElement).checked; viewer.updateDims(); });
$('tgHq').addEventListener('change', (e) => { s.quality = (e.target as HTMLInputElement).checked ? 'alta' : 'rapida'; viewer.resize(); refresh(); });
document.querySelectorAll<HTMLButtonElement>('.vw').forEach((b) => (b.onclick = () => {
  viewer.setView(b.dataset.v as ViewMode);
  viewer.updateDims();
  setViewButtons(viewer.view);
}));
document.querySelectorAll<HTMLButtonElement>('.tab').forEach((b) => (b.onclick = () => actions.setTab(b.dataset.t as AppState['tab'])));

// Celular: barra inferior, hojas deslizables y joystick
document.querySelectorAll<HTMLButtonElement>('#dock [data-sheet]').forEach((b) => (b.onclick = () => { openSheet(b.dataset.sheet as Sheet); buzz(6); }));
document.querySelectorAll<HTMLElement>('[data-close]').forEach((el) => {
  if (el.tagName === 'BUTTON') { el.onclick = (e) => { e.stopPropagation(); openSheet(null); }; return; }
  const pane = el.parentElement as HTMLElement;
  // En pantalla grande la barra del título arrastra el panel flotante a donde se quiera.
  let drag: { x: number; y: number; l: number; t: number } | null = null;
  el.addEventListener('pointerdown', (e) => {
    if (mobile() || (e.target as HTMLElement).closest('button')) return;
    const r = pane.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, l: r.left, t: r.top };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    placePane(pane, drag.l + e.clientX - drag.x, drag.t + e.clientY - drag.y);
  });
  const endDrag = () => { if (drag) { drag = null; savePane(pane); } };
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);
  // Deslizar la manija hacia abajo cierra la hoja (celular).
  let y0: number | null = null;
  el.addEventListener('pointerdown', (e) => { if (!mobile()) return; y0 = e.clientY; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => {
    if (y0 == null) return;
    const dy = Math.max(0, e.clientY - y0);
    (el.parentElement as HTMLElement).style.transform = `translateY(${dy}px)`;
  });
  const end = (e: PointerEvent) => {
    if (y0 == null) return;
    const dy = e.clientY - y0;
    y0 = null;
    (el.parentElement as HTMLElement).style.transform = '';
    if (dy > 70 || Math.abs(dy) < 4) openSheet(null);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
});
{
  const joy = $('joy');
  const knob = joy.firstElementChild as HTMLElement;
  let id: number | null = null;
  const set = (e: PointerEvent) => {
    const r = joy.getBoundingClientRect();
    const R = r.width / 2;
    let x = e.clientX - (r.left + R);
    let y = e.clientY - (r.top + R);
    const m = Math.hypot(x, y);
    if (m > R) { x *= R / m; y *= R / m; }
    knob.style.transform = `translate(${x}px, ${y}px)`;
    viewer.move = { x: x / R, y: -y / R };
  };
  const stop = () => { id = null; knob.style.transform = ''; viewer.move = { x: 0, y: 0 }; };
  joy.addEventListener('pointerdown', (e) => { id = e.pointerId; joy.setPointerCapture(id); set(e); buzz(5); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
  joy.addEventListener('pointerup', stop);
  joy.addEventListener('pointercancel', stop);
}
// La ayuda de navegación vive tras el botón "?": abierta solo la primera vez.
if (store.get('avt-navhint')) $('navHint').hidden = true;
$('navHintX').onclick = () => { $('navHint').hidden = true; store.set('avt-navhint', '1'); };
$('helpBtn').onclick = () => { $('navHint').hidden = !$('navHint').hidden; store.set('avt-navhint', '1'); };
// Muros hacia la cámara: el usuario elige ocultarlos, cortarlos a 30 cm o verlos transparentes.
const WV_LABEL: Record<WallView, string> = { oculto: 'Ocultos', corte: 'Corte', transparente: 'Transparentes' };
const WV_ORDER: WallView[] = ['corte', 'oculto', 'transparente'];
function setWallView(v: WallView) {
  s.wallView = v;
  store.set('avt-wallview', v);
  $('wvLbl').textContent = WV_LABEL[v];
  document.querySelectorAll<HTMLButtonElement>('[data-wv]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.wv === v)));
  viewer.redraw();
}
document.querySelectorAll<HTMLButtonElement>('[data-wv]').forEach((b) => (b.onclick = () => setWallView(b.dataset.wv as WallView)));
$('wvBtn').onclick = () => setWallView(WV_ORDER[(WV_ORDER.indexOf(s.wallView ?? 'corte') + 1) % 3]);
{
  const v0 = store.get('avt-wallview') as WallView | null;
  setWallView(v0 && WV_ORDER.includes(v0) ? v0 : 'corte');
}
// Sol: hora del día, mes, ciudad (latitud) y orientación del cuarto. La hora se arrastra en vivo.
{
  const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const DIRS: [string, number][] = [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SO', 225], ['O', 270], ['NO', 315]];
  const pop = $('sunPop');
  const h = $<HTMLInputElement>('sunH');
  const m = $<HTMLSelectElement>('sunM');
  const c = $<HTMLSelectElement>('sunC');
  m.innerHTML = MONTHS.map((n, i) => `<option value="${i}">${n}</option>`).join('');
  c.innerHTML = Object.keys(CITIES).map((n) => `<option>${n}</option>`).join('');
  const sync = () => {
    const sun = sunOf(s);
    const sv = sunVector(sun);
    h.value = String(sun.hour);
    $('sunHv').textContent = $('sunLbl').textContent = hourText(sun.hour);
    m.value = String(new Date(Date.UTC(2026, 0, sun.day)).getUTCMonth());
    c.value = Object.entries(CITIES).find(([, v]) => Math.abs(v - sun.lat) < 0.01)?.[0] ?? 'Medellín';
    $('sunN').innerHTML = DIRS.map(([n, d]) => `<button class="btn" data-n="${d}" aria-pressed="${sun.north === d}">${n}</button>`).join('');
    $('sunN').querySelectorAll<HTMLButtonElement>('[data-n]').forEach((b) => (b.onclick = () => set({ north: +(b.dataset.n as string) }, false)));
    $('sunInfo').textContent = sv.el > 0 ? `Sol a ${Math.round(sv.el)}° de altura` : 'De noche';
  };
  const set = (p: NonNullable<AppState['sun']>, live: boolean) => {
    s.sun = { ...sunOf(s), ...p };
    store.set('avt-sun', JSON.stringify(s.sun));
    sync();
    // Arrastrando la hora solo se mueve el sol; al soltar se recalcula todo (luz natural, lux).
    if (live) viewer.applySun(); else refresh();
  };
  try { const sv = JSON.parse(store.get('avt-sun') ?? 'null'); if (sv) s.sun = sv; } catch { /* sin preferencia guardada */ }
  h.addEventListener('input', () => set({ hour: +h.value }, true));
  h.addEventListener('change', () => set({ hour: +h.value }, false));
  m.onchange = () => set({ day: dayOfYear(new Date(2026, +m.value, 15)) }, false);
  c.onchange = () => set({ lat: CITIES[c.value] }, false);
  $('sunBtn').onclick = (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; sync(); };
  document.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('#sunPop,#sunBtn')) pop.hidden = true; });
  let anim = 0;
  $('sunPlay').onclick = () => {
    if (anim) { cancelAnimationFrame(anim); anim = 0; ($('sunPlay') as HTMLButtonElement).textContent = '▶ Animar el día'; refresh(); return; }
    ($('sunPlay') as HTMLButtonElement).textContent = '■ Detener';
    let t0 = 0;
    const step = (t: number) => {
      if (!t0) t0 = t;
      // Un día de 6:00 a 18:30 en 12 segundos.
      const hr = 6 + (((t - t0) / 12000) % 1) * 12.5;
      s.sun = { ...sunOf(s), hour: Math.round(hr * 4) / 4 };
      $('sunHv').textContent = $('sunLbl').textContent = hourText(s.sun.hour ?? 15);
      h.value = String(s.sun.hour);
      viewer.applySun();
      anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  };
  sync();
}
// Menú de perfiles: un botón con el perfil activo en lugar de seis.
$('pmBtn').onclick = (e) => { e.stopPropagation(); $('pmenu').classList.toggle('open'); };
document.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('#pmenu')) $('pmenu').classList.remove('open'); });
if (narrow && !store.get('avt-coach')) {
  $('coach').hidden = false;
  $('coachOk').onclick = () => { $('coach').hidden = true; store.set('avt-coach', '1'); };
}
mq.addEventListener('change', () => { openSheet(null); restorePanes(); viewer.resize(); });
restorePanes();
// El tamaño elegido desde la esquina también se recuerda.
document.querySelectorAll<HTMLElement>('.pane').forEach((p) => p.addEventListener('pointerup', () => savePane(p)));
$('q').addEventListener('input', (e) => { s.q = (e.target as HTMLInputElement).value; renderCatalog(s, actions); });
$('cur').addEventListener('change', (e) => { s.cur = (e.target as HTMLSelectElement).value as AppState['cur']; refresh(); renderCatalog(s, actions); });
$('trm').addEventListener('change', (e) => { s.trm = Math.max(1, parseFloat((e.target as HTMLInputElement).value) || 4000); refresh(); renderCatalog(s, actions); });
$('copyBud').addEventListener('click', () => {
  const txt = budgetText(s);
  const msg = $('copyMsg');
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); msg.textContent = 'Lista copiada.'; } catch { msg.textContent = 'Selecciona y copia la lista manualmente.'; }
    ta.remove();
  };
  if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => (msg.textContent = 'Lista copiada.'), fallback);
  else fallback();
});
/** Objeto copiado con Ctrl + C (una foto de sus datos) y el último pegado, para encadenar copias. */
let clip: Placed | null = null;
let lastPaste: Placed | null = null;
document.addEventListener('keydown', (e) => {
  if (/INPUT|SELECT|TEXTAREA/.test((document.activeElement as HTMLElement | null)?.tagName ?? '')) return;
  // Copiar y pegar: Ctrl (o ⌘ en Mac) + C, V y D.
  if ((e.ctrlKey || e.metaKey) && !e.altKey) {
    const k = e.key.toLowerCase();
    const sel = s.items.find((i) => i.uid === s.sel);
    if (k === 'c' && sel && !window.getSelection()?.toString()) {
      clip = structuredClone(sel);
      lastPaste = null;
      toast(`Copiado: ${product(sel.id).name}. Ctrl + V para pegar.`);
      return;
    }
    if (k === 'v' && clip) {
      e.preventDefault();
      // Cada pegada sale al lado de la anterior (o del original, si sigue en el cuarto).
      const from = (lastPaste && s.items.includes(lastPaste) ? lastPaste : s.items.find((i) => i.uid === clip?.uid)) ?? clip;
      lastPaste = duplicateItem(s, from);
      refresh();
      toast(`Pegado: ${product(lastPaste.id).name}.`);
      return;
    }
    if (k === 'd' && sel) {
      e.preventDefault();
      actions.duplicate(sel.uid);
      return;
    }
  }
  if (s.sel == null) return;
  const it = s.items.find((i) => i.uid === s.sel);
  if (!it) return;
  if (e.key === 'r' || e.key === 'R') {
    if (e.shiftKey && onPlan(it)) { setRotation(s, it, it.rot + 15); refresh(); }
    else actions.rotate(it.uid);
  } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); actions.remove(it.uid); }
});

new MutationObserver(themeBg).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeBg);

/* ------------------------------ Guardar y compartir ------------------------------ */
/** El diseño en curso se guarda solo: al recargar la página se recupera. */
let saveT = 0;
function autosave() {
  clearTimeout(saveT);
  saveT = window.setTimeout(() => store.set('avt-design', JSON.stringify(designOf(s))), 500);
}
const shareMsg = (t: string) => { $('shareMsg').textContent = t; };
function savedList(): SavedDesign[] {
  try { const l = JSON.parse(store.get('avt-saved') ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
}
function renderSaved() {
  const l = savedList();
  $('saved').innerHTML = l.map((x) => `<li data-id="${esc(x.id)}"><span class="nm" title="Abrir"><b>${esc(x.name)}</b><small>${new Date(x.at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })} · ${PROFILE_NAMES[x.data.profile] ?? ''} · ${money(x.data, x.total)}</small></span><button aria-label="Borrar ${esc(x.name)}" title="Borrar">×</button></li>`).join('');
  $('saved').querySelectorAll<HTMLElement>('li').forEach((li) => {
    const x = l.find((d) => d.id === li.dataset.id);
    if (!x) return;
    (li.querySelector('.nm') as HTMLElement).onclick = () => { loadDesign(x.data, `Abierto: ${x.name}.`); ($('saveName') as HTMLInputElement).value = x.name; };
    (li.querySelector('button') as HTMLElement).onclick = () => {
      if (!confirm(`¿Borrar el diseño "${x.name}"?`)) return;
      store.set('avt-saved', JSON.stringify(savedList().filter((d) => d.id !== x.id)));
      renderSaved();
    };
  });
}
function loadDesign(data: unknown, ok: string): boolean {
  const backup = designOf(s);
  try {
    const { dropped } = applyDesign(s, data);
    syncInputs();
    refresh();
    viewer.setView('iso');
    setViewButtons('iso');
    $('pmName').textContent = PROFILE_NAMES[s.profile];
    shareMsg(dropped ? `${ok} ${dropped} objeto(s) ya no están en el catálogo y se quitaron.` : ok);
    return true;
  } catch (e) {
    applyDesign(s, backup);
    shareMsg(e instanceof Error ? e.message : 'No se pudo abrir el diseño.');
    return false;
  }
}
async function shareLink(): Promise<string> {
  const code = await packDesign(designOf(s));
  return `${location.origin}${location.pathname}#d=${code}`;
}
async function copyText(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch {
    const ta = document.createElement('textarea');
    ta.value = t;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}
$('linkBtn').onclick = async () => {
  const url = await shareLink();
  history.replaceState(null, '', url);
  shareMsg((await copyText(url)) ? 'Enlace copiado: quien lo abra ve este mismo diseño.' : 'Copia el enlace de la barra de direcciones.');
};
$('saveBtn').onclick = () => {
  const inp = $('saveName') as HTMLInputElement;
  const name = inp.value.trim() || `Setup ${PROFILE_NAMES[s.profile]}`;
  const old = savedList().find((x) => x.name.trim().toLowerCase() === name.toLowerCase());
  store.set('avt-saved', JSON.stringify(upsertSaved(savedList(), { id: old?.id ?? Date.now().toString(36), name, at: Date.now(), total: budget(s).total, data: designOf(s) })));
  inp.value = name;
  renderSaved();
  shareMsg(old ? `Se actualizó "${name}".` : `Guardado como "${name}" en este navegador.`);
};
$('openBtn').onclick = async () => {
  const inp = $('openLink') as HTMLInputElement;
  const t = inp.value.trim();
  const code = designParam(t.includes('#') ? t.slice(t.indexOf('#')) : '#d=' + t);
  if (!code) { shareMsg('Pega un enlace del estudio (con #d=…) o el código del diseño.'); return; }
  try {
    if (loadDesign(await unpackDesign(code), 'Diseño abierto.')) inp.value = '';
  } catch { shareMsg('El enlace está incompleto o dañado.'); }
};
$('pdfBtn').onclick = async () => {
  const btn = $('pdfBtn') as HTMLButtonElement;
  btn.disabled = true;
  shareMsg('Preparando el PDF…');
  try {
    const sel = s.sel;
    s.sel = null;
    viewer.build(analyze(s).rig);
    const iso = viewer.snapshot('iso');
    const eye = analyze(s).rig?.panels.length ? viewer.snapshot('eye') : null;
    s.sel = sel;
    refreshKeepCard();
    const [{ buildReport, reportName }, link] = await Promise.all([import('./ui/report'), shareLink()]);
    const doc = await buildReport(s, { iso, eye, link });
    const r = await saveFile(reportName(s), doc.output('blob'));
    shareMsg(r === 'saved' ? 'PDF listo: revisa tus descargas.' : r === 'declined' ? 'Descarga cancelada.' : 'Este visor no permitió la descarga del PDF.');
  } catch (e) {
    console.error(e);
    shareMsg('No se pudo generar el PDF.');
  } finally { btn.disabled = false; }
};

/* Radio lo-fi: el motor se carga al primer uso (el navegador solo deja sonar tras un clic). */
{
  const pop = $('musPop');
  const btn = $('musBtn');
  const play = $('musPlay') as HTMLButtonElement;
  const skip = $('musSkip') as HTMLButtonElement;
  const vol = $('musVol') as HTMLInputElement;
  type MusicMod = typeof import('./audio/music');
  let music: InstanceType<MusicMod['Music']> | null = null;
  const v0 = store.get('avt-mus-vol');
  if (v0 != null && Number.isFinite(Number(v0))) vol.value = v0;
  const paint = () => {
    const on = !!music?.playing;
    btn.setAttribute('aria-pressed', String(on));
    play.textContent = on ? '❚❚ Pausar' : '▶ Reproducir';
    skip.disabled = !on;
    $('musLbl').textContent = on ? 'Sonando' : 'Música';
  };
  const showTrack = async (t: import('./core/lofi').Track) => {
    const { keyName } = await import('./core/lofi');
    const inst = { rhodes: 'piano eléctrico', piano: 'piano de fieltro', pulsado: 'cuerdas pulsadas' }[t.timbre];
    $('musTitle').textContent = t.name;
    $('musInfo').textContent = `Tema ${t.n} · ${keyName(t.key)} · ${t.bpm} BPM · ${inst}`;
  };
  const load = async () => {
    if (!music) {
      const mod = await import('./audio/music');
      music = new mod.Music();
      music.volume = Number(vol.value);
      music.onTrack = (t) => { showTrack(t); };
    }
    return music;
  };
  btn.onclick = (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; };
  document.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('#musPop,#musBtn')) pop.hidden = true; });
  play.onclick = async () => {
    const m = await load();
    if (m.playing) m.stop(); else await m.start();
    paint();
  };
  skip.onclick = () => { music?.skip(); $('musInfo').textContent = 'Cambiando de tema en el próximo compás…'; };
  vol.oninput = () => { store.set('avt-mus-vol', vol.value); music?.setVolume(Number(vol.value)); };
}

$('aiBtn').onclick = async () => {
  // Captura de la vista actual (sin cotas ni selección), del tamaño de la ventana en proporción.
  const el = $('view');
  const w = 1600;
  const h = Math.round(Math.min(1600, Math.max(800, (w * el.clientHeight) / Math.max(1, el.clientWidth))));
  const img = viewer.snapshot('actual', w, h);
  const [{ openAiRender }, { exportName }] = await Promise.all([import('./ui/aiRender'), import('./core/exportInfo')]);
  openAiRender(s, viewer.view, img, exportName(s, 'jpg').replace('-setup-', '-render-').replace(/\.jpg$/, ''), [w, h]);
};
$('glbBtn').onclick = async () => {
  const btn = $('glbBtn') as HTMLButtonElement;
  btn.disabled = true;
  shareMsg('Preparando el modelo 3D con texturas…');
  try {
    // Sin selección ni cotas: se exporta lo construido.
    const sel = s.sel;
    s.sel = null;
    viewer.build(analyze(s).rig);
    const [{ exportGlb }, info, { zip }] = await Promise.all([import('./scene/export'), import('./core/exportInfo'), import('./core/zip')]);
    const { room, items } = viewer.exportGroups();
    const blob = await exportGlb(s, room, items);
    s.sel = sel;
    refreshKeepCard();
    // El visor de artefactos no deja bajar .glb suelto: va en un ZIP con la guía y el inventario.
    const glbName = info.exportName(s, 'glb');
    const enc = new TextEncoder();
    const pack = zip([
      { name: glbName, data: new Uint8Array(await blob.arrayBuffer()) },
      { name: 'LEEME.txt', data: enc.encode(info.readme(s, glbName, __APP_VERSION__)) },
      { name: 'objetos.csv', data: enc.encode(info.inventoryCsv(s)) },
    ]);
    const file = new Blob([pack], { type: 'application/zip' });
    const r = await saveFile(info.exportName(s, 'zip'), file);
    if (r !== 'saved') { shareMsg(r === 'declined' ? 'Descarga cancelada.' : 'Este visor no permitió la descarga del modelo.'); return; }
    shareMsg(`Modelo 3D listo (ZIP de ${(file.size / 1048576).toFixed(1)} MB con el GLB, la guía y el inventario): revisa tus descargas.`);
  } catch (e) {
    console.error(e);
    shareMsg('No se pudo generar el modelo 3D.');
  } finally { btn.disabled = false; }
};

// Arranque
themeBg();
syncInputs();
renderFams(s, actions);
renderCatalog(s, actions);
const p0 = store.get('avt-profile') as Profile | null;
preset(p0 && ['sim', 'gamer', 'office', 'studio', 'moody', 'creator'].includes(p0) ? p0 : 'studio');
renderSaved();
// Un enlace compartido manda; si no, se recupera el último diseño en curso.
{
  const code = designParam(location.hash);
  if (code) unpackDesign(code).then((d) => loadDesign(d, 'Diseño compartido abierto.')).catch(() => shareMsg('El enlace está incompleto o dañado.'));
  else {
    try { const last = JSON.parse(store.get('avt-design') ?? 'null'); if (last) loadDesign(last, ''); } catch { /* diseño guardado inválido */ }
  }
}
const t0 = store.get('avt-tab') as AppState['tab'] | null;
if (t0 && ['cat', 'val', 'bud'].includes(t0)) actions.setTab(t0);
viewer.resize();
// Las miniaturas del catálogo esperan a que la escena ya esté en pantalla.
// Las miniaturas solo se generan con el catálogo abierto y tras 2,5 s sin tocar la escena.
let lastTouch = performance.now();
for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(ev, () => { lastTouch = performance.now(); }, { passive: true, capture: true });
const catOpen = () => { const c = $('cat'); return c.offsetParent !== null && c.getClientRects().length > 0; };
setThumbGate(() => !viewer.busy() && performance.now() - lastTouch > 2500 && catOpen());
requestAnimationFrame(() => setTimeout(startThumbs, 1200));

// Solo en desarrollo: acceso para pruebas automáticas del manipulador.
if (import.meta.env.DEV) Object.assign(window, { __avt: { s, viewer, computeRig, refresh, addItem, removeItem } });

