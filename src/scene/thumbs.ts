import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { product } from '../data/catalog';
import { styleOf } from '../data/styles';
import { addItem, newState } from '../core/layout';
import { computeRig } from '../core/rig';
import { buildCeilingItem, buildRig, buildWallItem } from './fixtures';
import { buildFloorItem } from './models';
import { preloadArt } from './art';

/**
 * Miniaturas del catálogo: cada producto se arma con el mismo modelo 3D de la escena, solo, en
 * un cuarto vacío, y se fotografía en tres cuartos con fondo transparente. Se generan de a una,
 * en los momentos libres del navegador y solo las que están en pantalla; quedan guardadas en el
 * navegador por versión, producto y estilo, así la siguiente visita las muestra al instante.
 */

const W = 240;
const H = 180;
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
const camera = new THREE.PerspectiveCamera(28, W / H, 0.01, 50);
const cache = new Map<string, string>();
const queue: { id: string; style: string }[] = [];
let busy = false;

/** Productos que necesitan una pantalla para tener dónde ir (barra de luz, cámara, brazo). */
const NEEDS_MONITOR = new Set(['lightbar', 'cam', 'arm']);

function setup() {
  if (renderer) return;
  RectAreaLightUniformsLib.init();
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.35;
  scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;
  const key = new THREE.DirectionalLight(0xfff4e6, 1.6);
  key.position.set(2, 4, 3);
  scene.add(key, new THREE.HemisphereLight(0xffffff, 0x8a8170, 0.7));
}

/** Arma el producto solo y devuelve el grupo que lo contiene. */
function buildOne(id: string, style: string): THREE.Object3D | null {
  const d = product(id);
  const s = newState();
  s.style = style;
  s.room = { w: 6, l: 6, h: 2.7 };
  const st = styleOf(style);
  const root = new THREE.Group();
  // Lo que va sobre el escritorio necesita un escritorio (y algunos, una pantalla).
  if (d.mount === 'desk') {
    addItem(s, 'desk-avt', false);
    if (NEEDS_MONITOR.has(d.kind) && d.kind !== 'monitor') addItem(s, 'mon-27', false);
  }
  const it = addItem(s, id, false);
  const rig = computeRig(s);
  for (const o of s.items) {
    const od = product(o.id);
    if (od.mount === 'floor') {
      const isHost = rig?.host === o;
      const g = buildFloorItem(o, root, { st, deskTop: isHost && rig?.isDesk ? rig.top : undefined, seatH: od.kind === 'chair' ? 0.46 : undefined });
      g.position.set(o.x, 0, o.z);
      g.rotation.y = THREE.MathUtils.degToRad(o.rot);
      if (isHost && rig) buildRig(s, rig, g, st);
    } else if (od.mount === 'wall') buildWallItem(s, o, root, st);
    else if (od.mount === 'ceiling') buildCeilingItem(s, o, root);
  }
  root.updateMatrixWorld(true);
  let target: THREE.Object3D | null = null;
  root.traverse((o) => { if (!target && o.userData.uid === it.uid) target = o; });
  if (!target) return null;
  const t = target as THREE.Object3D;
  // Se queda solo el producto (en su posición real) y sin el paisaje de las ventanas.
  const holder = new THREE.Group();
  holder.attach(t);
  t.traverse((o) => { if (o.name === 'exterior') o.visible = false; });
  // Las barras de luz o cámaras sin su pantalla: el monitor de apoyo no aparece.
  return holder;
}

