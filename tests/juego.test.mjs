import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/tracks.js';
import { Track, RUNOFF } from '../src/track.js';
import { CarPhysics } from '../src/physics.js';
import { CARS } from '../src/cars.js';
import { DriftScore } from '../src/score.js';
import { botInput } from '../src/bot.js';

const DT = 1 / 120;
const tracks = TRACKS.map((d) => new Track(d));
const none = { steer: 0, throttle: 0, brake: 0, handbrake: false, nitro: false, shift: 0 };

test('los trazados no se pliegan ni se cruzan', () => {
  for (const t of tracks) {
    t.s.forEach((c, i) => {
      assert.ok(1 / Math.abs(c.k) > c.hw + RUNOFF, `${t.def.id}: curva demasiado cerrada en ${i}`);
      for (let j = i + 30; j < t.n - 30 + i && j < t.n; j++) {
        const o = t.s[j];
        assert.ok(Math.hypot(c.x - o.x, c.z - o.z) > c.hw + o.hw + 2 * RUNOFF + 8, `${t.def.id}: tramos ${i} y ${j} muy juntos`);
      }
    });
  }
});

test('cada coche completa una vuelta en cada circuito sin atascarse', () => {
  for (const t of tracks) for (const spec of CARS) {
    const car = new CarPhysics(spec, t);
    let done = 0, last = car.loc.dist;
    for (let i = 0; i < 120 * 90; i++) {
      car.step(DT, botInput(car));
      let d = car.loc.dist - last;
      last = car.loc.dist;
      if (Math.abs(d) > t.length / 2) d -= Math.sign(d) * t.length;
      done += d;
      assert.ok(Number.isFinite(car.x + car.z + car.r + car.wheel));
      assert.ok(Math.abs(car.loc.e) <= car.loc.hw + RUNOFF, 'atravesó la valla');
    }
    assert.ok(done > t.length, `${spec.id} en ${t.def.id}: ${Math.round(done)} m`);
  }
});

test('freno de mano + gas inicia un derrape que puntúa y se recupera', () => {
  for (const spec of CARS) {
    const t = tracks[1], car = new CarPhysics(spec, t), score = new DriftScore(t);
    car.reset(4); car.vx = 21; car.wheel = 21 / 0.32; car.gear = 2;
    const run = (s, c) => { for (let i = 0; i < s * 120; i++) { car.step(DT, { ...none, ...c }); score.update(DT, car); } };
    run(0.35, { steer: 1, handbrake: true });
    run(0.35, { steer: 0.6, throttle: 1 });
    assert.ok(Math.abs(car.driftAngle) > 0.2, `${spec.id}: ángulo ${car.driftAngle}`);
    assert.ok(score.combo > 0);
    run(2, {});
    assert.ok(Math.abs(car.driftAngle) < 0.12, `${spec.id} no se endereza`);
  }
});

test('parado se queda quieto y la marcha atrás funciona', () => {
  const car = new CarPhysics(CARS[0], tracks[2]);
  for (let i = 0; i < 240; i++) car.step(DT, none);
  assert.ok(car.speed < 0.05);
  for (let i = 0; i < 240; i++) car.step(DT, { ...none, brake: 1 });
  assert.ok(car.vx < -3);
  for (let i = 0; i < 480; i++) car.step(DT, { ...none, throttle: 1 });
  assert.ok(car.vx > 5);
});
