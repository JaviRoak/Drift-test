// Física del coche: modelo de bicicleta con deslizamiento combinado en el eje trasero,
// transferencia de carga, cambio de 5 marchas y motor acoplado a la rueda.
// Ejes de carrocería: x adelante, y izquierda, giro positivo = izquierda.
import { RUNOFF } from './track.js';

const G = 9.81;
const R = 0.32; // radio de rueda
const GEARS = [3.5, 2.35, 1.72, 1.33, 1.06];
const FINAL = 3.2;
const PUNCH = 1.55; // aceleraciones por encima de lo real: el coche se siente mucho más vivo
const WB = 2.5; // batalla
const CG = 0.5;
const SUB = 4;
const WHEEL_I = 4.5;

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Curva de neumático tipo Pacejka: pico cerca de 0,17 y caída suave al deslizar.
const tire = (s) => Math.sin(1.45 * Math.atan(9.5 * s));

export class CarPhysics {
  constructor(spec, track) {
    this.spec = spec;
    this.track = track;
    this.assist = 1; // 0 = simulación pura, 1 = contravolante y control de giro asistidos
    this.manual = false;
    this.loc = {};
    this.events = []; // {type:'hit'|'shift', ...}, los consume el juego
    this.reset();
  }

  reset(index = -8) {
    const p = this.track.at(index);
    this.x = p.x; this.z = p.z;
    this.heading = Math.atan2(p.tx, p.tz);
    this.vx = this.vy = this.r = 0;
    this.steer = 0;
    this.gear = 1; // -1 = marcha atrás
    this.shiftT = 0;
    this.wheel = 0; // rad/s del eje trasero
    this.rpm = 950;
    this.ax = this.ay = 0;
    this.slipR = this.slipF = 0; // deslizamiento en m/s (humo, sonido)
    this.nitro = this.nitro ?? 0.4;
    this.nitroOn = false;
    this.throttle = this.brake = 0;
    this.hitT = 0;
    this.track.locate(this.x, this.z, -1, this.loc);
    this.surface();
  }

  get speed() { return Math.hypot(this.vx, this.vy); }

  /** Ángulo de derrape: positivo si el morro apunta a la izquierda de la marcha. */
  get driftAngle() { return this.vx > 1 || this.speed > 4 ? Math.atan2(-this.vy, this.vx) : 0; }

  surface() {
    const { loc } = this;
    this.y = this.track.heightAt(loc);
    this.offroad = clamp((Math.abs(loc.e) - loc.hw + 0.2) / 1.0, 0, 1);
    const a = this.track.at(loc.i - 1), b = this.track.at(loc.i + 1);
    this.slope = (b.y - a.y) / (2 * this.track.step); // en el sentido del trazado
  }

  step(dt, input) {
    const h = dt / SUB;
    this.gearbox(dt, input);
    for (let i = 0; i < SUB; i++) this.substep(h, input);
    this.track.locate(this.x, this.z, this.loc.i, this.loc);
    this.surface();
    this.walls();
    this.hitT = Math.max(0, this.hitT - dt);
  }

  gearbox(dt, input) {
    const { spec } = this;
    this.shiftT = Math.max(0, this.shiftT - dt);
    let { throttle, brake } = input;
    if (this.gear > 0 && this.vx < 0.6 && brake > 0.1 && throttle < 0.1) this.gear = -1;
    else if (this.gear < 0 && this.vx > -0.6 && throttle > 0.1) this.gear = 1;
    if (this.gear < 0) [throttle, brake] = [brake, throttle];
    this.throttle = throttle;
    this.brake = brake;

    if (this.gear > 0 && this.shiftT === 0) {
      let g = this.gear;
      if (this.manual) g = clamp(g + (input.shift || 0), 1, 5);
      else {
        // Las revoluciones de la rueda mandan al subir; la velocidad real, al reducir.
        const wheelRpm = Math.abs(this.wheel) * GEARS[g - 1] * FINAL * 9.55;
        const roadRpm = (Math.abs(this.vx) / R) * GEARS[g - 1] * FINAL * 9.55;
        const sliding = Math.abs(this.driftAngle) > 0.2;
        if (g < 5 && roadRpm > spec.redline * (sliding ? 0.86 : 0.7) && wheelRpm > spec.redline * 0.9) g++;
        else if (g > 1 && roadRpm < spec.redline * (sliding ? 0.42 : 0.5)) g--;
      }
      if (g !== this.gear) {
        this.events.push({ type: 'shift', up: g > this.gear });
        this.gear = g;
        this.shiftT = g > 1 ? 0.18 : 0.25;
      }
    }
  }

