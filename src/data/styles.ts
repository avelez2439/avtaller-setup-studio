import type { Profile, Room, StyleDef } from '../core/types';

export const STYLES: StyleDef[] = [
  { key: 'roble', name: 'Roble y piedra', wall: '#e7e2d6', accent: 'stone', floor: 'planks', floorC: '#b48a5f', wood: '#a3714a', metal: '#2a2928', fabric: '#cfc6b8', led: '#ffd3a0' },
  { key: 'ladrillo', name: 'Ladrillo industrial', wall: '#d6d1c8', accent: 'brick', floor: 'concrete', floorC: '#8f8c86', wood: '#6b4a31', metal: '#1c1c1b', fabric: '#4b4a47', led: '#ffae6a' },
  { key: 'minimal', name: 'Minimal claro', wall: '#f1efe9', accent: null, floor: 'planks', floorC: '#d6c4a3', wood: '#c9ae86', metal: '#e4e2dc', fabric: '#9da29e', led: '#e6eeff' },
  { key: 'motor', name: 'Motorsport', wall: '#2c2c2a', accent: 'panel', floor: 'rubber', floorC: '#2a2a28', wood: '#3b2d22', metal: '#151514', fabric: '#1f1f1e', led: '#d97757' },
];

export function styleOf(key: string): StyleDef {
  return STYLES.find((s) => s.key === key) ?? STYLES[0];
}

export interface Preset { style: string; room: Room; items: string[] }

export const PRESETS: Record<Profile, Preset> = {
  sim: {
    style: 'motor', room: { w: 3.6, l: 4.2, h: 2.5 },
    items: ['cock-avt', 'mon-triple', 'acu-avt', 'rug', 'ac-split', 'ceil-led', 'led-govee', 'tower', 'ups-apc', 'spk-creative'],
  },
  gamer: {
    style: 'ladrillo', room: { w: 3.4, l: 3.8, h: 2.5 },
    items: ['desk-avt', 'ch-marsail', 'mon-34', 'arm-huanuo', 'spk-creative', 'cam-logi', 'mic-fifine', 'bar-quntis', 'led-govee', 'ceil-led', 'acu-tonor', 'kallax', 'tower', 'fan-tower'],
  },
  office: {
    style: 'roble', room: { w: 3.6, l: 4.0, h: 2.6 },
    items: ['desk-uplift', 'ch-aeron', 'mon-27', 'mon-27', 'arm-huanuo', 'cam-logi', 'bar-benq', 'spk-kef', 'ceil-led', 'lamp-floor', 'lib-avt', 'rug', 'molding', 'ac-split'],
  },
};

export const PROFILE_NAMES: Record<Profile, string> = { sim: 'Simracing', gamer: 'Gamer', office: 'Oficina' };
