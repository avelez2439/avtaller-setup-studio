import { describe, expect, it } from 'vitest';
import { CATALOG } from '../data/catalog';
import { PRESETS } from '../data/styles';
import { addItem, collides, footprint, inside, loadPreset, newState, rotateItem } from './layout';
import { analyze, budget, fovDeg, K, reverb, screenWidth } from './rules';
import { computeRig, ERGO } from './rig';
import { deskLampLux, DESK_LAMP_BEAM, workLux } from './lighting';
import { finishesOf, styleOf } from '../data/styles';
import { product } from '../data/catalog';
import type { Profile } from './types';

const rule = (s: ReturnType<typeof newState>, key: string) => analyze(s).rules.find((r) => r.key === key);

describe('catálogo', () => {
  it('tiene ids únicos', () => {
    const ids = CATALOG.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('los objetos de piso tienen medidas', () => {
    CATALOG.filter((p) => p.mount === 'floor').forEach((p) => expect(p.dims, p.id).toBeDefined());
  });
  it('los accesorios de escritorio tienen medidas', () => {
    const acc = ['keyboard', 'mouse', 'deskmat', 'desklamp', 'riser', 'backlight', 'charger', 'organizer', 'plant'];
    CATALOG.filter((p) => acc.includes(p.kind)).forEach((p) => expect(p.dims, p.id).toBeDefined());
  });
  it('los productos de marca externa sin fuente tienen precio estimado', () => {
    CATALOG.filter((p) => !p.source && p.brand !== 'AV Taller' && p.brand !== 'Cliente').forEach((p) => expect(p.est, p.id).toBe(true));
  });
  it('los presets solo usan productos existentes', () => {
    Object.values(PRESETS).forEach((p) => p.items.forEach((id) => expect(() => product(id)).not.toThrow()));
  });
});

describe('ubicación', () => {
  (['sim', 'gamer', 'office', 'studio'] as Profile[]).forEach((p) =>
    it(`el preset ${p} queda dentro del cuarto y sin choques`, () => {
      const s = newState();
      loadPreset(s, p);
      s.items.filter((i) => product(i.id).mount === 'floor').forEach((i) => {
        expect(inside(s, i), i.id).toBe(true);
        expect(collides(s, i), i.id).toBe(false);
      });
    }));
  it('rotar 90° intercambia ancho y fondo', () => {
    const s = newState();
    const d = addItem(s, 'desk-avt');
    const a = footprint(d);
    rotateItem(s, d);
    const b = footprint(d);
    expect(b.hw).toBeCloseTo(a.hd);
    expect(b.hd).toBeCloseTo(a.hw);
  });
});

describe('reglas', () => {
  it('ancho de pantalla 27" 16:9 ≈ 0,598 m', () => {
    expect(screenWidth(product('mon-27'))).toBeCloseTo(0.598, 2);
  });
  it('FOV triple 32" a 65 cm ≈ 3 × 57°', () => {
    // ancho 0,708 m → 2·atan(0,354 / 0,65) = 57,2°
    const f = fovDeg(product('mon-triple'));
    expect(f.perScreen).toBeCloseTo(57.2, 1);
    expect(f.total).toBeCloseTo(f.perScreen * 3, 5);
  });
  it('un cuarto vacío reverbera más que uno con paneles', () => {
    const s = newState();
    const bare = reverb(s);
    addItem(s, 'acu-avt');
    addItem(s, 'rug');
    expect(reverb(s)).toBeLessThan(bare);
  });
  it('bloquea una pantalla más pesada que el brazo', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    addItem(s, 'arm-huanuo');
    addItem(s, 'mon-49');
    expect(rule(s, 'arm-range')?.status).toBe('bad');
  });
  it('acepta un monitor de 27" en el brazo doble', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    addItem(s, 'arm-huanuo');
    addItem(s, 'mon-27');
    expect(rule(s, 'arm-range')?.status).toBe('ok');
  });
  it('advierte accesorios sin escritorio', () => {
    const s = newState();
    addItem(s, 'mon-27');
    expect(rule(s, 'load-nohost')?.status).toBe('bad');
  });
  it('pide soporte cuando el cockpit no lo trae', () => {
    const s = newState();
    addItem(s, 'cock-play');
    addItem(s, 'mon-27');
    expect(rule(s, 'load-stand')?.status).toBe('warn');
  });
  it('bloquea el circuito cuando el aire lo supera', () => {
    const s = newState();
    addItem(s, 'ac-split');
    addItem(s, 'tower');
    expect(rule(s, 'elec-circuit')?.status).toBe('bad');
  });
  it('pide UPS cuando hay torre', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    addItem(s, 'tower');
    expect(rule(s, 'elec-ups')?.status).toBe('warn');
    addItem(s, 'ups-apc');
    expect(rule(s, 'elec-ups')?.status).toBe('ok');
  });
  it('calcula la participación de AV Taller en el presupuesto', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    addItem(s, 'ch-marsail');
    const b = budget(s);
    expect(b.total).toBeCloseTo(1450 + 118.94);
    expect(b.avtShare).toBeCloseTo(1450 / (1450 + 118.94));
  });
});

