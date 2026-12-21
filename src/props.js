// Catálogo de decorado low-poly. Cada función devuelve un Builder con el objeto apoyado en y = 0 y mirando a +z.
import * as T from '../vendor/three.module.min.js';
import { Builder } from './geo.js';

const ico = new T.IcosahedronGeometry(1, 0);
const cyl = (r0, r1, h, n = 6) => new T.CylinderGeometry(r0, r1, h, n);
const cone = (r, h, n = 6) => new T.ConeGeometry(r, h, n);
const B = () => new Builder();

/** Tejado a dos aguas. */
function gable(b, w, d, y, h, color, end = '#fff3dc') {
  const x = w / 2, z = d / 2, c = [0, y, 0];
  b.quad([-x, y, z], [x, y, z], [x * 0.94, y + h, 0], [-x * 0.94, y + h, 0], color, c);
  b.quad([-x, y, -z], [x, y, -z], [x * 0.94, y + h, 0], [-x * 0.94, y + h, 0], color, c);
  for (const s of [1, -1]) b.tri([s * x, y, z], [s * x, y, -z], [s * x * 0.94, y + h, 0], end, c);
  return b.box(w + 0.1, 0.2, 0.3, '#3a3048', 0, y + h, 0);
}

export const tuft = (color) => {
  const b = B();
  for (const [x, z, h] of [[-0.25, 0, 0.5], [0.05, 0.15, 0.75], [0.3, -0.1, 0.45]]) {
    b.tri([x - 0.13, 0, z], [x + 0.13, 0, z], [x + 0.1, h, z], color);
    b.tri([x, 0, z - 0.13], [x, 0, z + 0.13], [x + 0.1, h, z], color);
  }
  return b;
};
export const flowers = (a, c) => {
  const b = tuft('#4f9a48');
  for (const [x, y, z, k] of [[-0.3, 0.45, 0.1, a], [0.2, 0.6, 0.25, c], [0.4, 0.4, -0.25, a], [-0.05, 0.5, -0.35, c]]) b.box(0.24, 0.16, 0.24, k, x, y, z);
  return b;
};
export const bush = (a, c, dot) => {
  const b = B().add(ico, a, 0, 0.55, 0).add(ico, c, 0.85, 0.4, 0.3, 0, 0, 0, 0.7);
  if (dot) for (const [x, y, z] of [[0.2, 1.4, 0.4], [-0.5, 1.1, 0.5], [0.9, 1, 0.6], [0, 1.2, -0.5]]) b.box(0.22, 0.22, 0.22, dot, x, y, z);
  return b;
};
export const tree = (tones, trunk = '#6b4252') => B().add(cyl(0.18, 0.34, 3, 5), trunk, 0, 1.5, 0)
  .add(ico, tones[0], 0, 4.1, 0, 0.3, 0, 0, [2.1, 1.6, 2]).add(ico, tones[1], 1.2, 3.5, 0.6, 0, 1, 0, 1.3)
  .add(ico, tones[2], -1.2, 3.6, -0.5, 1, 0, 0.4, 1.4).add(ico, tones[1], 0.1, 5.1, -0.4, 0, 0.5, 0, 1.2);
export const pine = () => B().add(cyl(0.18, 0.34, 2, 5), '#5b3f3f', 0, 1, 0)
  .add(cone(2, 2.6), '#3f7d58', 0, 3, 0).add(cone(1.6, 2.6), '#4a8f63', 0, 4.4, 0, 0, 0.5).add(cone(1.1, 2.6), '#57a26f', 0, 5.8, 0);
