import { CATALOG, FAMS, itemProduct, product } from '../data/catalog';
import { ACCENTS, CEILINGS, finishesOf, FLOORS, PROFILE_NAMES, STYLES, styleOf, wallFinish } from '../data/styles';
import { budget } from '../core/rules';
import { ANTHRO, computeRig, deskHeightRange, type Rig } from '../core/rig';
import { canFree, canRotate, isDeskAcc, onPlan, supportOf, supportsFor, wallGaps } from '../core/layout';
import { BOISERIE_H, coverBox, CUSTOM_FIXED, itemPrice, panelBox, panelRaw, SCALE_MAX, SCALE_MIN, scaleOf, toFloor, venetianState, wallBox } from '../core/walls';
import { COVERS } from '../data/covers';
import { accentTones, floorTones, PAINT, STONE, tonesFor, WOOD, type Tone } from '../data/tones';
import { esc, money, n0, n1, priceText } from '../core/format';
import type { TrackMod, AccentKind, AppState, CeilingKind, CoverKind, FamKey, Metrics, Product, Rule, Tier, Wall } from '../core/types';
import { texSet, type TexKind } from '../scene/materials';
import { fillThumbs, prewarmThumbs } from '../scene/thumbs';
import { WALLPAPER_URL } from '../scene/art';
import { WALLPAPERS, wallpaperOf } from '../data/wallpapers';
import { TRACK_DEFAULT, TRACK_MODS } from '../data/track';
import * as THREE from 'three';
import { CCT, CCT_MAX, CCT_MIN, isLight, isRgb } from '../core/color';
import { wallFrame } from '../core/geometry';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export interface UiActions {
  add(id: string): void;
  remove(uid: number): void;
  /** Copia el objeto al lado del original (Ctrl + D). */
  duplicate(uid: number): void;
  select(uid: number): void;
  rotate(uid: number): void;
  /** Ubica un objeto de piso: distancia libre de su huella a los muros izquierdo y de fondo (m) y giro (°). */
  place(uid: number, fromLeft: number, fromBack: number, rot: number): void;
  setStyle(key: string): void;
  /** Acabado de piso o de muro de fondo; vacío vuelve al del estilo. */
  setFinish(part: 'floor' | 'accent', value: string): void;
  setFam(f: AppState['fam']): void;
  setTab(t: AppState['tab']): void;
  /** Abre el panel de catálogo, validación o presupuesto. */
  open(t: AppState['tab']): void;
  /** Gira el objeto los grados indicados (los de pared cambian de muro). */
  turn(uid: number, deg: number): void;
  /** Mueve el objeto en la dirección de pantalla indicada (−1, 0, 1), un paso de imán. */
  nudge(uid: number, right: number, up: number): void;
  /** Muestra u oculta la ficha completa del objeto seleccionado (celular). */
  details(): void;
  /** Centra la cámara en el objeto. */
  focus(uid: number): void;
  /** Devuelve un accesorio de escritorio a su posición ergonómica. */
  resetAcc(uid: number): void;
  /** Tono del objeto (vacío vuelve al de referencia). */
  setTone(uid: number, key: 'tone' | 'tone2' | 'sillTone', c: string): void;
  /** Recorta un panel de muro: ancho, alto y altura del borde inferior (m). */
  setPanel(uid: number, pw: number, ph: number, y: number): void;
  /** Panel sobre el zócalo o desde el piso. */
  setPanelBase(uid: number, base: 'zocalo' | 'piso'): void;
  /** Cortina o persiana de una ventana (null la quita). */
  setCover(uid: number, k: CoverKind | null): void;
  /** Cuánto está abierta la cortina o persiana (0–1). */
  setCoverOpen(uid: number, f: number, live?: boolean): void;
  /** Ajusta la luz de una luminaria (null vuelve a la de fábrica). */
  setLight(uid: number, patch: { k?: number; rgb?: string; dim?: number } | null, live?: boolean): void;
  /** Vuelve las pantallas al arco automático. */
  resetScreens(): void;
  /** Ángulo de la bisagra de la pantalla elegida (°). */
  setHinge(uid: number, a: number): void;
  /** Elige la pantalla de la cadena. */
  setPanelSel(i: number): void;
  /** Elige cuál parlante del par se mueve (−1 izquierdo, 1 derecho). */
  setSide(side: -1 | 1): void;
  /** Devuelve los parlantes a su posición automática. */
  resetSpeakers(uid: number): void;
  /** Medidas de un vano: ancho, alto y antepecho (m). */
  setOpening(uid: number, pw: number, ph: number, y?: number): void;
  /** Cambia el lado de la bisagra de una puerta. */
  flipDoor(uid: number): void;
  /** Largo y fondo de un mueble a medida (m). */
  setSize(uid: number, w: number, dp: number): void;
  /** Fondo de pantalla de todos los monitores (id); null = el del perfil. */
  setWallpaper(id: string | null): void;
  /** Riel magnético: agrega un módulo o quita el de la posición i. */
  trackMod(uid: number, add: TrackMod | null, removeAt?: number): void;
  /** Escala de un cuadro (1 = 100 %). */
  setScale(uid: number, k: number, live?: boolean): void;
  /** Apoya el objeto sobre un mueble (uid) o lo baja al piso (null). */
  putOn(uid: number, supUid: number | null): void;
  /** Saca un accesorio del escritorio (true) o lo devuelve (false). */
  setFree(uid: number, free: boolean): void;
  /** Altura del tablero (m); null = automática (ergonómica o de fábrica). */
  setDeskH(uid: number, h: number | null, live?: boolean): void;
  /** Lleva un mueble a medida de muro a muro. */
  wallToWall(uid: number): void;
  /** Altura del boiserie (m). */
  setBoiserie(uid: number, h: number): void;
  /** Acabado (kind) o tono (tone; vacío vuelve al de referencia) de una superficie. */
  setSurface(k: NonNullable<AppState['selSurface']>, kind?: string, tone?: string): void;
  /** Copia el acabado de un muro a los otros tres. */
  surfaceToAll(w: Wall): void;
  /** Acabado del techo. */
  setCeiling(k: CeilingKind): void;
  /** Pone o quita el zócalo de los muros. */
  setZocalo(on: boolean): void;
  /** Tono de piso, muro de fondo o muros laterales. */
  setFinishTone(part: 'floorTone' | 'accentTone' | 'wallTone', c: string): void;
}

/** Fila de muestras de color; la primera ("Ref.") vuelve al tono del estilo o del catálogo. */
function swatches(list: Tone[], cur: string | undefined, attr: string, custom = false): string {
  const other = !!cur && !list.some((t) => t.c === cur);
  return `<div class="tones">
    <button class="tn ref" ${attr} data-c="" aria-pressed="${!cur}" title="Tono de referencia">Ref.</button>
    ${list.map((t) => `<button class="tn" ${attr} data-c="${t.c}" aria-pressed="${cur === t.c}" title="${esc(t.name)}" style="--c:${t.c}"><i></i></button>`).join('')}
    ${custom ? `<label class="tn pick" title="Otro color" aria-pressed="${other}" style="--c:${other ? cur : 'conic-gradient(#e85a3c,#e8c83c,#6ac46a,#3c8ee8,#a45ae8,#e85a3c)'}"><i></i><input type="color" ${attr} value="${other ? cur : '#808080'}" aria-label="Otro color"></label>` : ''}
  </div>`;
}
const toneName = (list: Tone[], c?: string) => list.find((t) => t.c === c)?.name ?? (c ? `personalizado ${c}` : 'de referencia');

