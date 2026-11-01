/**
 * Música de fondo original, compuesta en vivo con Web Audio (sin archivos ni derechos de autor):
 * - Lo-fi: hip-hop suave a 76 BPM con piano eléctrico, bajo, batería con swing y disco de vinilo.
 * - Relajante: colchones cálidos y campanas con reverberación, sin batería.
 * - Enfoque: arpegios de piano a 84 BPM con pulso suave, para trabajar y estudiar.
 * Cada compás elige acordes de progresiones jazz (maj7, m7, 9) y la melodía improvisa sobre
 * sus notas, así nunca suena exactamente igual. Pesa unos pocos kB y funciona sin internet.
 */

export type Mood = 'lofi' | 'calma' | 'enfoque';
export const MOODS: Record<Mood, { name: string; bpm: number; hint: string }> = {
  lofi: { name: 'Lo-fi', bpm: 76, hint: 'Hip-hop suave con vinilo' },
  calma: { name: 'Relajante', bpm: 60, hint: 'Ambiente cálido, sin batería' },
  enfoque: { name: 'Enfoque', bpm: 84, hint: 'Piano para trabajar y estudiar' },
};

/** Progresiones (notas MIDI de cada acorde, un compás por acorde). */
const PROGS: number[][][] = [
  [[53, 57, 60, 64, 67], [52, 55, 59, 62], [50, 53, 57, 60, 64], [48, 52, 55, 59]], // Fmaj9 Em7 Dm9 Cmaj7
  [[45, 48, 52, 55, 59], [50, 53, 57, 60], [43, 47, 53, 57], [48, 52, 55, 59, 62]], // Am9 Dm7 G7 Cmaj9
  [[49, 53, 56, 60], [48, 51, 55, 58], [53, 56, 60, 63, 67], [46, 49, 53, 56]], // Dbmaj7 Cm7 Fm9 Bbm7
  [[51, 55, 58, 62], [50, 53, 57, 60], [48, 51, 55, 58], [46, 50, 53, 57]], // Ebmaj7 Dm7 Cm7 Bbmaj7
];
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Music {
  private ctx: BaseAudioContext | null = null;
  private out!: GainNode;
  private bus!: GainNode;
  private warm!: BiquadFilterNode;
  private rev!: ConvolverNode;
  private revIn!: GainNode;
  private dly!: DelayNode;
  private dlyIn!: GainNode;
  private wow!: OscillatorNode;
  private wowAmt!: GainNode;
  private noise!: AudioBuffer;
  private vinyl: AudioBufferSourceNode | null = null;
  private vinylGain!: GainNode;
  private timer = 0;
  private next = 0;
  private step = 0;
  private prog = PROGS[0];
  playing = false;
  mood: Mood = 'lofi';
  volume = 0.5;

  private setup(offline?: BaseAudioContext) {
    if (this.ctx && !offline) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const c = offline ?? new AC();
    this.ctx = c;
    this.out = c.createGain();
    this.out.gain.value = 0;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.out.connect(comp).connect(c.destination);
    // Todo pasa por un filtro de "calidez" (lo-fi: agudos recortados).
    this.warm = c.createBiquadFilter();
    this.warm.type = 'lowpass';
    this.warm.frequency.value = 4200;
    this.warm.Q.value = 0.5;
    this.warm.connect(this.out);
    this.bus = c.createGain();
    // "Wow" de cinta: un retardo muy corto que oscila lento desafina apenas toda la mezcla.
    const wob = c.createDelay(0.05);
    wob.delayTime.value = 0.006;
    this.bus.connect(wob).connect(this.warm);
    // Reverberación generada (cola de ruido que decae, 2,8 s).
    this.rev = c.createConvolver();
    const len = Math.floor(c.sampleRate * 2.8);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    this.rev.buffer = ir;
    this.revIn = c.createGain();
    this.revIn.gain.value = 0.35;
    this.revIn.connect(this.rev).connect(this.warm);
    // Eco suave para la melodía.
    this.dly = c.createDelay(2);
    const fb = c.createGain();
    fb.gain.value = 0.32;
    const dlp = c.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 1800;
    this.dlyIn = c.createGain();
    this.dlyIn.gain.value = 0.3;
    this.dlyIn.connect(this.dly);
    this.dly.connect(dlp).connect(fb).connect(this.dly);
    dlp.connect(this.bus);
    this.wow = c.createOscillator();
    this.wow.frequency.value = 0.35;
    this.wowAmt = c.createGain();
    this.wowAmt.gain.value = 0.0011;
    this.wow.connect(this.wowAmt).connect(wob.delayTime);
    this.wow.start();
    // Ruido blanco de 2 s para batería y vinilo.
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.vinylGain = c.createGain();
    this.vinylGain.connect(this.out);
  }

  /** Disco de vinilo: siseo y chasquidos sueltos, en bucle. */
  private startVinyl() {
    const c = this.ctx as BaseAudioContext;
    this.vinyl?.stop();
    const b = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * 0.06;
      if (Math.random() < 0.00018) { const amp = rnd(0.3, 0.9); for (let k = 0; k < 40 && i + k < d.length; k++) d[i + k] += amp * Math.exp(-k / 6) * (Math.random() * 2 - 1); }
    }
    const s = c.createBufferSource();
    s.buffer = b;
    s.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3500;
    s.connect(lp).connect(this.vinylGain);
    s.start();
    this.vinyl = s;
    this.vinylGain.gain.value = this.mood === 'lofi' ? 0.22 : this.mood === 'calma' ? 0.08 : 0.06;
  }

  /* ------------------------------ Instrumentos ------------------------------ */

  /** Piano eléctrico: seno + armónico de octava, ataque corto y caída larga. */
  private keys(m: number, t: number, vel: number, dur: number, send = 0, bright = 1) {
    const c = this.ctx as BaseAudioContext;
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500 + 900 * bright;
    const o1 = c.createOscillator();
    const o2 = c.createOscillator();
    o1.type = 'sine';
    o2.type = 'triangle';
    o1.frequency.value = hz(m);
    o2.frequency.value = hz(m) * 2;
    o1.detune.value = rnd(-5, 5);
    o2.detune.value = rnd(-5, 5);
    const g2 = c.createGain();
    g2.gain.value = 0.12 * bright;
    o1.connect(g);
    o2.connect(g2).connect(g);
    g.connect(lp).connect(this.bus);
    if (send) { const sg = c.createGain(); sg.gain.value = send; lp.connect(sg).connect(this.dlyIn); }
    lp.connect(this.revIn);
    const a = 0.2 * vel;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(a, t + 0.008);
    g.gain.exponentialRampToValueAtTime(a * 0.35, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  }

  /** Colchón: dos sierras desafinadas por nota, filtradas y con ataque lento. */
  private pad(m: number, t: number, dur: number) {
    const c = this.ctx as BaseAudioContext;
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(950, t + dur / 2);
    lp.frequency.linearRampToValueAtTime(600, t + dur);
    for (const det of [-9, 8]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(m);
      o.detune.value = det;
      o.connect(g);
      o.start(t);
      o.stop(t + dur + 2.6);
    }
    g.connect(lp);
    lp.connect(this.bus);
    lp.connect(this.revIn);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.032, t + 1.6);
    g.gain.setValueAtTime(0.032, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + 2.5);
  }

  /** Campana suave (relajante): seno con un parcial inarmónico. */
  private bell(m: number, t: number) {
    const c = this.ctx as BaseAudioContext;
    const g = c.createGain();
    for (const [mul, amp] of [[1, 1], [2.76, 0.25]] as const) {
      const o = c.createOscillator();
      o.frequency.value = hz(m) * mul;
      const og = c.createGain();
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + 4);
    }
    g.connect(this.revIn);
    g.connect(this.bus);
    const sg = c.createGain();
    sg.gain.value = 0.5;
    g.connect(sg).connect(this.dlyIn);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 3.8);
  }

  private bass(m: number, t: number, dur: number, vel = 1) {
    const c = this.ctx as BaseAudioContext;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = hz(m);
    const o2 = c.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = hz(m);
    const g = c.createGain();
    const g2 = c.createGain();
    g2.gain.value = 0.25;
    o.connect(g);
    o2.connect(g2).connect(g);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    g.connect(lp).connect(this.bus);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16 * vel, t + 0.015);
    g.gain.setValueAtTime(0.15 * vel, t + dur * 0.8);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  }

  private kick(t: number, vel = 1) {
    const c = this.ctx as BaseAudioContext;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(115, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.13);
    g.gain.setValueAtTime(0.45 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    o.connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + 0.4);
  }

  private noiseHit(t: number, type: BiquadFilterType, f: number, q: number, amp: number, len: number, rev = 0) {
    const c = this.ctx as BaseAudioContext;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const bp = c.createBiquadFilter();
    bp.type = type;
    bp.frequency.value = f;
    bp.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    s.connect(bp).connect(g).connect(this.bus);
    if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.revIn); }
    s.start(t, rnd(0, 1.5));
    s.stop(t + len + 0.02);
  }

  private snare(t: number, vel = 1) {
    this.noiseHit(t, 'bandpass', 1900, 0.8, 0.28 * vel, 0.2, 0.3);
    const c = this.ctx as BaseAudioContext;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.value = 185;
    const g = c.createGain();
    g.gain.setValueAtTime(0.12 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + 0.1);
  }

  private hat(t: number, vel = 1, open = false) {
    this.noiseHit(t, 'highpass', 7200, 0.7, 0.07 * vel, open ? 0.22 : 0.045);
  }

  /* ------------------------------ Compositor ------------------------------ */

  /** Programa una semicorchea (16 por compás). */
  private play16(n: number, t: number) {
    const mood = this.mood;
    const spb = 60 / MOODS[mood].bpm;
    const s16 = spb / 4;
    const bar = Math.floor(n / 16);
    const k = n % 16;
    const barsPerChord = mood === 'calma' ? 2 : 1;
    if (k === 0 && bar % (4 * barsPerChord) === 0) this.prog = PROGS[Math.floor(Math.random() * PROGS.length)];
    const chord = this.prog[Math.floor(bar / barsPerChord) % 4];
    const root = chord[0];
    const bassNote = 36 + ((root - 36) % 12);
    const tones = chord.map((m) => m + 12);
    // Swing: las semicorcheas "de atrás" llegan un poco tarde.
    const sw = k % 2 === 1 ? s16 * (mood === 'enfoque' ? 0.12 : 0.22) : 0;
    const tt = t + sw;

    if (mood === 'lofi') {
      if (k === 0) chord.forEach((m, i) => this.keys(m, t + i * 0.014, 0.9, spb * 3.6));
      if (k === 10 && Math.random() < 0.6) chord.slice(1).forEach((m, i) => this.keys(m, tt + i * 0.012, 0.45, spb * 1.6));
      if (k === 0) this.bass(bassNote, t, spb * 1.6);
      if (k === 10) this.bass(bassNote + (Math.random() < 0.5 ? 7 : 0), tt, spb * 1.2, 0.8);
      if (k === 0 || (k === 10 && Math.random() < 0.7) || (k === 7 && Math.random() < 0.25)) this.kick(tt, k === 0 ? 1 : 0.75);
      if (k === 4 || k === 12) this.snare(tt, rnd(0.85, 1));
      if (k % 2 === 0) this.hat(tt, rnd(0.45, 0.8), k === 14 && Math.random() < 0.3);
      else if (Math.random() < 0.15) this.hat(tt, 0.3);
      // Melodía suelta sobre las notas del acorde, con eco.
      if (bar % 2 === 1 && [2, 6, 9, 13].includes(k) && Math.random() < 0.45) this.keys(tones[Math.floor(Math.random() * tones.length)], tt, 0.6, spb * 1.8, 0.6, 1.3);
    } else if (mood === 'calma') {
      if (k === 0 && bar % 2 === 0) chord.forEach((m) => this.pad(m, t, spb * 8));
      if (k === 0 && bar % 2 === 0) this.bass(bassNote, t, spb * 7.5, 0.5);
      if ((k === 0 || k === 8) && Math.random() < 0.35) this.bell(tones[Math.floor(Math.random() * tones.length)] + 12, t + rnd(0, s16));
    } else {
      // Enfoque: arpegio en corcheas que sube y baja por el acorde.
      if (k % 2 === 0) {
        const seq = [...chord, ...chord.slice(1, -1).reverse()].map((m) => m + 12);
        const note = seq[(k / 2 + bar * 8) % seq.length];
        this.keys(note, tt, k % 8 === 0 ? 0.75 : 0.5, spb * 1.4, 0.25, 1.15);
      }
      if (k === 0) this.bass(bassNote, t, spb * 3.5, 0.7);
      if (k === 0 || k === 8) this.kick(t, 0.45);
      if (k % 4 === 2) this.hat(tt, 0.35);
    }
  }

  private schedule = () => {
    const c = this.ctx;
    if (!c || !this.playing) return;
    // En segundo plano los temporizadores se frenan: se programa más adelante para no cortar.
    const ahead = document.hidden ? 1.6 : 0.2;
    const s16 = 60 / MOODS[this.mood].bpm / 4;
    while (this.next < c.currentTime + ahead) {
      this.play16(this.step, this.next);
      this.next += s16;
      this.step++;
    }
  };

  private level() { return Math.pow(this.volume, 2) * 1.4; }

  async start() {
    this.setup();
    const c = this.ctx as AudioContext;
    if (c.state === 'suspended') await c.resume();
    if (this.playing) return;
    this.playing = true;
    this.warm.frequency.value = this.mood === 'lofi' ? 3600 : 6500;
    this.startVinyl();
    this.step = 0;
    this.next = c.currentTime + 0.08;
    this.out.gain.cancelScheduledValues(c.currentTime);
    this.out.gain.setValueAtTime(this.out.gain.value, c.currentTime);
    this.out.gain.linearRampToValueAtTime(this.level(), c.currentTime + 1.2);
    clearInterval(this.timer);
    this.timer = window.setInterval(this.schedule, 40);
    this.schedule();
  }

  /** Muestra sin tiempo real (para probar o escuchar un ambiente): devuelve el audio de `seconds` s. */
  async render(mood: Mood, seconds: number): Promise<AudioBuffer> {
    const off = new OfflineAudioContext(2, Math.ceil(44100 * seconds), 44100);
    this.mood = mood;
    this.setup(off);
    this.out.gain.value = this.level();
    this.warm.frequency.value = mood === 'lofi' ? 3600 : 6500;
    this.startVinyl();
    const s16 = 60 / MOODS[mood].bpm / 4;
    for (let n = 0, t = 0.05; t < seconds - 0.5; n++, t += s16) this.play16(n, t);
    const buf = await off.startRendering();
    this.ctx = null;
    return buf;
  }

  stop() {
    const c = this.ctx;
    if (!c || !this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    this.out.gain.cancelScheduledValues(c.currentTime);
    this.out.gain.setValueAtTime(this.out.gain.value, c.currentTime);
    this.out.gain.linearRampToValueAtTime(0, c.currentTime + 0.6);
    window.setTimeout(() => { if (!this.playing) { this.vinyl?.stop(); this.vinyl = null; (c as AudioContext).suspend(); } }, 800);
  }

  async setMood(m: Mood) {
    if (m === this.mood) return;
    this.mood = m;
    if (this.playing) {
      // Fundido corto al cambiar de ambiente.
      this.stop();
      await new Promise((r) => setTimeout(r, 850));
      await this.start();
    }
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    const c = this.ctx;
    if (c && this.playing) this.out.gain.setTargetAtTime(this.level(), c.currentTime, 0.1);
  }
}