export const rock = (c) => B().add(new T.DodecahedronGeometry(1, 0), c, 0, 0.3, 0, 0.4, 0.2, 0, [1.3, 0.9, 1]).add(ico, c, 1.2, 0.15, 0.5, 0, 0, 0, 0.45);
export const bamboo = () => {
  const b = B();
  for (const [x, z, h] of [[0, 0, 6], [0.6, 0.3, 5], [-0.5, 0.5, 5.6], [0.2, -0.6, 4.6]]) {
    b.box(0.16, h, 0.16, '#8cbf4a', x, h / 2, z);
    b.add(ico, '#6fae42', x, h, z, 0, x, 0, [0.7, 0.9, 0.7]);
  }
  return b;
};
export const minka = (wall, roof) => gable(B().box(6.4, 2.8, 4.6, wall, 0, 1.2, 0).box(6.6, 0.5, 4.8, '#6b5a5a', 0, 0.1, 0)
  .box(1.4, 2, 0.1, '#7a4a3a', 0, 1.2, 2.33).box(1.3, 0.9, 0.1, '#ffe9a8', -2.1, 1.6, 2.33).box(1.3, 0.9, 0.1, '#ffe9a8', 2.1, 1.6, 2.33), 8, 6.4, 2.6, 2.3, roof, wall);
export const pagoda = () => {
  const b = B().box(6.4, 0.7, 6.4, '#a8a0b0', 0, 0.1, 0);
  [[4.4, 0.6], [3.5, 3.4], [2.6, 6.2]].forEach(([w, y]) => {
    b.box(w, 2, w, '#d8433a', 0, y + 1, 0).box(w * 0.5, 1.1, w + 0.1, '#ffe9a8', 0, y + 1, 0).box(w + 0.1, 1.1, w * 0.5, '#ffe9a8', 0, y + 1, 0);
    b.add(cone(w, 1.3, 4), '#38405f', 0, y + 2.6, 0, 0, Math.PI / 4);
  });
  return b.box(0.2, 2, 0.2, '#ffd23f', 0, 10.4, 0);
};
export const shrineLamp = () => B().box(0.7, 0.3, 0.7, '#a8a0b0', 0, 0.1, 0).box(0.3, 0.9, 0.3, '#a8a0b0', 0, 0.7, 0)
  .box(0.6, 0.45, 0.6, '#ffe28a', 0, 1.35, 0).add(cone(0.7, 0.45, 4), '#8d8598', 0, 1.8, 0, 0, Math.PI / 4);
export const flag = (c, top = '#ffffff') => B().box(0.1, 3.6, 0.1, '#5b4a5a', 0, 1.8, 0).box(0.75, 2.4, 0.06, c, 0.42, 2.2, 0).box(0.75, 0.45, 0.08, top, 0.42, 2.9, 0);
export const stall = (c) => {
  const b = B().box(3, 1, 1, '#b07a4a', 0, 0.5, 0.6).box(2.8, 0.12, 0.8, '#ffe9c0', 0, 1.06, 0.6);
  for (const x of [-1.5, 1.5]) for (const z of [-1, 1.1]) b.box(0.12, 2.5, 0.12, '#6b4a3a', x, 1.25, z);
  for (let i = 0; i < 6; i++) b.box(0.56, 0.14, 2.8, i % 2 ? '#ffffff' : c, -1.4 + i * 0.56, 2.6, 0.1, 0.14);
  for (const [x, k] of [[-1, '#ff5d6c'], [-0.3, '#ffd23f'], [0.4, '#8dff6a'], [1, '#ff9d3f']]) b.box(0.4, 0.25, 0.4, k, x, 1.25, 0.6);
  return b;
};
export const paddy = () => {
  const b = B().box(9, 0.5, 7, '#8a6a4f', 0, 0.05, 0).box(8.2, 0.1, 6.2, '#7fc6d8', 0, 0.28, 0);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) b.add(cone(0.24, 0.6, 3), '#5fb04a', -3.5 + i * 1.4, 0.55, -2.4 + j * 1.6);
  return b;
};
export const pond = () => B().add(cyl(3, 3.2, 0.4, 9), '#a8a0b0', 0, 0, 0).add(cyl(2.6, 2.6, 0.1, 9), '#4fb6d8', 0, 0.2, 0)
  .add(cyl(0.5, 0.5, 0.05), '#5fb04a', 1, 0.28, 0.6).add(cyl(0.4, 0.4, 0.05), '#6fc45a', -1.1, 0.28, -0.5)
  .box(0.5, 0.05, 0.18, '#ff7a1a', 0.2, 0.27, -1, 0, 0.6).box(0.5, 0.05, 0.18, '#ffffff', -0.6, 0.27, 0.9, 0, 2);