/** Nombres de los muros para la ficha. */
export const WALL_NAMES: Record<string, string> = { back: 'de fondo', left: 'izquierdo', right: 'derecho', front: 'frontal' };

const tierCls = (t: Tier) => (t === 'AV Taller' ? 'tier avt' : 'tier');

export function renderStyles(s: AppState, a: UiActions) {
  const el = $('styles');
  el.innerHTML = STYLES.map((st) => `<button class="sty" data-s="${st.key}" aria-pressed="${st.key === s.style}">
    <span class="sw"><i style="background:${st.wall}"></i><i style="background:${st.floorC}"></i><i style="background:${st.wood}"></i><i style="background:${st.led}"></i></span>
    <b>${esc(st.name)}</b></button>`).join('');
  el.querySelectorAll<HTMLButtonElement>('.sty').forEach((b) => (b.onclick = () => a.setStyle(b.dataset.s as string)));
  const z = $<HTMLInputElement>('fZocalo');
  z.checked = !s.noZocalo;
  z.onchange = () => a.setZocalo(z.checked);
}

export function renderFams(s: AppState, a: UiActions) {
  const keys = ['all', ...Object.keys(FAMS)] as AppState['fam'][];
  const el = $('fams');
  el.innerHTML = keys.map((f) => `<button class="fam" data-f="${f}" aria-pressed="${f === s.fam}">${f === 'all' ? 'Todo' : FAMS[f as FamKey]}</button>`).join('');
  el.querySelectorAll<HTMLButtonElement>('.fam').forEach((b) => (b.onclick = () => a.setFam(b.dataset.f as AppState['fam'])));
  // La fila se desliza: con flechas, con la rueda del mouse o arrastrando; la familia elegida queda a la vista.
  const L = $('famL'), R = $('famR');
  const upd = () => { L.hidden = el.scrollLeft < 4; R.hidden = el.scrollLeft + el.clientWidth > el.scrollWidth - 4; };
  if (!el.dataset.nav) {
    el.dataset.nav = '1';
    const step = () => Math.max(120, el.clientWidth * 0.7);
    L.onclick = () => el.scrollBy({ left: -step(), behavior: 'smooth' });
    R.onclick = () => el.scrollBy({ left: step(), behavior: 'smooth' });
    el.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { el.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    el.addEventListener('scroll', upd, { passive: true });
    new ResizeObserver(upd).observe(el);
  }
  const cur = el.querySelector<HTMLElement>('.fam[aria-pressed="true"]');
  if (cur && (cur.offsetLeft < el.scrollLeft || cur.offsetLeft + cur.offsetWidth > el.scrollLeft + el.clientWidth)) el.scrollLeft = cur.offsetLeft - 24;
  requestAnimationFrame(upd);
}

/** Una vez por estilo: primero los mosaicos de familia y luego el resto del catálogo, en segundo plano. */
const warmed = new Set<string>();
function prewarm(style: string, reps: string[]) {
  if (warmed.has(style)) return;
  warmed.add(style);
  const rest = CATALOG.map((c) => c.id).filter((id) => !reps.includes(id) && !hidden.has(id));
  prewarmThumbs([...reps.filter(Boolean), ...rest], style);
}

/** Producto que representa cada familia en su mosaico. */
const FAM_REP: Partial<Record<FamKey, string>> = {
  mob: 'desk-med-acero', sil: 'ch-aeron', pan: 'mon-lg45', sop: 'arm-ergotron', per: 'kb-mode', esc: 'riser-balolo',
  aud: 'spk-edifier', vid: 'cam-logi', ilu: 'bar-halo', acu: 'acu-wvh', cli: 'ac-split', ene: 'ups-apc', alm: 'lib-avt', aca: 'plant-monstera', arq: 'op-pventana',
};
/** Imagen vacía mientras se genera la miniatura. */
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const HIDDEN_KEY = 'avt-ocultos';
const hidden = new Set<string>((() => { try { return JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]') as string[]; } catch { return []; } })());
const saveHidden = () => { try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden])); } catch { /* sin almacenamiento */ } };
/** Producto con la ficha abierta en la lista y si se ven los ocultos. */
let openId: string | null = null;
let showHidden = false;

/**
 * Catálogo por niveles: primero solo las familias (mosaicos con miniatura); al entrar, sus productos
 * con miniatura, nombre y precio; tocar uno abre su ficha con la imagen grande. Lo que no sirve se
 * puede ocultar. Buscar muestra resultados de todas las familias.
 */
export function renderCatalog(s: AppState, a: UiActions) {
  const q = s.q.trim().toLowerCase();
  const el = $('cat');
  const rep = (f: FamKey) => FAM_REP[f] && CATALOG.some((c) => c.id === FAM_REP[f]) ? FAM_REP[f] as string : (CATALOG.find((c) => c.fam === f)?.id ?? '');
  if (!q && s.fam === 'all') {
    const fams = Object.keys(FAMS) as FamKey[];
    el.innerHTML = `<div class="famgrid">${fams.map((f) => {
      const n = CATALOG.filter((c) => c.fam === f && !hidden.has(c.id)).length;
      return `<button class="ftile" data-f="${f}"><img data-thumb="${rep(f)}" src="${BLANK}" alt=""><b>${esc(FAMS[f])}</b><span>${n}</span></button>`;
    }).join('')}</div>`;
    el.querySelectorAll<HTMLButtonElement>('.ftile').forEach((b) => (b.onclick = () => { openId = null; a.setFam(b.dataset.f as AppState['fam']); }));
    fillThumbs(el, s.style);
    prewarm(s.style, fams.map(rep));
    return;
  }
  const inFam = CATALOG.filter((c) => (q ? `${c.name} ${c.brand}`.toLowerCase().includes(q) : c.fam === s.fam));
  const shown = inFam.filter((c) => showHidden || !hidden.has(c.id));
  const nHid = inFam.filter((c) => hidden.has(c.id)).length;
  const head = q
    ? `<div class="cathead"><b>${shown.length} resultado${shown.length === 1 ? '' : 's'}</b></div>`
    : `<div class="cathead"><button class="btn back" id="catBack">‹ Familias</button><b>${esc(FAMS[s.fam as FamKey])}</b></div>`;
  const row = (c: typeof CATALOG[number]) => {
    const open = openId === c.id;
    const hid = hidden.has(c.id);
    return `<div class="it2${open ? ' open' : ''}${hid ? ' hid' : ''}" data-row="${c.id}">
      <img class="th" data-thumb="${c.id}" src="${BLANK}" alt="">
      <div class="tx"><div class="t">${esc(c.name)}</div><div class="b">${esc(c.brand)} <span class="${tierCls(c.tier)}">${c.tier}</span>${q ? ` · ${esc(FAMS[c.fam])}` : ''}</div></div>
      <div class="pr">${priceText(s, c)}</div>
      <button class="btn add" data-id="${c.id}" aria-label="Agregar ${esc(c.name)}" title="Agregar al espacio">+</button>
      ${open ? `<div class="det"><img class="big" data-thumb="${c.id}" src="${BLANK}" alt="">
        <div class="sp">${esc(c.spec ?? '')}${c.source ? ` · <a href="${c.source}" target="_blank" rel="noopener">ficha del fabricante</a>` : ''}</div>
        <div class="row"><button class="btn primary add" data-id="${c.id}">Agregar al espacio</button>
        <button class="btn" data-hide="${c.id}">${hid ? 'Volver a mostrar' : 'No me sirve · ocultar'}</button></div></div>` : ''}
    </div>`;
  };
  el.innerHTML = head + (shown.length ? shown.map(row).join('') : '<p class="note">No hay productos con ese nombre o marca.</p>')
    + (nHid ? `<button class="btn ghost" id="catHid">${showHidden ? 'Esconder los ocultos' : `Mostrar ${nHid} oculto${nHid === 1 ? '' : 's'}`}</button>` : '');
  el.querySelector<HTMLButtonElement>('#catBack')?.addEventListener('click', () => { openId = null; a.setFam('all'); });
  el.querySelector<HTMLButtonElement>('#catHid')?.addEventListener('click', () => { showHidden = !showHidden; renderCatalog(s, a); });
  el.querySelectorAll<HTMLButtonElement>('.add').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); a.add(b.dataset.id as string); }));
  el.querySelectorAll<HTMLButtonElement>('[data-hide]').forEach((b) => (b.onclick = (e) => {
    e.stopPropagation();
    const id = b.dataset.hide as string;
    if (hidden.has(id)) hidden.delete(id); else { hidden.add(id); openId = null; }
    saveHidden();
    renderCatalog(s, a);
  }));
  el.querySelectorAll<HTMLElement>('[data-row]').forEach((r) => (r.onclick = (e) => {
    if ((e.target as HTMLElement).closest('a,button')) return;
    openId = openId === r.dataset.row ? null : (r.dataset.row as string);
    renderCatalog(s, a);
  }));
  fillThumbs(el, s.style);
  el.querySelector('.it2.open')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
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

