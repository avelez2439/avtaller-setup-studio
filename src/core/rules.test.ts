import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { isLight, isRgb, kelvinToHex, lumenFactor } from './color';
import { dayFactor, sunPosition, sunVector } from './sun';
import { CATALOG } from '../data/catalog';
import { PRESETS } from '../data/styles';
import { addItem, collides, footprint, inside, loadPreset, newState, rotateItem } from './layout';
import { analyze, budget, fovDeg, K, reverb, screenWidth } from './rules';
import { applyDesign, designOf, designParam, packDesign, unpackDesign, upsertSaved } from './share';
import { ANTHRO, BEZEL, computeRig, ERGO, setDeskHeight } from './rig';
import { moveChain, resetChain, setHinge, startChain, turnScreen } from './screens';
import { BOISERIE_CAP, BOISERIE_H, clampBoiserie, coverBox, CUSTOM_FIXED, wallPieces, DECOR_Y, itemPrice, panelBox, setPanelBase, SLAT_MODULE, wallBox, ZOCALO_H, zocaloRuns } from './walls';
import { canRotate, duplicateItem, headClash, outline, resetDeskAcc, setDeskSize, turnItem, wallGaps, wallToWall } from './layout';
import { freeSpot, rectsOverlap, replaceWith, rivalsOf, wallConflicts } from './coexist';
import { WOOD } from '../data/tones';
import { deskLampLux, DESK_LAMP_BEAM, roomReflectance, workLux } from './lighting';
import { finishesOf, FLOORS, styleOf, wallFinish } from '../data/styles';
import { product } from '../data/catalog';
import type { Profile } from './types';
import { exportName, inventoryCsv, itemInfo, readme, sceneInfo, uniqueNames } from './exportInfo';
import { crc32, zip } from './zip';
import { itemKeys, roomKey } from './sceneKeys';
import { chordAt, DRUMS, nextTrack, PROGRESSIONS, rng, sectionAt, trackBars, trackSeconds, type Track } from './lofi';
import { buildRenderPrompt, colorWord, modelOf, nearestRatio } from './renderPrompt';
import { LOOKS } from '../data/looks';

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
    const acc = ['keyboard', 'mouse', 'deskmat', 'desklamp', 'riser', 'backlight', 'charger', 'organizer', 'plant', 'gadget'];
    CATALOG.filter((p) => acc.includes(p.kind)).forEach((p) => expect(p.dims, p.id).toBeDefined());
  });
  it('los productos de marca externa sin fuente tienen precio estimado', () => {
    CATALOG.filter((p) => !p.source && p.brand !== 'AV Taller' && p.brand !== 'Cliente').forEach((p) => expect(p.est, p.id).toBe(true));
  });
  it('los presets solo usan productos existentes', () => {
    Object.values(PRESETS).forEach((p) => p.items.forEach((x) => expect(() => product(typeof x === 'string' ? x : x.id)).not.toThrow()));
  });
});