export const picnic = (c) => {
  const b = B().box(2.4, 0.06, 2, c, 0, 0.06, 0).box(1.2, 0.07, 1, '#ffffff', 0.6, 0.065, 0.5).box(0.5, 0.35, 0.4, '#b98556', -0.5, 0.25, 0.3);
  for (const [x, z, k] of [[0.7, -0.5, '#35b7e8'], [-0.7, -0.6, '#ffd23f']]) b.box(0.45, 0.6, 0.4, k, x, 0.36, z).box(0.34, 0.34, 0.34, '#ffd7b0', x, 0.82, z).box(0.36, 0.12, 0.36, '#3a2c3a', x, 1.02, z);
  return b;
};
/** Coche aparcado: la carrocería blanca se tiñe con el color de cada unidad. */
export const parked = () => {
  const b = B().box(1.75, 0.55, 4, '#ffffff', 0, 0.55, 0).box(1.5, 0.45, 1.9, '#4a5a80', 0, 1.02, -0.2).box(1.4, 0.08, 1.6, '#ffffff', 0, 1.28, -0.2)
    .box(1.4, 0.14, 0.05, '#fff6c8', 0, 0.6, 2.01).box(1.4, 0.14, 0.05, '#e8304a', 0, 0.62, -2.01);
  for (const z of [1.2, -1.25]) b.box(1.82, 0.6, 0.6, '#2b2938', 0, 0.3, z);
  return b;
};
export const truck = () => B().box(2.4, 2.6, 6, '#ffffff', 0, 2, -0.8).box(2.42, 0.7, 6.02, '#fffaf0', 0, 2, -0.8).box(2.2, 1.9, 1.7, '#fffaf0', 0, 1.5, 3.1)
  .box(2, 0.7, 0.1, '#4a5a80', 0, 1.9, 3.97).box(2.3, 0.7, 7.6, '#2b2938', 0, 0.45, 0);
export const tent = (c) => {
  const b = B();
  for (const x of [-2.4, 2.4]) for (const z of [-1.9, 1.9]) b.box(0.14, 2.4, 0.14, '#d8d4e4', x, 1.2, z);
  return b.add(cone(3.7, 1.5, 4), c, 0, 3, 0, 0, Math.PI / 4, 0, [1.1, 1, 0.9]).box(5.2, 0.35, 4.2, '#ffffff', 0, 2.3, 0)
    .box(1.6, 0.8, 0.7, '#e8304a', -1.2, 0.4, -0.8).box(0.7, 1.1, 0.7, '#35b7e8', 1.4, 0.55, -1).box(1, 0.6, 1, '#2b2938', 0.6, 0.3, 0.9);
};
/** Grada llena de público. */
export const grandstand = (rand, roof) => {
  const b = B(), W = 13, shirts = ['#ff5d6c', '#ffd23f', '#35b7e8', '#8dff6a', '#ffffff', '#c58bff', '#ff9d3f'];
  for (let r = 0; r < 4; r++) {
    b.box(W, 0.8 + r * 0.8, 1.25, r % 2 ? '#c9c4d8' : '#e4e0ee', 0, 0.4 + r * 0.4, -r * 1.25);
    for (let i = 0; i < 14; i++) {
      if (rand() < 0.16) continue;
      const x = -W / 2 + 0.7 + i * 0.89 + rand() * 0.15, y = 0.8 + r * 0.8, z = -r * 1.25;
      b.box(0.5, 0.65, 0.4, shirts[(rand() * 7) | 0], x, y + 0.32, z).box(0.36, 0.36, 0.36, '#ffd7b0', x, y + 0.82, z);
    }
  }
  for (const x of [-W / 2, W / 2]) b.box(0.25, 6, 0.25, '#6d6880', x, 3, -4.4);
  return b.box(W + 0.6, 0.25, 2.6, roof, 0, 6, -3.8, 0.12);
};
export const banner = (a, c) => B().box(4.6, 0.95, 0.12, a, 0, 0.75, 0).box(1.2, 0.5, 0.16, c, -1.2, 0.75, 0).box(1.7, 0.2, 0.16, c, 0.8, 0.86, 0).box(1.1, 0.14, 0.16, c, 0.5, 0.58, 0);
export const fence = () => B().box(3, 0.12, 0.1, '#b98a5c', 0, 0.75, 0).box(3, 0.12, 0.1, '#b98a5c', 0, 0.4, 0).box(0.16, 1, 0.16, '#93683f', -1.4, 0.45, 0).box(0.16, 1, 0.16, '#93683f', 0, 0.45, 0);