/* ------------------------------ Acabados por superficie ------------------------------ */
const SURF_NAMES: Record<string, string> = { floor: 'Piso', ceiling: 'Techo', back: 'Muro de fondo', left: 'Muro izquierdo', right: 'Muro derecho', front: 'Muro frontal' };
/** Textura que representa cada acabado en su muestra. */
const WALL_TEX: Record<AccentKind, TexKind> = { plain: 'plaster', stone: 'stone', ledge: 'ledge', brick: 'brick', formwork: 'formwork', panel: 'panel', slats: 'wood', limewash: 'limewash', travertine: 'travertine', microcement: 'microcement' };
const CEIL_TEX: Record<CeilingKind, TexKind> = { liso: 'plaster', madera: 'wood', concreto: 'concrete', buna: 'plaster' };
const swatchCache = new Map<string, string>();
/** Muestra pequeña del material real (la misma textura procedural, a baja resolución). */
function swatch(kind: TexKind, color: string): string {
  const key = kind + color;
  let url = swatchCache.get(key);
  if (!url) {
    const src = texSet(kind, color, 128).map.image as HTMLCanvasElement;
    const c = document.createElement('canvas');
    c.width = c.height = 72;
    (c.getContext('2d') as CanvasRenderingContext2D).drawImage(src, 0, 0, 128, 128, 0, 0, 72, 72);
    url = c.toDataURL();
    swatchCache.set(key, url);
  }
  return url;
}

/**
 * Ficha de una superficie tocada en el 3D: muestras de los acabados posibles con su textura real,
 * tonos del acabado elegido y, en los muros, aplicar a los cuatro.
 */
function renderSurface(s: AppState, a: UiActions, el: HTMLElement) {
  const k = s.selSurface as NonNullable<AppState['selSurface']>;
  const st = styleOf(s.style);
  const R = s.room;
  let opts: { k: string; name: string; tex: TexKind; c: string }[];
  let cur: string;
  let curC: string;
  let tones: Tone[];
  let size: string;
  if (k === 'floor') {
    const f = finishesOf(s);
    cur = f.floor; curC = f.floorC;
    opts = Object.entries(FLOORS).map(([key, v]) => ({ k: key, name: v.name, tex: key as TexKind, c: key === f.floor ? f.floorC : key === st.floor ? st.floorC : v.color }));
    tones = floorTones(f.floor);
    size = `${n1(R.w)} × ${n1(R.l)} m`;
  } else if (k === 'ceiling') {
    cur = s.ceiling ?? 'liso';
    curC = s.ceilingTone ?? (cur === 'madera' ? st.wood : cur === 'concreto' ? '#9c9890' : '#f4f2ec');
    opts = Object.entries(CEILINGS).map(([key, v]) => ({ k: key, name: v.name, tex: CEIL_TEX[key as CeilingKind], c: key === cur ? curC : key === 'madera' ? st.wood : key === 'concreto' ? '#9c9890' : '#f4f2ec' }));
    tones = cur === 'madera' ? WOOD : cur === 'concreto' ? STONE : PAINT;
    size = `${n1(R.w)} × ${n1(R.l)} m`;
  } else {
    const wf = wallFinish(s, k);
    cur = wf.kind; curC = wf.color;
    const wallC = finishesOf(s).wallC;
    opts = (Object.keys(ACCENTS) as AccentKind[]).map((key) => ({ k: key, name: ACCENTS[key].name, tex: WALL_TEX[key], c: key === wf.kind ? wf.color : key === 'plain' ? wallC : ACCENTS[key].color }));
    tones = accentTones(wf.kind);
    size = `${n1(wallFrame(R, k).len)} × ${n1(R.h)} m`;
  }
  el.hidden = false;
  el.innerHTML = `<div class="sc-head"><div class="b selbrand">Acabado · ${size}</div><h3>${SURF_NAMES[k]}</h3></div>
    <div class="mats">${opts.map((o) => `<button class="mat" data-mk="${o.k}" aria-pressed="${o.k === cur}" title="${esc(o.name)}"><i style="background-image:url(${swatch(o.tex, o.c)})"></i><span>${esc(o.name)}</span></button>`).join('')}</div>
    ${tones.length ? `<div class="tl">Tono · <em>${esc(toneName(tones, curC))}</em></div>${swatches(tones, tones.some((t) => t.c === curC) ? curC : undefined, 'data-st="1"')}` : ''}
    ${k !== 'floor' && k !== 'ceiling' ? '<div class="row"><button class="btn" id="sfAll">Aplicar a los cuatro muros</button></div>' : ''}
    <div class="note">Toca otro muro, el piso o el techo para cambiar su acabado.</div>`;
  el.querySelectorAll<HTMLButtonElement>('[data-mk]').forEach((b) => (b.onclick = () => a.setSurface(k, b.dataset.mk as string)));
  el.querySelectorAll<HTMLButtonElement>('.tn[data-st]').forEach((b) => (b.onclick = () => a.setSurface(k, undefined, b.dataset.c ?? '')));
  el.querySelector<HTMLButtonElement>('#sfAll')?.addEventListener('click', () => a.surfaceToAll(k as Wall));
}

/** La sección de ajustes de la ficha queda abierta o cerrada entre selecciones. */
let moreOpen = false;