describe('ubicación', () => {
  (['sim', 'gamer', 'office', 'studio', 'moody', 'creator'] as Profile[]).forEach((p) =>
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

describe('paneles recortables', () => {
  it('el panel se limita al muro y conserva el catálogo si no se recorta', () => {
    const s = newState();
    const p = addItem(s, 'acu-tonor');
    const d = product('acu-tonor');
    expect(panelBox(s, p).pw).toBeCloseTo(d.pw!, 6);
    p.pw = 20;
    p.ph = 20;
    const b = panelBox(s, p);
    expect(b.pw).toBeLessThanOrEqual(s.room.l - 0.1 + 1e-9);
    expect(b.y0 + b.ph).toBeLessThanOrEqual(s.room.h - 0.02 + 1e-9);
  });
  it('el muro de listones se corta en módulos de listón y junta', () => {
    const s = newState();
    const p = addItem(s, 'acu-avt');
    p.pw = 1.23;
    expect(panelBox(s, p).pw / SLAT_MODULE).toBeCloseTo(Math.round(1.23 / SLAT_MODULE), 9);
  });
  it('el precio sigue el área: a medida en proporción, de tienda por paquetes', () => {
    const s = newState();
    const avt = addItem(s, 'acu-avt');
    const d = product('acu-avt');
    avt.pw = 1.2; avt.ph = 2.5;
    expect(itemPrice(s, avt)).toBeCloseTo((d.price * panelBox(s, avt).area) / d.area!, 6);
    const foam = addItem(s, 'acu-foam');
    const f = product('acu-foam');
    foam.pw = 3; foam.ph = 2.2;
    expect(itemPrice(s, foam)).toBeCloseTo(f.price * Math.ceil(panelBox(s, foam).area / f.area!), 6);
  });
  it('un panel más grande absorbe más y baja la reverberación', () => {
    const s = newState();
    const p = addItem(s, 'acu-tonor');
    const small = reverb(s);
    p.pw = 2.4;
    expect(reverb(s)).toBeLessThan(small);
  });
});

describe('accesorios movidos a mano', () => {
  it('el teclado se mueve sobre el tablero y no se sale de él', () => {
    const s = deskWith('desk-avt', 'kb-mxkeys', 'ms-mx3s');
    const kb = s.items.find((i) => i.id === 'kb-mxkeys')!;
    kb.lx = -5;
    kb.lz = 0;
    const rig = computeRig(s)!;
    const a = rig.acc.find((x) => x.d.kind === 'keyboard')!;
    expect(a.manual).toBe(true);
    expect(a.x - a.w / 2).toBeCloseTo(-product('desk-avt').dims![0] / 2, 6);
    // El mouse sigue al teclado.
    const m = rig.acc.find((x) => x.d.kind === 'mouse')!;
    expect(m.x - m.w / 2 - (a.x + a.w / 2)).toBeCloseTo(ERGO.mouseGap, 6);
  });
  it('se puede girar y volver a la posición ergonómica', () => {
    const s = deskWith('desk-avt', 'plant-desk');
    const pl = s.items.find((i) => i.id === 'plant-desk')!;
    const auto = computeRig(s)!.acc[0];
    turnItem(s, pl, 30);
    expect(computeRig(s)!.acc[0].yaw).toBeCloseTo(Math.PI / 6, 9);
    pl.lx = 0; pl.lz = 0;
    resetDeskAcc(pl);
    const back = computeRig(s)!.acc[0];
    expect(back.x).toBeCloseTo(auto.x, 9);
    expect(back.yaw).toBe(0);
  });
  it('avisa si el teclado queda muy al borde', () => {
    const s = deskWith('desk-avt', 'kb-mxkeys');
    const kb = s.items.find((i) => i.id === 'kb-mxkeys')!;
    kb.lx = 0;
    kb.lz = 1;
    expect(rule(s, 'kb-edge')?.status).toBe('warn');
    kb.lz = product('desk-avt').dims![1] / 2 - 0.1 - product('kb-mxkeys').dims![1] / 2;
    expect(rule(s, 'kb-edge')?.status).toBe('ok');
  });
});

describe('tonos', () => {
  it('el tono elegido reemplaza el del estilo y el piso vuelve al de referencia sin tono', () => {
    const s = newState();
    s.style = 'nordico';
    const base = finishesOf(s).floorC;
    s.floorTone = WOOD[4].c;
    expect(finishesOf(s).floorC).toBe(WOOD[4].c);
    s.floorTone = undefined;
    expect(finishesOf(s).floorC).toBe(base);
  });
  it('la pintura de muros cambia el acabado liso', () => {
    const s = newState();
    s.style = 'minimal';
    s.wallTone = '#3c5560';
    expect(finishesOf(s).wallC).toBe('#3c5560');
    expect(finishesOf(s).accentC).toBe('#3c5560');
  });
});

describe('convivencia de objetos', () => {
  it('pregunta al agregar otro del mismo tipo y reemplazar conserva el lugar', () => {
    const s = deskWith('desk-avt', 'mat-grove', 'kb-mxkeys');
    expect(rivalsOf(s, 'mat-orbit').map((i) => i.id)).toEqual(['mat-grove']);
    expect(rivalsOf(s, 'plant-desk')).toEqual([]);
    const old = s.items.find((i) => i.id === 'kb-mxkeys')!;
    old.lx = -0.3; old.lz = 0.1; old.tone = '#2a2826';
    const nu = replaceWith(s, old, 'kb-q1max');
    expect(s.items.some((i) => i.id === 'kb-mxkeys')).toBe(false);
    expect([nu.lx, nu.lz, nu.tone]).toEqual([-0.3, 0.1, '#2a2826']);
    expect(rivalsOf(s, 'desk-uplift').length).toBe(1);
  });
  it('un tapete de cuero sobre uno de fieltro queda encima y el teclado sobre el de arriba', () => {
    const s = deskWith('desk-avt', 'mat-grove', 'mat-orbit', 'kb-mxkeys');
    const rig = computeRig(s)!;
    const [felt, leather] = rig.acc.filter((a) => a.d.kind === 'deskmat');
    expect(felt.d.id).toBe('mat-grove');
    expect(leather.y).toBeCloseTo(felt.y + felt.h, 9);
    const kb = rig.acc.find((a) => a.d.kind === 'keyboard')!;
    expect(kb.y).toBeCloseTo(leather.y + leather.h, 9);
  });
  it('lo automático se corre para no pisar lo que se ubicó a mano', () => {
    const s = deskWith('desk-avt', 'plant-desk', 'org-avt');
    const auto = computeRig(s)!.acc.find((a) => a.d.kind === 'plant')!;
    const org = s.items.find((i) => i.id === 'org-avt')!;
    org.lx = auto.x; org.lz = auto.z;
    const rig = computeRig(s)!;
    const plant = rig.acc.find((a) => a.d.kind === 'plant')!;
    const tray = rig.acc.find((a) => a.d.kind === 'organizer')!;
    expect(plant.bumped).toBe(true);
    expect(rectsOverlap(plant, tray)).toBe(false);
    expect(rule(s, 'desk-bumped')?.status).toBe('info');
  });
  it('avisa si dos objetos ubicados a mano quedan encimados', () => {
    const s = deskWith('desk-avt', 'plant-desk', 'org-avt');
    s.items.filter((i) => ['plant-desk', 'org-avt'].includes(i.id)).forEach((i) => { i.lx = 0.5; i.lz = -0.1; });
    expect(rule(s, 'desk-clash')?.status).toBe('warn');
  });
  it('el lugar libre más cercano no se sale del tablero', () => {
    const r = { x: 0, z: 0, w: 0.2, dp: 0.2, yaw: 0 };
    const f = freeSpot(r, [{ x: 0, z: 0, w: 1.2, dp: 0.5, yaw: 0 }], 1.4, 1.0);
    expect(f.moved).toBe(true);
    expect(Math.abs(f.z) + 0.1).toBeLessThanOrEqual(0.5 + 1e-9);
    expect(rectsOverlap({ ...r, x: f.x, z: f.z }, { x: 0, z: 0, w: 1.2, dp: 0.5, yaw: 0 })).toBe(false);
  });
  it('un panel nuevo no queda detrás de una biblioteca recostada en el muro', () => {
    const s = newState();
    addItem(s, 'lib-avt');
    const p = addItem(s, 'acu-tonor');
    expect(wallConflicts(s, p, outline)).toEqual([]);
    expect(rule(s, 'wall-hit')).toBeUndefined();
  });
  it('avisa si se fuerza un panel detrás de la biblioteca', () => {
    const s = newState();
    const lib = addItem(s, 'lib-avt');
    const p = addItem(s, 'acu-tonor');
    p.wall = 'left';
    p.w = lib.z;
    expect(rule(s, 'wall-hit')?.status).toBe('warn');
  });
  it('la cabeza de una lámpara de pie no puede quedar sobre las pantallas', () => {
    const s = newState();
    const desk = addItem(s, 'desk-avt');
    const lamp = addItem(s, 'lamp-floor');
    // Forzada junto al escritorio con el brazo hacia él: choca en altura.
    lamp.x = desk.x - 1.0; lamp.z = desk.z; lamp.rot = 0;
    expect(headClash(lamp, desk)).toBe(true);
    lamp.rot = 180;
    expect(headClash(lamp, desk)).toBe(false);
  });
});


describe('decoración de muro y equipo de los perfiles Urbano oscuro y Creador', () => {
  it('la decoración de muro queda centrada a la altura por defecto y dentro del muro', () => {
    const s = newState();
    const v = addItem(s, 'wd-vestaboard');
    const b = wallBox(s, v);
    expect(b.y0 + b.ph / 2).toBeCloseTo(DECOR_Y, 6);
    v.y = 9;
    expect(wallBox(s, v).y0 + wallBox(s, v).ph).toBeLessThanOrEqual(s.room.h);
  });
  it('la decoración se cuelga sobre los paneles, pero no sobre otra decoración', () => {
    const s = newState();
    const p = addItem(s, 'acu-wvh');
    const v = addItem(s, 'wd-vestaboard');
    expect(v.w).toBe(p.w);
    expect(wallConflicts(s, v, outline)).toEqual([]);
    const sh = addItem(s, 'wd-shelf');
    sh.w = v.w; sh.y = wallBox(s, v).y0;
    expect(wallConflicts(s, sh, outline)).toContain(v);
  });
  it('los soportes levantan los parlantes su altura', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    addItem(s, 'mon-27');
    addItem(s, 'spk-edifier');
    const y0 = computeRig(s)!.speakers[0].y;
    addItem(s, 'stand-spk-balolo');
    const sp = computeRig(s)!.speakers[0];
    expect(sp.y - y0).toBeCloseTo(0.12, 6);
    expect(sp.stand).toBeCloseTo(0.12, 6);
  });
  it('con pantallas muy anchas los parlantes quedan sobre el tablero, no al lado de la cabeza', () => {
    const s = newState();
    loadPreset(s, 'moody');
    const r = computeRig(s)!;
    const D = r.hd.dims!;
    r.speakers.forEach((sp) => {
      expect(Math.abs(sp.x)).toBeLessThanOrEqual(D[0] / 2);
      expect(Math.abs(sp.z)).toBeLessThanOrEqual(D[1] / 2);
      expect(sp.angle).toBeLessThan(60);
    });
  });
  it('una pantalla dominante queda centrada al frente y la otra a su lado', () => {
    const s = newState();
    loadPreset(s, 'moody');
    const r = computeRig(s)!;
    const lg = r.panels.find((p) => p.d.id === 'mon-lg45')!;
    expect(lg.yaw).toBeCloseTo(0, 6);
    expect(lg.x).toBeCloseTo(r.eye.x, 6);
    expect(r.panels.find((p) => p.d.id === 'mon-studio-h')!.x).toBeGreaterThan(lg.x + lg.w / 2);
  });
  it('dos pantallas iguales quedan centradas como grupo', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    addItem(s, 'mon-27');
    addItem(s, 'mon-27');
    const [a, b] = computeRig(s)!.panels;
    expect(a.x + b.x).toBeCloseTo(0, 6);
  });
  it('la FADO y la dona de pared suman luz ambiente, no luz de tarea', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    const base = workLux(s, computeRig(s));
    addItem(s, 'lamp-fado');
    addItem(s, 'wd-donut');
    const l = workLux(s, computeRig(s));
    expect(l.task).toBe(base.task);
    expect(l.indirect).toBeGreaterThan(base.indirect);
  });
  it('el perfil Urbano oscuro aplica las medidas de los paneles de nogal', () => {
    const s = newState();
    loadPreset(s, 'moody');
    const p = s.items.find((i) => i.id === 'acu-wvh')!;
    const b = panelBox(s, p);
    expect(b.pw).toBeCloseTo(2.0, 6);
    expect(b.ph).toBeCloseTo(2.4, 6);
    expect(rule(s, 'wall-hit')).toBeUndefined();
  });
});

