import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CAM_MIN_Y, dolly, look, lookQuat, metersPerPixel, orbit, pan, pitchOf } from './nav';

function cam(pos: [number, number, number], target: [number, number, number]) {
  const c = new THREE.PerspectiveCamera(40, 1.5, 0.03, 80);
  c.position.set(...pos);
  c.quaternion.copy(lookQuat(c.position, new THREE.Vector3(...target)));
  c.updateMatrixWorld();
  return c;
}

/** Posición del punto en pantalla (coordenadas normalizadas). */
const screen = (c: THREE.Camera, p: THREE.Vector3) => p.clone().project(c);

describe('navegación tipo D5', () => {
  it('orbitar deja el punto agarrado en el mismo lugar de la pantalla', () => {
    const c = cam([4, 3, 4], [0, 0.7, 0]);
    const pivot = new THREE.Vector3(0.6, 0.75, -0.3);
    const before = screen(c, pivot);
    orbit(c, pivot, 0.7, -0.2);
    const after = screen(c, pivot);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
    expect(c.position.distanceTo(pivot)).toBeCloseTo(new THREE.Vector3(4, 3, 4).distanceTo(pivot), 6);
  });
  it('la cámara no se inclina sobre su eje al orbitar', () => {
    const c = cam([4, 3, 4], [0, 0.7, 0]);
    orbit(c, new THREE.Vector3(), 1.1, 0.3);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(c.quaternion);
    expect(right.y).toBeCloseTo(0, 9);
  });
  it('orbitar no lleva la cámara bajo el piso', () => {
    const c = cam([3, 0.5, 3], [0, 0.4, 0]);
    for (let i = 0; i < 20; i++) orbit(c, new THREE.Vector3(0, 0.4, 0), 0, 0.2);
    expect(c.position.y).toBeGreaterThanOrEqual(CAM_MIN_Y - 1e-9);
  });
  it('mirar alrededor no mueve la cámara y limita la inclinación', () => {
    const c = cam([1, 1.6, 1], [0, 1.6, 0]);
    const p = c.position.clone();
    look(c, 0.4, 3);
    expect(c.position.distanceTo(p)).toBe(0);
    expect(pitchOf(c)).toBeLessThan(Math.PI / 2);
  });
  it('desplazar mueve el punto agarrado lo mismo que el cursor', () => {
    const c = cam([0, 1.5, 5], [0, 1.5, 0]);
    const H = 800;
    const depth = 5;
    const p = new THREE.Vector3(0, 1.5, 0);
    const a = screen(c, p);
    pan(c, 100, 0, depth, H);
    const b = screen(c, p);
    // En pantalla x normalizada abarca el ancho (alto × aspecto): 100 px a la derecha.
    expect(((b.x - a.x) * H * c.aspect) / 2).toBeCloseTo(100, 3);
    // La cámara se corre a la izquierda lo que equivalen 100 px a esa profundidad.
    expect(metersPerPixel(c, depth, H) * 100).toBeCloseTo(-c.position.x, 6);
  });
  it('acercar avanza una fracción de la distancia y no se frena lejos del objeto', () => {
    const c = cam([0, 1.5, 6], [0, 1.5, 0]);
    const dir = new THREE.Vector3(0, 0, -1);
    let d = 6;
    for (let i = 0; i < 40; i++) { const z0 = c.position.z; dolly(c, dir, d, 1); d -= z0 - c.position.z; }
    expect(d).toBeLessThan(0.11);
    expect(d).toBeGreaterThanOrEqual(0.1 - 1e-9);
  });
  it('alejar no tiene tope', () => {
    const c = cam([0, 1.5, 2], [0, 1.5, 0]);
    dolly(c, new THREE.Vector3(0, 0, -1), 2, -3);
    expect(c.position.z).toBeGreaterThan(2);
  });
});
