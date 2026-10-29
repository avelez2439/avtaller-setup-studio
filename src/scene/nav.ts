import * as THREE from 'three';

/**
 * Navegación de cámara al estilo D5 Render:
 * - orbitar alrededor del punto que se toca (no de un centro fijo),
 * - mirar alrededor sin moverse (vuelo y vista del usuario),
 * - desplazar arrastrando el punto agarrado bajo el cursor,
 * - acercar hacia el cursor sin tope: el paso es proporcional a la distancia.
 * La cámara nunca gira sobre su eje (sin alabeo).
 */
const Y = new THREE.Vector3(0, 1, 0);
const PITCH_MAX = THREE.MathUtils.degToRad(88);
/** Altura mínima de la cámara sobre el piso (m). */
export const CAM_MIN_Y = 0.12;

/** Inclinación actual de la mirada (rad, positivo hacia arriba). */
export function pitchOf(cam: THREE.Camera): number {
  const f = new THREE.Vector3();
  cam.getWorldDirection(f);
  return Math.asin(THREE.MathUtils.clamp(f.y, -1, 1));
}

function rightOf(cam: THREE.Camera): THREE.Vector3 {
  return new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
}

/** Gira la mirada sin mover la cámara. dYaw > 0 gira a la izquierda; dPitch > 0 mira hacia arriba. */
export function look(cam: THREE.Camera, dYaw: number, dPitch: number): void {
  const p = pitchOf(cam);
  const dp = THREE.MathUtils.clamp(p + dPitch, -PITCH_MAX, PITCH_MAX) - p;
  cam.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(Y, dYaw));
  cam.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(rightOf(cam), dp));
  cam.updateMatrixWorld();
}

/**
 * Orbita alrededor de un punto fijo del mundo: la cámara y su mirada giran juntas,
 * así el punto queda en el mismo lugar de la pantalla. No deja bajar la cámara del piso.
 */
export function orbit(cam: THREE.Camera, pivot: THREE.Vector3, dYaw: number, dPitch: number): void {
  const off = cam.position.clone().sub(pivot);
  const qy = new THREE.Quaternion().setFromAxisAngle(Y, dYaw);
  off.applyQuaternion(qy);
  cam.quaternion.premultiply(qy);
  const p = pitchOf(cam);
  let dp = THREE.MathUtils.clamp(p + dPitch, -PITCH_MAX, PITCH_MAX) - p;
  const qr = new THREE.Quaternion().setFromAxisAngle(rightOf(cam), dp);
  const off2 = off.clone().applyQuaternion(qr);
  if (pivot.y + off2.y < CAM_MIN_Y && dp > 0) dp = 0;
  if (dp) { off.copy(off2); cam.quaternion.premultiply(qr); }
  cam.position.copy(pivot).add(off);
  cam.updateMatrixWorld();
}

/** Metros que representa un píxel a una profundidad dada (cámara en perspectiva). */
export function metersPerPixel(cam: THREE.PerspectiveCamera, depth: number, viewH: number): number {
  return (2 * depth * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) / viewH;
}

/** Desplaza la cámara en su plano: el punto a esa profundidad sigue al cursor (dx, dy en píxeles). */
export function pan(cam: THREE.PerspectiveCamera, dx: number, dy: number, depth: number, viewH: number): void {
  const k = metersPerPixel(cam, Math.max(0.2, depth), viewH);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  cam.position.addScaledVector(rightOf(cam), -dx * k).addScaledVector(up, dy * k);
  cam.position.y = Math.max(CAM_MIN_Y, cam.position.y);
  cam.updateMatrixWorld();
}

/**
 * Acerca (steps > 0) o aleja la cámara a lo largo del rayo del cursor.
 * Cada paso recorre 18 % de la distancia al punto apuntado, con un mínimo de 6 cm,
 * así nunca se queda frenada antes de llegar.
 */
export function dolly(cam: THREE.Camera, dir: THREE.Vector3, dist: number, steps: number): void {
  const step = Math.max(0.06, dist * 0.18) * steps;
  // Acercando, no pasa de 10 cm antes del punto apuntado.
  const move = steps > 0 ? Math.min(step, Math.max(0, dist - 0.1)) : step;
  cam.position.addScaledVector(dir, move);
  cam.position.y = Math.max(CAM_MIN_Y, cam.position.y);
  cam.updateMatrixWorld();
}

/** Orientación de una cámara en `from` mirando hacia `to`, sin alabeo. */
export function lookQuat(from: THREE.Vector3, to: THREE.Vector3): THREE.Quaternion {
  const d = to.clone().sub(from);
  if (Math.hypot(d.x, d.z) < 1e-6) {
    // Mirando recto hacia abajo: la parte de arriba de la pantalla es −z.
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0, 'YXZ'));
  }
  const yaw = Math.atan2(-d.x, -d.z);
  const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
}

/** Distancia de la cámara para que una esfera de radio r llene la vista. */
export function frameDistance(cam: THREE.PerspectiveCamera, r: number): number {
  const vf = THREE.MathUtils.degToRad(cam.fov) / 2;
  const hf = Math.atan(Math.tan(vf) * Math.min(1, cam.aspect));
  return (r / Math.sin(Math.min(vf, hf))) * 1.15;
}

/** Transición suave de pose y campo visual. */
export interface Tween {
  p0: THREE.Vector3; p1: THREE.Vector3;
  q0: THREE.Quaternion; q1: THREE.Quaternion;
  f0: number; f1: number;
  t0: number; ms: number;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Aplica la transición en el instante `now`; devuelve true si ya terminó. */
export function stepTween(cam: THREE.PerspectiveCamera, tw: Tween, now: number): boolean {
  const t = Math.min(1, (now - tw.t0) / tw.ms);
  const k = ease(t);
  cam.position.lerpVectors(tw.p0, tw.p1, k);
  cam.quaternion.slerpQuaternions(tw.q0, tw.q1, k);
  cam.fov = tw.f0 + (tw.f1 - tw.f0) * k;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  return t >= 1;
}
