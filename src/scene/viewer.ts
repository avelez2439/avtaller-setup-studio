import * as THREE from 'three';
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
import { dolly, frameDistance, look, lookQuat, orbit, pan, stepTween, type Tween } from './nav';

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
  /** Gesto de cámara en curso (estilo D5): orbitar, mirar, desplazar o pellizcar. */
  private gesture: null | { kind: 'orbit' | 'look' | 'pan'; id: number; x: number; y: number; pivot: THREE.Vector3; depth: number; moved: boolean; t0: number } = null;
  /** Dedos en pantalla (táctil). */
  private touches = new Map<number, { x: number; y: number }>();
  private pinch: null | { cx: number; cy: number; dist: number; depth: number } = null;
  private tween: Tween | null = null;
  /** Vuelo: clic derecho sostenido + W A S D / Q E. */
  private fly = false;
  private flySpeed = 1.6;
  private rightDown = false;
  private pivotMark: THREE.Group;
  private markUntil = 0;
  private lastTap = { t: 0, x: 0, y: 0 };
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

    // Marca del punto de giro: anillo y punto que se ven a través de los objetos.
    this.pivotMark = new THREE.Group();
    const markM = new THREE.MeshBasicMaterial({ color: 0xd97757, depthTest: false, transparent: true, opacity: 0.95 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.06, 40), markM);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.014, 20), markM);
    this.pivotMark.add(ring, dot);
    this.pivotMark.renderOrder = 10;
    this.pivotMark.visible = false;
    this.scene.add(this.pivotMark);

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
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      if (this.tween) {
        if (stepTween(this.camera, this.tween, now)) this.tween = null;
        this.dirty = true;
      }
      if (this.view === 'walk') this.stepWalk(dt);
      else if (this.fly) this.stepFly(dt);
      if (this.pivotMark.visible) {
        // El anillo mira a la cámara y mantiene su tamaño en pantalla.
        this.pivotMark.quaternion.copy(this.camera.quaternion);
        this.pivotMark.scale.setScalar(Math.max(0.3, this.camera.position.distanceTo(this.pivotMark.position) / 3));
        if (!this.gesture && now > this.markUntil) this.pivotMark.visible = false;
        this.dirty = true;
      }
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

  /** Vistas: isométrica, planta, desde el ojo del usuario o recorrido en primera persona. Cambian con transición suave. */
  setView(v: ViewMode, animate = true) {
    this.view = v;
    this.fly = false;
    const R = this.s.room;
    let pos: THREE.Vector3;
    let quat: THREE.Quaternion;
    let fov = 38;
    if (v === 'walk') {
      const p = walkStart(this.s);
      // Mirando hacia el escritorio o cockpit, si lo hay.
      const h = this.rig?.host;
      const yaw = h ? Math.atan2(-(h.x - p.x), -(h.z - p.z)) : 0;
      Object.assign(this.walk, { x: p.x, z: p.z, yaw, pitch: -0.18, look: null });
      pos = new THREE.Vector3(p.x, this.walkEyeY(), p.z);
      quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18, yaw, 0, 'YXZ'));
      fov = 68;
    } else if (v === 'plan') {
      const t = Math.tan((19 * Math.PI) / 180);
      const dist = Math.max(R.l / (2 * t), R.w / (2 * t * Math.min(1, this.camera.aspect))) + 0.6;
      pos = new THREE.Vector3(0, dist, 0);
      quat = lookQuat(pos, new THREE.Vector3(0, 0, 0));
    } else if (v === 'eye' && this.rig) {
      const r = this.rig;
      const e = toWorld(r.host, r.eye.x, r.eye.z);
      const center = r.panels[Math.floor(r.panels.length / 2)];
      const t = center ? toWorld(r.host, center.x, center.z) : toWorld(r.host, 0, r.eye.z - 1);
      pos = new THREE.Vector3(e.x, r.eye.y, e.z);
      quat = lookQuat(pos, new THREE.Vector3(t.x, center ? center.y : r.eye.y, t.z));
      fov = 70;
    } else {
      this.view = 'iso';
      const r = Math.max(R.w, R.l);
      // En pantallas verticales (celular) la cámara se aleja para que el cuarto quepa a lo ancho.
      const k = Math.max(1, 1.15 / Math.max(0.3, this.camera.aspect));
      const target = new THREE.Vector3(-0.1, 0.75, -0.1);
      pos = new THREE.Vector3(R.w * 0.95 + r * 0.35, R.h * 1.45 + 0.6, R.l * 0.95 + r * 0.55).sub(target).multiplyScalar(k).add(target);
      quat = lookQuat(pos, target);
    }
    this.goTo(pos, quat, fov, animate ? 550 : 0);
  }

  /** Lleva la cámara a una pose, con transición si ms > 0. */
  private goTo(pos: THREE.Vector3, quat: THREE.Quaternion, fov: number, ms: number) {
    const c = this.camera;
    if (ms <= 0) {
      c.position.copy(pos);
      c.quaternion.copy(quat);
      c.fov = fov;
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
      this.tween = null;
    } else {
      this.tween = { p0: c.position.clone(), p1: pos.clone(), q0: c.quaternion.clone(), q1: quat.clone(), f0: c.fov, f1: fov, t0: performance.now(), ms };
    }
    this.dirty = true;
  }

  /** Enfoca un objeto: lo centra y se acerca hasta que llene la vista, sin cambiar la dirección de mirada. */
  focus(uid: number | null = this.s.sel) {
    if (uid == null || this.view === 'walk') return;
    const g = this.topGroup(uid) ?? this.findUid(uid);
    if (!g) return;
    const sph = new THREE.Box3().setFromObject(g).getBoundingSphere(new THREE.Sphere());
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const pos = sph.center.clone().addScaledVector(dir, -frameDistance(this.camera, Math.max(0.15, sph.radius)));
    pos.y = Math.max(0.3, pos.y);
    if (this.view === 'eye') this.view = 'iso';
    this.goTo(pos, lookQuat(pos, sph.center), this.camera.fov, 450);
    this.showMark(sph.center, 900);
  }

  private findUid(uid: number): THREE.Object3D | undefined {
    let t: THREE.Object3D | undefined;
    this.itemG.traverse((o) => { if (!t && o.userData.uid === uid) t = o; });
    return t;
  }

  private walkEyeY() { return Math.min(this.s.room.h - 0.15, ANTHRO.eyeStanding * this.s.stature / 100 + this.walkLift); }
  private walkLift = 0;

  frame() { this.setView(this.view === 'eye' && !this.rig ? 'iso' : this.view); }

  private placeWalkCam() {
    const w = this.walk;
    this.tween = null;
    this.camera.position.set(w.x, this.walkEyeY(), w.z);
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
    // Q / E bajan y suben la altura de ojo (como en D5).
    const lift = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
    if (lift) { this.walkLift = Math.max(-0.8, Math.min(0.4, this.walkLift + lift * 0.6 * dt)); this.placeWalkCam(); }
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

  /** Vuelo libre con clic derecho sostenido: W A S D en la dirección de mirada, Q / E abajo y arriba, Mayús rápido. */
  private stepFly(dt: number) {
    const k = this.keys;
    const f = (k.has('w') ? 1 : 0) - (k.has('s') ? 1 : 0);
    const r = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
    const u = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
    if (!f && !r && !u) return;
    const v = this.flySpeed * (k.has('shift') ? 3 : 1) * dt;
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this.camera.position.addScaledVector(fwd, f * v).addScaledVector(right, r * v);
    this.camera.position.y = Math.max(0.12, this.camera.position.y + u * v);
    this.camera.updateMatrixWorld();
    this.tween = null;
    this.dirty = true;
  }

  private showMark(p: THREE.Vector3, ms = 0) {
    this.pivotMark.position.copy(p);
    this.pivotMark.visible = true;
    this.markUntil = performance.now() + ms;
    this.dirty = true;
  }

  /** Punto 3D bajo el rayo actual: muebles, muros o piso; si no hay nada, a 3 m. */
  private hitPoint(): { p: THREE.Vector3; d: number } {
    const hits = this.ray.intersectObjects([this.itemG, this.roomG], true).filter((h) => (h.object as THREE.Mesh).isMesh || (h.object as THREE.InstancedMesh).isInstancedMesh);
    if (hits.length) return { p: hits[0].point.clone(), d: hits[0].distance };
    const p = new THREE.Vector3();
    if (this.ray.ray.intersectPlane(this.floor, p) && p.distanceTo(this.ray.ray.origin) < 40) return { p, d: p.distanceTo(this.ray.ray.origin) };
    return { p: this.ray.ray.at(3, new THREE.Vector3()), d: 3 };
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
    // La cámara se queda donde el usuario la dejó; solo sale de la vista del usuario si ya no hay escritorio.
    if (this.view === 'eye' && !rig) this.setView('iso');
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
    const H = () => cv.clientHeight || 1;
    /** Radianes por píxel: arrastrar todo el alto de la pantalla gira 180°. */
    const K = () => Math.PI / H();
    const capture = (id: number) => { try { cv.setPointerCapture(id); } catch { /* puntero ya liberado */ } };
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    // Evita el desplazamiento automático del navegador con el botón central.
    cv.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });

    const startGesture = (e: PointerEvent, kind: 'orbit' | 'look' | 'pan') => {
      this.setPtr(e);
      const hit = this.hitPoint();
      this.gesture = { kind, id: e.pointerId, x: e.clientX, y: e.clientY, pivot: hit.p, depth: hit.d, moved: false, t0: performance.now() };
      this.tween = null;
      if (kind === 'orbit') this.showMark(hit.p);
      capture(e.pointerId);
    };
    /** Gesto según la vista: en planta se desplaza, en la vista del usuario se mira, en 3D se orbita. */
    const rotateKind = (): 'orbit' | 'look' | 'pan' => (this.view === 'plan' ? 'pan' : this.view === 'eye' ? 'look' : 'orbit');

    const startObjectDrag = (e: PointerEvent, uid: number): boolean => {
      const it = this.s.items.find((i) => i.uid === uid);
      if (!it) return false;
      const d = product(it.id);
      const draggable = d.mount === 'floor' || (d.mount === 'wall' && d.kind !== 'led' && d.kind !== 'molding');
      if (!draggable) return false;
      const p = new THREE.Vector3();
      this.ray.ray.intersectPlane(this.floor, p);
      this.drag = { it, ox: it.x - p.x, oz: it.z - p.z, moved: false };
      capture(e.pointerId);
      return true;
    };

    cv.addEventListener('pointerdown', (e) => {
      if (this.view === 'walk') {
        // Mirar alrededor arrastrando; un toque sin arrastre selecciona.
        if (!this.walk.look) { this.walk.look = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }; capture(e.pointerId); }
        return;
      }
      this.tween = null;
      if (e.pointerType === 'touch') {
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.touches.size === 2) {
          // Segundo dedo: pasa a desplazar y acercar con pellizco.
          if (this.drag) return;
          this.gesture = null;
          const [a, b] = [...this.touches.values()];
          const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
          this.setPtrXY(cx, cy);
          this.pinch = { cx, cy, dist: Math.hypot(a.x - b.x, a.y - b.y), depth: this.hitPoint().d };
          capture(e.pointerId);
          return;
        }
        if (this.touches.size > 2) return;
        this.setPtr(e);
        this.downAt = [e.clientX, e.clientY];
        // Un dedo sobre el objeto ya seleccionado lo mueve; en cualquier otro lugar orbita.
        const uid = this.pick();
        if (uid != null && uid === this.s.sel && this.view !== 'eye' && startObjectDrag(e, uid)) return;
        startGesture(e, rotateKind());
        return;
      }
      // Ratón (estilo D5): izquierdo selecciona, derecho orbita, central desplaza.
      if (e.button === 2) { this.rightDown = true; startGesture(e, rotateKind()); return; }
      if (e.button === 1) { e.preventDefault(); startGesture(e, 'pan'); return; }
      if (e.button !== 0) return;
      this.setPtr(e);
      this.downAt = [e.clientX, e.clientY];
      const uid = this.pick();
      if (uid == null) return;
      if (uid !== this.s.sel) { this.ev.select(uid); buzz(); }
      if (this.view !== 'eye') startObjectDrag(e, uid);
    });

    cv.addEventListener('pointermove', (e) => {
      const lk = this.walk.look;
      if (this.view === 'walk' && lk && lk.id === e.pointerId) {
        const dx = e.clientX - lk.x;
        const dy = e.clientY - lk.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) lk.moved = true;
        lk.x = e.clientX;
        lk.y = e.clientY;
        this.walk.yaw -= dx * K() * 0.9;
        this.walk.pitch = Math.max(-1.2, Math.min(1.0, this.walk.pitch - dy * K() * 0.9));
        this.placeWalkCam();
        return;
      }
      if (e.pointerType === 'touch' && this.touches.has(e.pointerId)) {
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.pinch && this.touches.size >= 2) {
          const [a, b] = [...this.touches.values()];
          const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          const pc = this.pinch;
          pan(this.camera, cx - pc.cx, cy - pc.cy, pc.depth, H());
          // Pellizco: acerca hacia el centro de los dos dedos.
          if (dist > 0 && pc.dist > 0) {
            this.setPtrXY(cx, cy);
            const ratio = dist / pc.dist;
            const move = pc.depth * (1 - 1 / ratio);
            this.camera.position.addScaledVector(this.ray.ray.direction, Math.min(move, pc.depth - 0.1));
            this.camera.position.y = Math.max(0.12, this.camera.position.y);
            pc.depth = Math.max(0.15, pc.depth - move);
          }
          Object.assign(pc, { cx, cy, dist });
          this.dirty = true;
          return;
        }
      }
      const g = this.gesture;
      if (g && g.id === e.pointerId) {
        const dx = e.clientX - g.x;
        const dy = e.clientY - g.y;
        if (Math.abs(dx) + Math.abs(dy) > 2) g.moved = true;
        g.x = e.clientX;
        g.y = e.clientY;
        const kind = this.fly ? 'look' : g.kind;
        if (kind === 'orbit') orbit(this.camera, g.pivot, -dx * K(), -dy * K());
        else if (kind === 'look') look(this.camera, -dx * K() * 0.6, -dy * K() * 0.6);
        else pan(this.camera, dx, dy, g.depth, H());
        this.dirty = true;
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
      const grp = this.topGroup(it.uid);
      if (d.mount === 'floor') {
        it.x = p.x + this.drag.ox;
        it.z = p.z + this.drag.oz;
        this.snapItem(it);
        clampIn(this.s, it);
        grp?.position.set(it.x, 0, it.z);
      } else {
        const len = it.wall === 'back' ? R.w : R.l;
        const half = len / 2 - (it.len ?? 0.5) / 2 - 0.05;
        let w = it.wall === 'back' ? p.x : -p.z;
        if (this.s.snap) w = snapTo(w + len / 2 - (it.len ?? 0) / 2, 0.05) - len / 2 + (it.len ?? 0) / 2;
        it.w = Math.max(-half, Math.min(half, w));
        const inner = grp?.getObjectByName('inner');
        if (inner) inner.position.x = it.wall === 'back' ? it.w : -it.w;
      }
      this.selHelper?.update();
      this.dirty = true;
    });

    const endDrag = () => {
      if (!this.drag) return false;
      const moved = this.drag.moved;
      this.drag = null;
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
      if (e.button === 2) { this.rightDown = false; this.fly = false; }
      const wasTouch = e.pointerType === 'touch';
      if (wasTouch) {
        this.touches.delete(e.pointerId);
        if (this.pinch) { if (this.touches.size < 2) this.pinch = null; this.gesture = null; this.downAt = null; return; }
      }
      const g = this.gesture;
      if (g && g.id === e.pointerId) {
        this.gesture = null;
        this.markUntil = performance.now() + 250;
        // Un toque corto sin arrastre selecciona (o deselecciona); dos toques seguidos enfocan.
        if (wasTouch && !g.moved && performance.now() - g.t0 < 350) this.tap(e);
        this.downAt = null;
        return;
      }
      const wasDrag = endDrag();
      if (!wasDrag && this.downAt && Math.hypot(e.clientX - this.downAt[0], e.clientY - this.downAt[1]) < 4) {
        this.setPtr(e);
        if (this.pick() == null && this.s.sel != null) this.ev.select(null);
      }
      this.downAt = null;
    });
    cv.addEventListener('pointercancel', (e) => {
      this.walk.look = null;
      this.touches.delete(e.pointerId);
      this.pinch = null;
      this.gesture = null;
      this.rightDown = false;
      this.fly = false;
      endDrag();
    });

    // Rueda: acerca hacia el cursor; con clic derecho sostenido cambia la velocidad de vuelo.
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.view === 'walk') return;
      if (this.rightDown) { this.flySpeed = Math.max(0.3, Math.min(8, this.flySpeed * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); return; }
      this.tween = null;
      this.setPtr(e as unknown as PointerEvent);
      const hit = this.hitPoint();
      const steps = THREE.MathUtils.clamp(-e.deltaY / (e.deltaMode === 1 ? 3 : 100), -3, 3);
      dolly(this.camera, this.ray.ray.direction.clone(), hit.d, steps);
      if (this.view === 'eye') this.view = 'iso';
      this.dirty = true;
    }, { passive: false });

    // Doble clic: enfoca el objeto.
    cv.addEventListener('dblclick', (e) => {
      if (this.view === 'walk') return;
      this.setPtr(e as unknown as PointerEvent);
      const uid = this.pick();
      if (uid != null) { this.ev.select(uid); this.focus(uid); }
    });

    const typing = () => /INPUT|SELECT|TEXTAREA/.test((document.activeElement as HTMLElement | null)?.tagName ?? '');
    const MOVE = ['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
    addEventListener('keydown', (e) => {
      if (typing()) return;
      const k = e.key.toLowerCase();
      if (k === 'shift') this.keys.add('shift');
      if (k === 'f' && this.view !== 'walk') { this.focus(); return; }
      if (this.view === 'walk') {
        if (MOVE.includes(k)) { this.keys.add(k); e.preventDefault(); }
      } else if (this.rightDown && ['w', 'a', 's', 'd', 'q', 'e'].includes(k)) {
        // Clic derecho + W A S D: vuelo libre como en D5.
        this.keys.add(k);
        this.fly = true;
        if (this.view === 'eye' || this.view === 'plan') this.view = 'iso';
        e.preventDefault();
      }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => { this.keys.clear(); this.rightDown = false; this.fly = false; });
  }

  private setPtrXY(x: number, y: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ptr.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ptr, this.camera);
  }

  /** Toque corto: selecciona lo que hay debajo; dos toques seguidos enfocan. */
  private tap(e: PointerEvent) {
    this.setPtr(e);
    const uid = this.pick();
    const now = performance.now();
    const dbl = now - this.lastTap.t < 320 && Math.hypot(e.clientX - this.lastTap.x, e.clientY - this.lastTap.y) < 30;
    this.lastTap = { t: now, x: e.clientX, y: e.clientY };
    if (uid !== this.s.sel) { this.ev.select(uid); if (uid != null) buzz(); }
    if (dbl && uid != null) this.focus(uid);
  }
}