  substep(h, input) {
    const { spec } = this;
    const m = spec.mass, a = WB * (1 - spec.balance), b = WB * spec.balance;
    const I = m * 1.45;
    const speed = this.speed;
    const v = Math.max(Math.abs(this.vx), 1.5);
    const assist = this.assist;

    // --- Dirección: el tope baja con la velocidad y el asistente busca el contravolante.
    const travel = this.vx > 2 ? Math.atan2(this.vy, this.vx) : 0;
    const limit = lerp(0.62, 0.2, clamp(speed / 48, 0, 1)) + 0.25 * Math.min(Math.abs(travel), 0.6);
    const follow = travel * (0.35 + 0.5 * assist) * clamp((speed - 3) / 6, 0, 1);
    const target = clamp(input.steer * limit + follow, -0.78, 0.78);
    this.steer += clamp(target - this.steer, -6 * h, 6 * h);

    // --- Reparto de carga
    const grip = lerp(1, 0.62, this.offroad);
    const load = clamp((this.ax * CG) / (G * WB * PUNCH), -0.22, 0.22);
    const Nf = m * G * (b / WB - load), Nr = m * G * (a / WB + load);
    const Ff = PUNCH * spec.gripF * grip * Nf, Fr = PUNCH * spec.gripR * grip * Nr;

    // --- Motor y transmisión
    const ratio = (this.gear < 0 ? -3.2 : GEARS[this.gear - 1]) * FINAL;
    const wheelRpm = this.wheel * ratio * 9.55;
    const idle = 950;
    const free = idle + this.throttle * (spec.redline * 0.55 - idle);
    const rpm = Math.max(wheelRpm, this.gear === 1 || this.gear < 0 ? free : idle);
    this.rpm += (Math.min(rpm, spec.redline * 1.02) - this.rpm) * Math.min(1, h * 22);
    const x = clamp(rpm / spec.redline, 0, 1.1);
    let torque = spec.torque * (0.62 + 1.05 * x - 0.72 * x * x) * 1.3 * PUNCH;
    if (wheelRpm > spec.redline) torque = 0;
    if (this.shiftT > 0) torque *= 0.1;
    // Con asistencia, el acelerador se modera si la rueda patina muy por encima de lo útil.
    const over = Math.abs(this.wheel * R) - speed;
    torque *= 1 - 0.75 * assist * clamp((over - 6) / 8, 0, 1);
    let drive = this.throttle * torque * ratio;
    if (this.throttle < 0.05 && Math.abs(this.wheel) > 2) drive -= Math.sign(this.wheel) * 22 * Math.abs(ratio);

    // --- Eje delantero
    const af = Math.atan2(this.vy + a * this.r, v) - this.steer * (this.vx >= -0.5 ? 1 : -1);
    const brakeF = Math.min(this.brake * m * spec.brake * PUNCH * 0.6, Ff * 0.92);
    const fxF = -brakeF * clamp(this.vx / 0.6, -1, 1);
    const fyF = -Ff * Math.sqrt(1 - Math.min(0.85, (fxF / Ff) ** 2)) * tire(af);

    // --- Eje trasero con deslizamiento combinado
    const vyR = this.vy - b * this.r;
    const sx = (this.wheel * R - this.vx) / v, sy = vyR / v;
    const s = Math.hypot(sx, sy) + 1e-6;
    const f = (Fr * tire(s)) / s;
    const fxR = f * sx * 1.1, fyR = -f * sy;
    let brakeT = this.brake * m * spec.brake * PUNCH * 0.4 * R + (input.handbrake ? 8000 : 0);
    let w = this.wheel + ((drive - fxR * R) / WHEEL_I) * h;
    const db = (brakeT / WHEEL_I) * h;
    w = Math.abs(w) <= db ? 0 : w - Math.sign(w) * db;
    this.wheel = w;

    // --- Nitro
    this.nitroOn = !!input.nitro && this.nitro > 0 && this.gear > 0 && this.throttle > 0;
    let push = 0;
    if (this.nitroOn) {
      this.nitro = Math.max(0, this.nitro - h * 0.3);
      push = m * 9;
    }

    // Empuje arcade: derrapar con gas a fondo no hunde la velocidad.
    if (assist && this.gear > 0 && this.vx > 6) {
      push += m * 4.5 * assist * this.throttle * clamp((Math.abs(this.driftAngle) - 0.12) / 0.3, 0, 1) * clamp((38 - speed) / 12, 0, 1);
    }

    // --- Suma de fuerzas
    const c = Math.cos(this.steer), sn = Math.sin(this.steer);
    const dir = Math.sin(this.heading) * this.loc.tx + Math.cos(this.heading) * this.loc.tz;
    const roll = (0.12 + 1.6 * this.offroad) * m * clamp(this.vx / 2, -1, 1);
    const Fx = fxF * c - fyF * sn + fxR + push - spec.drag * speed * this.vx - roll - m * G * this.slope * dir;
    const Fy = fyF * c + fxF * sn + fyR - spec.drag * speed * this.vy - 1.6 * this.offroad * m * clamp(this.vy / 2, -1, 1);
    let Mz = a * (fyF * c + fxF * sn) - b * fyR;

    // Amortiguación de guiñada; con asistencia, freno extra al pasarse de ángulo.
    Mz -= I * this.r * (0.35 + 0.5 * assist);
    const beta = this.vx > 0 || speed > 6 ? Math.atan2(-this.vy, this.vx) : 0;
    const excess = Math.abs(beta) - 0.72;
    if (assist && speed > 5 && excess > 0) {
      const s0 = Math.sign(beta);
      Mz -= I * assist * s0 * Math.min(excess, 0.6) * 9;
      if (this.r * s0 > 0) Mz -= I * assist * this.r * Math.min(1, excess * 4) * 4;
    }

    const ax = Fx / m, ay = Fy / m;
    this.ax += (ax - this.ax) * Math.min(1, h * 10);
    this.ay += (ay - this.ay) * Math.min(1, h * 10);
    const vx = this.vx + (ax + this.r * this.vy) * h;
    this.vy += (ay - this.r * this.vx) * h;
    this.vx = vx;
    this.r += (Mz / I) * h;
    if (speed < 0.4 && this.throttle < 0.05) {
      this.vx *= 1 - 6 * h; this.vy *= 1 - 6 * h; this.r *= 1 - 6 * h;
    }

    this.heading += this.r * h;
    const sh = Math.sin(this.heading), ch = Math.cos(this.heading);
    this.x += (sh * this.vx + ch * this.vy) * h;
    this.z += (ch * this.vx - sh * this.vy) * h;

    this.slipR = Math.hypot(this.wheel * R - this.vx, vyR);
    this.slipF = Math.abs(Math.sin(af)) * speed;
  }