export function renderSelection(s: AppState, a: UiActions) {
  const el = $('selcard');
  const it = s.items.find((i) => i.uid === s.sel);
  if (!it && s.selSurface) { renderSurface(s, a, el); return; }
  if (!it) { el.hidden = true; return; }
  const d = product(it.id);
  const acc = isDeskAcc(it);
  const where = acc ? (it.lx != null || it.lrot != null ? 'Sobre el escritorio, ubicado a mano' : 'Sobre el escritorio, en su posición ergonómica') : d.mount === 'desk' ? 'Se ubica sola sobre el escritorio o cockpit, según la ergonomía' : d.mount === 'wall' ? 'Muro ' + WALL_NAMES[it.wall ?? 'back'] : d.mount === 'ceiling' ? 'Cielo raso, centrado' : 'Piso';
  const rig = d.kind === 'monitor' ? computeRig(s) : null;
  const rot = canRotate(it) || !!rig?.isDesk;
  const floor = onPlan(it);
  const g = floor ? wallGaps(s, it) : null;
  const dd = itemProduct(it).dims;
  const dims = dd ? `${Math.round(dd[0] * 100)} × ${Math.round(dd[1] * 100)} × ${Math.round(dd[2] * 100)} cm · ` : '';
  el.hidden = false;
  // Ficha compacta: nombre, precio y acciones a la vista; los ajustes, plegados.
  const extra = `${panelHtml(s, it)}${sizeHtml(it)}${d.kind === 'speaker' ? `<div class="pbase" role="group" aria-label="Parlante a mover">
      <button class="btn" data-side="-1" aria-pressed="${(s.selSide ?? -1) < 0}">Izquierdo</button>
      <button class="btn" data-side="1" aria-pressed="${s.selSide === 1}">Derecho</button></div>
      <div class="note">Arrastra cada parlante sobre el tablero; siempre queda girado hacia el oído.</div>
      ${it.spL || it.spR || it.spLr || it.spRr ? '<div class="row"><button class="btn" id="spReset">Volver a la posición automática</button></div>' : ''}` : ''}
    ${tonesFor(d).map((t) => `<div class="tl">${esc(t.label)} · <em>${esc(toneName(t.list, it[t.key]))}</em></div>${swatches(t.list, it[t.key], `data-k="${t.key}"`, t.custom)}`).join('')}
    ${floor && g ? `<div class="posgrid">
      <div class="field"><label for="pL">A muro izq. (cm)</label><input id="pL" type="number" step="1" value="${Math.round(g.left * 100)}"></div>
      <div class="field"><label for="pB">A muro fondo (cm)</label><input id="pB" type="number" step="1" value="${Math.round(g.back * 100)}"></div>
      <div class="field"><label for="pR">Giro (°)</label><input id="pR" type="number" step="${s.snap ? 15 : 1}" value="${Math.round(it.rot)}"></div>
    </div>` : ''}
    <div class="note">${dims}${where}</div>`;
  el.innerHTML = `<div class="sc-head"><div class="b selbrand">${esc(d.brand)} <span class="${tierCls(d.tier)}">${d.tier}</span></div>
    <h3>${esc(d.name)}</h3><div class="sc-price">${priceText(s, { price: itemPrice(s, it), est: d.est })}</div></div>
    <div class="row">${rot ? `<button class="btn" id="sRot">${d.mount === 'wall' ? 'Cambiar de muro' : d.kind === 'speaker' ? 'Girar 15°' : d.kind === 'monitor' ? 'Girar 5°' : 'Girar 90°'}</button>` : ''}
    ${acc && (it.lx != null || it.lrot != null) ? '<button class="btn" id="sReset">Posición ergonómica</button>' : ''}
    <button class="btn" id="sDup" title="Ctrl + C y Ctrl + V, o Ctrl + D">Duplicar</button>
    <button class="btn danger" id="sDel">Quitar</button></div>
    ${rig?.isDesk ? screenHtml(s, it, rig) : ''}${supportHtml(s, it)}${d.style === 'track' ? trackHtml(it) : ''}${d.style === 'poster' ? scaleHtml(s, it) : ''}${d.kind === 'desk' ? deskHHtml(s, it) : ''}${d.kind === 'monitor' ? wallpaperHtml(s) : ''}${isLight(d) ? lightHtml(it, d) : ''}
    <details class="more"${moreOpen ? ' open' : ''}><summary>Medidas, posición y acabado</summary><div class="more-in">${extra}</div></details>`;
  const det = el.querySelector('details') as HTMLDetailsElement;
  det.ontoggle = () => { moreOpen = det.open; };
  if (rot) $('sRot').onclick = () => a.rotate(it.uid);
  $('sDel').onclick = () => a.remove(it.uid);
  $('sDup').onclick = () => a.duplicate(it.uid);
  const sc = el.querySelector<HTMLInputElement>('#scR');
  if (sc) {
    sc.oninput = () => { a.setScale(it.uid, +sc.value / 100, true); const b = wallBox(s, it); $('scV').textContent = `${sc.value} % · ${Math.round(b.pw * 100)} × ${Math.round(b.ph * 100)} cm`; };
    sc.onchange = () => a.setScale(it.uid, +sc.value / 100);
  }
  el.querySelectorAll<HTMLButtonElement>('[data-sc]').forEach((b) => (b.onclick = () => a.setScale(it.uid, +(b.dataset.sc as string))));
  el.querySelectorAll<HTMLButtonElement>('[data-tm]').forEach((b) => (b.onclick = () => a.trackMod(it.uid, b.dataset.tm as TrackMod)));
  el.querySelectorAll<HTMLButtonElement>('[data-tmx]').forEach((b) => (b.onclick = () => a.trackMod(it.uid, null, +(b.dataset.tmx as string))));
  el.querySelector<HTMLSelectElement>('#supSel')?.addEventListener('change', (e) => { const v = (e.target as HTMLSelectElement).value; a.putOn(it.uid, v ? +v : null); });
  el.querySelector<HTMLButtonElement>('#freeBtn')?.addEventListener('click', () => a.setFree(it.uid, !it.free));
  el.querySelectorAll<HTMLButtonElement>('[data-wp]').forEach((b) => (b.onclick = () => a.setWallpaper(b.dataset.wp || null)));
  const dh = el.querySelector<HTMLInputElement>('#dhR');
  if (dh) {
    const out = $('dhV');
    dh.oninput = () => { out.textContent = `${dh.value} cm`; a.setDeskH(it.uid, Number(dh.value) / 100, true); };
    dh.onchange = () => a.setDeskH(it.uid, Number(dh.value) / 100);
    el.querySelectorAll<HTMLButtonElement>('[data-dh]').forEach((b) => (b.onclick = () => a.setDeskH(it.uid, b.dataset.dh === 'auto' ? null : Number(b.dataset.dh))));
  }
  el.querySelector<HTMLButtonElement>('#sReset')?.addEventListener('click', () => a.resetAcc(it.uid));
  el.querySelectorAll<HTMLButtonElement>('button.tn[data-k]').forEach((b) => (b.onclick = () => a.setTone(it.uid, b.dataset.k as 'tone', b.dataset.c ?? '')));
  // Selector libre: se aplica al soltar (change) para no rehacer la ficha en cada movimiento.
  el.querySelectorAll<HTMLInputElement>('input[type=color][data-k]').forEach((inp) => (inp.onchange = () => a.setTone(it.uid, inp.dataset.k as 'tone', inp.value)));
  if (d.kind === 'panel') {
    const apply = () => {
      const v = (id: string) => parseFloat(($(id) as HTMLInputElement).value) / 100;
      const [pw, ph, y] = [v('pnW'), v('pnH'), v('pnY')];
      if ([pw, ph, y].some((x) => Number.isNaN(x))) return;
      a.setPanel(it.uid, pw, ph, y);
    };
    ['pnW', 'pnH', 'pnY'].forEach((id) => $(id).addEventListener('change', apply));
    el.querySelectorAll<HTMLButtonElement>('[data-base]').forEach((b) => (b.onclick = () => a.setPanelBase(it.uid, b.dataset.base as 'piso')));
  }
  if (isLight(d)) bindLight(el, it, a);
  el.querySelectorAll<HTMLButtonElement>('[data-pn]').forEach((b) => (b.onclick = () => a.setPanelSel(Number(b.dataset.pn))));
  el.querySelector<HTMLButtonElement>('#scAuto')?.addEventListener('click', () => a.resetScreens());
  el.querySelector<HTMLInputElement>('#scHinge')?.addEventListener('change', (e) => { const v = parseFloat((e.target as HTMLInputElement).value); if (!Number.isNaN(v)) a.setHinge(it.uid, v); });
  el.querySelectorAll<HTMLButtonElement>('[data-side]').forEach((b) => (b.onclick = () => a.setSide(Number(b.dataset.side) as -1 | 1)));
  el.querySelector<HTMLButtonElement>('#spReset')?.addEventListener('click', () => a.resetSpeakers(it.uid));
  if (d.custom) {
    const apply = () => {
      const w = parseFloat(($('szW') as HTMLInputElement).value) / 100;
      const dp = parseFloat(($('szD') as HTMLInputElement).value) / 100;
      if (!Number.isNaN(w) && !Number.isNaN(dp)) a.setSize(it.uid, w, dp);
    };
    ['szW', 'szD'].forEach((id) => $(id).addEventListener('change', apply));
    $('szWall').onclick = () => a.wallToWall(it.uid);
  }
  if (d.kind === 'opening') {
    const apply = () => {
      const v = (id: string) => { const e = el.querySelector<HTMLInputElement>('#' + id); return e ? parseFloat(e.value) / 100 : undefined; };
      const [pw, ph, y] = [v('opW'), v('opH'), v('opY')];
      if (pw == null || ph == null || Number.isNaN(pw) || Number.isNaN(ph)) return;
      a.setOpening(it.uid, pw, ph, y != null && !Number.isNaN(y) ? y : undefined);
    };
    ['opW', 'opH', 'opY'].forEach((id) => el.querySelector('#' + id)?.addEventListener('change', apply));
    el.querySelector<HTMLButtonElement>('#opFlip')?.addEventListener('click', () => a.flipDoor(it.uid));
    el.querySelectorAll<HTMLButtonElement>('[data-cov]').forEach((b) => (b.onclick = () => a.setCover(it.uid, (b.dataset.cov || null) as CoverKind | null)));
    const cvO = el.querySelector<HTMLInputElement>('#cvO');
    let tm = 0;
    cvO?.addEventListener('input', () => { (el.querySelector('#cvOv') as HTMLElement).textContent = it.cover ? coverOpenText(it.cover, +cvO.value) : cvO.value + ' %'; clearTimeout(tm); tm = window.setTimeout(() => a.setCoverOpen(it.uid, +cvO.value / 100, true), 90); });
    cvO?.addEventListener('change', () => setTimeout(() => a.setCoverOpen(it.uid, +cvO.value / 100, false), 120));
  }
  if (d.kind === 'molding') {
    $('bsH').addEventListener('change', () => {
      const h = parseFloat(($('bsH') as HTMLInputElement).value) / 100;
      if (!Number.isNaN(h)) a.setBoiserie(it.uid, h);
    });
  }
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
  const db = $('dockBadge');
  db.textContent = c.bad ? String(c.bad) : c.warn ? String(c.warn) : '';
  db.className = 'badge' + (c.bad ? ' bad' : c.warn ? ' warn' : '');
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
  $('dockTotal').textContent = money(s, total);
  $('shareLbl').textContent = `Producto AV Taller: ${Math.round(avtShare * 100)} % del total`;
  $('shareBar').style.width = avtShare * 100 + '%';
  let h = '';
  (Object.keys(FAMS) as FamKey[]).forEach((f) => {
    const ls = lines.filter((l) => l.d.fam === f);
    if (!ls.length) return;
    const sub = ls.reduce((t, l) => t + l.price, 0);
    h += `<tr class="fh"><td>${FAMS[f]}</td><td class="n">${money(s, sub)}</td></tr>`;
    ls.forEach((l) => (h += `<tr><td>${esc(l.d.name)}<br><span class="note">${esc(l.d.brand)}${l.note ? ' · ' + esc(l.note) : ''}</span></td><td class="n">${priceText(s, l)}</td></tr>`));
  });
  h += `<tr class="tot"><td>Total</td><td class="n">${money(s, total)}</td></tr>`;
  $('bud').innerHTML = h;
}

