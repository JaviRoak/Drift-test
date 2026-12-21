// Todo el sonido es sintetizado con WebAudio: motor, neumáticos, golpes y música.
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export class Sound {
  constructor() { this.volume = 0.7; this.musicOn = true; }

  /** Debe llamarse desde un gesto del usuario. */
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain();
    this.master.gain.value = this.volume;
    const comp = c.createDynamicsCompressor();
    this.master.connect(comp).connect(c.destination);

    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;

    // Motor: dos sierras desafinadas y un sub cuadrado por un paso bajo que se abre con el gas
    this.engGain = c.createGain(); this.engGain.gain.value = 0;
    this.engLP = c.createBiquadFilter(); this.engLP.type = 'lowpass'; this.engLP.Q.value = 2;
    const shaper = c.createWaveShaper();
    shaper.curve = Float32Array.from({ length: 256 }, (_, i) => Math.tanh(((i / 128) - 1) * 2.4));
    this.osc = [['sawtooth', 1, 0.5], ['sawtooth', 1.012, 0.4], ['square', 0.5, 0.45]].map(([type, k, g]) => {
      const o = c.createOscillator(), a = c.createGain();
      o.type = type; a.gain.value = g;
      o.connect(a).connect(shaper); o.start();
      return [o, k];
    });
    shaper.connect(this.engLP).connect(this.engGain).connect(this.master);

    this.skid = this.loop('bandpass', 1500, 5);
    this.wind = this.loop('lowpass', 500, 0.5);
    this.jet = this.loop('bandpass', 700, 0.8);

    this.music = c.createGain(); this.music.gain.value = this.musicOn ? 0.2 : 0;
    this.music.connect(this.master);
    this.step = 0;
    this.nextT = c.currentTime + 0.1;
    this.timer = setInterval(() => this.sequence(), 40);
  }

  loop(type, f, q) {
    const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0;
    s.connect(b).connect(g).connect(this.master); s.start();
    return { b, g };
  }

  setVolume(v) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  setMusic(on) { this.musicOn = on; if (this.ctx) this.music.gain.setTargetAtTime(on ? 0.2 : 0, this.ctx.currentTime, 0.1); }

  update(car, playing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.035);
    const load = car.throttle, x = car.rpm / car.spec.redline;
    const cyl = car.spec.id === 'toro' ? 0.0125 : car.spec.id === 'furgo' ? 0.019 : 0.0165;
    this.osc.forEach(([o, k]) => set(o.frequency, Math.max(28, car.rpm * cyl) * k));
    set(this.engLP.frequency, 260 + 1500 * x * (0.35 + 0.65 * load));
    set(this.engGain.gain, playing ? 0.1 + 0.13 * load + 0.05 * x : 0);
    const s = Math.min(1, Math.max(0, (Math.max(car.speed > 2 || load > 0.3 ? car.slipR : 0, car.slipF * 0.7) - 2.5) / 8));
    set(this.skid.g.gain, playing && car.offroad < 0.6 ? s * 0.42 : 0);
    set(this.skid.b.frequency, 1050 + 650 * s + Math.sin(t * 23) * 60);
    set(this.wind.g.gain, playing ? Math.min(0.25, car.speed / 200) + (car.offroad > 0.5 ? Math.min(0.4, car.speed / 40) : 0) : 0);
    set(this.jet.g.gain, playing && car.nitroOn ? 0.5 : 0);
  }

  blip(f0, f1, dur, vol = 0.2, type = 'square', when = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur);
  }

  hiss(f, dur, vol, type = 'lowpass', out = this.master, at = this.ctx?.currentTime) {
    if (!this.ctx) return;
    const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; b.type = type; b.frequency.value = f;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    s.connect(b).connect(g).connect(out); s.start(at, Math.random()); s.stop(at + dur);
  }

  crash(f) { const v = Math.min(0.8, 0.15 + f * 0.05); this.hiss(900, 0.35, v); this.blip(150, 40, 0.25, v * 0.8, 'triangle'); }
  shiftUp() { this.hiss(2600, 0.14, 0.12, 'bandpass'); }
  cone() { this.blip(500, 160, 0.12, 0.18, 'triangle'); }
  bonus(m) { [0, 4, 7].forEach((n, i) => this.blip(hz(72 + n + m), hz(72 + n + m), 0.1, 0.1, 'square', i * 0.055)); }
  bank() { [0, 4, 7, 12].forEach((n, i) => this.blip(hz(76 + n), hz(76 + n), 0.16, 0.1, 'square', i * 0.07)); }
  lost() { this.blip(330, 70, 0.5, 0.16, 'sawtooth'); }
  count(go) { this.blip(go ? 1046 : 523, go ? 1046 : 523, go ? 0.5 : 0.16, 0.2); }
  click() { this.blip(700, 900, 0.05, 0.08); }

  // Eurobeat de bolsillo: 152 ppm, cuatro acordes, bajo a contratiempo y arpegio
  sequence() {
    const c = this.ctx;
    if (c.state !== 'running') return;
    if (this.nextT < c.currentTime) this.nextT = c.currentTime + 0.05;
    const s16 = 60 / 152 / 4;
    while (this.nextT < c.currentTime + 0.15) {
      if (this.musicOn) this.note(this.step, this.nextT, s16);
      this.nextT += s16;
      this.step = (this.step + 1) % 256;
    }
  }

  note(i, t, d) {
    const bar = i >> 4, s = i & 15, root = [57, 53, 48, 55][bar & 3], minor = (bar & 3) === 0;
    const play = (n, len, vol, type) => {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = hz(n);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g).connect(this.music); o.start(t); o.stop(t + len);
    };
    if (s % 4 === 0) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(0.95, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g).connect(this.music); o.start(t); o.stop(t + 0.2);
    }
    if (s % 8 === 4) this.hiss(1800, 0.13, 0.5, 'highpass', this.music, t);
    if (s % 4 === 2) this.hiss(7000, 0.05, 0.3, 'highpass', this.music, t);
    if (s % 4) play(root - 24 + (s % 4 === 3 ? 12 : 0), d * 1.1, 0.5, 'sawtooth');
    const third = minor ? 3 : 4, arp = [0, 7, 12, 12 + third, 12, 7, third, 7];
    if (bar >= 4) play(root + 12 + arp[s % 8], d * 0.9, 0.13, 'square');
    // Melodía en la segunda mitad
    const mel = { 0: 76, 3: 74, 6: 72, 8: 74, 11: 72, 14: 69 }, mel2 = { 0: 77, 3: 76, 6: 74, 8: 76, 10: 79, 12: 81 };
    const n = (bar & 1 ? mel2 : mel)[s];
    if (bar >= 8 && n) play(n, d * 2.8, 0.2, 'square');
  }
}
