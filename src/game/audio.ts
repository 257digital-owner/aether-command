// Lightweight Web Audio synthesizer: no sound files, every effect is generated live.

type Ctx = AudioContext;

const THROTTLE: Record<string, number> = {
  rifle: 65, mg: 75, pulse: 85, rocket: 110, launch: 90, cannon: 110, artilleryLaunch: 150,
  rocketHit: 70, shellHit: 60, grenadeHit: 70, artilleryHit: 80, explode: 60, explodeSmall: 50,
  explodeBig: 80, strikeBlast: 60, ack: 60, click: 40, unload: 200, ready: 150, complete: 150,
  alert: 500, alarm: 600, error: 150, place: 100,
};

export class AudioEngine {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private ambientNodes: AudioNode[] = [];
  private ambientGain: GainNode | null = null;
  private last = new Map<string, number>();
  enabled = true;
  private volume = 0.55;

  constructor() {
    try {
      this.enabled = localStorage.getItem('aether-sound') !== 'off';
    } catch { this.enabled = true; }
  }

  init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? this.volume : 0;
      this.master.connect(this.ctx.destination);
      // 1s noise buffer.
      const len = Math.floor(this.ctx.sampleRate * 1.0);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    try { localStorage.setItem('aether-sound', v ? 'on' : 'off'); } catch { /* ignore */ }
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(v ? this.volume : 0, this.ctx.currentTime, 0.025);
    }
    if (v) this.startAmbient();
  }

  startAmbient(): void {
    if (!this.ctx || !this.master || this.ambientNodes.length) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const c = this.ctx;
    const g = c.createGain();
    g.gain.value = 0.0;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 190;
    filter.Q.value = 0.8;
    g.connect(filter);
    filter.connect(this.master);
    // Slow swell.
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    lfo.frequency.value = 0.06;
    lfoGain.gain.value = 0.022;
    lfo.connect(lfoGain);
    lfoGain.connect(g.gain);
    g.gain.setTargetAtTime(0.03, c.currentTime, 2.5);
    const freqs = [55, 82.41, 110.3];
    const oscs = freqs.map((f, i) => {
      const o = c.createOscillator();
      o.type = i === 1 ? 'sawtooth' : 'triangle';
      o.frequency.value = f;
      o.detune.value = i === 1 ? 4 : -3;
      const og = c.createGain();
      og.gain.value = i === 1 ? 0.22 : 0.45;
      o.connect(og);
      og.connect(g);
      o.start();
      return og;
    });
    // Faint wind noise.
    if (this.noiseBuf) {
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const nf = c.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = 480;
      nf.Q.value = 0.5;
      const ng = c.createGain();
      ng.gain.value = 0.05;
      src.connect(nf);
      nf.connect(ng);
      ng.connect(this.master);
      src.start();
      this.ambientNodes.push(src);
    }
    lfo.start();
    this.ambientNodes.push(lfo, g, filter, lfoGain, ...oscs);
    this.ambientGain = g;
  }

  private tone(freq: number, endFreq: number, dur: number, type: OscillatorType, vol: number, delay = 0, dest?: AudioNode): void {
    if (!this.ctx || !this.master) return;
    const c = this.ctx;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.015, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(dest ?? this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  private noise(dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, q = 1, delay = 0): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const c = this.ctx;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.012, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.04);
  }

  private boom(scale: number, dur = 0.45): void {
    this.noise(dur, 0.32 * scale, 'lowpass', 900, 55, 0.7);
    this.noise(dur * 0.55, 0.2 * scale, 'bandpass', 240, 70, 0.8);
    this.tone(82, 32, dur * 0.9, 'sine', 0.42 * scale);
  }

  play(name: string, volume = 1): void {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx || !this.master) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const now = performance.now();
    const minMs = THROTTLE[name] ?? 30;
    const prev = this.last.get(name) ?? -1e9;
    if (now - prev < minMs) return;
    this.last.set(name, now);
    const v = Math.max(0.05, Math.min(1, volume));
    switch (name) {
      case 'click': this.tone(720, 920, 0.045, 'square', 0.045 * v); break;
      case 'ack': this.tone(420, 660, 0.08, 'triangle', 0.08 * v); break;
      case 'error': this.tone(190, 140, 0.11, 'square', 0.07 * v); this.tone(170, 120, 0.12, 'square', 0.07 * v, 0.13); break;
      case 'alarm':
      case 'alert':
        this.tone(880, 880, 0.11, 'square', 0.07 * v); this.tone(660, 660, 0.11, 'square', 0.07 * v, 0.14); this.tone(880, 880, 0.11, 'square', 0.06 * v, 0.28); break;
      case 'place':
        this.tone(120, 62, 0.24, 'sine', 0.42 * v); this.noise(0.2, 0.24 * v, 'lowpass', 500, 160, 0.8); this.tone(500, 700, 0.06, 'triangle', 0.07 * v, 0.05); break;
      case 'complete':
        this.tone(523, 523, 0.12, 'triangle', 0.11 * v); this.tone(659, 659, 0.12, 'triangle', 0.11 * v, 0.1); this.tone(784, 784, 0.22, 'triangle', 0.12 * v, 0.2); this.tone(1046, 1046, 0.28, 'triangle', 0.08 * v, 0.3); break;
      case 'ready':
        this.tone(587, 587, 0.09, 'triangle', 0.08 * v); this.tone(880, 880, 0.14, 'triangle', 0.08 * v, 0.09); break;
      case 'rifle':
        this.noise(0.06, 0.2 * v, 'bandpass', 2200, 1100, 0.8); this.tone(180, 70, 0.045, 'triangle', 0.14 * v); break;
      case 'mg':
        this.noise(0.055, 0.16 * v, 'bandpass', 1500, 700, 0.9); this.tone(150, 60, 0.05, 'square', 0.06 * v); break;
      case 'pulse':
        this.tone(1300, 360, 0.15, 'sawtooth', 0.07 * v); this.tone(1900, 520, 0.1, 'sine', 0.06 * v); this.noise(0.05, 0.06 * v, 'highpass', 1600, 2200, 0.7); break;
      case 'rocket':
        this.noise(0.32, 0.19 * v, 'bandpass', 1300, 240, 0.7); this.tone(230, 90, 0.25, 'sawtooth', 0.06 * v); break;
      case 'launch':
        this.noise(0.22, 0.15 * v, 'bandpass', 700, 180, 0.8); this.tone(210, 70, 0.18, 'triangle', 0.14 * v); break;
      case 'cannon':
        this.tone(125, 36, 0.3, 'sine', 0.48 * v); this.noise(0.24, 0.24 * v, 'lowpass', 1400, 160, 0.8); break;
      case 'artilleryLaunch':
        this.tone(95, 30, 0.45, 'sine', 0.5 * v); this.noise(0.36, 0.27 * v, 'lowpass', 700, 110, 0.7); break;
      case 'rocketHit': this.boom(0.65, 0.3); break;
      case 'shellHit': this.boom(0.75, 0.32); break;
      case 'grenadeHit': this.boom(0.7, 0.34); break;
      case 'artilleryHit': this.boom(1.05, 0.6); break;
      case 'explodeSmall': this.boom(0.6, 0.3); break;
      case 'explode': this.boom(0.95, 0.5); break;
      case 'explodeBig': this.boom(1.35, 0.85); this.noise(0.5, 0.25 * v, 'lowpass', 300, 50, 0.7, 0.08); break;
      case 'strikeLaunch':
        this.tone(180, 1400, 0.5, 'sawtooth', 0.045 * v); this.noise(0.7, 0.14 * v, 'bandpass', 500, 2400, 1.1); this.tone(880, 880, 0.1, 'square', 0.06 * v, 0.05); this.tone(660, 660, 0.1, 'square', 0.06 * v, 0.18); break;
      case 'strikeBlast': this.boom(1.4, 0.95); this.tone(60, 24, 0.7, 'sine', 0.38 * v, 0.05); break;
      case 'unload':
        this.tone(880, 880, 0.07, 'triangle', 0.045 * v); this.tone(1174, 1174, 0.07, 'triangle', 0.045 * v, 0.055); this.tone(1568, 1568, 0.1, 'triangle', 0.04 * v, 0.11); break;
      case 'victory':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.4, 'triangle', 0.14 * v, i * 0.16));
        [261.6, 392].forEach((f) => this.tone(f, f, 1.1, 'sawtooth', 0.035 * v, 0.48)); break;
      case 'defeat':
        [392, 329.6, 261.6, 196].forEach((f, i) => this.tone(f, f, 0.55, 'sawtooth', 0.07 * v, i * 0.22));
        this.tone(65, 40, 1.2, 'sine', 0.3 * v, 0.1); break;
      default: break;
    }
  }
}
