// Áudio 100% sintetizado (Web Audio). Sem samples externos.
const CHORDS = [
  [220.00, 261.63, 329.63, 392.00],
  [196.00, 246.94, 293.66, 349.23],
  [174.61, 220.00, 261.63, 329.63],
  [164.81, 207.65, 246.94, 311.13]
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.buses = {};
    this.settings = null;
    this.ambMode = 'indoor';
    this.musicOn = false;
    this.timer = null;
    this.nextChord = 0;
    this.nextArp = 0;
    this.chordIdx = 0;
    this.step = 0;
    this.eng = null;
    this.noiseBuf = null;
  }

  async init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch (e) { /* ignora */ } }
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ctx = this.ctx = new AC();
      this.master = ctx.createGain();
      this.master.gain.value = 0.0001;
      this.master.connect(ctx.destination);
      for (const b of ['music', 'ambient', 'sfx', 'ui']) {
        const g = ctx.createGain();
        g.gain.value = 0.0001;
        g.connect(this.master);
        this.buses[b] = g;
      }
      // ruído branco reutilizável
      const len = Math.floor(ctx.sampleRate * 2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      this._buildAmbience();
      this._applyVolumes(true);
      this.timer = setInterval(() => this._tick(), 130);
      if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) { /* ignora */ } }
      return true;
    } catch (e) {
      console.warn('[BLACKLINE] áudio indisponível:', e);
      this.ctx = null;
      return false;
    }
  }

  setSettings(settings) {
    this.settings = settings;
    if (this.ctx) this._applyVolumes(false);
  }

  _applyVolumes(instant) {
    if (!this.ctx || !this.settings) return;
    const a = this.settings.audio || {};
    const t = this.ctx.currentTime;
    const set = (node, v) => {
      const val = Math.max(0.0001, v);
      if (instant) node.gain.setValueAtTime(val, t);
      else node.gain.setTargetAtTime(val, t, 0.05);
    };
    const muted = !!a.muted;
    set(this.master, muted ? 0.0001 : (a.master == null ? 0.85 : a.master) * 0.9);
    set(this.buses.music, (a.music == null ? 0.4 : a.music) * 0.85);
    set(this.buses.ambient, (a.ambient == null ? 0.55 : a.ambient) * 0.85);
    set(this.buses.sfx, (a.sfx == null ? 0.8 : a.sfx) * 0.85);
    set(this.buses.ui, (a.ui == null ? 0.7 : a.ui) * 0.85);
  }

  _buildAmbience() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 520; filt.Q.value = 0.4;
    const g = ctx.createGain(); g.gain.value = 0.22;
    src.connect(filt); filt.connect(g); g.connect(this.buses.ambient); src.start();

    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 48;
    const hg = ctx.createGain(); hg.gain.value = 0.06;
    o1.connect(hg); hg.connect(this.buses.ambient); o1.start();

    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 73.4;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 150;
    const hg2 = ctx.createGain(); hg2.gain.value = 0.028;
    o2.connect(lp); lp.connect(hg2); hg2.connect(this.buses.ambient); o2.start();

    this.amb = { src, filt, g, hg, hg2 };
  }

  setAmbience(mode) {
    this.ambMode = mode;
    if (!this.ctx || !this.amb) return;
    const t = this.ctx.currentTime;
    const indoor = mode === 'indoor';
    this.amb.filt.frequency.setTargetAtTime(indoor ? 480 : 1900, t, 0.25);
    this.amb.g.gain.setTargetAtTime(indoor ? 0.11 : 0.3, t, 0.25);
    this.amb.hg.gain.setTargetAtTime(indoor ? 0.035 : 0.08, t, 0.25);
    this.amb.hg2.gain.setTargetAtTime(indoor ? 0.02 : 0.04, t, 0.25);
  }

  setMusic(on) {
    this.musicOn = !!on;
    if (this.musicOn && this.ctx) {
      const t = this.ctx.currentTime;
      this.nextChord = t + 0.1;
      this.nextArp = t + 0.6;
    }
  }

  _tick() {
    if (!this.ctx || !this.musicOn || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const horizon = t + 0.7;
    if (this.nextChord < t - 1) this.nextChord = t + 0.05;
    if (this.nextArp < t - 1) this.nextArp = t + 0.05;

    while (this.nextChord < horizon) {
      const chord = CHORDS[this.chordIdx % CHORDS.length];
      const start = this.nextChord;
      for (const f of chord) this._tone(f, 'triangle', 0.032, start, 8.6, this.buses.music, 2.4);
      this._tone(chord[0] / 2, 'sine', 0.05, start, 8.0, this.buses.music, 1.6);
      this.chordIdx++;
      this.nextChord += 8;
    }
    while (this.nextArp < horizon) {
      const scale = [0, 3, 5, 7, 10, 12, 15, 12, 10, 7];
      const n = scale[(this.step * 3) % scale.length];
      if (this.step % 5 !== 4) {
        const f = 220 * Math.pow(2, n / 12);
        this._tone(f, 'sine', 0.038, this.nextArp, 0.9, this.buses.music, 0.012);
        if (this.step % 4 === 0) this._tone(f * 2, 'triangle', 0.012, this.nextArp + 0.25, 0.6, this.buses.music, 0.01);
      }
      this.nextArp += 0.5;
      this.step++;
    }
  }

  _tone(freq, type, vol, at, dur, dest, attack) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = Math.max(at == null ? ctx.currentTime : at, ctx.currentTime);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    const a = attack == null ? 0.01 : attack;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.max(0.008, a));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.buses.sfx);
    o.start(t); o.stop(t + dur + 0.05);
  }

  _noise(at, dur, vol, type, freq, q, dest, freqEnd) {
    if (!this.ctx || !this.noiseBuf) return;
    const ctx = this.ctx;
    const t = Math.max(at == null ? ctx.currentTime : at, ctx.currentTime);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = type || 'bandpass'; f.frequency.setValueAtTime(freq || 800, t); f.Q.value = q || 1;
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.buses.sfx);
    src.start(t, Math.random() * 1.5, dur + 0.1);
  }

  // ---------- interface ----------
  uiClick() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._tone(740, 'square', 0.03, t, 0.06, this.buses.ui, 0.006);
    this._tone(1110, 'sine', 0.022, t + 0.015, 0.08, this.buses.ui, 0.006);
  }
  uiHover() { if (this.ctx) this._tone(1320, 'sine', 0.012, null, 0.035, this.buses.ui, 0.005); }
  terminalKey() { if (this.ctx) this._tone(1900 + Math.random() * 500, 'square', 0.008, null, 0.02, this.buses.ui, 0.003); }
  notify() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._tone(880, 'sine', 0.05, t, 0.35, this.buses.ui, 0.01);
    this._tone(1318.5, 'sine', 0.045, t + 0.09, 0.45, this.buses.ui, 0.01);
  }
  save() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._tone(523.25, 'triangle', 0.04, t, 0.2, this.buses.ui, 0.01);
    this._tone(783.99, 'triangle', 0.04, t + 0.09, 0.3, this.buses.ui, 0.01);
  }
  openComputer() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._tone(330, 'sawtooth', 0.05, t, 0.22, this.buses.sfx, 0.02);
    this._tone(660, 'sine', 0.03, t + 0.05, 0.16, this.buses.sfx, 0.01);
    this._noise(t, 0.2, 0.05, 'highpass', 1400, 0.7, this.buses.sfx);
  }
  closeComputer() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._tone(520, 'sawtooth', 0.04, t, 0.18, this.buses.sfx, 0.02);
    this._tone(260, 'sine', 0.03, t + 0.03, 0.14, this.buses.sfx, 0.01);
  }
  door() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.28, 0.1, 'lowpass', 520, 0.8, this.buses.sfx);
    this._tone(86, 'sine', 0.1, t + 0.06, 0.22, this.buses.sfx, 0.01);
  }
  footstep(surface) {
    if (!this.ctx) return;
    const street = surface === 'street';
    this._noise(null, street ? 0.09 : 0.13, street ? 0.1 : 0.065, 'bandpass', (street ? 950 : 420) + Math.random() * 220, 1.3, this.buses.sfx);
  }
  horn() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._tone(392, 'square', 0.07, t, 0.34, this.buses.sfx, 0.01);
    this._tone(494, 'square', 0.06, t, 0.34, this.buses.sfx, 0.01);
  }
  thunder() {
    if (!this.ctx) return;
    this._noise(null, 1.9, 0.28, 'lowpass', 240, 0.4, this.buses.ambient, 60);
  }
  splash() {
    if (!this.ctx) return;
    this._noise(null, 0.12, 0.05, 'highpass', 1800, 0.5, this.buses.sfx);
  }
  error() { if (this.ctx) this._tone(140, 'square', 0.04, null, 0.12, this.buses.ui, 0.006); }
  confirm() { if (this.ctx) { const t = this.ctx.currentTime; this._tone(660, 'sine', 0.04, t, 0.12, this.buses.ui, 0.008); this._tone(990, 'sine', 0.04, t + 0.07, 0.2, this.buses.ui, 0.008); } }

  // ---------- sons extras M2 (pular, embalar, entregar, ataques, polícia) ----------
  _sweep(f0, f1, type, vol, dur, at, dest) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = Math.max(at == null ? ctx.currentTime : at, ctx.currentTime);
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.buses.sfx);
    o.start(t); o.stop(t + dur + 0.03);
  }
  jump() { if (!this.ctx) return; this._sweep(260, 520, 'triangle', 0.045, 0.16); this._noise(null, 0.08, 0.02, 'highpass', 900, 0.6); }
  land() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._sweep(150, 55, 'sine', 0.09, 0.16, t);
    this._noise(t, 0.12, 0.06, 'lowpass', 340, 0.7);
  }
  packOk() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._tone(1180, 'triangle', 0.045, t, 0.09, this.buses.sfx, 0.005);
    this._tone(1580, 'triangle', 0.04, t + 0.06, 0.14, this.buses.sfx, 0.005);
    this._noise(t, 0.07, 0.04, 'highpass', 2400, 0.6);
  }
  packBad() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(150, 'square', 0.045, t, 0.14, this.buses.sfx, 0.008); this._sweep(190, 90, 'sawtooth', 0.035, 0.18, t); }
  packDone() { if (!this.ctx) return; const t = this.ctx.currentTime; [523.25, 659.25, 783.99].forEach((f, i) => this._tone(f, 'triangle', 0.045, t + i * 0.07, 0.2, this.buses.sfx, 0.008)); }
  delivery() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((f, i) => this._tone(f, 'triangle', 0.05, t + i * 0.085, 0.32, this.buses.sfx, 0.01));
    this._noise(t, 0.14, 0.035, 'bandpass', 1600, 0.8);
  }
  cash() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(1760, 'sine', 0.035, t + 0.18, 0.16, this.buses.sfx, 0.004); this._tone(2349, 'sine', 0.03, t + 0.26, 0.22, this.buses.sfx, 0.004); }
  orderNew() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(587.33, 'sine', 0.04, t, 0.2, this.buses.ui, 0.01); this._tone(880, 'sine', 0.04, t + 0.1, 0.28, this.buses.ui, 0.01); }
  orderFail() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(330, 'sawtooth', 0.04, t, 0.2, this.buses.ui, 0.012); this._tone(220, 'sawtooth', 0.04, t + 0.14, 0.32, this.buses.ui, 0.012); }
  attackPulse() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(180, 'square', 0.035, t, 0.07, this.buses.sfx, 0.004); this._noise(t, 0.06, 0.035, 'highpass', 1700, 0.6); }
  attackHit() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(740, 'triangle', 0.05, t, 0.09, this.buses.sfx, 0.004); this._sweep(900, 1300, 'sine', 0.04, 0.12, t); this._noise(t, 0.08, 0.04, 'bandpass', 2100, 0.9); }
  attackMiss() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(130, 'sawtooth', 0.05, t, 0.16, this.buses.sfx, 0.01); this._noise(t, 0.1, 0.04, 'lowpass', 500, 0.7); }
  attackWin() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [392, 523.25, 659.25, 783.99].forEach((f, i) => this._tone(f, 'square', 0.032, t + i * 0.08, 0.26, this.buses.sfx, 0.006));
    this._noise(t, 0.3, 0.035, 'bandpass', 1200, 0.6);
  }
  attackFail() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [440, 329.63, 220].forEach((f, i) => this._tone(f, 'sawtooth', 0.04, t + i * 0.11, 0.34, this.buses.sfx, 0.012));
    this._noise(t, 0.35, 0.06, 'lowpass', 700, 0.6, this.buses.sfx, 180);
  }
  alertHeat(level) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const hi = level >= 3 ? 988 : 784;
    for (let i = 0; i < 2; i++) {
      this._tone(hi, 'square', 0.03, t + i * 0.16, 0.11, this.buses.ui, 0.005);
      this._tone(hi * 0.75, 'square', 0.03, t + i * 0.16 + 0.07, 0.09, this.buses.ui, 0.005);
    }
  }
  heatDown() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(660, 'sine', 0.03, t, 0.2, this.buses.ui, 0.01); this._tone(440, 'sine', 0.028, t + 0.1, 0.3, this.buses.ui, 0.01); }
  browserTab() { if (!this.ctx) return; this._tone(880, 'triangle', 0.02, null, 0.05, this.buses.ui, 0.004); this._noise(null, 0.04, 0.02, 'highpass', 2600, 0.5, this.buses.ui); }
  pageLoad() { if (!this.ctx) return; const t = this.ctx.currentTime; this._noise(t, 0.22, 0.035, 'bandpass', 480, 0.9, this.buses.sfx, 1900); this._tone(523.25, 'sine', 0.018, t + 0.16, 0.1, this.buses.ui, 0.005); }
  windowOpen() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(420, 'triangle', 0.03, t, 0.09, this.buses.ui, 0.005); this._tone(630, 'triangle', 0.03, t + 0.05, 0.12, this.buses.ui, 0.005); }
  windowMax() { if (!this.ctx) return; const t = this.ctx.currentTime; this._sweep(380, 900, 'triangle', 0.035, 0.16, t, this.buses.ui); this._noise(t, 0.08, 0.02, 'highpass', 1800, 0.6, this.buses.ui); }
  windowResize() { if (!this.ctx) return; this._tone(520, 'triangle', 0.015, null, 0.04, this.buses.ui, 0.004); }
  policeRadio() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) this._noise(t + i * 0.12, 0.07, 0.03, 'bandpass', 1250 + i * 90, 1.6, this.buses.sfx);
    this._tone(1040, 'square', 0.016, t + 0.38, 0.05, this.buses.sfx, 0.003);
    this._tone(780, 'square', 0.016, t + 0.46, 0.06, this.buses.sfx, 0.003);
  }
  caught() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [330, 277, 220, 165].forEach((f, i) => this._tone(f, 'sawtooth', 0.055, t + i * 0.13, 0.4, this.buses.sfx, 0.012));
    this._noise(t, 0.5, 0.07, 'lowpass', 900, 0.6, this.buses.sfx, 200);
  }
  dropMarker() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(880, 'sine', 0.03, t, 0.14, this.buses.ui, 0.008); this._tone(1174.66, 'sine', 0.03, t + 0.08, 0.2, this.buses.ui, 0.008); }
  doorCreak() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._sweep(170, 120, 'sawtooth', 0.02, 0.28, t);
    this._noise(t, 0.26, 0.03, 'bandpass', 620, 1.4, this.buses.sfx, 340);
  }
  sirenStart() {
    if (!this.ctx || this.siren) return;
    const ctx = this.ctx;
    try {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 620;
      const lfo = ctx.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 1.7;
      const lg = ctx.createGain(); lg.gain.value = 170;
      lfo.connect(lg); lg.connect(o.frequency);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
      const g = ctx.createGain(); g.gain.value = 0.0001;
      o.connect(f); f.connect(g); g.connect(this.buses.sfx);
      o.start(); lfo.start();
      g.gain.setTargetAtTime(0.026, ctx.currentTime, 0.15);
      this.siren = { o, lfo, g };
    } catch (e) { /* ignora */ }
  }
  sirenStop() {
    if (!this.siren || !this.ctx) return;
    const s = this.siren; this.siren = null;
    try {
      const t = this.ctx.currentTime;
      s.g.gain.setTargetAtTime(0.0001, t, 0.1);
      s.o.stop(t + 0.6); s.lfo.stop(t + 0.6);
    } catch (e) { /* ignora */ }
  }

  // ---------- motor do carro ----------
  engineStart() {
    if (!this.ctx || this.eng) return;
    const ctx = this.ctx;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 46;
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 23;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 280; lp.Q.value = 1.5;
    const g = ctx.createGain(); g.gain.value = 0.0001;
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.buses.sfx);
    o1.start(); o2.start();
    g.gain.setTargetAtTime(0.03, ctx.currentTime, 0.2);
    this.eng = { o1, o2, lp, g };
  }
  engineUpdate(speed, throttle) {
    if (!this.eng || !this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 44 + Math.min(24, Math.abs(speed) * 1.7);
    this.eng.o1.frequency.setTargetAtTime(f, t, 0.09);
    this.eng.o2.frequency.setTargetAtTime(f / 2, t, 0.09);
    this.eng.lp.frequency.setTargetAtTime(240 + Math.abs(speed) * 42 + throttle * 240, t, 0.1);
    this.eng.g.gain.setTargetAtTime(0.026 + Math.min(0.05, Math.abs(speed) * 0.003) + Math.max(0, throttle) * 0.02, t, 0.1);
  }
  engineStop() {
    if (!this.eng || !this.ctx) return;
    const e = this.eng; this.eng = null;
    const t = this.ctx.currentTime;
    try {
      e.g.gain.setTargetAtTime(0.0001, t, 0.12);
      e.o1.stop(t + 0.6); e.o2.stop(t + 0.6);
    } catch (err) { /* ignora */ }
  }

  suspend() { if (this.ctx && this.ctx.state === 'running') { try { this.ctx.suspend(); } catch (e) { /* ignora */ } } }
  resume() { if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { /* ignora */ } } }
}
