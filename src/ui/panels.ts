import { CATALOG, FAMS, product } from '../data/catalog';
import { ACCENTS, FLOORS, PROFILE_NAMES, STYLES, styleOf } from '../data/styles';
import { budget } from '../core/rules';
import { canRotate, wallGaps } from '../core/layout';
import { esc, money, n0, n1, priceText } from '../core/format';
import type { AppState, FamKey, Metrics, Rule, Tier } from '../core/types';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export interface UiActions {
  add(id: string): void;
  remove(uid: number): void;
  select(uid: number): void;
  rotate(uid: number): void;
  /** Ubica un objeto de piso: distancia libre de su huella a los muros izquierdo y de fondo (m) y giro (°). */
  place(uid: number, fromLeft: number, fromBack: number, rot: number): void;
  setStyle(key: string): void;
  /** Acabado de piso o de muro de fondo; vacío vuelve al del estilo. */
  setFinish(part: 'floor' | 'accent', value: string): void;
  setFam(f: AppState['fam']): void;
  setTab(t: AppState['tab']): void;
}

const tierCls = (t: Tier) => (t === 'AV Taller' ? 'tier avt' : 'tier');

export function renderStyles(s: AppState, a: UiActions) {
  const el = $('styles');
  el.innerHTML = STYLES.map((st) => `<button class="sty" data-s="${st.key}" aria-pressed="${st.key === s.style}">
    <span class="sw"><i style="background:${st.wall}"></i><i style="background:${st.floorC}"></i><i style="background:${st.wood}"></i><i style="background:${st.led}"></i></span>
    <b>${esc(st.name)}</b></button>`).join('');
  el.querySelectorAll<HTMLButtonElement>('.sty').forEach((b) => (b.onclick = () => a.setStyle(b.dataset.s as string)));
  const st = styleOf(s.style);
  const opts = (rec: Record<string, { name: string }>, def: string, cur?: string) =>
    `<option value="">Del estilo · ${esc(rec[def].name)}</option>` +
    Object.entries(rec).map(([k, v]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(v.name)}</option>`).join('');
  const fF = $<HTMLSelectElement>('fFloor');
  const fA = $<HTMLSelectElement>('fAccent');
  fF.innerHTML = opts(FLOORS, st.floor, s.floor);
  fA.innerHTML = opts(ACCENTS, st.accent, s.accent);
  fF.onchange = () => a.setFinish('floor', fF.value);
  fA.onchange = () => a.setFinish('accent', fA.value);
}

export function renderFams(s: AppState, a: UiActions) {
  const keys = ['all', ...Object.keys(FAMS)] as AppState['fam'][];
  const el = $('fams');
  el.innerHTML = keys.map((f) => `<button class="fam" data-f="${f}" aria-pressed="${f === s.fam}">${f === 'all' ? 'Todo' : FAMS[f as FamKey]}</button>`).join('');
  el.querySelectorAll<HTMLButtonElement>('.fam').forEach((b) => (b.onclick = () => a.setFam(b.dataset.f as AppState['fam'])));
}

export function renderCatalog(s: AppState, a: UiActions) {
  const q = s.q.trim().toLowerCase();
  const list = CATALOG.filter((c) => (s.fam === 'all' || c.fam === s.fam) && (!q || `${c.name} ${c.brand}`.toLowerCase().includes(q)));
  const el = $('cat');
  el.innerHTML = list.length
    ? list.map((c) => `<div class="it"><div class="t">${esc(c.name)}</div><div class="pr">${priceText(s, c)}</div>
        <div class="b">${esc(c.brand)} <span class="${tierCls(c.tier)}">${c.tier}</span></div>
        <button class="btn add" data-id="${c.id}">Agregar</button>
        <div class="sp">${esc(c.spec ?? '')}${c.source ? ` · <a href="${c.source}" target="_blank" rel="noopener">fuente</a>` : ''}</div></div>`).join('')
    : '<p class="note">No hay productos con ese nombre o marca.</p>';
  el.querySelectorAll<HTMLButtonElement>('.add').forEach((b) => (b.onclick = () => a.add(b.dataset.id as string)));
}

export function renderSceneList(s: AppState, a: UiActions) {
  $('sceneLbl').textContent = `En el espacio (${s.items.length})`;
  const el = $('sceneList');
  el.innerHTML = s.items.map((i) => {
    const d = product(i.id);
    return `<div class="si${i.uid === s.sel ? ' sel' : ''}" data-u="${i.uid}"><span class="nm">${esc(d.name)}</span>
      <button class="x" aria-label="Quitar ${esc(d.name)}" data-x="${i.uid}">×</button></div>`;
  }).join('') || '<p class="note">Agrega productos desde el catálogo.</p>';
  el.querySelectorAll<HTMLElement>('.si').forEach((r) => (r.onclick = (e) => {
    const x = (e.target as HTMLElement).dataset.x;
    if (x) a.remove(+x);
    else a.select(+(r.dataset.u as string));
  }));
}

export function renderSelection(s: AppState, a: UiActions) {
  const el = $('selcard');
  const it = s.items.find((i) => i.uid === s.sel);
  if (!it) { el.hidden = true; return; }
  const d = product(it.id);
  const where = d.mount === 'desk' ? 'Se ubica sola sobre el escritorio o cockpit, según la ergonomía' : d.mount === 'wall' ? 'Muro ' + (it.wall === 'back' ? 'de fondo' : 'lateral') : d.mount === 'ceiling' ? 'Cielo raso, centrado' : 'Piso';
  const rot = canRotate(it);
  const floor = d.mount === 'floor';
  const g = floor ? wallGaps(s, it) : null;
  const dims = d.dims ? `${Math.round(d.dims[0] * 100)} × ${Math.round(d.dims[1] * 100)} × ${Math.round(d.dims[2] * 100)} cm · ` : '';
  el.hidden = false;
  el.innerHTML = `<div class="b selbrand">${esc(d.brand)} <span class="${tierCls(d.tier)}">${d.tier}</span></div>
    <h3>${esc(d.name)}</h3><div class="note">${dims}${where} · ${priceText(s, d)}</div>
    ${floor && g ? `<div class="posgrid">
      <div class="field"><label for="pL">A muro izq. (cm)</label><input id="pL" type="number" step="1" value="${Math.round(g.left * 100)}"></div>
      <div class="field"><label for="pB">A muro fondo (cm)</label><input id="pB" type="number" step="1" value="${Math.round(g.back * 100)}"></div>
      <div class="field"><label for="pR">Giro (°)</label><input id="pR" type="number" step="${s.snap ? 15 : 1}" value="${Math.round(it.rot)}"></div>
    </div>` : ''}
    <div class="row">${rot ? `<button class="btn" id="sRot">${d.mount === 'wall' ? 'Cambiar de muro' : 'Girar 90°'}</button>` : ''}
    <button class="btn danger" id="sDel">Quitar</button></div>`;
  if (rot) $('sRot').onclick = () => a.rotate(it.uid);
  $('sDel').onclick = () => a.remove(it.uid);
  if (floor && g) {
    const apply = () => {
      const L = parseFloat(($('pL') as HTMLInputElement).value) / 100;
      const B = parseFloat(($('pB') as HTMLInputElement).value) / 100;
      const r = parseFloat(($('pR') as HTMLInputElement).value);
      if ([L, B, r].some((v) => Number.isNaN(v))) return;
      a.place(it.uid, L, B, r);
    };
    ['pL', 'pB', 'pR'].forEach((id) => $(id).addEventListener('change', apply));
  }
}

export function renderValidation(rules: Rule[]) {
  const c = { ok: 0, warn: 0, bad: 0, info: 0 };
  rules.forEach((r) => c[r.status]++);
  const b = $('valBadge');
  b.textContent = c.bad ? String(c.bad) : c.warn ? String(c.warn) : '✓';
  b.className = 'badge' + (c.bad ? ' bad' : c.warn ? ' warn' : '');
  $('valSum').innerHTML = `<span class="pill"><i class="dot ok"></i>${c.ok} correctas</span>
    <span class="pill"><i class="dot warn"></i>${c.warn} advertencias</span>
    <span class="pill"><i class="dot bad"></i>${c.bad} bloqueos</span>${c.info ? `<span class="pill"><i class="dot info"></i>${c.info} sugerencias</span>` : ''}`;
  const ord = { bad: 0, warn: 1, info: 2, ok: 3 };
  $('rules').innerHTML = [...rules].sort((x, y) => ord[x.status] - ord[y.status]).map((r) =>
    `<div class="rule"><i class="dot ${r.status}"></i><h4><span>${esc(r.title)}</span><em>${esc(r.value)}</em></h4>
     <span class="area">${r.area}</span><p>${esc(r.detail)}</p></div>`).join('');
}

export function renderBudget(s: AppState) {
  const { lines, total, avtShare } = budget(s);
  $('bigTotal').textContent = money(s, total);
  $('shareLbl').textContent = `Producto AV Taller: ${Math.round(avtShare * 100)} % del total`;
  $('shareBar').style.width = avtShare * 100 + '%';
  let h = '';
  (Object.keys(FAMS) as FamKey[]).forEach((f) => {
    const ls = lines.filter((d) => d.fam === f);
    if (!ls.length) return;
    const sub = ls.reduce((t, d) => t + d.price, 0);
    h += `<tr class="fh"><td>${FAMS[f]}</td><td class="n">${money(s, sub)}</td></tr>`;
    ls.forEach((d) => (h += `<tr><td>${esc(d.name)}<br><span class="note">${esc(d.brand)}</span></td><td class="n">${priceText(s, d)}</td></tr>`));
  });
  h += `<tr class="tot"><td>Total</td><td class="n">${money(s, total)}</td></tr>`;
  $('bud').innerHTML = h;
}

export function budgetText(s: AppState): string {
  const { lines, total } = budget(s);
  return [`Setup AV Taller — perfil ${PROFILE_NAMES[s.profile]}`, ...lines.map((d) => `- ${d.name} (${d.brand}): ${priceText(s, d)}`), `Total: ${money(s, total)}`].join('\n');
}

export function renderKpis(s: AppState, rules: Rule[], m: Metrics, a: UiActions) {
  const st = (key: string) => rules.find((r) => r.key === key)?.status ?? 'info';
  const { total } = budget(s);
  const k = [
    `<div class="kpi total" data-t="bud"><small>Presupuesto</small><b>${money(s, total)}</b></div>`,
    `<div class="kpi" data-t="val"><small>Consumo</small><b><i class="dot ${st('elec-circuit')}"></i>${n0(m.watts)} W</b></div>`,
    `<div class="kpi" data-t="val"><small>Calor</small><b><i class="dot ${st('heat')}"></i>${n0(m.heat)} BTU/h</b></div>`,
    `<div class="kpi" data-t="val"><small>Reverberación</small><b><i class="dot ${st('rt60')}"></i>${n1(m.rt)} s</b></div>`,
    `<div class="kpi" data-t="val"><small>Luz</small><b><i class="dot ${st('lux')}"></i>${n0(m.lux)} lux</b></div>`,
    m.fov != null
      ? `<div class="kpi" data-t="val"><small>FOV</small><b><i class="dot ${st('sim-fov')}"></i>${Math.round(m.fov)}°</b></div>`
      : m.viewDist != null
        ? `<div class="kpi" data-t="val"><small>Ojo–pantalla</small><b><i class="dot ${st('ergo-dist')}"></i>${Math.round(m.viewDist * 100)} cm</b></div>`
        : '',
  ];
  const el = $('kpis');
  el.innerHTML = k.join('');
  el.querySelectorAll<HTMLElement>('.kpi').forEach((e) => (e.onclick = () => a.setTab(e.dataset.t as AppState['tab'])));
}