// --- Costa
export const palm = () => {
  const b = B();
  for (let i = 0; i < 5; i++) b.box(0.42 - i * 0.03, 1.35, 0.42 - i * 0.03, i % 2 ? '#a8754a' : '#b98556', 0.04 * i * i, 0.6 + i * 1.25, 0, 0, 0, -0.07 * i);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.28, c = i % 2 ? '#3fae5a' : '#57c46a', cx = Math.cos(a), sz = Math.sin(a), o = [0.75, 6.4, 0];
    const m = [o[0] + cx * 1.7, 6.75, sz * 1.7], e = [o[0] + cx * 3.3, 5.3, sz * 3.3], w = [-sz * 0.6, 0, cx * 0.6];
    for (const s of [1, -1]) {
      const k = [m[0] + w[0] * s, 6.35, m[2] + w[2] * s];
      b.tri(o, k, m, c, [o[0], 0, 0]); b.tri(m, k, e, c, [o[0], 0, 0]);
    }
  }
  return b;
};
export const parasol = (c) => B().box(0.12, 2.6, 0.12, '#fff8ee', 0, 1.2, 0).add(cone(1.9, 0.8, 8), c, 0, 2.7, 0).add(cone(1, 0.44, 8), '#ffffff', 0, 2.92, 0)
  .box(0.8, 0.15, 1.9, '#ffffff', 1.4, 0.45, 0).box(0.8, 0.15, 0.8, c, 1.4, 0.75, -1.1, 0.7).box(1, 0.05, 2, c, -1.4, 0.1, 0.2);
export const beachHouse = (wall, roof) => gable(B().box(6, 3.2, 5, wall, 0, 1.4, 0).box(1.2, 2.1, 0.1, '#6b4a3a', 0, 1.1, 2.55)
  .box(1.1, 1, 0.1, '#7fd4f5', -1.9, 1.9, 2.55).box(1.1, 1, 0.1, '#7fd4f5', 1.9, 1.9, 2.55).box(6.6, 0.2, 2, '#d8a86c', 0, 0.1, 3.4), 7.2, 6.2, 3, 2, roof, wall);
export const surfboards = () => B().box(2.6, 0.12, 0.14, '#a8754a', 0, 1, 0).box(0.14, 1.2, 0.14, '#a8754a', -1.2, 0.5, 0).box(0.14, 1.2, 0.14, '#a8754a', 1.2, 0.5, 0)
  .add(ico, '#ff5d6c', -0.8, 1.2, 0.15, 0.1, 0, 0, [0.32, 1.3, 0.09]).add(ico, '#ffd23f', 0, 1.2, 0.15, 0.1, 0, 0, [0.32, 1.3, 0.09]).add(ico, '#35b7e8', 0.8, 1.2, 0.15, 0.1, 0, 0, [0.32, 1.3, 0.09]);