describe('muros por capas', () => {
  it('un panel se apoya sobre el zócalo y, sin zócalo, puede bajar al piso', () => {
    const s = newState();
    const p = addItem(s, 'acu-avt');
    p.y = 0;
    expect(panelBox(s, p).y0).toBeCloseTo(ZOCALO_H, 6);
    s.noZocalo = true;
    expect(panelBox(s, p).y0).toBeCloseTo(0, 6);
  });
  it('"desde el piso" baja el panel conservando su borde superior y corta el zócalo detrás', () => {
    const s = newState();
    const p = addItem(s, 'acu-avt');
    const b0 = panelBox(s, p);
    setPanelBase(s, p, 'piso');
    const b = panelBox(s, p);
    expect(b.y0).toBe(0);
    expect(b.y0 + b.ph).toBeCloseTo(b0.y0 + b0.ph, 6);
    const wall = p.wall as 'left';
    const L = wall === 'left' ? s.room.l : s.room.w;
    const runs = zocaloRuns(s, wall);
    const w = p.w ?? 0;
    expect(runs.some(([a0, a1]) => a0 < w && a1 > w)).toBe(false);
    expect(runs.reduce((t, [a0, a1]) => t + a1 - a0, 0)).toBeCloseTo(L - b.pw, 6);
    setPanelBase(s, p, 'zocalo');
    expect(panelBox(s, p).y0).toBeCloseTo(ZOCALO_H, 6);
    expect(zocaloRuns(s, wall)).toEqual([[-L / 2, L / 2]]);
  });
  it('el boiserie recorta los paneles del mismo muro y no los del otro', () => {
    const s = newState();
    const p = addItem(s, 'acu-avt');
    p.wall = 'back';
    p.w = 0;
    const b0 = panelBox(s, p);
    const m = addItem(s, 'molding');
    expect(m.ph ?? BOISERIE_H).toBe(0.9);
    const b = panelBox(s, p);
    expect(b.cut).toBe(true);
    expect(b.y0).toBeCloseTo(BOISERIE_H + BOISERIE_CAP, 6);
    expect(b.y0 + b.ph).toBeCloseTo(b0.y0 + b0.ph, 6);
    expect(b.area).toBeLessThan(b0.area);
    // "Desde el piso" con boiserie: sigue recortado y el zócalo no se corta (el panel no llega al piso).
    setPanelBase(s, p, 'piso');
    expect(panelBox(s, p).cut).toBe(true);
    expect(zocaloRuns(s, 'back')).toEqual([[-s.room.w / 2, s.room.w / 2]]);
    // Al quitar el boiserie el panel recupera su tamaño completo.
    s.items = s.items.filter((i) => i !== m);
    expect(panelBox(s, p).y0).toBe(0);
    expect(panelBox(s, p).y0 + panelBox(s, p).ph).toBeCloseTo(b0.y0 + b0.ph, 6);
    p.wall = 'left';
    s.items.push(m);
    expect(panelBox(s, p).cut).toBeFalsy();
  });
  it('la altura del boiserie se limita a un friso razonable', () => {
    expect(clampBoiserie(0.3)).toBe(0.6);
    expect(clampBoiserie(2)).toBe(1.5);
    expect(clampBoiserie(1)).toBe(1);
  });
  it('en un escritorio elevable no avisa altura del tablero si se ajustó al teclado', () => {
    const s = newState();
    loadPreset(s, 'creator');
    expect(rule(s, 'ergo-desk')?.status).toBe('ok');
  });
  it('el perfil Creador trae su setup actual con la decoración sobre la pantalla', () => {
    const s = newState();
    loadPreset(s, 'creator');
    const r = computeRig(s)!;
    const v = s.items.find((i) => i.id === 'wd-vestaboard')!;
    const top = Math.max(...r.panels.map((p) => p.y + p.h / 2));
    expect(wallBox(s, v).y0).toBeGreaterThan(top);
    expect(rule(s, 'wall-hit')).toBeUndefined();
  });
});

describe('escritorios largos y a medida', () => {
  it('el largo y fondo a medida se limitan al rango de fabricación y al muro', () => {
    const s = newState();
    const d = addItem(s, 'desk-med-acero');
    setDeskSize(s, d, 9, 0.2);
    expect(d.size![0]).toBeCloseTo(Math.min(4.0, s.room.w), 6);
    expect(d.size![1]).toBeCloseTo(0.6, 6);
    expect(inside(s, d)).toBe(true);
  });
  it('de muro a muro ocupa todo el muro y queda dentro del cuarto', () => {
    const s = newState();
    const d = addItem(s, 'desk-med-flotante');
    wallToWall(s, d);
    const g = wallGaps(s, d);
    expect(g.left).toBeCloseTo(0, 6);
    expect(g.right).toBeCloseTo(0, 6);
    expect(g.back).toBeCloseTo(0, 6);
    expect(inside(s, d)).toBe(true);
  });
  it('el precio a medida es una base fija más el tablero por área', () => {
    const s = newState();
    const it = addItem(s, 'desk-med-roble');
    const d = product(it.id);
    expect(itemPrice(s, it)).toBe(d.price);
    setDeskSize(s, it, d.dims![0] * 1.5, d.dims![1]);
    expect(itemPrice(s, it)).toBeCloseTo(d.price * (CUSTOM_FIXED + (1 - CUSTOM_FIXED) * 1.5), 6);
  });
  it('la ergonomía y el espacio usan las medidas elegidas', () => {
    const s = newState();
    const it = addItem(s, 'desk-med-roble');
    setDeskSize(s, it, 3.2, 0.8);
    expect(computeRig(s)!.hd.dims![0]).toBeCloseTo(3.2, 6);
    expect(footprint(it).hw).toBeCloseTo(1.6, 6);
  });
  it('los escritorios de línea no cambian de medida', () => {
    const s = newState();
    const it = addItem(s, 'desk-karlby246');
    setDeskSize(s, it, 3, 0.8);
    expect(it.size).toBeUndefined();
    expect(product(it.id).dims![0]).toBeCloseTo(2.46, 6);
  });
});

describe('escritorio flotante', () => {
  it('queda anclado al muro al cambiar su fondo', () => {
    const s = newState();
    const d = addItem(s, 'desk-med-flotante');
    d.z += 0.3;
    setDeskSize(s, d, 2, 0.7);
    expect(wallGaps(s, d).back).toBeCloseTo(0, 6);
  });
});

describe('parlantes independientes', () => {
  it('cada parlante se mueve por separado y sigue girado hacia el oído', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    addItem(s, 'mon-27');
    const sp = addItem(s, 'spk-edifier');
    const r0 = computeRig(s)!;
    const R0 = r0.speakers.find((x) => x.side === 1)!;
    sp.spL = [-0.6, 0.0];
    const r = computeRig(s)!;
    const L = r.speakers.find((x) => x.side === -1)!;
    const R = r.speakers.find((x) => x.side === 1)!;
    expect(L.x).toBeCloseTo(-0.6, 6);
    expect(L.manual).toBe(true);
    expect(R.x).toBeCloseTo(R0.x, 6);
    // Girado hacia el ojo: el eje del parlante pasa por el ojo.
    const a = Math.atan2(L.x - r.eye.x, r.eye.z - L.z);
    expect(L.yaw).toBeCloseTo(-a, 6);
  });
  it('a mano no se sale del tablero', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    const sp = addItem(s, 'spk-edifier');
    sp.spR = [5, 5];
    const r = computeRig(s)!;
    const R = r.speakers.find((x) => x.side === 1)!;
    expect(R.x + R.w / 2).toBeLessThanOrEqual(r.hd.dims![0] / 2);
    expect(R.z + R.dp / 2).toBeLessThanOrEqual(r.hd.dims![1] / 2);
  });
  it('en automático no se cruzan con las pantallas', () => {
    for (const p of ['office', 'studio', 'moody', 'creator', 'gamer'] as Profile[]) {
      const s = newState();
      loadPreset(s, p);
      const r = computeRig(s);
      if (r?.speakers.length) expect(r.spkClash, p).toEqual([]);
    }
  });
  it('avisa si se pone un parlante a mano atravesando una pantalla', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    addItem(s, 'mon-27');
    const sp = addItem(s, 'spk-kef');
    const m = computeRig(s)!.panels[0];
    sp.spL = [m.x, m.z];
    expect(rule(s, 'spk-clash')?.status).toBe('warn');
  });
});

describe('impresoras', () => {
  it('tienen medidas, peso y fuente de fábrica', () => {
    CATALOG.filter((p) => p.kind === 'printer').forEach((p) => {
      expect(p.dims, p.id).toBeDefined();
      expect(p.kg, p.id).toBeGreaterThan(0);
      expect(p.source, p.id).toMatch(/^https:/);
    });
  });
  it('van a un rincón de atrás del escritorio, dentro del tablero, y se pueden mover a mano', () => {
    const s = newState();
    addItem(s, 'desk-med-roble');
    const p = addItem(s, 'prn-hl2350');
    const r = computeRig(s)!;
    const a = r.acc.find((x) => x.uid === p.uid)!;
    const [W, D] = r.hd.dims!;
    expect(a.z).toBeLessThan(0);
    expect(Math.abs(a.x) + a.w / 2).toBeLessThanOrEqual(W / 2 + 1e-9);
    expect(Math.abs(a.z) + a.dp / 2).toBeLessThanOrEqual(D / 2 + 1e-9);
    p.lx = -0.8; p.lz = 0;
    expect(computeRig(s)!.acc.find((x) => x.uid === p.uid)!.x).toBeCloseTo(-0.8, 6);
  });
  it('su peso cuenta en la carga del escritorio', () => {
    const s = newState();
    addItem(s, 'desk-ergear');
    const before = rule(s, 'load-desk')?.value;
    addItem(s, 'prn-l8900');
    expect(rule(s, 'load-desk')?.value).not.toBe(before);
  });
});

