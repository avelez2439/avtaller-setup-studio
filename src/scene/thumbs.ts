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
 * sin bloquear la interfaz, y quedan guardadas en memoria por producto y estilo.
 */

const W = 240;
const H = 180;
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
const camera = new THREE.PerspectiveCamera(28, W / H, 0.01, 50);
const cache = new Map<string, string>();
const waiting = new Map<string, ((url: string) => void)[]>();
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

function shoot(id: string, style: string): string {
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
  const url = r.domElement.toDataURL('image/png');
  sc.remove(obj);
  obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
  return url;
}

function pump() {
  if (busy) return;
  const job = queue.shift();
  if (!job) return;
  busy = true;
  const key = `${job.id}|${job.style}`;
  // Una por cuadro: la interfaz sigue respondiendo mientras se generan. Los cuadros esperan sus láminas.
  const ready = product(job.id).style === 'poster' || product(job.id).kind === 'monitor' ? preloadArt() : Promise.resolve();
  ready.then(() => setTimeout(() => {
    let url = '';
    try { url = shoot(job.id, job.style); } catch { url = ''; }
    cache.set(key, url);
    (waiting.get(key) ?? []).forEach((f) => f(url));
    waiting.delete(key);
    busy = false;
    pump();
  }, 0));
}

/** Miniatura del producto (data URL); la llama cuando está lista. Vacía si no se pudo dibujar. */
export function thumb(id: string, style: string, done: (url: string) => void): void {
  const key = `${id}|${style}`;
  const hit = cache.get(key);
  if (hit != null) { done(hit); return; }
  const w = waiting.get(key);
  if (w) { w.push(done); return; }
  waiting.set(key, [done]);
  queue.push({ id, style });
  pump();
}

/** Llena las imágenes con data-thumb dentro de un contenedor, en el orden en que aparecen. */
export function fillThumbs(el: HTMLElement, style: string): void {
  el.querySelectorAll<HTMLImageElement>('img[data-thumb]').forEach((img) => {
    const id = img.dataset.thumb as string;
    thumb(id, style, (url) => { if (url) { img.src = url; img.classList.add('ok'); } });
  });
}
