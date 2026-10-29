import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { product } from '../data/catalog';
import { styleOf } from '../data/styles';
import { clampIn, hostOf } from '../core/layout';
import type { AppState, Placed } from '../core/types';
import { attachToHost, buildCeilingItem, buildFloorItem, buildRoom, buildWallItem } from './builders';
import { box, mat } from './materials';

export interface ViewerEvents {
  /** Se seleccionó un objeto (o null al tocar el vacío). */
  select(uid: number | null): void;
  /** Terminó un arrastre que movió un objeto. */
  moved(): void;
}

/** Escena 3D del cuarto: construye objetos desde el estado y maneja selección y arrastre. */
export class Viewer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60);
  private controls: OrbitControls;
  private sun = new THREE.DirectionalLight(0xfff2e0, 2.2);
  private roomG = new THREE.Group();
  private itemG = new THREE.Group();
  private selHelper: THREE.BoxHelper | null = null;
  private ray = new THREE.Raycaster();
  private ptr = new THREE.Vector2();
  private floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private drag: { it: Placed; ox: number; oz: number; moved: boolean } | null = null;
  private downAt: [number, number] | null = null;

  constructor(private el: HTMLElement, private s: AppState, private ev: ViewerEvents) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: 1.48, minDistance: 1.5, maxDistance: 14, minAzimuthAngle: -0.25, maxAzimuthAngle: 1.82 });

    this.scene.add(new THREE.HemisphereLight(0xfff6ea, 0x6b645a, 1.6));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun, this.sun.target, this.roomG, this.itemG);

    new ResizeObserver(() => this.resize()).observe(el);
    this.bindPointer();
    const loop = () => {
      this.controls.update();
      this.selHelper?.update();
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    loop();
  }

  setBackground(color: string) {
    this.scene.background = new THREE.Color(color);
  }

  resize() {
    const w = this.el.clientWidth;
    const h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  frame() {
    const R = this.s.room;
    const r = Math.max(R.w, R.l);
    this.camera.position.set(R.w * 0.95 + r * 0.35, R.h * 1.45 + 0.6, R.l * 0.95 + r * 0.55);
    this.controls.target.set(-0.1, 0.75, -0.1);
    this.controls.update();
  }

  build() {
    const s = this.s;
    const st = styleOf(s.style);
    this.scene.remove(this.roomG, this.itemG);
    this.roomG = buildRoom(s, st);
    this.itemG = new THREE.Group();
    this.scene.add(this.roomG, this.itemG);
    const R = s.room;
    this.sun.position.set(R.w * 0.9, R.h * 2.2, R.l * 1.1);

    const host = hostOf(s);
    for (const it of s.items) {
      const d = product(it.id);
      if (d.mount === 'floor') {
        const g = buildFloorItem(it, this.itemG, st);
        g.position.set(it.x, 0, it.z);
        g.rotation.y = (it.rot * Math.PI) / 2;
        if (it === host) attachToHost(s, it, g, st);
      } else if (d.mount === 'wall') buildWallItem(s, it, this.itemG, st);
      else if (d.mount === 'ceiling') buildCeilingItem(s, it, this.itemG);
    }
    if (!host) {
      // Accesorios sin anfitrión: cajas de marcador en el piso, para que se vean y se puedan quitar.
      s.items.filter((i) => product(i.id).mount === 'desk').forEach((it, k) => {
        const g = new THREE.Group();
        g.userData.uid = it.uid;
        this.itemG.add(g);
        box(0.3, 0.2, 0.3, mat('#c9c3b5'), -0.6 + k * 0.35, 0.1, R.l / 2 - 0.4, g);
      });
    }
    this.updateSelection();
  }

  updateSelection() {
    if (this.selHelper) { this.scene.remove(this.selHelper); this.selHelper = null; }
    if (this.s.sel == null) return;
    let target: THREE.Object3D | null = null;
    this.itemG.traverse((o) => { if (!target && o.userData.uid === this.s.sel) target = o; });
    if (target) {
      this.selHelper = new THREE.BoxHelper(target, 0xd97757);
      this.scene.add(this.selHelper);
    }
  }

  private setPtr(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ptr, this.camera);
  }

  private pick(): number | null {
    for (const h of this.ray.intersectObject(this.itemG, true)) {
      let o: THREE.Object3D | null = h.object;
      while (o && o.userData.uid == null) o = o.parent;
      if (o) return o.userData.uid as number;
    }
    return null;
  }

  private topGroup(uid: number): THREE.Object3D | undefined {
    return this.itemG.children.find((c) => c.userData.uid === uid);
  }

  private bindPointer() {
    const cv = this.renderer.domElement;
    cv.addEventListener('pointerdown', (e) => {
      this.setPtr(e);
      this.downAt = [e.clientX, e.clientY];
      const uid = this.pick();
      if (uid == null) return;
      const it = this.s.items.find((i) => i.uid === uid);
      if (!it) return;
      this.ev.select(uid);
      const d = product(it.id);
      const draggable = d.mount === 'floor' || (d.mount === 'wall' && d.kind !== 'led' && d.kind !== 'molding');
      if (!draggable) return;
      const p = new THREE.Vector3();
      this.ray.ray.intersectPlane(this.floor, p);
      this.drag = { it, ox: it.x - p.x, oz: it.z - p.z, moved: false };
      this.controls.enabled = false;
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.setPtr(e);
      const p = new THREE.Vector3();
      if (!this.ray.ray.intersectPlane(this.floor, p)) return;
      this.drag.moved = true;
      const { it } = this.drag;
      const d = product(it.id);
      const R = this.s.room;
      const g = this.topGroup(it.uid);
      if (d.mount === 'floor') {
        it.x = p.x + this.drag.ox;
        it.z = p.z + this.drag.oz;
        clampIn(this.s, it);
        g?.position.set(it.x, 0, it.z);
      } else {
        const len = it.wall === 'back' ? R.w : R.l;
        const half = len / 2 - (it.len ?? 0.5) / 2 - 0.05;
        it.w = Math.max(-half, Math.min(half, it.wall === 'back' ? p.x : -p.z));
        const inner = g?.getObjectByName('inner');
        if (inner) inner.position.x = it.wall === 'back' ? it.w : -it.w;
      }
    });
    const end = () => {
      if (!this.drag) return false;
      const moved = this.drag.moved;
      this.drag = null;
      this.controls.enabled = true;
      if (moved) this.ev.moved();
      return true;
    };
    cv.addEventListener('pointerup', (e) => {
      const wasDrag = end();
      if (!wasDrag && this.downAt && Math.hypot(e.clientX - this.downAt[0], e.clientY - this.downAt[1]) < 4) {
        this.setPtr(e);
        if (this.pick() == null && this.s.sel != null) this.ev.select(null);
      }
      this.downAt = null;
    });
    cv.addEventListener('pointercancel', () => end());
  }
}