/** Escritorio con silla y los accesorios indicados. */
function deskWith(desk: string, ...ids: string[]) {
  const s = newState();
  s.profile = 'studio';
  addItem(s, desk);
  addItem(s, 'ch-aeron');
  ids.forEach((id) => addItem(s, id));
  return s;
}

describe('accesorios de escritorio', () => {
  it('el teclado queda a 10 cm del borde y el mouse a su derecha sin traslaparse', () => {
    const s = deskWith('desk-avt', 'kb-mxkeys', 'ms-mx3s', 'mat-grove');
    const rig = computeRig(s)!;
    const kb = rig.acc.find((a) => a.d.kind === 'keyboard')!;
    const ms = rig.acc.find((a) => a.d.kind === 'mouse')!;
    const D = product('desk-avt').dims!;
    expect(D[1] / 2 - (kb.z + kb.dp / 2)).toBeCloseTo(ERGO.kbFromEdge, 6);
    expect(ms.x - ms.w / 2 - (kb.x + kb.w / 2)).toBeCloseTo(ERGO.mouseGap, 6);
    // Sobre el tapete: 3 mm más arriba que el tablero.
    expect(kb.y - rig.top).toBeCloseTo(0.003, 6);
  });
  it('con escritorio elevable la fila guía del teclado queda a la altura del codo', () => {
    const s = deskWith('desk-uplift', 'kb-q1max');
    const rig = computeRig(s)!;
    expect(rig.kbHomeY! - rig.elbowY).toBeCloseTo(0, 3);
    expect(rule(s, 'ergo-kb')?.status).toBe('ok');
  });
  it('con escritorio fijo la silla sube para compensar el teclado', () => {
    const a = computeRig(deskWith('desk-avt'))!;
    const b = computeRig(deskWith('desk-avt', 'kb-q1max'))!;
    expect(b.seatH).toBeGreaterThan(a.seatH);
    expect(b.kbHomeY! - b.elbowY).toBeCloseTo(0, 3);
  });
  it('con estatura baja la silla compensa el teclado y avisa si sale de su rango', () => {
    const s = deskWith('desk-avt', 'kb-q1max');
    s.stature = 150;
    const r = rule(s, 'ergo-kb');
    // La silla compensa dentro de su rango; fuera de él el teclado queda alto.
    const rig = computeRig(s)!;
    expect(rig.kbHomeY! - rig.elbowY).toBeCloseTo(0, 3);
    expect(r?.status).toBe('ok');
    expect(rule(s, 'ergo-seat')?.status).toBe('warn');
  });
  it('la repisa sube las pantallas y los parlantes', () => {
    const sin = computeRig(deskWith('desk-avt', 'mon-studio', 'spk-a2'))!;
    const con = computeRig(deskWith('desk-avt', 'mon-studio', 'spk-a2', 'riser-avt'))!;
    const rh = product('riser-avt').dims![2];
    expect(con.standY - con.top).toBeCloseTo(rh, 6);
    // El Studio Display no tiene ajuste de altura: la repisa lo sube exactamente su alto.
    expect(con.panels[0].y - sin.panels[0].y).toBeCloseTo(rh, 6);
    expect(con.speakers[0].y - sin.speakers[0].y).toBeCloseTo(rh, 6);
  });
  it('la repisa acerca el borde superior de la pantalla a los ojos', () => {
    const s1 = deskWith('desk-avt', 'mon-studio');
    const s2 = deskWith('desk-avt', 'mon-studio', 'riser-avt');
    expect(Math.abs(computeRig(s2)!.topVsEye)).toBeLessThan(Math.abs(computeRig(s1)!.topVsEye));
  });
  it('valida la carga de la repisa', () => {
    expect(rule(deskWith('desk-avt', 'mon-s9', 'riser-avt'), 'riser-load')?.status).toBe('ok');
  });
  it('el tapete cabe y se recorta al tablero', () => {
    const s = deskWith('desk-ergear', 'mat-oaky');
    expect(rule(s, 'mat-fit')?.status).toBe('ok');
    const mat = computeRig(s)!.acc.find((a) => a.d.kind === 'deskmat')!;
    expect(mat.w).toBeLessThanOrEqual(product('desk-ergear').dims![0] - 0.04 + 1e-9);
  });
  it('un paquete de dos barras Hue da dos luces detrás de la pantalla', () => {
    const rig = computeRig(deskWith('desk-avt', 'mon-s9', 'hue-play'))!;
    const bars = rig.acc.filter((a) => a.d.kind === 'backlight');
    expect(bars.length).toBe(2);
    expect(bars[0].x).toBeCloseTo(-bars[1].x, 6);
    bars.forEach((b) => expect(b.z).toBeLessThan(rig.panels[0].z));
  });
  it('la lámpara y la planta ocupan rincones distintos', () => {
    const rig = computeRig(deskWith('desk-avt', 'lamp-dyson', 'plant-desk', 'org-avt', 'chg-nomad'))!;
    const pos = rig.acc.map((a) => `${Math.sign(a.x)}|${Math.sign(a.z)}`);
    expect(new Set(pos).size).toBe(pos.length);
  });
});