export const towel = () => B().box(1, 0.05, 2, '#ffffff', 0, 0.08, 0).box(0.45, 0.2, 1.1, '#ffd7b0', 0, 0.2, -0.2).box(0.47, 0.22, 0.4, '#35b7e8', 0, 0.21, -0.2).box(0.34, 0.26, 0.34, '#5a3a2a', 0, 0.24, 0.6);
export const castle = () => {
  const b = B().box(1.6, 0.5, 1.6, '#d9b36c', 0, 0.25, 0).box(0.7, 0.9, 0.7, '#e3c07c', 0, 0.8, 0);
  for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) b.add(cyl(0.22, 0.26, 0.9), '#e3c07c', x, 0.45, z).add(cone(0.28, 0.35), '#d9b36c', x, 1.05, z);
  return b.box(0.3, 0.18, 0.04, '#ff5d6c', 0.15, 1.5, 0);
};
export const pool = () => B().box(7, 0.3, 5, '#fff3dc', 0, 0.1, 0).box(5.6, 0.1, 3.6, '#46cbe4', 0, 0.24, 0).box(1.4, 0.05, 0.3, '#c8f6ff', 1, 0.3, 0.7).box(1, 0.05, 0.3, '#c8f6ff', -1.2, 0.3, -0.8)
  .add(new T.TorusGeometry(0.5, 0.18, 4, 8).rotateX(Math.PI / 2), '#ff6fb5', -1.4, 0.4, 0.7);
export const boat = () => {
  const b = B().box(1.6, 0.9, 5, '#ffffff', 0, 0.3, 0).box(1.7, 0.2, 5.1, '#2f7bff', 0, 0.6, 0).box(0.15, 7, 0.15, '#7a4a2b', 0, 4, 0);
  b.tri([0, 1.5, -0.2], [0, 7.3, -0.2], [0, 1.5, -2.6], '#ff5d6c'); b.tri([0, 1.5, 0.2], [0, 6.6, 0.2], [0, 1.5, 2.2], '#ffd23f');
  return b;
};
export const lifeguard = () => {
  const b = B().box(2.2, 0.2, 2.2, '#fff8ee', 0, 2.2, 0).box(1.8, 1.3, 1.6, '#ff5d6c', 0, 2.9, -0.2).box(2.4, 0.15, 2.4, '#fff8ee', 0, 3.7, 0).box(0.6, 0.12, 3, '#d8a86c', 0, 1.1, 2, 0.8);
  for (const x of [-0.9, 0.9]) for (const z of [-0.9, 0.9]) b.box(0.16, 2.2, 0.16, '#d8a86c', x, 1.1, z);
  return b;
};

// --- Ciudad
export const planter = () => B().box(1.5, 0.6, 1.5, '#7b76a8', 0, 0.3, 0).add(cyl(0.12, 0.18, 1.8, 5), '#5b4668', 0, 1.4, 0).add(ico, '#3fae8a', 0, 2.8, 0, 0, 0, 0, 1.2).add(ico, '#54c79c', 0.5, 3.4, 0.2, 0, 1, 0, 0.8);
export const bench = () => B().box(2, 0.12, 0.6, '#b98a5c', 0, 0.5, 0).box(2, 0.5, 0.1, '#b98a5c', 0, 0.85, -0.3).box(0.14, 0.5, 0.5, '#4a4668', -0.8, 0.25, 0).box(0.14, 0.5, 0.5, '#4a4668', 0.8, 0.25, 0);
export const bin = () => B().box(1.8, 1, 1, '#3fa07a', 0, 0.6, 0).box(1.9, 0.14, 1.1, '#2f7a5e', 0, 1.15, 0).box(0.5, 0.5, 0.5, '#4a4668', 1.4, 0.25, 0.2, 0, 0.5);
export const hydrant = () => B().add(cyl(0.2, 0.24, 0.7), '#ff3d5e', 0, 0.35, 0).box(0.6, 0.16, 0.16, '#ffd23f', 0, 0.45, 0).box(0.3, 0.16, 0.3, '#ff3d5e', 0, 0.76, 0);
export const signal = () => B().box(0.16, 4, 0.16, '#5b57a8', 0, 2, 0).box(0.5, 1.3, 0.4, '#23213a', 0, 4, 0);
export const walker = () => B().box(0.55, 0.75, 0.35, '#ffffff', 0, 0.95, 0).box(0.42, 0.42, 0.42, '#ffd7b0', 0, 1.55, 0).box(0.46, 0.16, 0.46, '#3a2c3a', 0, 1.8, 0).box(0.45, 0.6, 0.3, '#3b3f6b', 0, 0.3, 0);