describe('giro de todos los objetos y soportes', () => {
  it('se pueden girar los parlantes, las luces de techo y los objetos de piso, escritorio y muro', () => {
    const s = newState();
    for (const id of ['desk-avt', 'spk-edifier', 'ceil-led', 'kb-mxkeys', 'acu-tonor', 'rug']) expect(canRotate(addItem(s, id)), id).toBe(true);
  });
  it('cada parlante gira por separado respecto a la dirección del oído', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    const sp = addItem(s, 'spk-edifier');
    const y0 = computeRig(s)!.speakers.find((x) => x.side === 1)!.yaw;
    s.selSide = 1;
    turnItem(s, sp, 15);
    const r = computeRig(s)!;
    expect(r.speakers.find((x) => x.side === 1)!.yaw - y0).toBeCloseTo((15 * Math.PI) / 180, 6);
    expect(sp.spLr).toBeUndefined();
  });
  it('la luz de techo gira', () => {
    const s = newState();
    const c = addItem(s, 'ceil-led');
    turnItem(s, c, 90);
    expect(c.rot).toBe(90);
  });
  it('con más pantallas que brazos, las que sobran quedan sobre su base', () => {
    const s = newState();
    addItem(s, 'desk-uplift');
    for (let i = 0; i < 3; i++) addItem(s, 'mon-27');
    addItem(s, 'arm-huanuo');
    const r = computeRig(s)!;
    const d = product('mon-27');
    const third = r.panels[2];
    // La tercera arranca como mínimo en la altura de su base.
    expect(third.y - third.h / 2 - r.top).toBeGreaterThanOrEqual((d.standMin ?? 0.08) - 1e-9);
    expect(rule(s, 'arm-count')?.status).toBe('warn');
  });
});

describe('cuatro muros', () => {
  it('"Cambiar de muro" recorre fondo, derecho, frontal e izquierdo', () => {
    const s = newState();
    const p = addItem(s, 'acu-tonor');
    p.wall = 'back';
    const seen = [p.wall];
    for (let i = 0; i < 4; i++) { rotateItem(s, p); seen.push(p.wall); }
    expect(seen).toEqual(['back', 'right', 'front', 'left', 'back']);
  });
  it('un panel en el muro derecho no queda detrás de una biblioteca recostada en él', () => {
    const s = newState();
    const lib = addItem(s, 'lib-avt');
    // Biblioteca contra el muro derecho, de frente al cuarto.
    lib.rot = 90; lib.x = s.room.w / 2 - footprint(lib).hw; lib.z = 0;
    const p = addItem(s, 'acu-tonor');
    p.wall = 'right'; p.w = 0;
    expect(wallConflicts(s, p, outline)).toContain(lib);
  });
  it('el zócalo se corta en cualquier muro detrás de un panel desde el piso', () => {
    const s = newState();
    const p = addItem(s, 'acu-avt');
    p.wall = 'front'; p.w = 0.3;
    setPanelBase(s, p, 'piso');
    const runs = zocaloRuns(s, 'front');
    expect(runs.some(([a0, a1]) => a0 < 0.3 && a1 > 0.3)).toBe(false);
  });
});

describe('puertas y ventanas', () => {
  it('el muro se parte dejando libre el vano: tramos, antepecho y dintel', () => {
    const p = wallPieces(-2, 2, 2.5, [{ a0: -0.5, a1: 0.5, y0: 1, y1: 2.2 }]);
    const area = p.reduce((t, r) => t + (r.a1 - r.a0) * (r.y1 - r.y0), 0);
    expect(area).toBeCloseTo(4 * 2.5 - 1 * 1.2, 9);
    expect(p.some((r) => r.a0 < 0 && r.a1 > 0 && r.y0 < 1.5 && r.y1 > 1.5)).toBe(false);
    // Cortado a 30 cm, una ventana alta no deja hueco.
    const c = wallPieces(-2, 2, 0.3, [{ a0: -0.5, a1: 0.5, y0: 1, y1: 2.2 }]);
    expect(c.reduce((t, r) => t + (r.a1 - r.a0) * (r.y1 - r.y0), 0)).toBeCloseTo(4 * 0.3, 9);
  });
  it('la puerta llega al piso, va al muro frontal y corta el zócalo', () => {
    const s = newState();
    const d = addItem(s, 'op-puerta');
    expect(d.wall).toBe('front');
    const b = wallBox(s, d);
    expect(b.y0).toBe(0);
    const w = d.w ?? 0;
    expect(zocaloRuns(s, 'front').some(([a0, a1]) => a0 < w && a1 > w)).toBe(false);
  });
  it('la ventana respeta su antepecho y no sube más allá del dintel', () => {
    const s = newState();
    const v = addItem(s, 'op-ventana');
    expect(wallBox(s, v).y0).toBeCloseTo(1.0, 9);
    v.y = 5;
    const b = wallBox(s, v);
    expect(b.y0 + b.ph).toBeLessThanOrEqual(s.room.h);
  });
  it('un panel no puede tapar una ventana', () => {
    const s = newState();
    const v = addItem(s, 'op-ventana');
    const p = addItem(s, 'acu-tonor');
    p.wall = v.wall; p.w = v.w;
    expect(wallConflicts(s, p, outline)).toContain(v);
  });
  it('la luz natural suma a la iluminancia', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    const l0 = workLux(s, computeRig(s)).total;
    addItem(s, 'op-pventana');
    const l = workLux(s, computeRig(s));
    expect(l.total).toBeGreaterThan(l0);
    expect(l.daylight).toBeGreaterThan(0);
  });
  it('avisa ventana detrás de la pantalla, a la espalda o de lado', () => {
    const s = newState();
    addItem(s, 'desk-avt'); // contra el muro de fondo, mirando a +z
    const v = addItem(s, 'op-ventana');
    v.wall = 'back'; v.w = 0;
    expect(rule(s, 'win-glare')?.title).toBe('Ventana detrás de la pantalla');
    v.wall = 'front';
    expect(rule(s, 'win-glare')?.title).toBe('Ventana a la espalda');
    v.wall = 'right';
    expect(rule(s, 'win-glare')?.status).toBe('ok');
  });
  it('avisa si un mueble queda en el barrido de la puerta', () => {
    const s = newState();
    const d = addItem(s, 'op-puerta');
    expect(rule(s, 'door-swing')).toBeUndefined();
    const lib = addItem(s, 'lib-avt');
    const fr = { x: d.w ?? 0, z: s.room.l / 2 - 0.4 };
    lib.rot = 0; lib.x = fr.x; lib.z = fr.z;
    expect(rule(s, 'door-swing')?.status).toBe('warn');
  });
});

describe('techo', () => {
  it('un techo oscuro baja la reflectancia y el cielo con buña suma luz indirecta', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    const base = workLux(s, computeRig(s));
    const rho0 = roomReflectance(s);
    s.ceiling = 'madera';
    expect(roomReflectance(s)).toBeLessThan(rho0);
    s.ceiling = 'buna';
    expect(workLux(s, computeRig(s)).indirect).toBeGreaterThan(base.indirect);
  });
});