export function budgetText(s: AppState): string {
  const { lines, total } = budget(s);
  return [`Setup AV Taller — perfil ${PROFILE_NAMES[s.profile]}`, ...lines.map((l) => `- ${l.d.name} (${l.d.brand}${l.note ? ', ' + l.note : ''}): ${priceText(s, l)}`), `Total: ${money(s, total)}`].join('\n');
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
  el.querySelectorAll<HTMLElement>('.kpi').forEach((e) => (e.onclick = () => a.open(e.dataset.t as AppState['tab'])));
}

const ICON = {
  ccw: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/></svg>',
  cw: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4h-4"/></svg>',
  move: '<svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  wall: '<svg viewBox="0 0 24 24"><path d="M4 20V6l8-3 8 3v14"/><path d="M8 13h8M8 17h8"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  focus: '<svg viewBox="0 0 24 24"><path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/><circle cx="12" cy="12" r="2.5"/></svg>',
};

let moving = false;
let actKey = '';

/**
 * Barra de acciones del objeto seleccionado (celular): girar, mover con flechas, ficha y quitar.
 * Solo se redibuja si cambia la selección: así una flecha mantenida no pierde su botón.
 */
export function renderActbar(s: AppState, a: UiActions, force = false) {
  const el = $('actbar');
  const it = s.items.find((i) => i.uid === s.sel);
  const key = `${s.sel}|${moving}|${s.cur}|${s.trm}|${it?.wall ?? ''}`;
  if (key === actKey && !force) return;
  actKey = key;
  if (!it) { el.hidden = true; return; }
  const d = product(it.id);
  const floor = onPlan(it) || isDeskAcc(it);
  const spk = d.kind === 'speaker';
  const wall = d.mount === 'wall' && d.kind !== 'led' && d.kind !== 'molding';
  el.hidden = false;
  el.innerHTML = `<div class="ab-head"><b>${esc(d.name)}</b><span>${esc(d.brand)} · ${priceText(s, d)}</span></div>
    ${moving && (floor || wall || spk) ? `<div class="pad">
      <button data-n="0,1" aria-label="Mover arriba">${ICON.up}</button>
      <button data-n="-1,0" aria-label="Mover a la izquierda" class="l">${ICON.up}</button>
      <button data-n="1,0" aria-label="Mover a la derecha" class="r">${ICON.up}</button>
      <button data-n="0,-1" aria-label="Mover abajo" class="d">${ICON.up}</button></div>` : ''}
    <div class="ab-row">
      ${floor || spk ? `<button data-a="ccw" aria-label="Girar 15° a la izquierda">${ICON.ccw}<span>15°</span></button>
      <button data-a="cw" aria-label="Girar 15° a la derecha">${ICON.cw}<span>15°</span></button>` : ''}
      ${wall ? `<button data-a="wall">${ICON.wall}<span>Muro</span></button>` : ''}
      ${floor || wall || spk ? `<button data-a="move" aria-pressed="${moving}">${ICON.move}<span>Mover</span></button>` : ''}
      <button data-a="focus">${ICON.focus}<span>Enfocar</span></button>
      <button data-a="dup" aria-label="Duplicar">${ICON.copy}<span>Duplicar</span></button>
      <button data-a="info">${ICON.info}<span>Ficha</span></button>
      <button data-a="del" class="danger">${ICON.del}<span>Quitar</span></button>
    </div>`;
  el.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.a;
    if (k === 'ccw') a.turn(it.uid, 15);
    else if (k === 'cw') a.turn(it.uid, -15);
    else if (k === 'wall') a.rotate(it.uid);
    else if (k === 'move') { moving = !moving; renderActbar(s, a); }
    else if (k === 'focus') a.focus(it.uid);
    else if (k === 'info') a.details();
    else if (k === 'dup') a.duplicate(it.uid);
    else if (k === 'del') a.remove(it.uid);
  }));
  // Las flechas repiten mientras se mantienen presionadas.
  el.querySelectorAll<HTMLButtonElement>('[data-n]').forEach((b) => {
    const [r, u] = (b.dataset.n as string).split(',').map(Number);
    let timer = 0;
    const stop = () => { clearInterval(timer); timer = 0; };
    b.onpointerdown = (e) => {
      e.preventDefault();
      a.nudge(it.uid, r, u);
      stop();
      timer = window.setInterval(() => a.nudge(it.uid, r, u), 140);
    };
    b.onpointerup = b.onpointerleave = b.onpointercancel = stop;
  });
}

