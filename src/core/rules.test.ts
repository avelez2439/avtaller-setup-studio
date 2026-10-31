import { describe, expect, it } from 'vitest';
import { CATALOG } from '../data/catalog';
import { PRESETS } from '../data/styles';
import { addItem, collides, footprint, inside, loadPreset, newState, rotateItem } from './layout';
import { analyze, budget, fovDeg, reverb, screenWidth } from './rules';
import { computeRig } from './rig';
import { priceText } from './format';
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
  it('los presets solo usan productos existentes', () => {
    Object.values(PRESETS).forEach((p) => p.items.forEach((id) => expect(() => product(id)).not.toThrow()));
  });
});

describe('ubicación', () => {
  (['sim', 'gamer', 'office'] as Profile[]).forEach((p) =>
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

describe('productos IKEA Colombia', () => {
  const ikea = CATALOG.filter((p) => p.id.startsWith('ik-'));
  it('hay 4 escritorios y 5 sillas con precio en pesos y fuente', () => {
    expect(ikea.filter((p) => p.kind === 'desk')).toHaveLength(4);
    expect(ikea.filter((p) => p.kind === 'chair')).toHaveLength(5);
    ikea.forEach((p) => {
      expect(p.cop, p.id).toBeGreaterThan(0);
      expect(p.source, p.id).toMatch(/^https:\/\/www\.ikea\.com\/co\/es\/p\//);
      expect(p.look, p.id).toBeDefined();
    });
  });
  it('en pesos muestra el precio exacto de la tienda', () => {
    const s = newState();
    s.cur = 'COP';
    s.trm = 4321;
    expect(priceText(s, product('ik-micke'))).toBe('$ ' + (499990).toLocaleString('es-CO'));
  });
  it('UTESPELARE se ajusta a la estatura dentro de 68–78 cm', () => {
    const s = newState();
    s.stature = 160;
    addItem(s, 'ik-utespelare');
    expect(computeRig(s)!.top).toBeCloseTo(0.68, 6);
    s.stature = 200;
    expect(computeRig(s)!.top).toBeCloseTo(0.78, 6);
  });
  it('las sillas IKEA validan su rango de asiento', () => {
    const s = newState();
    s.stature = 175;
    addItem(s, 'ik-lagkapten');
    addItem(s, 'ik-markus');
    expect(analyze(s).rules.find((r) => r.key === 'ergo-seat')).toBeDefined();
  });
});

describe('varias sillas', () => {
  it('una segunda silla no queda encima de la primera', () => {
    const s = newState();
    addItem(s, 'ik-utespelare');
    const a = addItem(s, 'ik-renberget');
    const b = addItem(s, 'ik-millberget');
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.6);
  });
});