describe('pantallas con imán y bisagras', () => {
  const setup = () => {
    const s = newState();
    addItem(s, 'desk-uplift');
    for (let i = 0; i < 3; i++) addItem(s, 'mon-27');
    return s;
  };
  it('pasar a manual conserva el arco automático', () => {
    const s = setup();
    const a = computeRig(s)!.panels.map((p) => ({ ...p }));
    startChain(s);
    const b = computeRig(s)!;
    expect(b.chained).toBe(true);
    b.panels.forEach((p, i) => {
      expect(p.x).toBeCloseTo(a[i].x, 2);
      expect(p.z).toBeCloseTo(a[i].z, 2);
      expect(p.yaw).toBeCloseTo(a[i].yaw, 2);
    });
  });
  it('los costados quedan pegados: los bordes vecinos coinciden con la junta', () => {
    const s = setup();
    startChain(s);
    setHinge(s, 2, 45);
    const P = computeRig(s)!.panels;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i];
      const ea = { x: a.x + Math.cos(a.yaw) * a.w / 2, z: a.z - Math.sin(a.yaw) * a.w / 2 };
      const eb = { x: b.x - Math.cos(b.yaw) * b.w / 2, z: b.z + Math.sin(b.yaw) * b.w / 2 };
      expect(Math.hypot(ea.x - eb.x, ea.z - eb.z)).toBeLessThan(BEZEL + 1e-9);
    }
  });
  it('girar una lateral solo cambia su bisagra; girar la ancla mueve toda la cadena', () => {
    const s = setup();
    startChain(s);
    const r0 = computeRig(s)!;
    turnScreen(s, 2, -15);
    const r1 = computeRig(s)!;
    expect(r1.panels[0].x).toBeCloseTo(r0.panels[0].x, 9);
    expect(r1.panels[2].yaw).toBeCloseTo(r0.panels[2].yaw - (15 * Math.PI) / 180, 6);
    turnScreen(s, r1.anchor, 10);
    const r2 = computeRig(s)!;
    for (let i = 0; i < 3; i++) expect(r2.panels[i].yaw).toBeCloseTo(r1.panels[i].yaw + (10 * Math.PI) / 180, 6);
  });
  it('mover la cadena la lleva completa y no saca el ancla del tablero', () => {
    const s = setup();
    startChain(s);
    const r0 = computeRig(s)!;
    moveChain(s, r0.panels[r0.anchor].x + 0.2, r0.panels[r0.anchor].z);
    const r1 = computeRig(s)!;
    r1.panels.forEach((p, i) => expect(p.x - r0.panels[i].x).toBeCloseTo(0.2, 6));
    moveChain(s, 9, 9);
    const r2 = computeRig(s)!;
    expect(Math.abs(r2.panels[r2.anchor].x)).toBeLessThanOrEqual(r2.hd.dims![0] / 2);
  });
  it('volver al arco automático', () => {
    const s = setup();
    startChain(s);
    resetChain(s);
    expect(computeRig(s)!.chained).toBe(false);
  });
});

describe('acabados por superficie', () => {
  it('cada muro tiene su acabado; por defecto el de fondo lleva el acento del estilo y los demás pañete', () => {
    const s = newState();
    loadPreset(s, 'office');
    expect(wallFinish(s, 'back').kind).toBe(styleOf(s.style).accent);
    expect(wallFinish(s, 'right').kind).toBe('plain');
    s.walls = { right: { kind: 'ledge' } };
    expect(wallFinish(s, 'right').kind).toBe('ledge');
    expect(wallFinish(s, 'left').kind).toBe('plain');
  });
  it('la acústica suma la absorción de cada muro con su acabado', () => {
    const s = newState();
    loadPreset(s, 'office');
    const rt0 = reverb(s);
    s.walls = { left: { kind: 'slats' }, right: { kind: 'slats' } };
    expect(reverb(s)).toBeLessThan(rt0);
  });
});

describe('color de la luz', () => {
  it('blancos: cálido amarillento, frío azulado', () => {
    const w = new THREE.Color(kelvinToHex(2700));
    const c = new THREE.Color(kelvinToHex(6500));
    expect(w.r).toBeGreaterThan(w.b);
    expect(c.b).toBeGreaterThan(w.b);
  });
  it('el brillo y el color bajan los lúmenes y la iluminancia', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    const lamp = addItem(s, 'ceil-led');
    const l0 = workLux(s, computeRig(s)).total;
    lamp.light = { dim: 0.5 };
    expect(workLux(s, computeRig(s)).total).toBeLessThan(l0);
    expect(lumenFactor({ light: { rgb: '#ff0000' } })).toBeCloseTo(0.5, 9);
  });
  it('solo las luminarias de color aceptan colores', () => {
    expect(isRgb(product('hue-go'))).toBe(true);
    expect(isRgb(product('lamp-type75'))).toBe(false);
    expect(isLight(product('lamp-type75'))).toBe(true);
    expect(isLight(product('kb-mode'))).toBe(false);
  });
});

describe('cortinas y persianas', () => {
  it('la cortina va del techo al piso, más ancha que la ventana, y suma su precio por m²', () => {
    const s = newState();
    const v = addItem(s, 'op-ventana');
    const p0 = itemPrice(s, v);
    v.cover = 'lino';
    const cb = coverBox(s, v)!;
    expect(cb.w).toBeCloseTo(wallBox(s, v).pw + 0.3, 9);
    expect(cb.h).toBeCloseTo(s.room.h - 0.02, 9);
    expect(itemPrice(s, v)).toBeCloseTo(p0 + cb.area * 45, 6);
  });
  it('cerrada deja pasar menos luz natural; abierta, toda', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    const v = addItem(s, 'op-pventana');
    const day0 = workLux(s, computeRig(s)).daylight;
    v.cover = 'blackout'; v.coverOpen = 0;
    expect(workLux(s, computeRig(s)).daylight).toBeLessThan(day0 * 0.05);
    v.coverOpen = 1;
    expect(workLux(s, computeRig(s)).daylight).toBeCloseTo(day0, 6);
  });
  it('una cortina pesada baja la reverberación', () => {
    const s = newState();
    loadPreset(s, 'office');
    const v = addItem(s, 'op-pventana');
    const rt0 = reverb(s);
    v.cover = 'lino'; v.coverOpen = 0;
    expect(reverb(s)).toBeLessThan(rt0);
  });
  it('la cortina cerrada controla el contraluz de una ventana detrás de la pantalla', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    const v = addItem(s, 'op-ventana');
    v.wall = 'back'; v.w = 0;
    expect(rule(s, 'win-glare')?.status).toBe('warn');
    v.cover = 'enrollable'; v.coverOpen = 0;
    expect(rule(s, 'win-glare')?.status).toBe('ok');
  });
});

describe('hora del día', () => {
  it('posición del sol: mediodía alto en el trópico, mañana al oriente, tarde al occidente', () => {
    expect(sunPosition(0, 80, 12).el).toBeGreaterThan(85);
    const am = sunPosition(6.25, 304, 8);
    const pm = sunPosition(6.25, 304, 16);
    expect(am.az).toBeGreaterThan(60); expect(am.az).toBeLessThan(130);
    expect(pm.az).toBeGreaterThan(230); expect(pm.az).toBeLessThan(300);
    expect(sunPosition(6.25, 304, 2).el).toBeLessThan(0);
  });
  it('la orientación del cuarto gira el sol en la escena', () => {
    const am = { hour: 8, day: 80, lat: 0, north: 0 };
    // Muro de fondo al norte: el oriente queda a la derecha (+x).
    expect(sunVector(am).x).toBeGreaterThan(0.5);
    // Muro de fondo al oriente: el sol de la mañana queda al fondo (−z).
    expect(sunVector({ ...am, north: 90 }).z).toBeLessThan(-0.5);
  });
  it('de noche no entra luz natural', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    addItem(s, 'op-pventana');
    s.sun = { hour: 12 };
    const day = workLux(s, computeRig(s)).daylight;
    s.sun = { hour: 22 };
    expect(day).toBeGreaterThan(0);
    expect(workLux(s, computeRig(s)).daylight).toBe(0);
    expect(dayFactor(-10)).toBe(0);
  });
});

describe('fieltro PET y pisos de gran formato', () => {
  it('los paneles de fieltro PET tienen absorción por banda, precio estimado y medidas', () => {
    for (const id of ['acu-pet-hex', 'acu-pet-groove']) {
      const d = product(id);
      expect(d.bands?.length).toBe(6);
      expect(d.est).toBe(true);
      expect((d.pw ?? 0) * (d.ph ?? 0)).toBeGreaterThan(0);
    }
    // Por defecto, el mosaico de hexágonos cabe en un solo paquete de 24.
    const h = product('acu-pet-hex');
    expect((h.pw ?? 0) * (h.ph ?? 0)).toBeLessThanOrEqual(h.area ?? 0);
  });
  it('un muro de fieltro PET baja la reverberación', () => {
    const s = newState();
    addItem(s, 'desk-avt');
    const before = reverb(s);
    addItem(s, 'acu-pet-groove');
    expect(reverb(s)).toBeLessThan(before);
  });
  it('el porcelanato es un piso duro: reverbera más que la madera', () => {
    const s = newState();
    s.floor = 'planks';
    const wood = reverb(s);
    s.floor = 'porc120';
    expect(reverb(s)).toBeGreaterThanOrEqual(wood);
    expect(FLOORS.porc120.rho).toBeGreaterThan(FLOORS.porc60.rho);
  });
});