  walls() {
    const { loc } = this;
    // Semiproyección del coche sobre la normal: ocupa más cuando va cruzado.
    const nose = Math.sin(this.heading) * loc.nx + Math.cos(this.heading) * loc.nz;
    const half = 0.88 * Math.sqrt(Math.max(0, 1 - nose * nose)) + 1.95 * Math.abs(nose);
    const max = loc.hw + RUNOFF - half;
    this.wallGap = max - Math.abs(loc.e);
    if (this.wallGap >= 0) return;

    const side = Math.sign(loc.e);
    this.x -= loc.nx * (Math.abs(loc.e) - max) * side;
    this.z -= loc.nz * (Math.abs(loc.e) - max) * side;
    const sh = Math.sin(this.heading), ch = Math.cos(this.heading);
    let wx = sh * this.vx + ch * this.vy, wz = ch * this.vx - sh * this.vy;
    const vn = (wx * loc.nx + wz * loc.nz) * side;
    if (vn > 0) {
      const vt = wx * loc.tx + wz * loc.tz;
      const t = vt * (1 - Math.min(0.35, vn * 0.025));
      const n = -vn * 0.28 * side;
      wx = loc.tx * t + loc.nx * n;
      wz = loc.tz * t + loc.nz * n;
      this.vx = sh * wx + ch * wz;
      this.vy = ch * wx - sh * wz;
      // El extremo que toca rebota y endereza el coche a lo largo de la valla.
      const along = Math.atan2(loc.tx * Math.sign(vt || 1), loc.tz * Math.sign(vt || 1));
      const d = wrapAngle(along - this.heading);
      if (Math.abs(d) < 1.6) this.r = this.r * 0.4 + clamp(d * 2.2, -1.6, 1.6) * clamp(vn / 5, 0.3, 1);
      if (vn > 1.2 && this.hitT === 0) {
        this.events.push({ type: 'hit', force: vn, side });
        this.hitT = 0.25;
      }
    }
    this.track.locate(this.x, this.z, loc.i, loc);
    this.surface();
  }
}
