import './styles.css';
import { addItem, footprint, loadPreset, newState, removeItem, rotateItem, setPosition, setRotation } from './core/layout';
import { analyze } from './core/rules';
import { ANTHRO } from './core/rig';
import { n1 } from './core/format';
import { product } from './data/catalog';
import type { AppState, Profile } from './core/types';
import { Viewer, type ViewMode } from './scene/viewer';
import {
  $, budgetText, renderBudget, renderCatalog, renderFams, renderKpis, renderSceneList,
  renderSelection, renderStyles, renderValidation, type UiActions,
} from './ui/panels';

const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } },
};

const s: AppState = newState();
const narrow = matchMedia('(max-width: 900px)').matches;
if (narrow) s.quality = 'rapida';
const st0 = Number(store.get('avt-stature'));
if (st0 >= 140 && st0 <= 210) s.stature = st0;

const actions: UiActions = {
  add(id) { addItem(s, id); refresh(); },
  remove(uid) { removeItem(s, uid); refresh(); },
  select(uid) { s.sel = uid; viewer.updateSelection(); renderSelection(s, actions); renderSceneList(s, actions); },
  rotate(uid) { const it = s.items.find((i) => i.uid === uid); if (it) { rotateItem(s, it); refresh(); } },
  place(uid, fromLeft, fromBack, rot) {
    const it = s.items.find((i) => i.uid === uid);
    if (!it) return;
    setRotation(s, it, rot);
    const f = footprint(it);
    // Los campos indican la distancia libre del borde de la huella al muro.
    setPosition(s, it, fromLeft + f.hw, fromBack + f.hd);
    refresh();
  },
  setStyle(key) { s.style = key; s.floor = undefined; s.accent = undefined; refresh(); },
  setFinish(part, value) {
    if (part === 'floor') s.floor = (value || undefined) as AppState['floor'];
    else s.accent = (value || undefined) as AppState['accent'];
    refresh();
  },
  setFam(f) { s.fam = f; renderFams(s, actions); renderCatalog(s, actions); },
  setTab(t) {
    s.tab = t;
    (['cat', 'val', 'bud'] as const).forEach((k) => {
      $('t-' + k).setAttribute('aria-selected', String(k === t));
      $('pn-' + k).hidden = k !== t;
    });
    store.set('avt-tab', t);
  },
};

const viewer = new Viewer($('view'), s, {
  select(uid) { s.sel = uid; viewer.updateSelection(); renderSelection(s, actions); renderSceneList(s, actions); },
  moved() { refresh(); },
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
}

function setViewButtons(v: ViewMode) {
  document.querySelectorAll<HTMLButtonElement>('.vw').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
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
}

function preset(p: Profile) {
  loadPreset(s, p);
  syncInputs();
  refresh();
  viewer.setView('iso');
  setViewButtons('iso');
  store.set('avt-profile', p);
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
document.addEventListener('keydown', (e) => {
  if (/INPUT|SELECT|TEXTAREA/.test((document.activeElement as HTMLElement | null)?.tagName ?? '')) return;
  if (s.sel == null) return;
  const it = s.items.find((i) => i.uid === s.sel);
  if (!it) return;
  if (e.key === 'r' || e.key === 'R') {
    if (e.shiftKey && product(it.id).mount === 'floor') { setRotation(s, it, it.rot + 15); refresh(); }
    else actions.rotate(it.uid);
  } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); actions.remove(it.uid); }
});

new MutationObserver(themeBg).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeBg);

// Arranque
themeBg();
syncInputs();
renderFams(s, actions);
renderCatalog(s, actions);
const p0 = store.get('avt-profile') as Profile | null;
preset(p0 && ['sim', 'gamer', 'office', 'studio'].includes(p0) ? p0 : 'studio');
const t0 = store.get('avt-tab') as AppState['tab'] | null;
if (t0 && ['cat', 'val', 'bud'].includes(t0)) actions.setTab(t0);
viewer.resize();