describe('guardar y compartir diseños', () => {
  it('el enlace devuelve el mismo diseño (ida y vuelta comprimida)', async () => {
    const s = newState();
    loadPreset(s, 'studio');
    s.floor = 'porc120';
    s.sun = { hour: 9, day: 120 };
    s.items[0].tone = '#6b4a35';
    const t = await packDesign(designOf(s));
    expect(t).toMatch(/^[A-Za-z0-9_-]+$/);
    const s2 = newState();
    const { dropped } = applyDesign(s2, await unpackDesign(t));
    expect(dropped).toBe(0);
    expect(s2.items.map((i) => i.id)).toEqual(s.items.map((i) => i.id));
    expect(s2.floor).toBe('porc120');
    expect(s2.sun?.hour).toBe(9);
    expect(budget(s2).total).toBeCloseTo(budget(s).total, 6);
    expect(analyze(s2).rules.length).toBe(analyze(s).rules.length);
  });
  it('lo de la sesión no viaja en el diseño', () => {
    const s = newState();
    loadPreset(s, 'office');
    s.sel = s.items[0].uid;
    s.q = 'silla';
    const d = designOf(s) as unknown as Record<string, unknown>;
    expect(d.sel).toBeUndefined();
    expect(d.q).toBeUndefined();
    expect(d.v).toBe(1);
  });
  it('descarta productos desconocidos y no repite identificadores', () => {
    const s = newState();
    loadPreset(s, 'office');
    const d = designOf(s);
    d.items.push({ uid: 999, id: 'no-existe', x: 0, z: 0, rot: 0 });
    d.uid = 1;
    const s2 = newState();
    expect(applyDesign(s2, d).dropped).toBe(1);
    const it = addItem(s2, 'plant-ficus', false);
    expect(s2.items.filter((i) => i.uid === it.uid).length).toBe(1);
  });
  it('rechaza diseños dañados o de una versión futura y acota el cuarto', () => {
    expect(() => applyDesign(newState(), null)).toThrow();
    expect(() => applyDesign(newState(), { v: 99, room: { w: 3, l: 3, h: 2.5 }, items: [] })).toThrow();
    const s = newState();
    applyDesign(s, { v: 1, room: { w: 200, l: 0.2, h: 2.5 }, items: [] });
    expect(s.room.w).toBeLessThanOrEqual(15);
    expect(s.room.l).toBeGreaterThanOrEqual(1.5);
  });
  it('lee el diseño del fragmento de la URL', () => {
    expect(designParam('#d=abc_-9')).toBe('abc_-9');
    expect(designParam('#x=1&d=Zz')).toBe('Zz');
    expect(designParam('#otra')).toBeNull();
  });
  it('guardar con el mismo nombre reemplaza y lo más reciente va primero', () => {
    const s = newState();
    const data = designOf(s);
    let l = upsertSaved([], { id: 'a', name: 'Oficina Ana', at: 1, total: 10, data });
    l = upsertSaved(l, { id: 'b', name: 'Gamer', at: 2, total: 20, data });
    l = upsertSaved(l, { id: 'c', name: 'oficina ana ', at: 3, total: 30, data });
    expect(l.map((x) => x.id)).toEqual(['c', 'b']);
  });
});

describe('copiar y pegar objetos', () => {
  it('la copia de un mueble de piso queda al lado, dentro del cuarto y sin chocar', () => {
    const s = newState();
    loadPreset(s, 'office');
    const src = addItem(s, 'alex', false);
    src.tone = '#45474a';
    const c = duplicateItem(s, src);
    expect(c.uid).not.toBe(src.uid);
    expect(c.tone).toBe('#45474a');
    expect(inside(s, c)).toBe(true);
    expect(collides(s, c)).toBe(false);
    expect(s.sel).toBe(c.uid);
  });
  it('se puede pegar varias veces y cada copia es independiente', () => {
    const s = newState();
    const a = addItem(s, 'dyvlinge', false);
    const b = duplicateItem(s, a);
    const c = duplicateItem(s, b);
    expect(new Set([a.uid, b.uid, c.uid]).size).toBe(3);
    b.tone = '#1f8a4f';
    expect(a.tone).not.toBe('#1f8a4f');
    expect(collides(s, c)).toBe(false);
  });
  it('en el muro, la copia sigue a continuación sin traslaparse', () => {
    const s = newState();
    const a = addItem(s, 'eket', false);
    const b = duplicateItem(s, a);
    expect(b.wall).toBe(a.wall);
    expect(Math.abs((b.w ?? 0) - (a.w ?? 0))).toBeGreaterThanOrEqual(0.35);
    expect(wallConflicts(s, b, outline).length).toBe(0);
  });
});

describe('altura del escritorio a mano', () => {
  it('un elevable sube dentro del rango de su motor y pasa a trabajo de pie', () => {
    const s = newState();
    addItem(s, 'desk-uplift');
    addItem(s, 'ch-aeron');
    addItem(s, 'mon-27');
    const h = s.items[0];
    setDeskHeight(h, 2);
    expect(h.deskH).toBeCloseTo(product('desk-uplift').hMax ?? 0, 3);
    const r = computeRig(s);
    expect(r?.top).toBeCloseTo(product('desk-uplift').hMax ?? 0, 3);
    expect(r?.standing).toBe(true);
    // De pie, el ojo va a la altura de pie de la estatura.
    expect(r?.eye.y).toBeCloseTo(ANTHRO.eyeStanding * s.stature / 100, 3);
  });
  it('a la altura ideal de pie la regla de ergonomía queda en verde', () => {
    const s = newState();
    addItem(s, 'desk-uplift');
    addItem(s, 'ch-aeron');
    const h = s.items[0];
    setDeskHeight(h, ANTHRO.elbowStanding * s.stature / 100);
    expect(rule(s, 'ergo-desk')?.status).toBe('ok');
  });
  it('un escritorio a medida AV Taller se fabrica a la altura pedida; uno comercial fijo no cambia', () => {
    const s = newState();
    const a = addItem(s, 'desk-avt');
    setDeskHeight(a, 0.8);
    expect(computeRig(s)?.top).toBeCloseTo(0.8, 3);
    const k = { uid: 99, id: 'desk-karlby246', x: 0, z: 0, rot: 0 };
    setDeskHeight(k, 0.9);
    expect(k).not.toHaveProperty('deskH');
    setDeskHeight(a, null);
    expect(a.deskH).toBeUndefined();
  });
});

describe('tapetes comerciales', () => {
  const rugs = CATALOG.filter((p) => p.kind === 'rug');
  it('el área acústica de cada tapete coincide con sus medidas (el protector de silla no absorbe)', () => {
    for (const r of rugs) {
      const [w, d] = r.dims as number[];
      if (r.style === 'chairmat') expect(r.area).toBe(0);
      else expect(r.area ?? 0).toBeCloseTo(w * d, 1);
    }
    expect(rugs.filter((r) => r.brand === 'IKEA').length).toBeGreaterThanOrEqual(10);
  });
  it('un tapete de pelo largo absorbe más que uno de pelo corto del mismo tamaño', () => {
    const shag = newState();
    addItem(shag, 'rug-adum-170');
    const plainS = newState();
    addItem(plainS, 'rug-langsted-170');
    expect(reverb(shag)).toBeLessThan(reverb(plainS));
  });
});

describe('color de marcos de ventana y alfajía', () => {
  it('las ventanas permiten cualquier color en marco y alfajía; las puertas-ventana, en el marco', async () => {
    const { tonesFor } = await import('../data/tones');
    const w = tonesFor(product('op-ventana'));
    expect(w.map((t) => [t.key, t.label, t.custom])).toEqual([['tone', 'Marco', true], ['sillTone', 'Alfajía', true]]);
    const f = tonesFor(product('op-pventana'));
    expect(f.length).toBe(1);
    expect(f[0].custom).toBe(true);
    // La puerta de madera elige madera, sin color libre.
    // La puerta elige chapa de madera o lacado, también en cualquier color.
    expect(tonesFor(product('op-puerta'))[0].label).toBe('Acabado');
  });
});

