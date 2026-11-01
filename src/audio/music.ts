import { chordAt, DRUMS, nextTrack, rng, sectionAt, type KeysStyle, type SectionKind, type Track } from '../core/lofi';

/**
 * Radio lo-fi original, compuesta en vivo con Web Audio (sin archivos ni derechos de autor).
 * El planificador (src/core/lofi.ts) arma temas de 2 a 3 minutos con forma de canción; aquí se
 * tocan con piano eléctrico, piano de fieltro o un pulsado tipo guitarra, bajo, batería con swing,
 * vinilo, cinta, reverberación y eco. Los temas se encadenan en tonalidades vecinas, sin cortes.
 */

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Brillo del filtro general por sección (Hz): los quiebres suenan "bajo el agua". */
const CUTOFF: Record<SectionKind, number> = { intro: 1500, a: 3600, b: 4300, quiebre: 950, salida: 2400 };

export class Music {
  private ctx: BaseAudioContext | null = null;
  private out!: GainNode;
  private bus!: GainNode;
  private warm!: BiquadFilterNode;
  private revIn!: GainNode;
  private dlyIn!: GainNode;
  private dly!: DelayNode;
  private noise!: AudioBuffer;
  private vinyl: AudioBufferSourceNode | null = null;
  private vinylGain!: GainNode;
  private timer = 0;
  private next = 0;
  private k = 0;
  private bar = 0;
  private rand = rng(Date.now());
  private skipNext = false;
  track: Track = nextTrack(this.rand);
  playing = false;
  volume = 0.5;
  /** Avisa cuando empieza un tema (para mostrar su nombre). */
  onTrack: ((t: Track) => void) | null = null;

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
    this.warm = c.createBiquadFilter();
    this.warm.type = 'lowpass';
    this.warm.frequency.value = 3600;
    this.warm.Q.value = 0.6;
    this.warm.connect(this.out);
    this.bus = c.createGain();
    // "Wow" de cinta: un retardo muy corto que oscila lento desafina apenas toda la mezcla.
    const wob = c.createDelay(0.05);
    wob.delayTime.value = 0.006;
    this.bus.connect(wob).connect(this.warm);
    const wow = c.createOscillator();
    wow.frequency.value = 0.33;
    const wowAmt = c.createGain();
    wowAmt.gain.value = 0.0011;
    wow.connect(wowAmt).connect(wob.delayTime);
    wow.start();
    // Reverberación generada (cola de ruido que decae, 2,4 s).
    const rev = c.createConvolver();
    const len = Math.floor(c.sampleRate * 2.4);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4);
    }
    rev.buffer = ir;
    this.revIn = c.createGain();
    this.revIn.gain.value = 0.3;
    this.revIn.connect(rev).connect(this.warm);
    // Eco para la melodía (el tiempo se ajusta al tempo de cada tema).
    this.dly = c.createDelay(2);
    const fb = c.createGain();
    fb.gain.value = 0.3;
    const dlp = c.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 1800;
    this.dlyIn = c.createGain();
    this.dlyIn.gain.value = 0.32;
    this.dlyIn.connect(this.dly);
    this.dly.connect(dlp).connect(fb).connect(this.dly);
    dlp.connect(this.bus);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.vinylGain = c.createGain();
    this.vinylGain.gain.value = 0.22;
    this.vinylGain.connect(this.out);
  }

  /** Disco de vinilo: siseo y chasquidos sueltos, en bucle. */
  private startVinyl() {
    const c = this.ctx as BaseAudioContext;
    this.vinyl?.stop();
    const b = c.createBuffer(1, c.sampleRate * 5, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * 0.06;
      if (Math.random() < 0.00016) { const amp = rnd(0.3, 0.9); for (let j = 0; j < 40 && i + j < d.length; j++) d[i + j] += amp * Math.exp(-j / 6) * (Math.random() * 2 - 1); }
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
  }

  /* ------------------------------ Instrumentos ------------------------------ */

  /** Una nota del instrumento del tema: piano eléctrico, piano de fieltro o pulsado. */
  private voice(m: number, t: number, vel: number, dur: number, send = 0, bright = 1) {
    const c = this.ctx as BaseAudioContext;
    const timbre = this.track.timbre;
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    const osc = (type: OscillatorType, mul: number, amp: number) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = hz(m) * mul;
      o.detune.value = rnd(-5, 5);
      const og = c.createGain();
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + dur + 0.1);
    };
    let a = 0.2 * vel;
    let decay = dur;
    if (timbre === 'rhodes') {
      osc('sine', 1, 1);
      osc('triangle', 2, 0.12 * bright);
      lp.frequency.value = 1500 + 900 * bright;
    } else if (timbre === 'piano') {
      // Piano de fieltro: ataque blando, parciales que se apagan rápido.
      osc('triangle', 1, 1);
      osc('sine', 2, 0.25);
      osc('sine', 3, 0.08 * bright);
      lp.frequency.value = 1100 + 700 * bright;
      decay = Math.min(dur, 2.2);
      a *= 0.9;
    } else {
      // Pulsado (guitarra o kalimba apagada): el filtro se cierra justo después del ataque.
      osc('sawtooth', 1, 0.5);
      osc('sine', 1, 0.8);
      lp.frequency.setValueAtTime(2600 * bright, t);
      lp.frequency.exponentialRampToValueAtTime(500, t + 0.25);
      decay = Math.min(dur, 0.9);
      a *= 0.85;
    }
    g.connect(lp).connect(this.bus);
    if (send) { const sg = c.createGain(); sg.gain.value = send; lp.connect(sg).connect(this.dlyIn); }
    lp.connect(this.revIn);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(a, t + (timbre === 'piano' ? 0.015 : 0.006));
    g.gain.exponentialRampToValueAtTime(a * 0.35, t + Math.min(0.5, decay * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
  }

  private bass(m: number, t: number, dur: number, vel = 1) {
    const c = this.ctx as BaseAudioContext;
    const g = c.createGain();
    for (const [type, amp] of [['sine', 1], ['triangle', 0.25]] as const) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = hz(m);
      const og = c.createGain();
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    g.connect(lp).connect(this.bus);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16 * vel, t + 0.015);
    g.gain.setValueAtTime(0.15 * vel, t + dur * 0.8);
    g.gain.linearRampToValueAtTime(0, t + dur);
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

  /** Golpe de aro (rim): seco y corto. */
  private rim(t: number, vel = 1) { this.noiseHit(t, 'bandpass', 3200, 3, 0.22 * vel, 0.06, 0.2); }

  private hat(t: number, vel = 1, open = false) { this.noiseHit(t, 'highpass', 7200, 0.7, 0.07 * vel, open ? 0.22 : 0.045); }

  /* ------------------------------ Compositor ------------------------------ */

  private s16() { return 60 / this.track.bpm / 4; }

  /** Programa una semicorchea del tema en curso; al terminar el tema, encadena el siguiente. */
  private play16(t: number) {
    const k = this.k;
    if (k === 0) {
      let sec = sectionAt(this.track, this.bar);
      if (!sec || this.skipNext) {
        this.skipNext = false;
        this.track = nextTrack(this.rand, this.track);
        this.bar = 0;
        sec = sectionAt(this.track, 0);
        const tr = this.track;
        const c = this.ctx as BaseAudioContext;
        if (this.onTrack && typeof AudioContext !== 'undefined' && c instanceof AudioContext) setTimeout(() => this.onTrack?.(tr), Math.max(0, (t - c.currentTime) * 1000));
      }
      // Filtro y eco según la sección (los quiebres se cierran, la salida se apaga).
      if (sec) {
        const f = CUTOFF[sec.s.kind];
        this.warm.frequency.cancelScheduledValues(t);
        this.warm.frequency.setTargetAtTime(sec.s.kind === 'salida' ? f * Math.pow(0.7, sec.i) : f, t, 0.8);
        this.dly.delayTime.setValueAtTime((60 / this.track.bpm) * 0.75, t);
      }
    }
    const sec = sectionAt(this.track, this.bar);
    if (!sec) return;
    const tr = this.track;
    const spb = 60 / tr.bpm;
    const s16 = spb / 4;
    const kind = sec.s.kind;
    const { notes, bass } = chordAt(tr, this.bar);
    const tones = notes.map((m) => m + 12);
    const sw = k % 2 === 1 ? s16 * tr.swing : 0;
    const tt = t + sw;

    // Batería: patrón de la parte (A o B); en la intro solo platillos al final, en el quiebre casi nada.
    const full = kind === 'a' || kind === 'b' || (kind === 'salida' && sec.i < 2);
    const pat = DRUMS[kind === 'b' ? tr.drumsB : tr.drums];
    const hum = () => rnd(0.75, 1);
    if (full) {
      const kc = pat.k[k];
      const sc = pat.s[k];
      const hc = pat.h[k];
      if (kc !== '.') this.kick(tt, (kc === 'x' ? 1 : 0.6) * hum());
      if (sc !== '.') { if (pat.name === 'aro') this.rim(tt, hum()); else this.snare(tt, (sc === 'x' ? 1 : 0.45) * hum()); }
      if (hc !== '.') this.hat(tt, hc === 'x' ? rnd(0.5, 0.8) : rnd(0.25, 0.4), k === 14 && Math.random() < 0.25);
      // Notas fantasma y remate al final de cada frase.
      if (sc === '.' && Math.random() < 0.06) this.snare(tt, 0.25);
      if (sec.last && (kind === 'a' || kind === 'b') && k >= 13) { this.snare(tt, 0.35 + (k - 13) * 0.15); if (k === 14) this.hat(tt, 0.6, true); }
    } else if ((kind === 'quiebre' || (kind === 'intro' && sec.last)) && k % 4 === 2 && Math.random() < 0.7) this.hat(tt, 0.25);

    // Bajo: desde la A; en el quiebre, notas largas.
    if (kind !== 'intro') {
      if (kind === 'quiebre') { if (k === 0) this.bass(bass, t, spb * 3.8, 0.8); }
      else if (!(kind === 'salida' && sec.i >= 2)) {
        if (k === 0) this.bass(bass, t, spb * 1.6);
        if (k === 10) this.bass(bass + (Math.random() < 0.4 ? 7 : 0), tt, spb * 1.2, 0.8);
      }
    }

    // Acordes: el estilo de la parte A o B; en intro, quiebre y salida, acordes largos.
    const style: KeysStyle = kind === 'b' ? tr.keysB : kind === 'a' ? tr.keysA : 'bloque';
    if (style === 'bloque') {
      if (k === 0) notes.forEach((m, i) => this.voice(m, t + i * 0.014, kind === 'quiebre' ? 0.75 : 0.9, spb * 3.6));
      if (k === 10 && (kind === 'a' || kind === 'b') && Math.random() < 0.55) notes.slice(1).forEach((m, i) => this.voice(m, tt + i * 0.012, 0.45, spb * 1.6));
    } else if (style === 'quebrado') {
      if (k % 2 === 0) {
        const seq = [...notes, ...notes.slice(1, -1).reverse()];
        this.voice(seq[(k / 2 + this.bar * 8) % seq.length], tt, k % 8 === 0 ? 0.7 : 0.45, spb * 1.3, 0.15);
      }
    } else {
      if (k === 0) this.voice(notes[0], t, 0.6, spb * 3.5);
      if (k === 3 || k === 6 || k === 11) notes.slice(1).forEach((m, i) => this.voice(m, tt + i * 0.008, k === 6 ? 0.4 : 0.6, spb * 0.45));
    }

    // Melodía: el motivo del tema, ajustado a cada acorde; cada cuatro compases varía su última nota.
    const melodyOn = kind === 'b' || (kind === 'a' && sec.i >= 4) || (kind === 'quiebre' && sec.i % 2 === 1);
    if (melodyOn) {
      const slot = (this.bar % 2) * 16 + k;
      const lastSlot = tr.motif[tr.motif.length - 1][0];
      for (const [s, idx] of tr.motif) {
        if (s !== slot) continue;
        const shift = this.bar % 4 === 3 && s === lastSlot ? 1 : 0;
        this.voice(tones[(idx + shift) % tones.length], tt, 0.55, spb * 1.6, 0.6, 1.3);
      }
    }
  }

  private advance() {
    this.k++;
    if (this.k === 16) { this.k = 0; this.bar++; }
  }

  private schedule = () => {
    const c = this.ctx;
    if (!c || !this.playing) return;
    // En segundo plano los temporizadores se frenan: se programa más adelante para no cortar.
    // Con 1,2 s programados por adelantado, una pausa del 3D no corta la música.
    const ahead = document.hidden ? 2 : 1.2;
    while (this.next < c.currentTime + ahead) {
      this.play16(this.next);
      this.next += this.s16();
      this.advance();
    }
  };

  private level() { return Math.pow(this.volume, 2) * 1.4; }

  async start() {
    this.setup();
    const c = this.ctx as AudioContext;
    if (c.state === 'suspended') await c.resume();
    if (this.playing) return;
    this.playing = true;
    this.startVinyl();
    // Cada vez que se pone a sonar, arranca un tema nuevo desde su intro.
    this.track = nextTrack(this.rand, this.track);
    this.bar = 0;
    this.k = 0;
    this.onTrack?.(this.track);
    this.next = c.currentTime + 0.08;
    this.out.gain.cancelScheduledValues(c.currentTime);
    this.out.gain.setValueAtTime(this.out.gain.value, c.currentTime);
    this.out.gain.linearRampToValueAtTime(this.level(), c.currentTime + 1.2);
    clearInterval(this.timer);
    this.timer = window.setInterval(this.schedule, 40);
    this.schedule();
  }

  /** Pasa al tema siguiente en el próximo compás. */
  skip() { this.skipNext = true; }

  /** Audio sin tiempo real (pruebas y muestras): `seconds` s de la radio, desde un tema nuevo. */
  async render(seconds: number, seed = 1): Promise<{ buffer: AudioBuffer; tracks: Track[] }> {
    const off = new OfflineAudioContext(2, Math.ceil(44100 * seconds), 44100);
    this.rand = rng(seed);
    this.track = nextTrack(this.rand);
    this.bar = 0;
    this.k = 0;
    this.setup(off);
    this.out.gain.value = this.level();
    this.startVinyl();
    const tracks = [this.track];
    for (let t = 0.05; t < seconds - 0.5; ) {
      const before = this.track;
      this.play16(t);
      if (this.track !== before) tracks.push(this.track);
      t += this.s16();
      this.advance();
    }
    const buffer = await off.startRendering();
    this.ctx = null;
    return { buffer, tracks };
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

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    const c = this.ctx;
    if (c && this.playing) this.out.gain.setTargetAtTime(this.level(), c.currentTime, 0.1);
  }
}