describe('iluminación de escritorio', () => {
  it('bajo la cabeza de la lámpara E = I / h²', () => {
    const lm = 850;
    const H = 0.523;
    const I = lm / (2 * Math.PI * (1 - Math.cos(DESK_LAMP_BEAM)));
    const h = H * 0.85;
    // Punto a 0,3 m con alcance de 0,4 m: la cabeza queda encima.
    expect(deskLampLux(lm, H, 0.4, 0.3, 0)).toBeCloseTo(I / (h * h), 6);
  });
  it('fuera del haz la lámpara aporta poco', () => {
    expect(deskLampLux(850, 0.5, 0.1, 1.5, 0)).toBeLessThan(deskLampLux(850, 0.5, 0.1, 0.1, 0) * 0.05);
  });
  it('la lámpara de escritorio suma luz de tarea', () => {
    const s = deskWith('desk-avt', 'mon-s9', 'kb-mxkeys', 'lamp-dyson');
    expect(workLux(s, computeRig(s)).task).toBeGreaterThan(300);
  });
  it('si sobra luz por la luz de tarea, pide regularla en vez de advertir', () => {
    const s = deskWith('desk-avt', 'mon-s9', 'kb-mxkeys', 'bar-halo', 'ceil-led');
    const r = rule(s, 'lux')!;
    const L = workLux(s, computeRig(s));
    expect(L.total).toBeGreaterThan(K.lux.studio[1]);
    expect(r.status).toBe('ok');
    expect(r.detail).toMatch(/regula/);
  });
});

describe('acabados', () => {
  it('los acabados del usuario reemplazan los del estilo', () => {
    const s = newState();
    s.style = 'roble';
    expect(finishesOf(s).floor).toBe(styleOf('roble').floor);
    s.floor = 'travertine';
    s.accent = 'slats';
    const f = finishesOf(s);
    expect(f.floor).toBe('travertine');
    expect(f.accent).toBe('slats');
  });
  it('el muro de listones sobre fieltro baja la reverberación frente al pañete', () => {
    const s = newState();
    s.style = 'minimal';
    const plain = reverb(s);
    s.accent = 'slats';
    expect(reverb(s)).toBeLessThan(plain);
  });
  it('un piso claro sube la luz reflejada', () => {
    const s = newState();
    s.style = 'roble';
    addItem(s, 'ceil-led');
    const base = workLux(s, null).indirect;
    s.floor = 'travertine';
    expect(workLux(s, null).indirect).toBeGreaterThan(base);
  });
  it('cargar un perfil restablece los acabados del estilo', () => {
    const s = newState();
    s.floor = 'rubber';
    loadPreset(s, 'studio');
    expect(s.floor).toBeUndefined();
  });
});