describe('persiana veneciana', () => {
  it('primero gira las lamas y después sube; la luz crece en cada etapa', async () => {
    const { venetianState, coverBox } = await import('./walls');
    expect(venetianState(0)).toMatchObject({ tilt: 0, lift: 0, angle: 80 });
    expect(venetianState(0.5)).toMatchObject({ tilt: 1, lift: 0, angle: 0 });
    expect(venetianState(1)).toMatchObject({ tilt: 1, lift: 1 });
    const s = newState();
    const w = addItem(s, 'op-ventana', false);
    w.cover = 'veneciana';
    const light = (o: number) => { w.coverOpen = o; return coverBox(s, w)?.light ?? 0; };
    expect(light(0)).toBeLessThan(light(0.25));
    expect(light(0.25)).toBeLessThan(light(0.5));
    expect(light(0.5)).toBeLessThan(light(1));
    expect(light(1)).toBeCloseTo(1, 5);
  });
});

describe('fondos de pantalla', () => {
  it('cada perfil trae un fondo, el elegido manda y viaja en el diseño', async () => {
    const { wallpaperOf, WALLPAPERS } = await import('../data/wallpapers');
    const s = newState();
    for (const p of ['sim', 'gamer', 'office', 'studio', 'moody', 'creator'] as Profile[]) {
      s.profile = p;
      expect(WALLPAPERS).toContain(wallpaperOf(s));
    }
    s.profile = 'sim';
    expect(wallpaperOf(s).id).toBe('cockpit');
    s.wallpaper = 'aurora';
    expect(wallpaperOf(s).id).toBe('aurora');
    expect((designOf(s) as unknown as { wallpaper: string }).wallpaper).toBe('aurora');
  });
});

describe('objetos en cualquier mueble, escala de cuadros e iluminación empotrada', () => {
  it('el PC sobre el escritorio queda a la altura del tablero y no choca con él', async () => {
    const { elevOf, supportOf, placeOn } = await import('./layout');
    const s = newState();
    const desk = addItem(s, 'desk-avt', false);
    const pc = addItem(s, 'pc-black', false);
    placeOn(s, pc, desk);
    expect(supportOf(s, pc)).toBe(desk);
    expect(elevOf(s, pc)).toBeCloseTo(product('desk-avt').dims?.[2] ?? 0, 3);
    expect(collides(s, pc)).toBe(false);
    placeOn(s, pc, null);
    expect(elevOf(s, pc)).toBe(0);
  });
  it('la impresora sale del escritorio a una cajonera y vuelve', async () => {
    const { elevOf, freeItem, placeOn, isDeskAcc, onPlan } = await import('./layout');
    const s = newState();
    addItem(s, 'desk-avt', false);
    const alex = addItem(s, 'alex', false);
    const prn = addItem(s, s.items.length ? CATALOG.find((p) => p.kind === 'printer')!.id : '', false);
    expect(isDeskAcc(prn)).toBe(true);
    placeOn(s, prn, alex);
    expect(prn.free).toBe(true);
    expect(onPlan(prn)).toBe(true);
    expect(elevOf(s, prn)).toBeCloseTo(product('alex').dims?.[2] ?? 0, 3);
    expect(computeRig(s)?.acc.some((a) => a.uid === prn.uid)).toBe(false);
    freeItem(prn, false);
    expect(isDeskAcc(prn)).toBe(true);
  });
  it('un cuadro se escala sin deformarse y sin pasarse del muro', async () => {
    const { wallBox, scaleOf } = await import('./walls');
    const s = newState();
    const a = addItem(s, 'wd-racecar', false);
    const b0 = wallBox(s, a);
    a.scale = 1.5;
    const b1 = wallBox(s, a);
    expect(b1.pw / b0.pw).toBeCloseTo(1.5, 3);
    expect(b1.ph / b1.pw).toBeCloseTo(b0.ph / b0.pw, 3);
    a.scale = 9;
    expect(wallBox(s, a).ph).toBeLessThanOrEqual(s.room.h);
    expect(scaleOf(s, a)).toBeLessThanOrEqual(2.5);
  });
  it('el riel suma la luz de sus módulos y cada luminaria alumbra desde su punto', async () => {
    const { itemProduct } = await import('../data/catalog');
    const s = newState();
    const t = addItem(s, 'track-1', false);
    expect(t.mods?.length).toBe(3);
    const lm0 = itemProduct(t).lm ?? 0;
    t.mods = [...(t.mods ?? []), 'line'];
    expect(itemProduct(t).lm).toBeGreaterThan(lm0);
    const d1 = addItem(s, 'dl-fijo', false);
    expect(Math.hypot(d1.x - t.x, d1.z - t.z)).toBeGreaterThan(0.5);
  });
});

describe('exportar a GLB', () => {
  it('cada objeto lleva nombre, medidas en metros y precio', () => {
    const s = newState();
    loadPreset(s, 'studio');
    for (const it of s.items) {
      const { name, extras } = itemInfo(s, it);
      expect(name.length, it.id).toBeGreaterThan(0);
      expect(extras.avtaller_id).toBe(it.id);
      if ('ancho_m' in extras) expect(extras.ancho_m as number, it.id).toBeGreaterThan(0);
      if ('alto_m' in extras) expect(extras.alto_m as number, it.id).toBeGreaterThan(0);
      expect(extras.precio_usd as number, it.id).toBeGreaterThanOrEqual(0);
    }
  });
  it('las pantallas llevan su medida real por la diagonal', () => {
    const s = newState();
    addItem(s, 'desk-avt', false);
    const it = addItem(s, 'mon-27', false);
    const { extras } = itemInfo(s, it);
    expect(extras.ancho_m as number).toBeGreaterThan(0.55);
    expect(extras.ancho_m as number).toBeLessThan(0.65);
  });
  it('la fuente solo aparece si el producto la tiene', () => {
    const s = newState();
    const it = addItem(s, 'desk-avt', false);
    const { extras } = itemInfo(s, it);
    expect('fuente' in extras).toBe(!!product('desk-avt').source);
  });
  it('los nombres repetidos se numeran', () => {
    expect(uniqueNames(['Planta', 'Silla', 'Planta', 'Planta'])).toEqual(['Planta', 'Silla', 'Planta 2', 'Planta 3']);
  });
  it('el archivo se nombra con el perfil y la fecha, sin tildes', () => {
    const s = newState();
    s.profile = 'sim';
    expect(exportName(s, 'glb', new Date('2026-10-31T12:00:00Z'))).toBe('AVTaller-setup-simracing-2026-10-31.glb');
    expect(sceneInfo(s, '0.39.0').unidades).toContain('metros');
  });
});

