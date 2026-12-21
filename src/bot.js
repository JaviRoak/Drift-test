// Piloto automático sencillo: sirve para la demo (?demo) y para probar la física.
import { clamp, wrapAngle } from './physics.js';

export function botInput(car, { drift = true } = {}) {
  const { track, loc } = car;
  const v = car.speed;
  const look = track.at(loc.i + Math.round((5 + v * 0.55) / track.step));
  const want = Math.atan2(look.x - car.x, look.z - car.z);
  const travel = v > 3 ? car.heading - car.driftAngle : car.heading;
  const err = wrapAngle(want - travel);
  let k = 0;
  for (let j = 0; j < 8 + v * 1.1; j += 2) k = Math.max(k, Math.abs(track.at(loc.i + j).k));
  const vmax = Math.min(58, Math.sqrt((drift ? 14.5 : 13) / Math.max(k, 0.001)));
  const slide = Math.abs(car.driftAngle);
  return {
    steer: clamp(err * 3.2 - car.r * 0.12, -1, 1),
    throttle: v < vmax ? 1 : v < vmax * 1.1 ? 0.5 : 0,
    brake: v > vmax * 1.18 && slide < 0.5 ? 0.8 : 0,
    handbrake: drift && Math.abs(err) > 0.22 && slide < 0.18 && v > 11 && Math.abs(track.at(loc.i + 5).k) > 0.018,
    nitro: false,
    shift: 0,
  };
}
