/**
 * Planificador de la radio lo-fi (puro, sin Web Audio, para poder probarlo).
 * Cada "tema" dura 2 a 3 minutos y tiene forma de canción (intro, A, B, quiebre, salida); el
 * siguiente arranca en una tonalidad vecina (círculo de quintas o relativa) y a un tempo cercano,
 * con otra progresión, otra batería, otro instrumento y otro motivo melódico. Así la música
 * fluye sin cortes y puede sonar horas sin repetirse.
 */

/** Generador pseudoaleatorio con semilla (mulberry32): mismos temas para la misma semilla. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Calidades de acorde (semitonos desde la fundamental), voicings suaves de jazz. */
const Q = {
  maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 14], m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 14], dom9: [0, 4, 10, 14], m11: [0, 3, 10, 14, 17],
} as const;
type Quality = keyof typeof Q;

/** Progresiones de 4 compases en grados (semitonos sobre la tónica) y calidad. */
export const PROGRESSIONS: [number, Quality][][] = [
  [[5, 'maj7'], [4, 'm7'], [2, 'm7'], [0, 'maj7']], // IV iii ii I
  [[2, 'm9'], [7, 'dom9'], [0, 'maj9'], [9, 'm9']], // ii V I vi
  [[9, 'm9'], [2, 'm7'], [7, 'dom9'], [0, 'maj9']], // vi ii V I
  [[0, 'maj9'], [9, 'm7'], [2, 'm9'], [7, 'dom9']], // I vi ii V
  [[5, 'maj9'], [7, 'dom9'], [4, 'm7'], [9, 'm9']], // IV V iii vi
  [[9, 'm9'], [5, 'maj7'], [0, 'maj9'], [7, 'dom9']], // vi IV I V
  [[2, 'm9'], [4, 'm7'], [5, 'maj7'], [4, 'm7']], // ii iii IV iii
  [[0, 'maj7'], [10, 'maj7'], [5, 'maj7'], [5, 'm7']], // I bVII IV iv (prestado)
  [[9, 'm11'], [4, 'm7'], [5, 'maj9'], [2, 'm9']], // vi iii IV ii
  [[5, 'maj7'], [5, 'm7'], [0, 'maj9'], [9, 'm9']], // IV iv I vi
];

