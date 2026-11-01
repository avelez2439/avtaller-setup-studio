import * as THREE from 'three';
import { buildDeskAcc } from './desk';
import { artLoaded } from './art';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { itemProduct, product } from '../data/catalog';
import { styleOf } from '../data/styles';
import { clampIn, dimsOf, elevOf, footprint, isDeskAcc, onPlan, setRotation, walkStart, walkStep } from '../core/layout';
import { clampAlong, isDecor, isOpening, isPanel, panelBox, panelRaw, toFloor, wallBox } from '../core/walls';
import { floorGizmo, wallGizmo, type Handle } from './gizmo';
import { ANTHRO } from '../core/rig';
import { deg, norm360, onWall, snapTo, toWorld, wallFrame } from '../core/geometry';
import type { Acc, Rig } from '../core/rig';
import type { AppState, Placed } from '../core/types';
import { buildRoom } from './room';
import { itemKeys, roomKey } from '../core/sceneKeys';
import { buildFloorItem, group } from './models';
import { buildCeilingItem, buildRig, buildWallItem, PHOT } from './fixtures';
import { buildDims } from './dims';
import { kelvinToHex, lightHex } from '../core/color';
import { dayFactor, sunKelvin, sunOf, sunVector } from '../core/sun';
import { moveChain, setHinge, startChain } from '../core/screens';
import { box, plain, setUpgradeGate, texEvents } from './materials';
import { dolly, frameDistance, look, lookQuat, orbit, pan, stepTween, type Tween } from './nav';

export type ViewMode = 'iso' | 'plan' | 'eye' | 'walk';

/** Vibración corta en celulares (si el navegador la permite). */
export const buzz = (ms = 10) => { try { navigator.vibrate?.(ms); } catch { /* sin vibración */ } };

export interface ViewerEvents {
  select(uid: number | null): void;
  /** Se tocó una superficie del cuarto (piso, techo o muro) o el vacío (null). */
  surface(key: 'floor' | 'ceiling' | 'back' | 'left' | 'right' | 'front' | null): void;
  moved(): void;
  /** Durante un arrastre que cambia la geometría (muros, escritorio): redibujar sin cerrar la edición. */
  live(): void;
}

/** Arrastre con el manipulador: agarradera, plano de trabajo, punto inicial y valores al empezar. */
interface HDrag {
  h: Handle;
  it: Placed;
  kind: 'floor' | 'desk' | 'wall' | 'spk' | 'mon';
  plane: THREE.Plane;
  p0: THREE.Vector3;
  center: THREE.Vector3;
  /** Ejes del manipulador en el mundo: U (x local o a lo largo del muro) y V (z local o vertical). */
  U: THREE.Vector3;
  V: THREE.Vector3;
  a0: number;
  start: { x: number; z: number; rot: number; w: number; y: number; pw: number; ph: number; lx: number; lz: number; lrot: number };
  moved: boolean;
}