describe('paquete de descarga (ZIP)', () => {
  const enc = new TextEncoder();
  it('CRC-32 estándar', () => {
    expect(crc32(enc.encode('123456789'))).toBe(0xcbf43926);
  });
  it('arma un ZIP válido con sus archivos y nombres en UTF-8', () => {
    const z = zip([{ name: 'modelo.glb', data: new Uint8Array([1, 2, 3]) }, { name: 'LÉEME.txt', data: enc.encode('hola') }]);
    const v = new DataView(z.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    const end = z.length - 22;
    expect(v.getUint32(end, true)).toBe(0x06054b50);
    expect(v.getUint16(end + 10, true)).toBe(2);
    const cdOff = v.getUint32(end + 16, true);
    expect(v.getUint32(cdOff, true)).toBe(0x02014b50);
    expect(v.getUint32(cdOff + 16, true)).toBe(crc32(new Uint8Array([1, 2, 3])));
  });
  it('el inventario tiene una fila por objeto y decimales con coma', () => {
    const s = newState();
    loadPreset(s, 'studio');
    const lines = inventoryCsv(s).trim().split('\r\n');
    expect(lines.length).toBe(s.items.length + 1);
    expect(lines[0]).toContain('precio_usd');
    expect(lines.slice(1).some((l) => /;\d+,\d+;/.test(l))).toBe(true);
    expect(readme(s, 'm.glb', '0.40.0')).toContain('m.glb');
  });
});

describe('prompt para render con IA', () => {
  it('nombra colores en inglés con su hex', () => {
    expect(colorWord('#000000')).toBe('black (#000000)');
    expect(colorWord('#ffffff')).toBe('white (#ffffff)');
    expect(colorWord('#6b5340')).toContain('brown');
    expect(colorWord('#2f3a33')).toContain('green');
  });
  it('no repite la marca ni nombra marcas genéricas', () => {
    const s = newState();
    const hue = CATALOG.find((p) => p.brand === 'Philips Hue');
    if (hue) expect(modelOf(addItem(s, hue.id, false))).not.toMatch(/Hue Hue/);
    const gen = CATALOG.find((p) => p.brand === 'Genérico');
    if (gen) expect(modelOf(addItem(s, gen.id, false))).not.toContain('Genérico');
  });
  it('describe acabados, objetos, luz y la orden de conservar la geometría', () => {
    for (const p of ['studio', 'creator', 'sim'] as Profile[]) {
      const s = newState();
      loadPreset(s, p);
      const r = buildRenderPrompt(s, 'iso');
      expect(r.prompt).toContain('STRICT REFERENCE');
      expect(r.prompt).toContain('FINISHES: floor in');
      expect(r.prompt).toContain('LIGHT:');
      expect(r.prompt).toMatch(/\d+(\.\d+)? × \d+(\.\d+)? m/);
      // Cada producto con marca propia aparece por su modelo.
      const named = s.items.filter((i) => !['Genérico', 'Cliente'].includes(product(i.id).brand) && product(i.id).kind !== 'opening');
      named.forEach((i) => expect(r.prompt, i.id).toContain(LOOKS[i.id][0]));
      expect(r.resumen.length).toBeGreaterThan(2);
    }
  });
  it('de noche no pide luz de sol', () => {
    const s = newState();
    loadPreset(s, 'studio');
    s.sun = { hour: 22 };
    expect(buildRenderPrompt(s, 'eye').prompt).toContain('Night scene');
  });
});

describe('prompt con productos reales', () => {
  it('todo producto del catálogo tiene ficha visual en inglés', () => {
    CATALOG.forEach((p) => {
      const l = LOOKS[p.id];
      expect(l, p.id).toBeDefined();
      expect(l[0].length, p.id).toBeGreaterThan(3);
      expect(l[1].length, p.id).toBeGreaterThan(8);
    });
  });
  it('pide dibujar el producto real con sus medidas y conservar la proporción', () => {
    const s = newState();
    loadPreset(s, 'creator');
    addItem(s, 'dyvlinge', false);
    const r = buildRenderPrompt(s, 'walk', '16:9');
    expect(r.prompt).toContain('REAL PRODUCTS');
    expect(r.prompt).toContain('IKEA DYVLINGE swivel armchair (73 × 81 × 83 cm, W × D × H)');
    expect(r.prompt).toContain('Kanto YU4');
    expect(r.prompt).toContain('aspect ratio 16:9');
    expect(r.prompt).toContain('AV TALLER / DISEÑO VIVO');
  });
  it('elige la proporción estándar más cercana', () => {
    expect(nearestRatio(1600, 900)).toBe('16:9');
    expect(nearestRatio(1600, 1000)).toBe('16:10');
    expect(nearestRatio(1000, 1000)).toBe('1:1');
    expect(nearestRatio(1200, 900)).toBe('4:3');
  });
});

describe('radio lo-fi', () => {
  const radio = (seed: number, n: number) => {
    const r = rng(seed);
    const out: Track[] = [nextTrack(r)];
    while (out.length < n) out.push(nextTrack(r, out[out.length - 1]));
    return out;
  };
  it('cada tema cambia de progresión, batería e instrumento respecto al anterior', () => {
    const ts = radio(7, 200);
    for (let i = 1; i < ts.length; i++) {
      expect(ts[i].prog).not.toBe(ts[i - 1].prog);
      expect(ts[i].drums).not.toBe(ts[i - 1].drums);
      expect(ts[i].timbre).not.toBe(ts[i - 1].timbre);
      expect(ts[i].drumsB).not.toBe(ts[i].drums);
    }
  });
  it('encadena tonalidades vecinas y tempos cercanos (sin saltos bruscos)', () => {
    const ts = radio(11, 200);
    for (let i = 1; i < ts.length; i++) {
      const d = (ts[i].key - ts[i - 1].key + 12) % 12;
      expect([7, 5, 3, 9, 2, 10]).toContain(d);
      expect(Math.abs(ts[i].bpm - ts[i - 1].bpm)).toBeLessThanOrEqual(4);
      expect(ts[i].bpm).toBeGreaterThanOrEqual(70);
      expect(ts[i].bpm).toBeLessThanOrEqual(86);
    }
  });
  it('tres horas de radio sin repetir un tema completo', () => {
    const ts = radio(3, 100);
    const secs = ts.reduce((a, t) => a + trackSeconds(t), 0);
    expect(secs).toBeGreaterThan(3 * 3600);
    const sig = (t: Track) => [t.key, t.bpm, t.prog, t.drums, t.drumsB, t.keysA, t.keysB, t.timbre, JSON.stringify(t.motif)].join('|');
    expect(new Set(ts.map(sig)).size).toBe(ts.length);
  });
  it('acordes en registro medio, bajo grave y secciones completas', () => {
    for (const t of radio(5, 40)) {
      for (let b = 0; b < trackBars(t); b++) {
        const { notes, bass } = chordAt(t, b);
        notes.forEach((m) => { expect(m).toBeGreaterThanOrEqual(44); expect(m).toBeLessThanOrEqual(76); });
        expect(bass).toBeGreaterThanOrEqual(36);
        expect(bass).toBeLessThanOrEqual(47);
        expect(sectionAt(t, b)).not.toBeNull();
      }
      expect(sectionAt(t, trackBars(t))).toBeNull();
      expect(t.sections[0].kind).toBe('intro');
      expect(t.sections[t.sections.length - 1].kind).toBe('salida');
      expect(trackSeconds(t)).toBeGreaterThan(100);
    }
    expect(PROGRESSIONS.length).toBeGreaterThanOrEqual(8);
    DRUMS.forEach((d) => { expect(d.k.length).toBe(16); expect(d.s.length).toBe(16); expect(d.h.length).toBe(16); });
  });
});

describe('reconstrucción por objeto (fichas de la escena)', () => {
  const setup = () => { const s = newState(); loadPreset(s, 'studio'); return s; };
  const changed = (a: Map<number, string>, b: Map<number, string>) => [...b].filter(([k, v]) => a.get(k) !== v).map(([k]) => k);
  it('mover la silla solo cambia la silla', () => {
    const s = setup();
    const k0 = itemKeys(s, computeRig(s));
    const r0 = roomKey(s);
    const chair = s.items.find((i) => product(i.id).kind === 'chair')!;
    chair.x += 0.3;
    const k1 = itemKeys(s, computeRig(s));
    // La silla se mueve sola; el rig (y con él el escritorio) solo cambia si la silla influye en él.
    expect(changed(k0, k1)).toContain(chair.uid);
    expect(changed(k0, k1).filter((u) => product(s.items.find((i) => i.uid === u)!.id).mount !== 'floor')).toEqual([]);
    expect(roomKey(s)).toBe(r0);
  });
  it('cambiar el tono de una planta no toca nada más', () => {
    const s = setup();
    const plant = s.items.find((i) => product(i.id).mount === 'floor' && product(i.id).kind !== 'desk' && product(i.id).kind !== 'chair')!;
    const k0 = itemKeys(s, computeRig(s));
    plant.tone = '#123456';
    expect(changed(k0, itemKeys(s, computeRig(s)))).toEqual([plant.uid]);
  });
  it('un accesorio del escritorio cambia solo el escritorio', () => {
    const s = setup();
    const k0 = itemKeys(s, computeRig(s));
    const acc = s.items.find((i) => product(i.id).kind === 'keyboard')!;
    acc.tone = '#222222';
    const rig = computeRig(s)!;
    expect(changed(k0, itemKeys(s, rig))).toEqual([rig.host.uid]);
    expect(itemKeys(s, rig).has(acc.uid)).toBe(false);
  });
  it('cambiar el piso cambia el cuarto pero no los objetos', () => {
    const s = setup();
    const k0 = itemKeys(s, computeRig(s));
    const r0 = roomKey(s);
    s.floor = 'porc120';
    expect(roomKey(s)).not.toBe(r0);
    expect(changed(k0, itemKeys(s, computeRig(s)))).toEqual([]);
  });
  it('cambiar de estilo rehace todo', () => {
    const s = setup();
    const k0 = itemKeys(s, computeRig(s));
    s.style = s.style === 'nordico' ? 'roble' : 'nordico';
    expect(changed(k0, itemKeys(s, computeRig(s))).length).toBe(k0.size);
  });
});
