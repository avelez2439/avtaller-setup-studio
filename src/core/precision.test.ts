import { describe, expect, it } from 'vitest';
import { addItem, collides, distTo, inside, newState, setPosition, setRotation, walkable, walkStart, walkStep, wallGaps, WALK_R } from './layout';
import { corners, overlap, toLocal, toWorld } from './geometry';
import { computeRig, panelSize, panelSpan, ANTHRO } from './rig';
import { reverbBands } from './acoustics';
import { workLux } from './lighting';
import { analyze } from './rules';
import { product } from '../data/catalog';

describe('geometría', () => {
  it('toWorld y toLocal son inversas', () => {
    const o = { x: 0.4, z: -0.7, rot: 37 };
    const w = toWorld(o, 0.3, 0.2);
    const l = toLocal(o, w.x, w.z);
    expect(l.x).toBeCloseTo(0.3, 9);
    expect(l.z).toBeCloseTo(0.2, 9);
  });
  it('rot 90 lleva el frente (+z) a +x', () => {
    const p = toWorld({ x: 0, z: 0, rot: 90 }, 0, 1);
    expect(p.x).toBeCloseTo(1, 9);
    expect(p.z).toBeCloseTo(0, 9);
  });
  it('dos rectángulos girados 45° que solo se tocan en cajas envolventes no chocan', () => {
    const a = corners({ x: 0, z: 0, rot: 45 }, 0.5, 0.05);
    const b = corners({ x: 0.75, z: -0.75, rot: 45 }, 0.5, 0.05);
    expect(overlap(a, b)).toBe(false);
    // Desplazado a lo largo de su eje largo: sí se traslapa.
    const c = corners({ x: 0.2, z: -0.2, rot: 45 }, 0.5, 0.05);
    expect(overlap(a, c)).toBe(true);
    // Desplazado 28 cm en su normal, más que su espesor: no se traslapa.
    const e = corners({ x: 0.2, z: 0.2, rot: 45 }, 0.5, 0.05);
    expect(overlap(a, e)).toBe(false);
  });
});

describe('ubicación precisa', () => {
  it('posición por distancia a muros', () => {
    const s = newState();
    const d = addItem(s, 'desk-avt');
    setRotation(s, d, 0);
    setPosition(s, d, 1.2, 1.0);
    const g = wallGaps(s, d);
    expect(g.left).toBeCloseTo(1.2 - 0.8, 6);
    expect(g.back).toBeCloseTo(1.0 - 0.375, 6);
  });
  it('un escritorio girado 30° queda dentro y sin choque', () => {
    const s = newState();
    const d = addItem(s, 'desk-avt');
    setRotation(s, d, 30);
    expect(inside(s, d)).toBe(true);
    expect(collides(s, d)).toBe(false);
  });
});

describe('ergonomía', () => {
  it('escritorio elevable se ajusta a la estatura', () => {
    const s = newState();
    s.stature = 180;
    addItem(s, 'desk-uplift');
    addItem(s, 'ch-aeron');
    addItem(s, 'mon-27');
    addItem(s, 'arm-ergotron');
    const r = computeRig(s)!;
    const ideal = (ANTHRO.popliteal + ANTHRO.elbowSeated) * 1.8;
    expect(r.top).toBeCloseTo(ideal, 6);
    // Con brazo, el borde superior queda 3 cm bajo el ojo.
    expect(r.topVsEye).toBeCloseTo(-0.03, 3);
    expect(r.dist).toBeCloseTo(0.65, 3);
  });
  it('escritorio fijo de 74 cm es alto para 160 cm de estatura', () => {
    const s = newState();
    s.stature = 160;
    addItem(s, 'desk-avt');
    addItem(s, 'ch-marsail');
    const rule = analyze(s).rules.find((x) => x.key === 'ergo-desk');
    expect(rule?.status).toBe('warn');
  });
  it('triple pantalla en arco: FOV igual a la suma de los ángulos de cada panel', () => {
    const s = newState();
    addItem(s, 'cock-avt');
    addItem(s, 'mon-triple');
    const r = computeRig(s)!;
    expect(r.panels).toHaveLength(3);
    const one = (panelSpan(product('mon-triple'), r.dist) * 180) / Math.PI;
    expect(r.fov).toBeCloseTo(one * 3, 6);
    // Cada panel mira al ojo: su centro está a la distancia dist del ojo.
    r.panels.forEach((p) => expect(Math.hypot(p.x - r.eye.x, p.z - r.eye.z)).toBeCloseTo(r.dist, 6));
  });
  it('una pantalla curva ocupa más ángulo que una plana del mismo ancho', () => {
    const curved = product('mon-34');
    const flat = { ...curved, curve: undefined };
    expect(panelSpan(curved, 0.7)).toBeGreaterThan(panelSpan(flat, 0.7));
    expect(panelSize(curved).w).toBeCloseTo(0.797, 2);
  });
});

describe('acústica y luz', () => {
  it('los paneles bajan más la reverberación en medios que en graves', () => {
    const s = newState();
    const before = reverbBands(s);
    addItem(s, 'acu-avt');
    const after = reverbBands(s);
    const dropLow = before[0] - after[0];
    const dropMid = before[3] - after[3];
    expect(dropMid).toBeGreaterThan(dropLow);
  });
  it('el panel cenital da más luz justo debajo que en una esquina', () => {
    const s = newState();
    addItem(s, 'ceil-led');
    const center = workLux(s, null).direct;
    const d = addItem(s, 'desk-avt');
    setPosition(s, d, 0.9, 0.5);
    const r = computeRig(s);
    const corner = workLux(s, r).direct;
    expect(center).toBeGreaterThan(corner);
  });
});

describe('recorrido en primera persona', () => {
  it('no se camina a través de muros ni muebles, pero sí sobre el tapete', () => {
    const s = newState();
    const desk = addItem(s, 'desk-avt');
    const rug = addItem(s, 'rug');
    expect(walkable(s, s.room.w / 2 - WALK_R / 2, 0)).toBe(false);
    expect(walkable(s, desk.x, desk.z)).toBe(false);
    expect(walkable(s, rug.x, rug.z + 0.6)).toBe(true);
  });
  it('choca contra el escritorio y se desliza a lo largo de él', () => {
    const s = newState();
    const desk = addItem(s, 'desk-avt');
    const D = product('desk-avt').dims!;
    const x0 = desk.x + 0.1;
    const z0 = desk.z + D[1] / 2 + WALK_R + 0.05;
    // Empuje en diagonal hacia el escritorio: no lo atraviesa pero avanza en x.
    const p = walkStep(s, x0, z0, 0.1, -0.2);
    expect(p.z).toBeCloseTo(z0, 9);
    expect(p.x).toBeCloseTo(x0 + 0.1, 9);
    expect(distTo(desk, p.x, p.z)).toBeGreaterThanOrEqual(WALK_R - 1e-9);
  });
  it('el punto de partida siempre es caminable', () => {
    const s = newState();
    ['desk-avt', 'lib-avt', 'rug', 'ch-aeron', 'kallax'].forEach((id) => addItem(s, id));
    const p = walkStart(s);
    expect(walkable(s, p.x, p.z)).toBe(true);
  });
});

