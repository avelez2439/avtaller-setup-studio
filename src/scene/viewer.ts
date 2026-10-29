import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { product } from '../data/catalog';
import { styleOf } from '../data/styles';
import { clampIn, footprint, walkStart, walkStep } from '../core/layout';
import { ANTHRO } from '../core/rig';
import { snapTo, toWorld } from '../core/geometry';
import type { Rig } from '../core/rig';
import type { AppState, Placed } from '../core/types';
import { buildRoom } from './room';
import { buildFloorItem, group } from './models';
import { buildCeilingItem, buildRig, buildWallItem, PHOT } from './fixtures';
import { buildDims } from './dims';
import { box, plain } from './materials';

export type ViewMode = 'iso' | 'plan' | 'eye' | 'walk';

/** Vibración corta en celulares (si el navegador la permite). */
export const buzz = (ms = 10) => { try { navigator.vibrate?.(ms); } catch { /* sin vibración */ } };

export interface ViewerEvents {
  select(uid: number | null): void;
  moved(): void;
}

/** Escena 3D: render fotométrico con oclusión ambiental, selección, arrastre con imán y cotas. */
export class Viewer {
  private renderer: THREE.WebGLRenderer;
  private labels = new CSS2DRenderer();
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.03, 80);
  private controls: OrbitControls;
  private composer: EffectComposer;
  private gtao: GTAOPass;
  private smaa: SMAAPass;
  private sun = new THREE.DirectionalLight(0xfff0dc, 300 * PHOT);
  private hemi = new THREE.HemisphereLight(0xf6f1e8, 0x6b645a, 0.8);
  private roomG = new THREE.Group();
  private itemG = new THREE.Group();
  private dimsG = new THREE.Group();
  private selHelper: THREE.BoxHelper | null = null;
  private ray = new THREE.Raycaster();
  private ptr = new THREE.Vector2();
  private floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private drag: { it: Placed; ox: number; oz: number; moved: boolean } | null = null;
  private downAt: [number, number] | null = null;
  private dirty = true;
  private rig: Rig | null = null;
  view: ViewMode = 'iso';
  /** Recorrido: posición, giro (yaw) e inclinación (pitch) de la cabeza; entrada del joystick y del teclado. */
  private walk = { x: 0, z: 0, yaw: 0, pitch: -0.08, look: null as null | { id: number; x: number; y: number; moved: boolean } };
  move = { x: 0, y: 0 };
  private keys = new Set<string>();
  private last = performance.now();

  constructor(private el: HTMLElement, private s: AppState, private ev: ViewerEvents) {
    RectAreaLightUniformsLib.init();
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // AgX conserva el tono de maderas y piedras con luz cálida (ACES las satura hacia el naranja).
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(this.renderer.domElement);
    this.labels.domElement.className = 'labels';
    el.appendChild(this.labels.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.09, minDistance: 0.4, maxDistance: 16 });
    this.controls.addEventListener('change', () => (this.dirty = true));

    // Luz de ventana (derecha) con sombras suaves, y cielo/rebote.
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 20 });
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 4;
    this.scene.add(this.sun, this.sun.target, this.hemi, this.roomG, this.itemG, this.dimsG);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.gtao = new GTAOPass(this.scene, this.camera, 1, 1);
    this.gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1.2, scale: 1.1, samples: 16 });
    this.gtao.blendIntensity = 0.85;
    this.composer.addPass(this.gtao);
    this.smaa = new SMAAPass(1, 1);
    this.composer.addPass(this.smaa);
    this.composer.addPass(new OutputPass());

    new ResizeObserver(() => this.resize()).observe(el);
    this.bindPointer();
    const loop = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      if (this.view === 'walk') this.stepWalk(dt);
      else if (this.controls.update()) this.dirty = true;
      if (this.dirty) {
        this.dirty = false;
        this.selHelper?.update();
        if (this.s.quality === 'alta') this.composer.render();
        else this.renderer.render(this.scene, this.camera);
        this.labels.render(this.scene, this.camera);
      }
      requestAnimationFrame(loop);
    };
    loop();
  }

  setBackground(color: string) {
    this.scene.background = new THREE.Color(color);
    this.dirty = true;
  }

  resize() {
    const w = this.el.clientWidth;
    const h = this.el.clientHeight;
    if (!w || !h) return;
    const pr = Math.min(window.devicePixelRatio || 1, this.s.quality === 'alta' ? 2 : 1.25);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.labels.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  /** Vistas: isométrica, planta, desde el ojo del usuario o recorrido en primera persona. */
  setView(v: ViewMode) {
    this.view = v;
    const R = this.s.room;
    const c = this.controls;
    c.enabled = v !== 'walk';
    if (v === 'walk') {
      const p = walkStart(this.s);
      // Mirando hacia el escritorio o cockpit, si lo hay.
      const h = this.rig?.host;
      const yaw = h ? Math.atan2(-(h.x - p.x), -(h.z - p.z)) : 0;
      Object.assign(this.walk, { x: p.x, z: p.z, yaw, pitch: -0.18, look: null });
      this.camera.fov = 68;
      this.camera.updateProjectionMatrix();
      this.placeWalkCam();
      return;
    }
    c.minAzimuthAngle = -Infinity;
    c.maxAzimuthAngle = Infinity;
    c.minPolarAngle = 0;
    c.maxPolarAngle = Math.PI / 2 - 0.02;
    c.enablePan = true;
    if (v === 'plan') {
      this.camera.fov = 38;
      const t = Math.tan((19 * Math.PI) / 180);
      const dist = Math.max(R.l / (2 * t), R.w / (2 * t * Math.min(1, this.camera.aspect))) + 0.6;
      this.camera.position.set(0, dist, 0.001);
      c.target.set(0, 0, 0);
      c.maxPolarAngle = 0.0001;
    } else if (v === 'eye' && this.rig) {
      const r = this.rig;
      const e = toWorld(r.host, r.eye.x, r.eye.z);
      const center = r.panels[Math.floor(r.panels.length / 2)];
      const t = center ? toWorld(r.host, center.x, center.z) : toWorld(r.host, 0, r.eye.z - 1);
      this.camera.fov = 70;
      this.camera.position.set(e.x, r.eye.y, e.z);
      // El objetivo queda delante del ojo: la cámara gira sobre sí misma.
      const dir = new THREE.Vector3(t.x - e.x, (center ? center.y : r.eye.y) - r.eye.y, t.z - e.z).normalize().multiplyScalar(0.05);
      c.target.set(e.x + dir.x, r.eye.y + dir.y, e.z + dir.z);
      c.enablePan = false;
    } else {
      this.view = 'iso';
      this.camera.fov = 38;
      const r = Math.max(R.w, R.l);
      // En pantallas verticales (celular) la cámara se aleja para que el cuarto quepa a lo ancho.
      const k = Math.max(1, 1.15 / Math.max(0.3, this.camera.aspect));
      c.target.set(-0.1, 0.75, -0.1);
      const p = new THREE.Vector3(R.w * 0.95 + r * 0.35, R.h * 1.45 + 0.6, R.l * 0.95 + r * 0.55).sub(c.target).multiplyScalar(k).add(c.target);
      this.camera.position.copy(p);
      c.minAzimuthAngle = -0.25;
      c.maxAzimuthAngle = 1.82;
    }
    this.camera.updateProjectionMatrix();
    c.update();
    this.dirty = true;
  }

  frame() { this.setView(this.view === 'eye' && !this.rig ? 'iso' : this.view); }

  private placeWalkCam() {
    const w = this.walk;
    const eyeY = Math.min(this.s.room.h - 0.15, ANTHRO.eyeStanding * this.s.stature / 100);
    this.camera.position.set(w.x, eyeY, w.z);
    this.camera.rotation.set(w.pitch, w.yaw, 0, 'YXZ');
    this.dirty = true;
  }

  /** Avanza el recorrido: joystick (move.y adelante, move.x lateral) o WASD / flechas. */
  private stepWalk(dt: number) {
    let fx = this.move.x;
    let fy = this.move.y;
    const k = this.keys;
    if (k.has('w') || k.has('arrowup')) fy += 1;
    if (k.has('s') || k.has('arrowdown')) fy -= 1;
    if (k.has('d') || k.has('arrowright')) fx += 1;
    if (k.has('a') || k.has('arrowleft')) fx -= 1;
    const mag = Math.hypot(fx, fy);
    if (mag < 0.05) return;
    if (mag > 1) { fx /= mag; fy /= mag; }
    const speed = 1.3 * dt;
    const w = this.walk;
    // Adelante es −z girado por yaw; derecha es +x girado por yaw.
    const dx = (Math.cos(w.yaw) * fx - Math.sin(w.yaw) * fy) * speed;
    const dz = (-Math.sin(w.yaw) * fx - Math.cos(w.yaw) * fy) * speed;
    const p = walkStep(this.s, w.x, w.z, dx, dz);
    w.x = p.x;
    w.z = p.z;
    this.placeWalkCam();
  }

  /** Ejes de la cámara proyectados al piso y llevados al eje cardinal más cercano (para mover con flechas). */
  screenAxes(): { right: { x: number; z: number }; up: { x: number; z: number } } {
    const f = new THREE.Vector3();
    this.camera.getWorldDirection(f);
    if (Math.abs(f.x) < 1e-6 && Math.abs(f.z) < 1e-6) f.set(0, 0, -1);
    const card = (x: number, z: number) => (Math.abs(x) >= Math.abs(z) ? { x: Math.sign(x), z: 0 } : { x: 0, z: Math.sign(z) });
    // En planta la "arriba" de la pantalla es −z.
    const up = this.view === 'plan' ? { x: 0, z: -1 } : card(f.x, f.z);
    return { up, right: { x: -up.z, z: up.x } };
  }

  build(rig: Rig | null) {
    const s = this.s;
    this.rig = rig;
    const st = styleOf(s.style);
    this.scene.remove(this.roomG, this.itemG);
    this.roomG = buildRoom(s, st);
    this.itemG = new THREE.Group();
    this.scene.add(this.roomG, this.itemG);
    const R = s.room;
    // Ventana imaginaria a la derecha: luz cálida que entra en diagonal.
    this.sun.position.set(R.w / 2 + 2.5, R.h + 1.6, R.l * 0.3);
    this.sun.target.position.set(-0.4, 0, -0.3);
    this.hemi.intensity = st.key === 'motor' ? 0.55 : 0.8;
    const sizeShadow = s.quality === 'alta' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== sizeShadow) { this.sun.shadow.mapSize.set(sizeShadow, sizeShadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }

    for (const it of s.items) {
      const d = product(it.id);
      if (d.mount === 'floor') {
        const isHost = rig?.host === it;
        const g = buildFloorItem(it, this.itemG, { st, deskTop: isHost && rig?.isDesk ? rig.top : undefined, seatH: d.kind === 'chair' && rig?.isDesk ? rig.seatH : undefined });
        g.position.set(it.x, 0, it.z);
        g.rotation.y = THREE.MathUtils.degToRad(it.rot);
        if (isHost && rig) buildRig(s, rig, g, st);
      } else if (d.mount === 'wall') buildWallItem(s, it, this.itemG, st);
      else if (d.mount === 'ceiling') buildCeilingItem(s, it, this.itemG);
    }
    if (!rig) {
      s.items.filter((i) => product(i.id).mount === 'desk').forEach((it, k) => {
        const g = group(it.uid, this.itemG);
        box(0.3, 0.2, 0.3, plain('#c9c3b5'), -0.6 + k * 0.35, 0.1, R.l / 2 - 0.4, g);
      });
    }
    this.updateDims();
    this.updateSelection();
    if (this.view === 'eye') this.setView(rig ? 'eye' : 'iso');
    if (this.view === 'walk') this.placeWalkCam();
    this.dirty = true;
  }

  updateDims() {
    this.scene.remove(this.dimsG);
    // Las etiquetas CSS2D quedan en el DOM si no se retiran explícitamente.
    this.dimsG.traverse((o) => { if ((o as { element?: HTMLElement }).element) (o as unknown as { element: HTMLElement }).element.remove(); });
    this.dimsG = this.s.dims && this.view !== 'eye' && this.view !== 'walk' ? buildDims(this.s, this.rig) : new THREE.Group();
    this.scene.add(this.dimsG);
    this.dirty = true;
  }

  updateSelection() {
    if (this.selHelper) { this.scene.remove(this.selHelper); this.selHelper = null; }
    if (this.s.sel != null) {
      let target: THREE.Object3D | null = null;
      this.itemG.traverse((o) => { if (!target && o.userData.uid === this.s.sel) target = o; });
      if (target) {
        this.selHelper = new THREE.BoxHelper(target, 0xd97757);
        (this.selHelper.material as THREE.LineBasicMaterial).depthTest = false;
        this.selHelper.renderOrder = 9;
        this.scene.add(this.selHelper);
      }
    }
    this.updateDims();
    this.dirty = true;
  }

  private setPtr(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ptr, this.camera);
  }

  private pick(): number | null {
    for (const h of this.ray.intersectObject(this.itemG, true)) {
      if (!(h.object as THREE.Mesh).isMesh && !(h.object as THREE.InstancedMesh).isInstancedMesh) continue;
      let o: THREE.Object3D | null = h.object;
      while (o && o.userData.uid == null) o = o.parent;
      if (o) return o.userData.uid as number;
    }
    return null;
  }

  private topGroup(uid: number): THREE.Object3D | undefined {
    return this.itemG.children.find((c) => c.userData.uid === uid);
  }

  /** Imán: el borde de la huella queda a múltiplos de 5 cm de los muros izquierdo y de fondo. */
  private snapItem(it: Placed) {
    if (!this.s.snap) return;
    const f = footprint(it);
    const R = this.s.room;
    it.x = snapTo(it.x - f.hw + R.w / 2, 0.05) - R.w / 2 + f.hw;
    it.z = snapTo(it.z - f.hd + R.l / 2, 0.05) - R.l / 2 + f.hd;
  }

  private bindPointer() {
    const cv = this.renderer.domElement;
    cv.addEventListener('pointerdown', (e) => {
      if (this.view === 'walk') {
        // Mirar alrededor arrastrando; un toque sin arrastre selecciona.
        if (!this.walk.look) { this.walk.look = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }; cv.setPointerCapture(e.pointerId); }
        return;
      }
      if (this.view === 'eye') return;
      this.setPtr(e);
      this.downAt = [e.clientX, e.clientY];
      const uid = this.pick();
      if (uid == null) return;
      const it = this.s.items.find((i) => i.uid === uid);
      if (!it) return;
      // En pantalla táctil, el primer toque solo selecciona: así un dedo sobre un mueble sigue girando la vista.
      const wasSel = this.s.sel === uid;
      if (!wasSel) { this.ev.select(uid); buzz(); }
      if (e.pointerType === 'touch' && !wasSel) return;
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
      const lk = this.walk.look;
      if (this.view === 'walk' && lk && lk.id === e.pointerId) {
        const dx = e.clientX - lk.x;
        const dy = e.clientY - lk.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) lk.moved = true;
        lk.x = e.clientX;
        lk.y = e.clientY;
        const k = (Math.PI / this.renderer.domElement.clientHeight) * 0.9;
        this.walk.yaw -= dx * k;
        this.walk.pitch = Math.max(-1.2, Math.min(1.0, this.walk.pitch - dy * k));
        this.placeWalkCam();
        return;
      }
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
        this.snapItem(it);
        clampIn(this.s, it);
        g?.position.set(it.x, 0, it.z);
      } else {
        const len = it.wall === 'back' ? R.w : R.l;
        const half = len / 2 - (it.len ?? 0.5) / 2 - 0.05;
        let w = it.wall === 'back' ? p.x : -p.z;
        if (this.s.snap) w = snapTo(w + len / 2 - (it.len ?? 0) / 2, 0.05) - len / 2 + (it.len ?? 0) / 2;
        it.w = Math.max(-half, Math.min(half, w));
        const inner = g?.getObjectByName('inner');
        if (inner) inner.position.x = it.wall === 'back' ? it.w : -it.w;
      }
      this.selHelper?.update();
      this.dirty = true;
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
      const lk = this.walk.look;
      if (this.view === 'walk' && lk && lk.id === e.pointerId) {
        this.walk.look = null;
        if (!lk.moved) {
          this.setPtr(e);
          const uid = this.pick();
          this.ev.select(uid);
          if (uid != null) buzz();
        }
        return;
      }
      const wasDrag = end();
      if (!wasDrag && this.downAt && Math.hypot(e.clientX - this.downAt[0], e.clientY - this.downAt[1]) < 4) {
        this.setPtr(e);
        if (this.pick() == null && this.s.sel != null) this.ev.select(null);
      }
      this.downAt = null;
    });
    cv.addEventListener('pointercancel', () => { this.walk.look = null; end(); });
    const typing = () => /INPUT|SELECT|TEXTAREA/.test((document.activeElement as HTMLElement | null)?.tagName ?? '');
    addEventListener('keydown', (e) => {
      if (this.view !== 'walk' || typing()) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { this.keys.add(k); e.preventDefault(); }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
  }
}