async function shoot(id: string, style: string): Promise<string> {
  setup();
  const r = renderer as THREE.WebGLRenderer;
  const sc = scene as THREE.Scene;
  const obj = buildOne(id, style);
  if (!obj) return '';
  sc.add(obj);
  const box = new THREE.Box3().setFromObject(obj, true);
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const rad = Math.max(0.05, size.length() / 2);
  const d = product(id);
  // Tres cuartos desde adelante; lo de muro y techo, más de frente.
  const dir = (d.mount === 'wall' ? new THREE.Vector3(0.35, 0.15, 1) : d.mount === 'ceiling' ? new THREE.Vector3(0.6, -0.7, 1) : new THREE.Vector3(0.75, 0.55, 1)).normalize();
  const dist = (rad / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 0.92;
  camera.position.copy(c).addScaledVector(dir, dist);
  camera.near = Math.max(0.005, dist - rad * 2);
  camera.far = dist + rad * 2;
  camera.updateProjectionMatrix();
  camera.lookAt(c);
  r.setClearColor(0x000000, 0);
  r.render(sc, camera);
  sc.remove(obj);
  obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
  // Codificación asíncrona (toBlob) y no toDataURL, que congelaba la escena en cada miniatura.
  // WebP pesa y tarda menos que PNG (Safari no lo codifica y devuelve PNG).
  const blob = await new Promise<Blob | null>((res) => r.domElement.toBlob(res, 'image/webp', 0.9));
  if (!blob) return '';
  return new Promise<string>((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => res(''); fr.readAsDataURL(blob); });
}

/* ------------------------------------------------------------------ *
 * Cola y memoria persistente                                          *
 * ------------------------------------------------------------------ */

/** Las miniaturas no arrancan hasta que la escena principal ya se dibujó (ver startThumbs). */
let started = false;
/** Pide tiempo libre al navegador; si no hay requestIdleCallback (Safari), espera un poco. */
const idle = (f: () => void) => {
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(f, { timeout: 200 }); else setTimeout(f, 40);
};

/** Miniaturas guardadas en el navegador (IndexedDB), marcadas con la versión de la app. */
/**
 * Revisión de las miniaturas guardadas: subirla solo cuando cambien los modelos 3D del catálogo
 * (así no se regeneran todas con cada versión de la app).
 */
const THUMBS_REV = 2;
const VER = `r${THUMBS_REV}|`;

/** Mientras el usuario mueve la cámara o edita, las miniaturas esperan (no roban cuadros al 3D). */
let gate: () => boolean = () => true;
export function setThumbGate(f: () => boolean): void { gate = f; }
let dbP: Promise<IDBDatabase | null> | null = null;
function db(): Promise<IDBDatabase | null> {
  if (!dbP) dbP = new Promise((res) => {
    try {
      const r = indexedDB.open('avt-miniaturas', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('t');
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
      r.onblocked = () => res(null);
    } catch { res(null); }
  });
  return dbP;
}
/** Carga una sola vez todo lo guardado de esta versión; borra lo de versiones anteriores. */
let loadedP: Promise<void> | null = null;
function loadSaved(): Promise<void> {
  if (!loadedP) loadedP = db().then((d) => new Promise<void>((res) => {
    if (!d) { res(); return; }
    try {
      const tx = d.transaction('t', 'readwrite');
      const st = tx.objectStore('t');
      const cur = st.openCursor();
      cur.onsuccess = () => {
        const c = cur.result;
        if (!c) return;
        const k = String(c.key);
        if (k.startsWith(VER)) { if (!cache.has(k.slice(VER.length))) cache.set(k.slice(VER.length), c.value as string); } else c.delete();
        c.continue();
      };
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    } catch { res(); }
  }));
  return loadedP;
}
function save(key: string, url: string) {
  if (!url) return;
  db().then((d) => { try { d?.transaction('t', 'readwrite').objectStore('t').put(url, VER + key); } catch { /* sin almacenamiento */ } });
}

interface Waiter { done: (url: string) => void; alive: () => boolean }
const waiters = new Map<string, Waiter[]>();

function pump() {
  if (busy || !started) return;
  // Lo último que se pidió va primero (es lo que está en pantalla); lo que ya nadie espera se descarta.
  let job: { id: string; style: string } | undefined;
  while ((job = queue.pop())) {
    const key = `${job.id}|${job.style}`;
    const ws = (waiters.get(key) ?? []).filter((w) => w.alive());
    if (ws.length) { waiters.set(key, ws); break; }
    waiters.delete(key);
  }
  if (!job) return;
  busy = true;
  const j = job;
  const key = `${j.id}|${j.style}`;
  // Los cuadros esperan sus láminas.
  const ready = product(j.id).style === 'poster' || product(j.id).kind === 'monitor' ? preloadArt() : Promise.resolve();
  // Una miniatura por momento libre: la escena y la interfaz siguen respondiendo.
  ready.then(() => idle(() => {
    if (!gate()) {
      // Ocupado: la tarea vuelve a la cola en su mismo turno y se reintenta en un momento.
      queue.push(j);
      busy = false;
      setTimeout(pump, 350);
      return;
    }
    const finish = (url: string) => {
      cache.set(key, url);
      save(key, url);
      (waiters.get(key) ?? []).forEach((w) => w.done(url));
      waiters.delete(key);
      busy = false;
      // Una por vez, con respiro entre una y otra.
      setTimeout(pump, 250);
    };
    try { shoot(j.id, j.style).then(finish, () => finish('')); } catch { finish(''); }
  }));
}

/** Arranca la generación de miniaturas (después del primer cuadro de la escena). */
export function startThumbs(): void {
  if (started) return;
  loadSaved().then(() => {
    started = true;
    // Lo que ya estaba guardado se entrega de una vez.
    for (const [key, ws] of [...waiters]) {
      const hit = cache.get(key);
      if (hit != null) { ws.forEach((w) => w.done(hit)); waiters.delete(key); }
    }
    pump();
  });
}

/** Miniatura del producto (data URL); la llama cuando está lista. Vacía si no se pudo dibujar. */
export function thumb(id: string, style: string, done: (url: string) => void, alive: () => boolean = () => true): void {
  const key = `${id}|${style}`;
  const hit = cache.get(key);
  if (hit != null) { done(hit); return; }
  const w = waiters.get(key);
  if (w) w.push({ done, alive }); else waiters.set(key, [{ done, alive }]);
  queue.push({ id, style });
  pump();
}

/**
 * Prepara miniaturas por adelantado con la prioridad más baja (las que están en pantalla van primero):
 * así, al abrir el catálogo, ya están listas. Quedan guardadas en el navegador.
 */
export function prewarmThumbs(ids: string[], style: string): void {
  const todo = ids.filter((id) => !cache.has(`${id}|${style}`));
  // La cola se atiende desde el final: lo primero de la lista queda más cerca del final.
  for (const id of [...todo].reverse()) {
    const key = `${id}|${style}`;
    const w = waiters.get(key);
    const keep = { done: () => undefined, alive: () => true };
    if (w) w.push(keep); else waiters.set(key, [keep]);
    queue.unshift({ id, style });
  }
  pump();
}

/** Solo se generan las miniaturas que entran en pantalla. */
let io: IntersectionObserver | null = null;
const pending = new WeakMap<HTMLImageElement, string>();
function observe(img: HTMLImageElement, style: string) {
  if (typeof IntersectionObserver === 'undefined') { request(img, style); return; }
  if (!io) io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const im = e.target as HTMLImageElement;
    io?.unobserve(im);
    const st = pending.get(im);
    if (st != null) request(im, st);
  }), { rootMargin: '120px' });
  pending.set(img, style);
  io.observe(img);
}
function request(img: HTMLImageElement, style: string) {
  const id = img.dataset.thumb as string;
  thumb(id, style, (url) => { if (url) { img.src = url; img.classList.add('ok'); } }, () => img.isConnected);
}

/** Llena las imágenes con data-thumb dentro de un contenedor (las que ya están guardadas, al instante). */
export function fillThumbs(el: HTMLElement, style: string): void {
  el.querySelectorAll<HTMLImageElement>('img[data-thumb]').forEach((img) => {
    const hit = cache.get(`${img.dataset.thumb}|${style}`);
    if (hit) { img.src = hit; img.classList.add('ok'); return; }
    observe(img, style);
  });
}