/* ------------------------------ Cortinas y persianas ------------------------------ */
const FABRIC: Tone[] = [
  { name: 'Lino natural', c: '#e7e0d2' }, { name: 'Arena', c: '#cfc6b4' }, { name: 'Gris piedra', c: '#8d8a82' },
  { name: 'Carbón', c: '#5d5853' }, { name: 'Verde salvia', c: '#8f9a83' }, { name: 'Azul noche', c: '#2f3d4f' },
];
function coverHtml(s: AppState, it: AppState['items'][number]): string {
  const cur = it.cover;
  const open = Math.round((it.coverOpen ?? 0) * 100);
  const cb = coverBox(s, it);
  const tones = cur === 'veneciana' ? WOOD : FABRIC;
  return `<div class="tl">Cortina o persiana</div>
    <div class="pbase wrap" role="group" aria-label="Cortina o persiana">
      <button class="btn" data-cov="" aria-pressed="${!cur}">Ninguna</button>
      ${(Object.keys(COVERS) as CoverKind[]).map((k) => `<button class="btn" data-cov="${k}" aria-pressed="${cur === k}" title="${esc(COVERS[k].name)}">${esc(COVERS[k].name.split(' ').slice(0, k === 'lino' ? 3 : 2).join(' '))}</button>`).join('')}
    </div>
    ${cur ? `<div class="field"><label for="cvO">${cur === 'veneciana' ? 'Lamas y altura' : 'Abierta'} · <b id="cvOv">${coverOpenText(cur, open)}</b></label><input id="cvO" type="range" min="0" max="100" step="5" value="${open}"></div>
      <div class="tl">Color · <em>${esc(toneName(tones, it.tone2))}</em></div>${swatches(tones, it.tone2, 'data-k="tone2"')}
      <div class="note">${esc(COVERS[cur].name)}: ${cb ? `${n1(cb.area)} m² · deja pasar ${Math.round((cb.light) * 100)} % de la luz` : ''}${COVERS[cur].ceiling ? ' · riel de onda perfecta al techo, cae hasta el piso' : ' · sobre el muro, delante del vano'}${cur === 'veneciana' ? '. Hasta 50 % giran las lamas; de ahí en adelante sube la persiana' : ''}.</div>` : ''}`;
}

/** Texto del control de apertura: en la veneciana, el ángulo de las lamas o cuánto está recogida. */
export function coverOpenText(cur: CoverKind, open: number): string {
  if (cur !== 'veneciana') return `${open} %`;
  const v = venetianState(open / 100);
  return v.lift > 0 ? `recogida ${Math.round(v.lift * 100)} %` : v.tilt === 0 ? 'cerrada' : `lamas abiertas ${Math.round(v.tilt * 100)} %`;
}

/* ------------------------------ Color de la luz ------------------------------ */
/** Ajuste de la luz: blancos cálido, neutro y frío, temperatura en Kelvin, brillo y rueda de color. */
function lightHtml(it: AppState['items'][number], d: Product): string {
  const l = it.light ?? {};
  const k = l.k ?? 3000;
  const dim = Math.round((l.dim ?? 1) * 100);
  const preset = !l.rgb && l.k ? (Object.entries(CCT).find(([, v]) => v === l.k)?.[0] ?? '') : '';
  const rgb = isRgb(d);
  const dot = (() => {
    if (!l.rgb) return '';
    const hsl = { h: 0, s: 0, l: 0 };
    new THREE.Color(l.rgb).getHSL(hsl);
    const a = hsl.h * Math.PI * 2;
    return `<i class="dot-w" style="left:${50 + Math.sin(a) * hsl.s * 50}%;top:${50 - Math.cos(a) * hsl.s * 50}%;background:${l.rgb}"></i>`;
  })();
  return `<div class="lightbox">
    <div class="tl">Luz · <em>${l.rgb ? 'color' : l.k ? `${l.k} K` : 'de fábrica'}</em></div>
    <div class="pbase" role="group" aria-label="Blanco">
      <button class="btn" data-cct="calida" aria-pressed="${preset === 'calida'}">Cálida</button>
      <button class="btn" data-cct="neutra" aria-pressed="${preset === 'neutra'}">Neutra</button>
      <button class="btn" data-cct="fria" aria-pressed="${preset === 'fria'}">Fría</button>
    </div>
    <div class="field"><label for="lcK">Temperatura · <b id="lcKv">${l.rgb ? '—' : k + ' K'}</b></label><input id="lcK" class="cct" type="range" min="${CCT_MIN}" max="${CCT_MAX}" step="100" value="${k}"></div>
    <div class="field"><label for="lcD">Brillo · <b id="lcDv">${dim} %</b></label><input id="lcD" type="range" min="5" max="100" step="5" value="${dim}"></div>
    ${rgb ? `<div class="wheelrow"><div class="wheel" id="lcW" title="Toca para elegir el color">${dot}</div>
      <div class="note">Luminaria de color: toca la rueda (al borde, más intenso). El color rinde ≈ la mitad de lúmenes que el blanco.</div></div>` : ''}
    ${it.light ? '<div class="row"><button class="btn" id="lcReset">Luz de fábrica</button></div>' : ''}
  </div>`;
}