/** Escena 3D: render fotométrico con oclusión ambiental, selección, arrastre con imán y cotas. */
/** El rayo también toca lo oculto: solo cuenta lo que está a la vista y es sólido (no los muros transparentes). */
function shown(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible || o.name === 'ghost' || o.name === 'shadowproxy') return false;
  return true;
}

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
  private drag: HDrag | null = null;
  private gizmo: THREE.Group | null = null;
  private tip: HTMLDivElement;
  private liveT = 0;
  private downAt: [number, number] | null = null;
  private dirty = true;
  /** Mientras los shaders nuevos se compilan en paralelo no se dibuja (el navegador no se congela). */
  private compiling = false;
  private compileTk = 0;
  /** La escena cambió (objetos, luces, sol, muros visibles): hay que recalcular las sombras. */
  private shadowsDirty = true;
  private wallSig = '';
  /** Mientras se orbita, desplaza o acerca, se dibuja sin GTAO ni SMAA para ir fluido. */
  private lqUntil = 0;
  private lastLq = false;
  /** Tope de resolución que baja solo si el equipo no alcanza a dibujar con fluidez. */
  private prCap = 2;
  private slow = { ema: 0, n: 0, prev: 0 };
  private loadingEl: HTMLDivElement;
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
    // Las sombras solo se recalculan cuando cambia la escena, no al mover la cámara.
    this.renderer.shadowMap.autoUpdate = false;
    el.appendChild(this.renderer.domElement);
    this.labels.domElement.className = 'labels';
    el.appendChild(this.labels.domElement);
    this.tip = document.createElement('div');
    this.tip.className = 'gtip';
    this.tip.hidden = true;
    el.appendChild(this.tip);
    this.loadingEl = document.createElement('div');
    this.loadingEl.className = 'vload';
    this.loadingEl.innerHTML = '<i></i><span>Preparando la escena…</span>';
    el.appendChild(this.loadingEl);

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
    // Las láminas de arte cargan después: al llegar cada imagen, se redibuja.
    artLoaded.addEventListener('load', () => this.redraw());
    // Las texturas definitivas reemplazan a las livianas del arranque.
    texEvents.addEventListener('upgrade', () => this.redraw());
    setUpgradeGate(() => !this.busy());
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
      // En movimiento (fuera de Recorrer) va la versión liviana; al soltar, un cuadro con toda la calidad.
      const lq = this.view !== 'walk' && (now < this.lqUntil || !!this.gesture || !!this.pinch || !!this.drag || !!this.tween || this.fly);
      if (this.lastLq && !lq) this.dirty = true;
      if (this.dirty && !this.compiling) {
        this.dirty = false;
        this.lastLq = lq;
        // Las matrices del mundo deben estar al día antes de medir la caja de selección.
        this.updateWalls();
        if (this.selHelper) { this.scene.updateMatrixWorld(); this.selHelper.update(); }
        if (this.shadowsDirty) { this.renderer.shadowMap.needsUpdate = true; this.shadowsDirty = false; }
        if (this.s.quality === 'alta' && !lq) this.composer.render();
        else this.renderer.render(this.scene, this.camera);
        this.watchSpeed(now);
        this.labels.render(this.scene, this.camera);
      }
      requestAnimationFrame(loop);
    };
    loop();
  }

  /**
   * Muros que quedan entre la cámara y el espacio: se ocultan, se cortan a 30 cm o se vuelven
   * transparentes según la elección del usuario; los objetos colgados en ellos se ocultan.
   * Desde adentro (vista del usuario o recorrido) todos los muros quedan completos.
   */
  private updateWalls() {
    const c = this.camera.position;
    const R = this.s.room;
    const inside = this.view === 'eye' || this.view === 'walk';
    const mode = this.s.wallView ?? 'corte';
    const out: Record<string, boolean> = { back: c.z < -R.l / 2, front: c.z > R.l / 2, left: c.x < -R.w / 2, right: c.x > R.w / 2 };
    const hidden = new Set<string>();
    // El techo se ve solo desde abajo (adentro o muy cerca), nunca tapando la vista desde arriba.
    const ceil = this.roomG.getObjectByName('ceiling');
    if (ceil) ceil.visible = c.y < R.h - 0.02 || inside;
    for (const wg of this.roomG.children) {
      const w = wg.userData.wall as string | undefined;
      if (!w) continue;
      const hide = !inside && out[w];
      if (hide) hidden.add(w);
      for (const part of wg.children) part.visible = part.name === 'full' ? !hide : part.name === 'cut' ? hide && mode === 'corte' : hide && mode === 'transparente';
    }
    const onWall = new Map(this.s.items.filter((i) => i.wall).map((i) => [i.uid, i.wall as string]));
    // El paisaje detrás del vidrio solo se ve desde adentro; desde afuera flotaría sobre los muros.
    const inRoom = Math.abs(c.x) < R.w / 2 && Math.abs(c.z) < R.l / 2;
    // Si cambia qué muros se ven, cambian sus sombras.
    const sig = `${[...hidden].join()}|${inRoom}|${ceil?.visible}|${mode}`;
    if (sig !== this.wallSig) { this.wallSig = sig; this.shadowsDirty = true; }
    for (const o of this.itemG.children) {
      const w = onWall.get(o.userData.uid);
      if (!w) continue;
      o.visible = !hidden.has(w);
      o.traverse((x) => { if (x.name === 'exterior') x.visible = inRoom; });
    }
  }

  /**
   * Luz elegida por el usuario: tiñe las luces y las partes que brillan de cada luminaria con su
   * temperatura de blanco o su color, y escala su intensidad con el brillo.
   */
  private tintLights(only?: Set<number>) {
    const done = new Set<THREE.Object3D>();
    for (const it of this.s.items) {
      if (!it.light || (only && !only.has(it.uid))) continue;
      const hex = lightHex(it);
      const dim = Math.max(0.05, it.light.dim ?? 1);
      this.itemG.traverse((o) => {
        if (o.userData.uid !== it.uid) return;
        o.traverse((x) => {
          if (done.has(x)) return;
          done.add(x);
          const li = x as THREE.Light;
          if (li.isLight) { if (hex) li.color.set(hex); li.intensity *= dim; return; }
          const mesh = x as THREE.Mesh;
          const m = mesh.material as THREE.MeshStandardMaterial | undefined;
          if (m?.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() !== 0) {
            const c = m.clone();
            if (hex) { c.emissive.set(hex); c.color.set(hex); }
            c.emissiveIntensity *= Math.max(0.2, dim);
            mesh.material = c;
          }
        });
      });
    }
  }

  /**
   * Sol real según la hora, la fecha, la latitud y la orientación del cuarto. Con vanos vidriados,
   * los muros (invisibles para la cámara) lo tapan y solo entra por el vidrio. Es liviano: se puede
   * llamar mientras se arrastra la hora, sin reconstruir la escena.
   */
  applySun() {
    this.shadowsDirty = true;
    const s = this.s;
    const st = styleOf(s.style);
    const win = s.items.some((i) => { const d = product(i.id); return isOpening(d) && (d.style !== 'door' || i.id === 'op-puerta-v'); });
    const sv = sunVector(sunOf(s));
    const df = dayFactor(sv.el);
    const up = Math.max(0, Math.sin(THREE.MathUtils.degToRad(sv.el)));
    this.sun.position.set(sv.x * 9, Math.max(0.2, sv.y) * 9, sv.z * 9);
    this.sun.target.position.set(0, 0, 0);
    this.sun.color.set(kelvinToHex(sunKelvin(sv.el)));
    this.sun.intensity = sv.el <= 0 ? 0 : (win ? 750 : 300) * PHOT * Math.min(1, up / Math.sin(Math.PI / 6));
    // Ambientes oscuros: menos luz de relleno para que manden las luces cálidas; de noche, casi nada.
    const moody = st.key === 'moody';
    const fill = 0.2 + 0.8 * df;
    // Con ventanas, menos relleno: el contraste de la luz que entra se lee mejor.
    this.hemi.intensity = (moody ? 0.35 : st.key === 'motor' ? 0.55 : 0.8) * (win ? 0.8 : 1) * fill;
    this.scene.environmentIntensity = (moody ? 0.32 : 0.55) * fill;
    // Paisaje de las ventanas y luz de día que entra por ellas.
    const tint = new THREE.Color(0.06 + 0.94 * df, 0.07 + 0.93 * df, 0.12 + 0.88 * df);
    this.itemG.traverse((o) => {
      if (o.name === 'exterior') ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).color.copy(tint);
      if (o.name === 'daylight') (o as THREE.RectAreaLight).intensity = (o.userData.base as number) * df;
    });
    this.dirty = true;
  }

  /** Pide volver a dibujar (por ejemplo, al cambiar cómo se ven los muros). */
  redraw() { this.dirty = true; this.shadowsDirty = true; }

  /** Hay una edición o un movimiento de cámara en curso (las miniaturas esperan). */
  busy(): boolean { return !!this.gesture || !!this.pinch || !!this.drag || !!this.tween || this.fly || !!this.walk.look || this.keys.size > 0 || performance.now() < this.lqUntil + 600; }

  /** Cuarto y objetos tal como están construidos (para exportar a GLB). */
  exportGroups(): { room: THREE.Object3D; items: THREE.Object3D } { return { room: this.roomG, items: this.itemG }; }

  /**
   * Resolución adaptable: si al mover la cámara los cuadros seguidos tardan más de ~45 ms
   * (menos de 22 por segundo), baja un escalón la resolución interna. Nunca por debajo de 1×.
   */
  private watchSpeed(now: number) {
    const w = this.slow;
    const dt = now - w.prev;
    w.prev = now;
    // Solo cuenta cuando se dibuja cuadro tras cuadro (navegando); una pausa reinicia la medida.
    if (dt > 250) { w.n = 0; w.ema = 0; return; }
    w.ema = w.n ? w.ema * 0.9 + dt * 0.1 : dt;
    w.n++;
    if (w.n > 40 && w.ema > 45 && this.renderer.getPixelRatio() > 1) {
      this.prCap = Math.max(1, this.renderer.getPixelRatio() - 0.25);
      w.n = 0;
      this.resize();
    }
  }

  /**
   * Foto de una vista para el PDF: se dibuja a w × h px sin cotas, selección ni marca de giro
   * (JPEG en data URL) y la cámara vuelve a donde estaba.
   */
  /** Captura sin cotas ni selección: vista 3D, del usuario o la actual ('actual' respeta la cámara). */
  snapshot(v: 'iso' | 'eye' | 'actual', w = 1400, h = 900): string {
    const c = this.camera;
    const keep = { pos: c.position.clone(), quat: c.quaternion.clone(), fov: c.fov, view: this.view, fly: this.fly, aspect: c.aspect };
    const hidden = ([this.dimsG, this.selHelper, this.pivotMark] as (THREE.Object3D | null)[]).filter((o): o is THREE.Object3D => !!o && o.visible);
    hidden.forEach((o) => (o.visible = false));
    const pr = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(1);
    this.composer.setSize(w, h);
    c.aspect = w / h;
    c.updateProjectionMatrix();
    if (v === 'actual') { c.position.copy(keep.pos); c.quaternion.copy(keep.quat); } else this.setView(v === 'eye' && this.rig ? 'eye' : 'iso', false);
    this.updateWalls();
    this.scene.updateMatrixWorld();
    this.composer.render();
    const url = this.renderer.domElement.toDataURL('image/jpeg', 0.9);
    hidden.forEach((o) => (o.visible = true));
    this.renderer.setPixelRatio(pr);
    Object.assign(this, { view: keep.view, fly: keep.fly });
    c.position.copy(keep.pos);
    c.quaternion.copy(keep.quat);
    c.fov = keep.fov;
    this.resize();
    return url;
  }

  setBackground(color: string) {
    this.scene.background = new THREE.Color(color);
    this.dirty = true;
  }

  resize() {
    const w = this.el.clientWidth;
    const h = this.el.clientHeight;
    if (!w || !h) return;
    // Alta: hasta 1,5× (en pantallas Retina 2× cuadruplica el trabajo del GTAO sin ganancia visible).
    const pr = Math.min(window.devicePixelRatio || 1, this.s.quality === 'alta' ? 1.5 : 1.25, this.prCap);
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
      // Mira al frente, a la pantalla que queda sobre el eje de la vista.
      const center = r.panels.reduce<(typeof r.panels)[number] | undefined>((b, p) => (!b || Math.abs(p.yaw) < Math.abs(b.yaw) ? p : b), undefined);
      const t = toWorld(r.host, r.eye.x, r.eye.z - (center ? r.dist : 1));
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
  /** Velocidad de Recorrer (rueda del mouse), como en D5: ×0,25 a ×4. */
  private walkSpeed = 1;
  private speedTip: HTMLDivElement | null = null;
  private speedT = 0;

  /** Muestra un momento la velocidad elegida con la rueda. */
  private showSpeed() {
    if (!this.speedTip) {
      this.speedTip = document.createElement('div');
      this.speedTip.className = 'gtip speedtip';
      this.el.appendChild(this.speedTip);
    }
    const t = this.speedTip;
    t.textContent = `Velocidad ×${this.walkSpeed.toLocaleString('es-CO', { maximumFractionDigits: 2 })}`;
    t.hidden = false;
    clearTimeout(this.speedT);
    this.speedT = window.setTimeout(() => (t.hidden = true), 900);
  }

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
    // Q / E bajan y suben la cámara (como en D5): de 30 cm del piso hasta casi el techo.
    const fast = k.has('shift') ? 2 : 1;
    const lift = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
    if (lift) {
      const base = ANTHRO.eyeStanding * this.s.stature / 100;
      const lo = 0.3 - base;
      const hi = this.s.room.h - 0.15 - base;
      this.walkLift = Math.max(lo, Math.min(hi, this.walkLift + lift * 0.9 * this.walkSpeed * fast * dt));
      this.placeWalkCam();
    }
    const mag = Math.hypot(fx, fy);
    if (mag < 0.05) return;
    if (mag > 1) { fx /= mag; fy /= mag; }
    // Mayús: el doble de rápido.
    const speed = 1.3 * this.walkSpeed * fast * dt;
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
    const hits = this.ray.intersectObjects([this.itemG, this.roomG], true).filter((h) => ((h.object as THREE.Mesh).isMesh || (h.object as THREE.InstancedMesh).isInstancedMesh) && shown(h.object));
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

  /** Lo construido por objeto: ficha (ver core/sceneKeys) y piezas 3D que le pertenecen. */
  private built = new Map<number, { key: string; objs: THREE.Object3D[] }>();
  private roomSig = '';

  /** Olvida lo construido: la próxima construcción rehace todo (preset nuevo, pruebas). */
  resetBuild() {
    const all: THREE.Object3D[] = [];
    for (const b of this.built.values()) b.objs.forEach((o) => { this.itemG.remove(o); all.push(o); });
    this.built.clear();
    this.roomSig = '';
    this.release(all);
  }

  build(rig: Rig | null) {
    this.shadowsDirty = true;
    const s = this.s;
    this.rig = rig;
    const st = styleOf(s.style);
    const removed: THREE.Object3D[] = [];
    // Cuarto: solo se rehace si cambian sus medidas, acabados o lo que perfora sus muros.
    const rk = roomKey(s);
    if (rk !== this.roomSig || !this.roomG.parent) {
      this.roomSig = rk;
      this.scene.remove(this.roomG);
      removed.push(this.roomG);
      this.roomG = buildRoom(s, st);
      this.scene.add(this.roomG);
    }
    if (!this.itemG.parent) this.scene.add(this.itemG);
    const R = s.room;
    // La sombra cubre justo el cuarto: más resolución donde importa.
    const ext = Math.hypot(R.w, R.l) / 2 + 0.6;
    Object.assign(this.sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 0.5, far: 20 });
    this.sun.shadow.camera.updateProjectionMatrix();
    const sizeShadow = s.quality === 'alta' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== sizeShadow) { this.sun.shadow.mapSize.set(sizeShadow, sizeShadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }

    // Objetos: se compara la ficha de cada uno con la anterior y solo se rehace lo que cambió.
    const keys = itemKeys(s, rig);
    for (const [uid, b] of [...this.built]) {
      if (keys.get(uid) === b.key) continue;
      b.objs.forEach((o) => { this.itemG.remove(o); removed.push(o); });
      this.built.delete(uid);
    }
    const fresh = new Set<number>();
    let noRig = 0;
    for (const it of s.items) {
      const key = keys.get(it.uid);
      const d = product(it.id);
      if (key == null) continue;
      if (this.built.has(it.uid)) { if (d.mount === 'desk' && !rig && !it.free) noRig++; continue; }
      const tmp = new THREE.Group();
      if (it.free && d.mount === 'desk') {
        // Accesorio sacado del escritorio: sobre el mueble que lo sostiene o en el piso.
        const g = group(it.uid, tmp);
        g.position.set(it.x, elevOf(s, it), it.z);
        g.rotation.y = THREE.MathUtils.degToRad(it.rot);
        const [w, dp, h] = dimsOf(it);
        const acc: Acc = { uid: it.uid, d: itemProduct(it), x: 0, y: 0, z: 0, yaw: 0, w, dp, h, tone: it.tone };
        buildDeskAcc(acc, g, rig ?? ({ acc: [], panels: [] } as unknown as Rig), st);
      } else if (d.mount === 'floor') {
        const isHost = rig?.host === it;
        const g = buildFloorItem(it, tmp, { st, tone: it.tone, deskTop: isHost && rig?.isDesk ? rig.top : undefined, seatH: d.kind === 'chair' && rig?.isDesk ? rig.seatH : undefined });
        // Apoyado sobre otro mueble (el PC sobre el escritorio, una planta sobre la cajonera…).
        g.position.set(it.x, isHost ? 0 : elevOf(s, it), it.z);
        g.rotation.y = THREE.MathUtils.degToRad(it.rot);
        if (isHost && rig) buildRig(s, rig, g, st);
      } else if (d.mount === 'wall') buildWallItem(s, it, tmp, st);
      else if (d.mount === 'ceiling') buildCeilingItem(s, it, tmp);
      else if (d.mount === 'desk' && !rig) {
        // Sin escritorio: los accesorios esperan como cajas en el piso.
        const g = group(it.uid, tmp);
        box(0.3, 0.2, 0.3, plain('#c9c3b5'), -0.6 + noRig++ * 0.35, 0.1, R.l / 2 - 0.4, g);
      }
      const objs = [...tmp.children];
      objs.forEach((o) => this.itemG.add(o));
      this.built.set(it.uid, { key, objs });
      fresh.add(it.uid);
    }
    // El color y brillo elegidos solo se aplican a lo recién construido (sobre lo reutilizado ya están).
    this.tintLights(fresh);
    this.applySun();
    this.updateDims();
    this.updateSelection();
    // La cámara se queda donde el usuario la dejó; solo sale de la vista del usuario si ya no hay escritorio.
    if (this.view === 'eye' && !rig) this.setView('iso');
    if (this.view === 'walk') this.placeWalkCam();
    // Liberar y compilar recorren toda la escena: solo cuando algo se quitó o se construyó.
    // Lo quitado ya no está en escena: su memoria se libera un instante después, sin demorar la respuesta.
    if (removed.length) setTimeout(() => this.release(removed), 250);
    this.dirty = true;
    if (!fresh.size && !removed.length) return;
    // Los materiales nuevos se compilan en paralelo (KHR_parallel_shader_compile) antes de dibujarlos.
    const tk = ++this.compileTk;
    this.compiling = true;
    const done = () => {
      if (tk !== this.compileTk) return;
      this.compiling = false;
      this.dirty = true;
      this.loadingEl.hidden = true;
    };
    this.compileThen(done);
  }

  /**
   * Como renderer.compileAsync, pero tolera que un material se libere mientras se espera
   * (pasa si llegan dos cambios seguidos). Sin la extensión de compilación en paralelo, sigue de una vez.
   */
  private compileThen(done: () => void) {
    const r = this.renderer;
    let mats: Set<THREE.Material>;
    try { mats = r.compile(this.scene, this.camera) as unknown as Set<THREE.Material>; } catch { done(); return; }
    if (!r.extensions.has('KHR_parallel_shader_compile')) { done(); return; }
    const props = (r as unknown as { properties: { get(m: THREE.Material): { currentProgram?: { isReady(): boolean } } } }).properties;
    const check = () => {
      try {
        mats.forEach((m) => { const pg = props.get(m).currentProgram; if (!pg || pg.isReady()) mats.delete(m); });
      } catch { mats.clear(); }
      if (mats.size === 0) done(); else setTimeout(check, 10);
    };
    check();
  }

  /**
   * Libera la memoria de video de lo que se quitó: geometrías, materiales, texturas y mapas de sombra
   * que la escena nueva ya no usa. Sin esto cada cambio dejaba el cuarto anterior ocupando la GPU hasta congelarla.
   */
  private release(old: THREE.Object3D[]) {
    const collect = (roots: THREE.Object3D[]) => {
      const g = new Set<THREE.BufferGeometry>();
      const m = new Set<THREE.Material>();
      const t = new Set<THREE.Texture>();
      const l = new Set<THREE.Light>();
      roots.forEach((r) => r.traverse((o) => {
        if ((o as THREE.Light).isLight) l.add(o as THREE.Light);
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) g.add(mesh.geometry);
        const mats = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
        mats.forEach((mt) => {
          m.add(mt);
          for (const v of Object.values(mt)) if (v && (v as THREE.Texture).isTexture) t.add(v as THREE.Texture);
        });
      }));
      return { g, m, t, l };
    };
    const was = collect(old);
    const now = collect([this.scene]);
    was.g.forEach((x) => { if (!now.g.has(x)) x.dispose(); });
    was.t.forEach((x) => { if (!now.t.has(x)) x.dispose(); });
    was.m.forEach((x) => { if (!now.m.has(x)) x.dispose(); });
    // Cada luz con sombra tiene su propio mapa de sombras (una textura de hasta 2048²).
    was.l.forEach((x) => { if (!now.l.has(x)) x.dispose(); });
  }

  updateDims() {
    this.scene.remove(this.dimsG);
    // Las etiquetas CSS2D quedan en el DOM si no se retiran explícitamente.
    this.dimsG.traverse((o) => { if ((o as { element?: HTMLElement }).element) (o as unknown as { element: HTMLElement }).element.remove(); });
    const oldDims = this.dimsG;
    this.dimsG = this.s.dims && this.view !== 'eye' && this.view !== 'walk' ? buildDims(this.s, this.rig) : new THREE.Group();
    this.scene.add(this.dimsG);
    this.release([oldDims]);
    this.dirty = true;
  }

  updateSelection() {
    if (this.selHelper) { this.scene.remove(this.selHelper); this.selHelper.geometry.dispose(); this.selHelper = null; }
    if (this.s.sel == null && this.s.selSurface) {
      // Superficie elegida: se resalta su volumen.
      const k = this.s.selSurface;
      let target: THREE.Object3D | undefined;
      this.roomG.traverse((o) => { if (!target && (o.userData.surface === k || o.userData.wall === k)) target = o.userData.wall ? o.getObjectByName('full') : o; });
      if (target) {
        target.updateWorldMatrix(true, true);
        this.selHelper = new THREE.BoxHelper(target, 0xd97757);
        (this.selHelper.material as THREE.LineBasicMaterial).depthTest = false;
        this.selHelper.renderOrder = 9;
        this.scene.add(this.selHelper);
      }
    }
    if (this.s.sel != null) {
      let target: THREE.Object3D | null = null;
      this.itemG.traverse((o) => { if (!target && o.userData.uid === this.s.sel) target = o; });
      // De un par de parlantes se resalta solo el elegido.
      if (target) (target as THREE.Object3D).traverse((o) => { if (o.userData.panel != null && o.userData.panel === this.s.selPanel) target = o; });
      if (target) (target as THREE.Object3D).traverse((o) => { if (o.userData.side && o.userData.side === (this.s.selSide ?? -1)) target = o; });
      if (target) {
        (target as THREE.Object3D).updateWorldMatrix(true, true);
        this.selHelper = new THREE.BoxHelper(target, 0xd97757);
        (this.selHelper.material as THREE.LineBasicMaterial).depthTest = false;
        this.selHelper.renderOrder = 9;
        this.scene.add(this.selHelper);
      }
    }
    this.placeGizmo();
    this.updateDims();
    this.dirty = true;
  }

  /** Punto del cuarto en coordenadas de la ventana (para pruebas automáticas). */
  project(x: number, y: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  /** Coloca el manipulador sobre el objeto seleccionado (piso, muro o escritorio). */
  placeGizmo() {
    if (this.gizmo) { this.scene.remove(this.gizmo); this.gizmo = null; }
    const it = this.s.items.find((i) => i.uid === this.s.sel);
    if (!it) return;
    const d = product(it.id);
    const R = this.s.room;
    const size = (c: THREE.Vector3) => THREE.MathUtils.clamp(this.camera.position.distanceTo(c) / 3.2, 0.45, 2.4);
    let g: THREE.Group | null = null;
    if (onPlan(it) || d.mount === 'ceiling') {
      const dm = itemProduct(it).dims ?? [0.5, 0.5, 0.5];
      const c = new THREE.Vector3(it.x, d.mount === 'ceiling' ? R.h - 0.05 : elevOf(this.s, it) + 0.012, it.z);
      g = floorGizmo(Math.hypot(dm[0], dm[1]) / 2, size(c));
      g.position.copy(c);
      g.rotation.y = THREE.MathUtils.degToRad(it.rot);
    } else if (d.kind === 'monitor' && this.rig?.isDesk) {
      const m = this.monitorOf(it);
      if (!m) return;
      const w = toWorld(this.rig.host, m.cx, m.cz);
      const c = new THREE.Vector3(w.x, this.rig.top + 0.006, w.z);
      g = floorGizmo(m.anchor ? Math.min(0.35, m.p.w / 2) : 0.12, size(c) * 0.7);
      // Las laterales no se mueven por ejes: se arrastran con la cadena y giran sobre su bisagra.
      if (!m.anchor) g.children.filter((o) => o.userData.h === 'x' || o.userData.h === 'z').forEach((o) => g!.remove(o));
      g.position.copy(c);
      g.rotation.y = THREE.MathUtils.degToRad(this.rig.host.rot);
    } else if (d.kind === 'speaker' && this.rig?.isDesk) {
      const sp = this.speakerOf();
      if (!sp) return;
      const w = toWorld(this.rig.host, sp.x, sp.z);
      const c = new THREE.Vector3(w.x, sp.y + 0.004, w.z);
      g = floorGizmo(Math.max(sp.w, sp.dp) / 2, size(c) * 0.6);
      g.position.copy(c);
      g.rotation.y = THREE.MathUtils.degToRad(this.rig.host.rot);
    } else if (isDeskAcc(it) && this.rig) {
      const a = this.rig.acc.find((x) => x.uid === it.uid);
      if (!a) return;
      const w = toWorld(this.rig.host, a.x, a.z);
      const c = new THREE.Vector3(w.x, a.y + 0.004, w.z);
      g = floorGizmo(Math.max(a.w, a.dp) / 2, size(c) * 0.6);
      g.position.copy(c);
      g.rotation.y = THREE.MathUtils.degToRad(this.rig.host.rot);
    } else if (d.mount === 'wall' && d.kind !== 'led' && d.kind !== 'molding') {
      const panel = isPanel(d);
      // Las puertas y puertas-ventana no suben: arrancan del piso.
      const vert = panel || (isDecor(d) && !toFloor(d));
      const box = vert ? wallBox(this.s, it) : { pw: it.len ?? d.pw ?? 0.8, ph: d.ph ?? 0.3, y0: R.h - 0.32 - (d.ph ?? 0.3) / 2 };
      const yc = box.y0 + box.ph / 2;
      const fr = wallFrame(R, it.wall ?? 'back');
      const p = onWall(fr, it.w ?? 0, 0.05);
      const c = new THREE.Vector3(p.x, yc, p.z);
      g = wallGizmo(box.pw, box.ph, size(c), panel, vert);
      g.position.copy(c);
      // El +x del manipulador apunta en el sentido de w (hacia +x o hacia +z).
      g.rotation.y = fr.u.x ? 0 : -Math.PI / 2;
    }
    if (g) { this.gizmo = g; this.scene.add(g); }
    this.dirty = true;
  }

  /**
   * Pantalla elegida de la cadena (de este monitor): índice, si es la ancla, y el punto donde se
   * pone el manipulador (centro de la ancla o la bisagra de la lateral, local al escritorio).
   */
  private monitorOf(it: Placed) {
    const r = this.rig;
    if (!r) return null;
    const own = r.panels.map((p, i) => ({ p, i })).filter((x) => x.p.uid === it.uid);
    if (!own.length) return null;
    const pick = own.find((x) => x.i === this.s.selPanel) ?? own.find((x) => x.i === r.anchor) ?? own[0];
    const { p, i } = pick;
    const anchor = i === r.anchor;
    // Bisagra: el borde que toca a la vecina hacia la ancla.
    const sgn = i > r.anchor ? -1 : 1;
    const cx = anchor ? p.x : p.x + sgn * Math.cos(p.yaw) * (p.w / 2);
    const cz = anchor ? p.z : p.z - sgn * Math.sin(p.yaw) * (p.w / 2);
    return { p, i, anchor, cx, cz };
  }

  /** Parlante seleccionado del par (el izquierdo si no se ha tocado ninguno). */
  private speakerOf() {
    const sps = this.rig?.speakers ?? [];
    return sps.find((s) => s.side === (this.s.selSide ?? -1)) ?? sps[0];
  }

  /** Agarradera del manipulador bajo el puntero, si hay. */
  private pickHandle(): Handle | null {
    if (!this.gizmo) return null;
    const hs = this.ray.intersectObject(this.gizmo, true).map((h) => h.object.userData.h as Handle | undefined).filter((h): h is Handle => !!h);
    // Las agarraderas de borde y el anillo ganan sobre las flechas que pasan cerca.
    return hs.find((h) => 'LRTB'.includes(h) && h.length === 1) ?? hs.find((h) => h === 'rot') ?? hs[0] ?? null;
  }

  /** Empieza a arrastrar una agarradera (o el objeto mismo con 'xz' / 'wv'). */
  private startHandle(h: Handle, it: Placed): boolean {
    const d = product(it.id);
    const R = this.s.room;
    let kind: HDrag['kind'];
    let plane: THREE.Plane;
    let center: THREE.Vector3;
    let U: THREE.Vector3;
    let V: THREE.Vector3;
    let lx = 0, lz = 0, lrot = 0;
    if (onPlan(it) || d.mount === 'ceiling') {
      kind = 'floor';
      const r = THREE.MathUtils.degToRad(it.rot);
      // Las luminarias de techo se mueven en el plano del cielo.
      plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(d.mount === 'ceiling' ? R.h - 0.05 : elevOf(this.s, it)));
      center = new THREE.Vector3(it.x, 0, it.z);
      U = new THREE.Vector3(Math.cos(r), 0, -Math.sin(r));
      V = new THREE.Vector3(Math.sin(r), 0, Math.cos(r));
    } else if (d.kind === 'monitor' && this.rig?.isDesk) {
      const host = startChain(this.s);
      const m = this.monitorOf(it);
      if (!host?.chain || !m) return false;
      kind = 'mon';
      const r = THREE.MathUtils.degToRad(this.rig.host.rot);
      plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.rig.top);
      const w = toWorld(this.rig.host, m.cx, m.cz);
      center = new THREE.Vector3(w.x, this.rig.top, w.z);
      U = new THREE.Vector3(Math.cos(r), 0, -Math.sin(r));
      V = new THREE.Vector3(Math.sin(r), 0, Math.cos(r));
      lx = host.chain.x;
      lz = host.chain.z;
      lrot = m.anchor ? host.chain.yaw : host.chain.hinges[m.i] ?? 0;
    } else if (d.kind === 'speaker' && this.rig?.isDesk) {
      const sp = this.speakerOf();
      if (!sp) return false;
      kind = 'spk';
      const r = THREE.MathUtils.degToRad(this.rig.host.rot);
      plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -sp.y);
      const w = toWorld(this.rig.host, sp.x, sp.z);
      center = new THREE.Vector3(w.x, sp.y, w.z);
      U = new THREE.Vector3(Math.cos(r), 0, -Math.sin(r));
      V = new THREE.Vector3(Math.sin(r), 0, Math.cos(r));
      lx = sp.x;
      lz = sp.z;
      lrot = ((this.s.selSide ?? -1) < 0 ? it.spLr : it.spRr) ?? 0;
    } else if (isDeskAcc(it) && this.rig) {
      kind = 'desk';
      const a = this.rig.acc.find((x) => x.uid === it.uid);
      if (!a) return false;
      const r = THREE.MathUtils.degToRad(this.rig.host.rot);
      plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -a.y);
      const w = toWorld(this.rig.host, a.x, a.z);
      center = new THREE.Vector3(w.x, a.y, w.z);
      U = new THREE.Vector3(Math.cos(r), 0, -Math.sin(r));
      V = new THREE.Vector3(Math.sin(r), 0, Math.cos(r));
      // Arranca desde donde está (aunque lo haya puesto la regla ergonómica).
      // Parte de la posición real (ya limitada al tablero), aunque la guardada se haya pasado del borde.
      lx = a.x;
      lz = a.z;
      lrot = it.lrot ?? deg(a.yaw);
      if (h === 'xz' && it.lx == null) Object.assign(it, { lx, lz });
    } else if (d.mount === 'wall' && d.kind !== 'led' && d.kind !== 'molding') {
      kind = 'wall';
      const fr = wallFrame(R, it.wall ?? 'back');
      const n = new THREE.Vector3(fr.n.x, 0, fr.n.z);
      plane = new THREE.Plane(n, -(fr.o.x * fr.n.x + fr.o.z * fr.n.z));
      U = new THREE.Vector3(fr.u.x, 0, fr.u.z);
      V = new THREE.Vector3(0, 1, 0);
      center = new THREE.Vector3();
      if (!isPanel(d) && !isDecor(d) && h !== 'w') h = 'w';
      if (isDecor(d) && 'LRTB'.includes(h) && h.length === 1) h = 'wv';
    } else return false;
    const p0 = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(plane, p0)) return false;
    // Paneles: se arrastran las medidas sin el recorte del boiserie (el recorte se aplica en vivo).
    const box = isPanel(d) ? panelRaw(this.s, it) : isDecor(d) ? wallBox(this.s, it) : { pw: it.len ?? 0.8, ph: 0, y0: 0 };
    this.drag = {
      h, it, kind, plane, p0, center, U, V,
      a0: Math.atan2(-(p0.z - center.z), p0.x - center.x),
      start: { x: it.x, z: it.z, rot: it.rot, w: it.w ?? 0, y: box.y0, pw: box.pw, ph: box.ph, lx, lz, lrot },
      moved: false,
    };
    return true;
  }

  /** Aplica el arrastre de la agarradera con imán (5 cm y 15°, o 1 cm y 1° sin imán; 1 cm sobre el escritorio). */
  private moveHandle(e: PointerEvent) {
    this.shadowsDirty = true;
    const dr = this.drag;
    if (!dr) return;
    this.setPtr(e);
    const p = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(dr.plane, p)) return;
    const dv3 = p.clone().sub(dr.p0);
    if (!dr.moved && dv3.length() < 0.004) return;
    dr.moved = true;
    const { it, start: s0, h } = dr;
    const snap = this.s.snap;
    const step = dr.kind === 'desk' || dr.kind === 'spk' || dr.kind === 'mon' ? 0.01 : snap ? 0.05 : 0.01;
    const sn = (v: number) => snapTo(v, step);
    const du = sn(dv3.dot(dr.U));
    const dv = sn(dv3.dot(dr.V));
    const cmTxt = (m: number) => `${m >= 0 ? '+' : '−'}${Math.round(Math.abs(m) * 100)} cm`;
    let tip = '';
    if (h === 'rot') {
      const a = Math.atan2(-(p.z - dr.center.z), p.x - dr.center.x);
      let dd = deg(a - dr.a0);
      dd = snapTo(dd, snap ? 15 : 1);
      if (dr.kind === 'floor') { setRotation(this.s, it, s0.rot + dd); tip = `${Math.round(it.rot)}°`; }
      else if (dr.kind === 'mon') {
        // Ancla: gira toda la cadena. Lateral: su bisagra, de 5° en 5° con imán.
        const m = this.monitorOf(it);
        const host = this.rig?.host;
        if (m && host?.chain) {
          const da = snapTo(deg(a - dr.a0), snap ? 5 : 1);
          if (m.anchor) { host.chain.yaw = s0.lrot + da; tip = `${Math.round(host.chain.yaw)}°`; }
          else { setHinge(this.s, m.i, s0.lrot + (m.i > (this.rig?.anchor ?? 0) ? -da : da)); tip = `bisagra ${Math.round(host.chain.hinges[m.i])}°`; }
        }
      }
      else if (dr.kind === 'spk') {
        // Giro respecto a la dirección del oído; con imán vuelve a 0° (apuntando al oído).
        const v = ((((s0.lrot + dd) % 360) + 540) % 360) - 180;
        if ((this.s.selSide ?? -1) < 0) it.spLr = v; else it.spRr = v;
        tip = Math.round(v) === 0 ? 'hacia el oído' : `${Math.round(v)}° del oído`;
      }
      else { it.lrot = norm360(s0.lrot + dd); Object.assign(it, { lx: it.lx ?? s0.lx, lz: it.lz ?? s0.lz }); tip = `${Math.round(it.lrot)}°`; }
    } else if (dr.kind === 'floor') {
      const mu = h === 'z' ? 0 : du;
      const mv = h === 'x' ? 0 : dv;
      it.x = s0.x + dr.U.x * mu + dr.V.x * mv;
      it.z = s0.z + dr.U.z * mu + dr.V.z * mv;
      // Movimiento libre: el borde de la huella queda a múltiplos de 5 cm de los muros.
      if (h === 'xz') this.snapItem(it);
      clampIn(this.s, it);
      tip = h === 'x' ? cmTxt(mu) : h === 'z' ? cmTxt(mv) : `${cmTxt(mu)} · ${cmTxt(mv)}`;
    } else if (dr.kind === 'mon') {
      const mu = h === 'z' ? 0 : du;
      const mv = h === 'x' ? 0 : dv;
      moveChain(this.s, s0.lx + mu, s0.lz + mv);
      tip = h === 'x' ? cmTxt(mu) : h === 'z' ? cmTxt(mv) : `${cmTxt(mu)} · ${cmTxt(mv)}`;
    } else if (dr.kind === 'spk') {
      const mu = h === 'z' ? 0 : du;
      const mv = h === 'x' ? 0 : dv;
      const D = this.rig?.hd.dims ?? [9, 9, 1];
      const p: [number, number] = [THREE.MathUtils.clamp(s0.lx + mu, -D[0] / 2, D[0] / 2), THREE.MathUtils.clamp(s0.lz + mv, -D[1] / 2, D[1] / 2)];
      if ((this.s.selSide ?? -1) < 0) it.spL = p; else it.spR = p;
      tip = h === 'x' ? cmTxt(mu) : h === 'z' ? cmTxt(mv) : `${cmTxt(mu)} · ${cmTxt(mv)}`;
    } else if (dr.kind === 'desk') {
      const mu = h === 'z' ? 0 : du;
      const mv = h === 'x' ? 0 : dv;
      // Limitado al tablero (sin contar el giro: el cálculo final lo ajusta exacto).
      const a = this.rig?.acc.find((x) => x.uid === it.uid);
      const D = this.rig?.hd.dims ?? [9, 9, 1];
      const hw = (a?.w ?? 0) / 2, hd = (a?.dp ?? 0) / 2;
      it.lx = THREE.MathUtils.clamp(s0.lx + mu, -D[0] / 2 + hw, D[0] / 2 - hw);
      it.lz = THREE.MathUtils.clamp(s0.lz + mv, -D[1] / 2 + hd, D[1] / 2 - hd);
      tip = h === 'x' ? cmTxt(mu) : h === 'z' ? cmTxt(mv) : `${cmTxt(mu)} · ${cmTxt(mv)}`;
    } else {
      const d = product(it.id);
      if (isDecor(d)) {
        // Decoración: se mueve a lo largo y en altura, sin recortarse.
        if (h === 'v' || h === 'wv') { it.y = s0.y + dv; it.y = wallBox(this.s, it).y0; }
        if (h === 'w' || h === 'wv') it.w = clampAlong(this.s, it, s0.w + du, s0.pw);
        tip = h === 'w' ? cmTxt(du) : `a ${Math.round((wallBox(this.s, it).y0 + s0.ph / 2) * 100)} cm del piso (centro)`;
      } else if (!isPanel(d)) {
        it.w = clampAlong(this.s, it, s0.w + du, it.len ?? s0.pw);
        tip = cmTxt(du);
      } else {
        let { w, y, pw, ph } = { w: s0.w, y: s0.y, pw: s0.pw, ph: s0.ph };
        if (h === 'w' || h === 'wv') w += du;
        if (h === 'v' || h === 'wv') y += dv;
        if (h === 'R') { pw = s0.pw + du; w = s0.w + du / 2; }
        if (h === 'L') { pw = s0.pw - du; w = s0.w + du / 2; }
        if (h === 'T') ph = s0.ph + dv;
        if (h === 'B') { ph = s0.ph - dv; y = s0.y + dv; }
        Object.assign(it, { pw, ph, y });
        // Se guarda lo que realmente cabe en el muro (sin el recorte del boiserie).
        const b = panelRaw(this.s, it);
        if (h === 'L' || h === 'R') w = s0.w + ((h === 'R' ? 1 : -1) * (b.pw - s0.pw)) / 2;
        if (h === 'B') it.y = s0.y + (s0.ph - b.ph);
        Object.assign(it, { pw: b.pw, ph: b.ph, y: panelRaw(this.s, it).y0 });
        it.w = clampAlong(this.s, it, w, b.pw);
        const v = panelBox(this.s, it);
        tip = h === 'L' || h === 'R' || h === 'T' || h === 'B' ? `${Math.round(v.pw * 100)} × ${Math.round(v.ph * 100)} cm` : `a ${Math.round(v.y0 * 100)} cm del piso`;
        if (v.cut) tip += ' · recortado por el boiserie';
      }
    }
    this.showTip(e, tip);
    if (dr.kind === 'floor') {
      // Rápido: solo mueve el grupo y el manipulador; el resto se recalcula al soltar.
      const grp = this.topGroup(it.uid);
      // Sube o baja si pasa sobre un mueble (el PC al escritorio, la impresora a la cajonera…).
      const ceil = product(it.id).mount === 'ceiling';
      const ey = this.rig?.host === it || ceil ? 0 : elevOf(this.s, it);
      grp?.position.set(it.x, ey, it.z);
      if (grp) grp.rotation.y = THREE.MathUtils.degToRad(it.rot);
      if (this.gizmo) { this.gizmo.position.set(it.x, ceil ? this.s.room.h - 0.05 : ey + 0.012, it.z); this.gizmo.rotation.y = THREE.MathUtils.degToRad(it.rot); }
      this.selHelper?.update();
      this.dirty = true;
    } else {
      const now = performance.now();
      if (now - this.liveT > 120) { this.liveT = now; this.ev.live(); }
    }
  }

  private showTip(e: PointerEvent, t: string) {
    if (!t) return;
    const r = this.el.getBoundingClientRect();
    this.tip.textContent = t;
    this.tip.hidden = false;
    this.tip.style.left = `${e.clientX - r.left + 16}px`;
    this.tip.style.top = `${e.clientY - r.top - 34}px`;
  }

  private setPtr(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ptr, this.camera);
  }

  private pick(): number | null {
    for (const h of this.ray.intersectObject(this.itemG, true)) {
      if (!shown(h.object)) continue;
      if (!(h.object as THREE.Mesh).isMesh && !(h.object as THREE.InstancedMesh).isInstancedMesh) continue;
      let o: THREE.Object3D | null = h.object;
      let side: -1 | 1 | undefined;
      let panel: number | undefined;
      while (o && o.userData.uid == null) { if (o.userData.side) side = o.userData.side; if (o.userData.panel != null) panel = o.userData.panel; o = o.parent; }
      if (o) {
        // Pantallas: recuerda cuál de la cadena se tocó.
        if (panel != null && panel !== this.s.selPanel) { this.s.selPanel = panel; if (o.userData.uid === this.s.sel) this.updateSelection(); }
        // Parlantes: recuerda cuál del par se tocó.
        if (side && side !== this.s.selSide) { this.s.selSide = side; if (o.userData.uid === this.s.sel) this.updateSelection(); }
        return o.userData.uid as number;
      }
    }
    return null;
  }

  /** Superficie del cuarto bajo el puntero (piso, techo o muro visible), para cambiar su acabado. */
  private pickSurface(): 'floor' | 'ceiling' | 'back' | 'left' | 'right' | 'front' | null {
    for (const h of this.ray.intersectObject(this.roomG, true)) {
      if (!shown(h.object)) continue;
      for (let o: THREE.Object3D | null = h.object; o; o = o.parent) {
        if (o.userData.surface) return o.userData.surface;
        if (o.userData.wall) return o.userData.wall;
      }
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

    /** Arrastrar el objeto mismo: libre en su plano (piso, tablero o muro). */
    const startObjectDrag = (e: PointerEvent, uid: number): boolean => {
      const it = this.s.items.find((i) => i.uid === uid);
      if (!it) return false;
      const d = product(it.id);
      const ok = onPlan(it) || d.mount === 'ceiling' || isDeskAcc(it) || ((d.kind === 'speaker' || d.kind === 'monitor') && !!this.rig?.isDesk) || (d.mount === 'wall' && d.kind !== 'led' && d.kind !== 'molding');
      if (!ok || !this.startHandle(d.mount === 'wall' ? 'wv' : 'xz', it)) return false;
      capture(e.pointerId);
      return true;
    };
    /** Agarradera del manipulador bajo el puntero: tiene prioridad sobre todo lo demás. */
    const startGizmo = (e: PointerEvent): boolean => {
      this.setPtr(e);
      const h = this.pickHandle();
      const it = this.s.items.find((i) => i.uid === this.s.sel);
      if (!h || !it || !this.startHandle(h, it)) return false;
      capture(e.pointerId);
      buzz(6);
      return true;
    };

    cv.addEventListener('pointerdown', (e) => {
      if (this.view === 'walk') {
        // Recorrer con edición (como D5): el manipulador y el objeto bajo el puntero se arrastran;
        // en vacío o con clic derecho se mira alrededor; un clic sin arrastre selecciona.
        const startLook = () => { if (!this.walk.look) { this.walk.look = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }; capture(e.pointerId); } };
        if (e.pointerType === 'mouse' && e.button === 2) { startLook(); return; }
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (startGizmo(e)) return;
        this.setPtr(e);
        this.downAt = [e.clientX, e.clientY];
        const uid = this.pick();
        // Con el dedo solo se arrastra lo que ya está seleccionado (así mirar no mueve muebles).
        const grab = uid != null && (e.pointerType === 'mouse' || uid === this.s.sel);
        if (grab) {
          if (uid !== this.s.sel) { this.ev.select(uid); buzz(); }
          if (startObjectDrag(e, uid)) return;
        }
        startLook();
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
        if (startGizmo(e)) return;
        this.setPtr(e);
        this.downAt = [e.clientX, e.clientY];
        // Un dedo sobre el objeto ya seleccionado lo mueve; en cualquier otro lugar orbita.
        const uid = this.pick();
        if (uid != null && uid === this.s.sel && startObjectDrag(e, uid)) return;
        startGesture(e, rotateKind());
        return;
      }
      // Ratón (estilo D5): izquierdo selecciona, derecho orbita, central desplaza.
      if (e.button === 2) { this.rightDown = true; startGesture(e, rotateKind()); return; }
      if (e.button === 1) { e.preventDefault(); startGesture(e, 'pan'); return; }
      if (e.button !== 0) return;
      if (startGizmo(e)) return;
      this.setPtr(e);
      this.downAt = [e.clientX, e.clientY];
      const uid = this.pick();
      if (uid == null) return;
      if (uid !== this.s.sel) { this.ev.select(uid); buzz(); }
      startObjectDrag(e, uid);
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
        this.lqUntil = performance.now() + 120;
        this.dirty = true;
        return;
      }
      if (this.drag) this.moveHandle(e);
    });

    const endDrag = () => {
      if (!this.drag) return false;
      const moved = this.drag.moved;
      this.drag = null;
      this.tip.hidden = true;
      if (moved) this.ev.moved();
      return true;
    };

    cv.addEventListener('pointerup', (e) => {
      const lk = this.walk.look;
      if (this.view === 'walk' && lk && lk.id === e.pointerId) {
        this.walk.look = null;
        this.downAt = null;
        if (!lk.moved) {
          this.setPtr(e);
          const uid = this.pick();
          if (uid != null) { if (uid !== this.s.sel) { this.ev.select(uid); buzz(); } }
          // Clic en el piso, un muro o el techo: su ficha de acabados, igual que en 3D.
          else this.ev.surface(this.pickSurface());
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
        if (this.pick() == null) this.ev.surface(this.pickSurface());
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
      if (this.view === 'walk') {
        // Rueda en Recorrer: velocidad de desplazamiento (como en D5).
        const steps = THREE.MathUtils.clamp(-e.deltaY / (e.deltaMode === 1 ? 3 : 100), -3, 3);
        this.walkSpeed = Math.round(Math.max(0.25, Math.min(4, this.walkSpeed * Math.pow(1.25, steps))) * 100) / 100;
        this.showSpeed();
        return;
      }
      if (this.rightDown) { this.flySpeed = Math.max(0.3, Math.min(8, this.flySpeed * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); return; }
      this.tween = null;
      this.setPtr(e as unknown as PointerEvent);
      const hit = this.hitPoint();
      const steps = THREE.MathUtils.clamp(-e.deltaY / (e.deltaMode === 1 ? 3 : 100), -3, 3);
      dolly(this.camera, this.ray.ray.direction.clone(), hit.d, steps);
      if (this.view === 'eye') this.view = 'iso';
      // La rueda llega en ráfagas: se sigue en modo liviano hasta que pare.
      this.lqUntil = performance.now() + 220;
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
    if (uid == null) this.ev.surface(this.pickSurface());
    else if (uid !== this.s.sel) { this.ev.select(uid); buzz(); }
    if (dbl && uid != null) this.focus(uid);
  }
}