/** Baterías de 16 semicorcheas: x = golpe, o = golpe suave. */
export const DRUMS = [
  { name: 'boom bap', k: 'x.........x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
  { name: 'empujada', k: 'x......x..x.....', s: '....x.......x...', h: 'x.xox.xox.xox.xo' },
  { name: 'medio tiempo', k: 'x.........x.x...', s: '........x.......', h: 'x.x.x.x.x.x.x.x.' },
  { name: 'perezosa', k: 'x..x......x.....', s: '....x.......x..o', h: 'x...x...x...x...' },
  { name: 'semicorcheas', k: 'x.....x...x.....', s: '....x.......x...', h: 'xoxoxoxoxoxoxoxo' },
  { name: 'aro', k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xx' },
];

export type KeysStyle = 'bloque' | 'quebrado' | 'golpes';
export type Timbre = 'rhodes' | 'piano' | 'pulsado';
export type SectionKind = 'intro' | 'a' | 'b' | 'quiebre' | 'salida';

export interface Section { kind: SectionKind; bars: number }
export interface Track {
  n: number;
  name: string;
  key: number; // 0 = Do … 11 = Si
  bpm: number;
  prog: number; // índice en PROGRESSIONS
  drums: number; // índice en DRUMS
  drumsB: number; // batería de la parte B
  keysA: KeysStyle;
  keysB: KeysStyle;
  timbre: Timbre;
  swing: number; // 0,12 a 0,26 de semicorchea
  /** Motivo melódico de 2 compases: [semicorchea 0–31, índice de nota del acorde]. */
  motif: [number, number][];
  sections: Section[];
}

const KEY_NAMES = ['Do', 'Re♭', 'Re', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
export const keyName = (k: number) => KEY_NAMES[((k % 12) + 12) % 12];

const NAME_A = ['Tarde', 'Lluvia', 'Café', 'Neblina', 'Ventana', 'Madera', 'Domingo', 'Ladrillo', 'Taller', 'Balcón', 'Biblioteca', 'Plano'];
const NAME_B = ['en Laureles', 'de octubre', 'sobre el roble', 'a las cuatro', 'en El Poblado', 'de nogal', 'lenta', 'tibia', 'en Envigado', 'de papel', 'sin prisa', 'en la terraza'];

const FORMS: Section[][] = [
  [{ kind: 'intro', bars: 4 }, { kind: 'a', bars: 8 }, { kind: 'b', bars: 8 }, { kind: 'quiebre', bars: 4 }, { kind: 'a', bars: 8 }, { kind: 'salida', bars: 4 }],
  [{ kind: 'intro', bars: 4 }, { kind: 'a', bars: 8 }, { kind: 'a', bars: 8 }, { kind: 'quiebre', bars: 4 }, { kind: 'b', bars: 8 }, { kind: 'salida', bars: 4 }],
  [{ kind: 'intro', bars: 2 }, { kind: 'a', bars: 8 }, { kind: 'b', bars: 8 }, { kind: 'a', bars: 8 }, { kind: 'quiebre', bars: 4 }, { kind: 'b', bars: 8 }, { kind: 'salida', bars: 4 }],
  [{ kind: 'intro', bars: 4 }, { kind: 'b', bars: 8 }, { kind: 'a', bars: 8 }, { kind: 'quiebre', bars: 4 }, { kind: 'a', bars: 8 }, { kind: 'b', bars: 4 }, { kind: 'salida', bars: 4 }],
];

const pick = <T>(r: () => number, a: readonly T[]): T => a[Math.floor(r() * a.length)];
const pickOther = (r: () => number, n: number, not: number) => { let i = Math.floor(r() * n); if (i === not) i = (i + 1 + Math.floor(r() * (n - 1))) % n; return i; };

/** Tema siguiente: tonalidad vecina, tempo cercano y todo lo demás distinto del anterior. */
export function nextTrack(r: () => number, prev?: Track): Track {
  // Vecinas: quinta arriba o abajo, relativa (±3) o la misma con otra progresión.
  const key = prev ? (prev.key + pick(r, [7, 5, 3, -3, 2, -2]) + 12) % 12 : Math.floor(r() * 12);
  const bpm = prev ? Math.max(70, Math.min(86, prev.bpm + pick(r, [-4, -2, 2, 4, 3, -3]))) : 74 + Math.floor(r() * 7);
  const prog = prev ? pickOther(r, PROGRESSIONS.length, prev.prog) : Math.floor(r() * PROGRESSIONS.length);
  const drums = prev ? pickOther(r, DRUMS.length, prev.drums) : Math.floor(r() * DRUMS.length);
  const styles: KeysStyle[] = ['bloque', 'quebrado', 'golpes'];
  const keysA = pick(r, styles);
  const timbres: Timbre[] = ['rhodes', 'piano', 'pulsado'];
  const timbre = prev ? timbres[pickOther(r, 3, timbres.indexOf(prev.timbre))] : pick(r, timbres);
  // Motivo: 4 a 6 notas en 2 compases, en tiempos "lo-fi" (contratiempos).
  const slots = [2, 3, 6, 7, 10, 11, 14, 18, 19, 22, 26, 27, 30];
  const nNotes = 4 + Math.floor(r() * 3);
  const chosen = [...slots].sort(() => r() - 0.5).slice(0, nNotes).sort((a, b) => a - b);
  const motif = chosen.map((s) => [s, Math.floor(r() * 5)] as [number, number]);
  const n = (prev?.n ?? 0) + 1;
  return {
    n,
    name: `${pick(r, NAME_A)} ${pick(r, NAME_B)}`,
    key, bpm, prog, drums,
    drumsB: pickOther(r, DRUMS.length, drums),
    keysA,
    keysB: styles[pickOther(r, 3, styles.indexOf(keysA))],
    timbre,
    swing: Math.round((0.12 + r() * 0.14) * 100) / 100,
    motif,
    sections: pick(r, FORMS),
  };
}

export const trackBars = (t: Track) => t.sections.reduce((a, s) => a + s.bars, 0);
export const trackSeconds = (t: Track) => (trackBars(t) * 4 * 60) / t.bpm;

/** Dónde cae un compás del tema: sección, compás dentro de ella y si es el último (para el remate). */
export function sectionAt(t: Track, bar: number): { s: Section; i: number; last: boolean } | null {
  let b = bar;
  for (const s of t.sections) {
    if (b < s.bars) return { s, i: b, last: b === s.bars - 1 };
    b -= s.bars;
  }
  return null;
}

/** Notas MIDI del acorde del compás (registro medio, 45–76) y nota del bajo (36–47). */
export function chordAt(t: Track, bar: number): { notes: number[]; bass: number } {
  const [deg, q] = PROGRESSIONS[t.prog][bar % 4];
  let root = 48 + ((t.key + deg) % 12);
  if (root > 55) root -= 12;
  const notes = Q[q].map((i) => root + i);
  return { notes, bass: 36 + ((root - 36) % 12) };
}