function bindLight(el: HTMLElement, it: AppState['items'][number], a: UiActions) {
  let tm = 0;
  const later = (f: () => void) => { clearTimeout(tm); tm = window.setTimeout(f, 90); };
  el.querySelectorAll<HTMLButtonElement>('[data-cct]').forEach((b) => (b.onclick = () => a.setLight(it.uid, { k: CCT[b.dataset.cct as keyof typeof CCT], rgb: undefined })));
  const k = el.querySelector<HTMLInputElement>('#lcK');
  k?.addEventListener('input', () => { (el.querySelector('#lcKv') as HTMLElement).textContent = k.value + ' K'; later(() => a.setLight(it.uid, { k: +k.value, rgb: undefined }, true)); });
  k?.addEventListener('change', () => setTimeout(() => a.setLight(it.uid, {}), 120));
  const dm = el.querySelector<HTMLInputElement>('#lcD');
  dm?.addEventListener('input', () => { (el.querySelector('#lcDv') as HTMLElement).textContent = dm.value + ' %'; later(() => a.setLight(it.uid, { dim: +dm.value / 100 }, true)); });
  el.querySelector<HTMLButtonElement>('#lcReset')?.addEventListener('click', () => a.setLight(it.uid, null));
  const w = el.querySelector<HTMLElement>('#lcW');
  if (w) {
    const pickAt = (e: PointerEvent) => {
      const r = w.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      // La rueda arranca en rojo arriba y gira en el sentido del reloj.
      const h = ((Math.atan2(dx, -dy) / (Math.PI * 2)) + 1) % 1;
      const sat = Math.min(1, Math.hypot(dx, dy) / (r.width / 2));
      return '#' + new THREE.Color().setHSL(h, sat, 0.5).getHexString();
    };
    let on = false;
    w.addEventListener('pointerdown', (e) => { on = true; w.setPointerCapture(e.pointerId); later(() => a.setLight(it.uid, { rgb: pickAt(e) }, true)); });
    w.addEventListener('pointermove', (e) => { if (on) { const c = pickAt(e); later(() => a.setLight(it.uid, { rgb: c }, true)); } });
    // Al soltar, la ficha se actualiza (texto y punto sobre la rueda).
    w.addEventListener('pointerup', () => { on = false; setTimeout(() => a.setLight(it.uid, {}), 120); });
  }
}

/**
 * Pantallas como cadena con bisagras: cuál está elegida, si es la principal (mueve y gira toda la
 * cadena) o una lateral (gira sobre su bisagra), y volver al arco automático.
 */
function screenHtml(s: AppState, it: AppState['items'][number], r: Rig): string {
  const own = r.panels.map((p, i) => ({ p, i })).filter((x) => x.p.uid === it.uid).map((x) => x.i);
  const cur = own.includes(s.selPanel ?? -1) ? (s.selPanel as number) : own.includes(r.anchor) ? r.anchor : own[0];
  const n = r.panels.length;
  const hinge = r.host.chain?.hinges[cur] ?? (cur > r.anchor ? (r.panels[cur - 1].yaw - r.panels[cur].yaw) * 57.2958 : cur < r.anchor ? (r.panels[cur].yaw - r.panels[cur + 1].yaw) * 57.2958 : 0);
  const chips = n > 1 ? `<div class="pbase" role="group" aria-label="Pantalla">${r.panels.map((_, i) => `<button class="btn" data-pn="${i}" aria-pressed="${i === cur}">${i === r.anchor ? 'Principal' : i < r.anchor ? 'Izq.' + (r.anchor - i > 1 ? ' ' + (r.anchor - i) : '') : 'Der.' + (i - r.anchor > 1 ? ' ' + (i - r.anchor) : '')}</button>`).join('')}</div>` : '';
  return `${chips}
    ${cur === r.anchor
      ? `<div class="note">${n > 1 ? 'Principal: arrastra para mover toda la cadena; el anillo la gira completa.' : 'Arrastra para moverla; el anillo la gira.'}</div>`
      : `<div class="posgrid two"><div class="field"><label for="scHinge">Bisagra (°)</label><input id="scHinge" type="number" step="5" min="-20" max="80" value="${Math.round(hinge)}"></div></div>
        <div class="note">Pegada a su vecina: el anillo la gira sobre la bisagra (5° con imán). Arrastrarla mueve toda la cadena.</div>`}
    ${r.chained ? '<div class="row"><button class="btn" id="scAuto">Arco automático hacia el ojo</button></div>' : ''}`;
}

/** Riel magnético: módulos encajados (se quitan con ×) y botones para agregar más, hasta llenar el riel. */
function trackHtml(it: AppState['items'][number]): string {
  const d = product(it.id);
  const mods = it.mods ?? TRACK_DEFAULT[d.id] ?? [];
  const L = d.dims?.[0] ?? 1;
  const used = mods.reduce((t, m) => t + TRACK_MODS[m].len + 0.06, 0);
  const tot = itemProduct(it);
  return `<div class="tl">Módulos del riel · <em>${mods.length} · ${tot.lm} lm · ${tot.W} W</em></div>
    <div class="chips">${mods.map((m, i) => `<span class="chip">${esc(TRACK_MODS[m].name)}<button data-tmx="${i}" aria-label="Quitar">×</button></span>`).join('')}</div>
    <div class="row wrap">${(Object.keys(TRACK_MODS) as TrackMod[]).map((m) => `<button class="btn" data-tm="${m}"${used + TRACK_MODS[m].len + 0.06 > L ? ' disabled' : ''}>+ ${esc(TRACK_MODS[m].name.split(' ')[0])}</button>`).join('')}</div>
    <div class="note">Los módulos se encajan a presión en cualquier punto del riel y se reparten a lo largo. Arrastra el riel por el techo para ubicarlo.</div>`;
}

/** Escala del cuadro: deslizador de 50 % a 250 % y tamaños rápidos; muestra la medida resultante. */
function scaleHtml(s: AppState, it: AppState['items'][number]): string {
  const k = scaleOf(s, it);
  const b = wallBox(s, it);
  const pct = Math.round(k * 100);
  return `<div class="field dh"><label for="scR">Tamaño <b id="scV">${pct} % · ${Math.round(b.pw * 100)} × ${Math.round(b.ph * 100)} cm</b></label>
      <input id="scR" type="range" min="${SCALE_MIN * 100}" max="${SCALE_MAX * 100}" step="5" value="${pct}"></div>
    <div class="row">${[[0.75, 'Pequeño'], [1, 'Catálogo'], [1.5, 'Grande'], [2, 'Extra grande']].map(([v, n]) => `<button class="btn" data-sc="${v}" aria-pressed="${Math.abs(k - (v as number)) < 0.01}">${n}</button>`).join('')}</div>`;
}

/**
 * Dónde se apoya: piso o cualquier mueble con cubierta (escritorio, cajonera, estantería, PC…).
 * Los accesorios de escritorio se pueden sacar a otro mueble y volver.
 */
function supportHtml(s: AppState, it: AppState['items'][number]): string {
  const free = canFree(it);
  if (!onPlan(it)) return free ? '<div class="row"><button class="btn" id="freeBtn">Llevar a otro mueble o al piso</button></div>' : '';
  const k = product(it.id).kind;
  if (['desk', 'cockpit', 'rug', 'chair', 'armchair'].includes(k)) return '';
  const sup = supportOf(s, it);
  const opts = supportsFor(s, it);
  const name = (o: AppState['items'][number]) => esc(product(o.id).name);
  return `<div class="field"><label for="supSel">Apoyado sobre</label>
      <select id="supSel" class="select"><option value="">El piso</option>${opts.map((o) => `<option value="${o.uid}"${o === sup ? ' selected' : ''}>${name(o)}</option>`).join('')}</select></div>
    ${free ? '<div class="row"><button class="btn" id="freeBtn">Volver al escritorio</button></div>' : ''}
    <div class="note">También se puede arrastrar encima de cualquier mueble: sube a su cubierta sola.</div>`;
}

/** Fondos de pantalla: miniaturas para elegir el de todos los monitores. */
function wallpaperHtml(s: AppState): string {
  const cur = wallpaperOf(s);
  return `<div class="tl">Fondo de pantalla · <em>${esc(cur.name)}</em></div>
    <div class="wps">${WALLPAPERS.map((w) => `<button class="wp" data-wp="${w.id}" aria-pressed="${w.id === cur.id}" title="${esc(w.name)}"><img src="${WALLPAPER_URL[w.id]}" alt="${esc(w.name)}" loading="lazy"></button>`).join('')}</div>
    ${s.wallpaper ? '<div class="row"><button class="btn" data-wp="">El del perfil</button></div>' : ''}`;
}

