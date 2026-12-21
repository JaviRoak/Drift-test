// Puntuación de derrape. No depende del render: recibe el estado del coche y emite eventos.
export const MIN_ANGLE = 0.2; // ~11°
const HOLD = 1.5; // segundos para encadenar

export class DriftScore {
  constructor(track) {
    this.track = track;
    this.reset();
  }

  reset() {
    this.total = 0; this.combo = 0; this.mult = 1;
    this.timer = 0; this.time = 0; this.best = 0;
    this.active = false; this.side = 0; this.wallT = 0;
    this.clips = new Map();
    this.now = 0;
    this.events = [];
  }

  emit(type, text, points = 0) { this.events.push({ type, text, points }); }

  bonus(type, text, base) {
    const p = Math.round(base * this.mult);
    this.combo += p;
    this.emit(type, text, p);
  }

  update(dt, car) {
    this.now += dt;
    const ang = car.driftAngle, abs = Math.abs(ang), v = car.speed;
    this.active = abs > MIN_ANGLE && abs < 2 && v > 7 && car.offroad < 0.9;
    if (this.active) {
      const side = Math.sign(ang);
      if (this.side && side !== this.side && this.time > 0.6) this.bonus('switch', '¡CAMBIO!', 250);
      this.side = side;
      this.timer = HOLD;
      this.time += dt;
      const k = Math.min(1.6, abs / 0.5) * (v / 18) * (car.offroad > 0.3 ? 0.4 : 1);
      const prev = this.mult;
      this.combo += 320 * k * this.mult * dt;
      this.mult = Math.min(8, 1 + Math.floor(this.time / 2.2));
      if (this.mult > prev) this.emit('mult', `x${this.mult}`);
      car.nitro = Math.min(1, car.nitro + dt * 0.09 * k);

      this.wallT -= dt;
      if (car.wallGap < 0.9 && car.wallGap > 0.02 && v > 10 && this.wallT <= 0) {
        this.wallT = 1.4;
        this.bonus('wall', '¡AL RAS!', 400);
      }
      this.clip(car);
    } else if (this.combo > 0) {
      this.timer -= dt;
      if (this.timer <= 0) this.bank();
    }
  }

  // Vértices interiores: pasar cruzado y pegado al piano da premio.
  clip(car) {
    const { n, step } = this.track;
    for (const a of this.track.apexes) {
      const d = Math.abs(car.loc.i - a.i);
      if (Math.min(d, n - d) * step > 3) continue;
      if (this.now - (this.clips.get(a.i) ?? -99) < 12) continue;
      const gap = car.loc.hw - car.loc.e * a.side;
      if (gap > 5) continue;
      this.clips.set(a.i, this.now);
      this.lastClip = a;
      if (gap < 2.8) this.bonus('clip', '¡CLIP PERFECTO!', 700);
      else this.bonus('clip', '¡CLIP!', 300);
    }
  }

  bank() {
    const p = Math.round(this.combo);
    this.total += p;
    this.best = Math.max(this.best, p);
    const word = p > 20000 ? '¡LEYENDA!' : p > 9000 ? '¡BRUTAL!' : p > 4000 ? '¡GENIAL!' : p > 1200 ? '¡BIEN!' : '';
    if (p > 100) this.emit('bank', word, p);
    this.clear();
  }

  crash() {
    if (this.combo > 100) this.emit('lost', '¡COMBO PERDIDO!', -Math.round(this.combo));
    this.clear();
  }

  clear() { this.combo = 0; this.mult = 1; this.time = 0; this.timer = 0; this.side = 0; }
}