/**
 * Altura del tablero: deslizador dentro del rango del escritorio (motor del elevable o fabricación
 * a medida) y atajos a la altura ideal sentado y de pie para la estatura del usuario.
 */
function deskHHtml(s: AppState, it: AppState['items'][number]): string {
  const d = product(it.id);
  const r = deskHeightRange(d);
  const rig = computeRig(s);
  const cur = rig?.host === it ? rig.top : it.deskH ?? (d.dims as number[])[2];
  const cmv = (m: number) => Math.round(m * 100);
  if (!r) return `<div class="note">Altura fija de fábrica: ${cmv((d.dims as number[])[2])} cm. Para cambiarla, elige un escritorio elevable o uno a medida AV Taller.</div>`;
  const S = s.stature / 100;
  const kb = rig?.host === it && rig.kbHomeY != null ? rig.kbHomeY - rig.top : 0;
  // Sentado: en el elevable la fila guía del teclado va al codo; en el fijo, la silla compensa.
  const sit = Math.min(r[1], Math.max(r[0], (rig?.idealDesk ?? (ANTHRO.popliteal + ANTHRO.elbowSeated) * S) - (d.lift ? kb : 0)));
  const stand = ANTHRO.elbowStanding * S - kb;
  const canStand = stand <= r[1] + 0.005;
  return `<div class="field dh"><label for="dhR">Altura del tablero <b id="dhV">${cmv(cur)} cm</b>${rig?.host === it && rig.standing ? ' · de pie' : ''}</label>
      <input id="dhR" type="range" min="${cmv(r[0])}" max="${cmv(r[1])}" step="1" value="${cmv(cur)}"></div>
    <div class="row">
      <button class="btn" data-dh="${sit.toFixed(3)}">Sentado ${cmv(sit)} cm</button>
      ${canStand ? `<button class="btn" data-dh="${Math.min(r[1], stand).toFixed(3)}">De pie ${cmv(Math.min(r[1], stand))} cm</button>` : ''}
      ${it.deskH != null ? '<button class="btn" data-dh="auto">Automática</button>' : ''}
    </div>
    <div class="note">${d.lift ? `Elevable de ${cmv(r[0])} a ${cmv(r[1])} cm.` : `A medida: AV Taller lo fabrica entre ${cmv(r[0])} y ${cmv(r[1])} cm.`} Ideal para ${s.stature} cm de estatura: sentado ${cmv(sit)} cm${canStand ? `, de pie ${cmv(stand)} cm` : ''}.</div>`;
}

/** Campos de un mueble a medida: largo y fondo dentro de su rango de fabricación, y de muro a muro. */
function sizeHtml(it: AppState['items'][number]): string {
  const d = product(it.id);
  if (!d.custom) return '';
  const [W, D] = itemProduct(it).dims as number[];
  const c = d.custom;
  const r = (v: [number, number]) => `${Math.round(v[0] * 100)}–${Math.round(v[1] * 100)}`;
  return `<div class="posgrid two">
      <div class="field"><label for="szW">Largo (cm)</label><input id="szW" type="number" step="5" min="${Math.round(c.w[0] * 100)}" max="${Math.round(c.w[1] * 100)}" value="${Math.round(W * 100)}"></div>
      <div class="field"><label for="szD">Fondo (cm)</label><input id="szD" type="number" step="5" min="${Math.round(c.d[0] * 100)}" max="${Math.round(c.d[1] * 100)}" value="${Math.round(D * 100)}"></div>
    </div>
    <div class="row"><button class="btn" id="szWall">De muro a muro</button></div>
    <div class="note">A medida: largo ${r(c.w)} cm, fondo ${r(c.d)} cm. El precio es ${Math.round(CUSTOM_FIXED * 100)} % fijo (base, herrajes, armado) y el resto según el área del tablero.</div>`;
}

/** Campos para recortar un panel de muro: ancho, alto y altura desde el piso. */
function panelHtml(s: AppState, it: AppState['items'][number]): string {
  const d = product(it.id);
  if (d.kind === 'molding') return `<div class="posgrid">
      <div class="field"><label for="bsH">Altura del boiserie (cm)</label><input id="bsH" type="number" step="5" min="60" max="150" value="${Math.round((it.ph ?? BOISERIE_H) * 100)}"></div>
    </div>
    <div class="note">Los paneles del mismo muro se recortan y arrancan sobre su cornisa.</div>`;
  if (d.kind === 'opening') {
    const o = wallBox(s, it);
    const floor = toFloor(d);
    return `<div class="posgrid">
      <div class="field"><label for="opW">Ancho (cm)</label><input id="opW" type="number" step="5" min="40" value="${Math.round(o.pw * 100)}"></div>
      <div class="field"><label for="opH">Alto (cm)</label><input id="opH" type="number" step="5" min="30" value="${Math.round(o.ph * 100)}"></div>
      ${floor ? '' : `<div class="field"><label for="opY">Antepecho (cm)</label><input id="opY" type="number" step="5" min="20" value="${Math.round(o.y0 * 100)}"></div>`}
    </div>
    ${d.style === 'door' ? '<div class="row"><button class="btn" id="opFlip">Cambiar el lado de la bisagra</button></div>' : ''}
    ${d.style !== 'door' ? coverHtml(s, it) : ''}
    <div class="note">${floor ? 'Llega al piso: corta el zócalo y el boiserie.' : 'Arrastra la ventana para subirla o correrla.'} Lo que quede delante del vano se marca en la validación.</div>`;
  }
  if (d.kind !== 'panel') return '';
  const b = panelBox(s, it);
  // Los campos muestran el panel sin el recorte del boiserie; la nota dice dónde arranca de verdad.
  const r = panelRaw(s, it);
  const slat = d.style === 'slat';
  const piso = it.base === 'piso';
  const zoc = !s.noZocalo;
  return `${zoc ? `<div class="pbase" role="group" aria-label="Apoyo del panel">
      <button class="btn" data-base="zocalo" aria-pressed="${!piso}">Sobre el zócalo</button>
      <button class="btn" data-base="piso" aria-pressed="${piso}">Desde el piso</button>
    </div>` : ''}
    <div class="posgrid">
      <div class="field"><label for="pnW">Ancho (cm)</label><input id="pnW" type="number" step="${slat ? 4 : 5}" min="20" value="${Math.round(r.pw * 100)}"></div>
      <div class="field"><label for="pnH">Alto (cm)</label><input id="pnH" type="number" step="5" min="20" value="${Math.round(r.ph * 100)}"></div>
      <div class="field"><label for="pnY">Desde el piso (cm)</label><input id="pnY" type="number" step="5" min="0" value="${Math.round(r.y0 * 100)}"></div>
    </div>
    <div class="note">${n1(b.area)} m² · ${slat ? 'se corta en módulos de 4 cm (listón + junta)' : 'arrastra los bordes del panel para recortarlo'}${b.cut ? ` · recortado por el boiserie: arranca a ${Math.round(b.y0 * 100)} cm` : ''}${piso && zoc ? (b.cut ? ' · llega al piso si quitas el boiserie' : ' · el zócalo se corta detrás del panel') : ''}${d.area && d.brand !== 'AV Taller' ? ` · ${Math.max(1, Math.ceil(b.area / d.area - 1e-6))} paquete(s) de ${n1(d.area)} m²` : ''}</div>`;
}

