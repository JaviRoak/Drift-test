// Modelos de coche generados por código. Origen en el suelo, bajo el centro de gravedad; morro hacia +z.
import * as T from '../vendor/three.module.min.js';
import { Builder, toon, vertexToon } from './geo.js';

// f/r: extremos; hood/belt/deck: alturas; cab: [base parabrisas, techo delante, techo detrás, base luneta]; roof: altura
const SHAPES = {
  hachi: { f: 2.1, r: -2.0, w: 0.84, hood: 0.8, belt: 0.88, deck: 0.92, cab: [0.72, 0.12, -0.95, -1.55], roof: 1.34, wheel: 0.33 },
  sable: { f: 2.2, r: -2.05, w: 0.92, hood: 0.68, belt: 0.82, deck: 0.9, cab: [0.85, 0.05, -0.75, -1.7], roof: 1.2, wheel: 0.35 },
  toro: { f: 2.35, r: -2.2, w: 0.95, hood: 0.88, belt: 0.95, deck: 0.96, cab: [0.45, -0.1, -0.95, -1.6], roof: 1.34, wheel: 0.37 },
  furgo: { f: 1.85, r: -1.85, w: 0.8, hood: 0.86, belt: 0.95, deck: 1.0, cab: [1.6, 1.05, -1.72, -1.82], roof: 1.86, wheel: 0.3 },
};
const AXLE_F = 1.2, AXLE_R = -1.3;
const DARK = '#26243a', GLASS = '#33456e', SHINE = '#8fb8e8';

// Tubo por secciones {z, y0, y1, w0, w1}
function loft(b, secs, color) {
  const ring = (s) => [[-s.w0, s.y0, s.z], [s.w0, s.y0, s.z], [s.w1, s.y1, s.z], [-s.w1, s.y1, s.z]];
  for (let i = 0; i < secs.length - 1; i++) {
    const a = ring(secs[i]), c = ring(secs[i + 1]);
    const mid = [0, (secs[i].y0 + secs[i].y1 + secs[i + 1].y0 + secs[i + 1].y1) / 4, (secs[i].z + secs[i + 1].z) / 2];
    for (let j = 0; j < 4; j++) b.quad(a[j], a[(j + 1) % 4], c[(j + 1) % 4], c[j], color, mid);
    if (i === 0) b.quad(...a, color, mid);
    if (i === secs.length - 2) b.quad(...c, color, mid);
  }
}

// Panel dentro de un cuadrilátero, encogido y separado hacia fuera
function pane(b, q, color, inside, sx = 0.84, sy = 0.76, u0 = 0, u1 = 1) {
  const at = (u, v) => [0, 1, 2].map((k) => (q[0][k] * (1 - u) + q[1][k] * u) * (1 - v) + (q[3][k] * (1 - u) + q[2][k] * u) * v);
  const U = (u) => 0.5 + (u - 0.5) * sx, V = (v) => 0.5 + (v - 0.5) * sy;
  const pts = [at(U(u0), V(0)), at(U(u1), V(0)), at(U(u1), V(1)), at(U(u0), V(1))];
  const c = [0, 1, 2].map((k) => (pts[0][k] + pts[2][k]) / 2), d = c.map((v, k) => v - inside[k]);
  const l = Math.hypot(...d);
  b.quad(...pts.map((p) => p.map((v, k) => v + (d[k] / l) * 0.03)), color, inside);
}

export class CarModel {
  constructor(id, paint, night) {
    const S = SHAPES[id], van = id === 'furgo';
    this.root = new T.Group();   // posición, rumbo y pendiente
    this.body = new T.Group();   // balanceo de carrocería
    this.root.add(this.body);
    const P = new Builder(), D = new Builder();
    const w = S.w, [c0, c1, c2, c3] = S.cab;

    loft(P, [
      { z: S.f, y0: 0.3, y1: S.hood - 0.22, w0: w - 0.12, w1: w - 0.14 },
      { z: S.f - 0.22, y0: 0.22, y1: S.hood - 0.06, w0: w, w1: w - 0.08 },
      { z: c0, y0: 0.2, y1: S.belt, w0: w, w1: w - 0.05 },
      { z: c3 + 0.05, y0: 0.2, y1: S.deck, w0: w, w1: w - 0.05 },
      { z: S.r + 0.12, y0: 0.26, y1: S.deck, w0: w, w1: w - 0.07 },
      { z: S.r, y0: 0.34, y1: S.deck - 0.12, w0: w - 0.08, w1: w - 0.12 },
    ], '#ffffff');
    // Habitáculo
    const wb = w - 0.09, wt = w - (van ? 0.14 : 0.24), y0 = S.belt - 0.06, y1 = S.roof, mid = [0, (y0 + y1) / 2, (c1 + c2) / 2];
    const lo = [[-wb, y0, c0], [wb, y0, c0], [wb, y0, c3], [-wb, y0, c3]], hi = [[-wt, y1, c1], [wt, y1, c1], [wt, y1, c2], [-wt, y1, c2]];
    P.quad(...hi, '#ffffff', mid);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, q = [lo[i], lo[j], hi[j], hi[i]];
      P.quad(...q, '#ffffff', mid);
      if (i === 1 || i === 3) {
        const fwd = i === 1; // en el lado izquierdo u=0 cae delante
        const cut = van ? [[0.02, 0.3]] : [[0, 0.56], [0.62, 1]];
        for (const [a, e] of cut) pane(D, q, GLASS, mid, 0.8, 0.66, fwd ? a : 1 - e, fwd ? e : 1 - a);
      } else {
        pane(D, q, GLASS, mid, 0.88, 0.78);
        pane(D, q.map((p) => [p[0], p[1], p[2] + (i === 0 ? 0.015 : -0.015)]), SHINE, mid, 0.88, 0.78, 0.62, 0.72);
      }
    }
    // Faldones, parachoques, parrilla, matrícula y retrovisores
    for (const s of [1, -1]) {
      D.box(0.1, 0.12, 1.5, DARK, s * (w - 0.01), 0.24, -0.05);
      P.box(0.2, 0.13, 0.14, '#ffffff', s * (w + 0.06), S.belt + 0.07, c0 - 0.22);
      for (const z of [AXLE_F, AXLE_R]) {
        P.add(new T.CylinderGeometry(S.wheel + 0.13, S.wheel + 0.13, 0.12, 12), '#ffffff', s * (w - 0.03), S.wheel + 0.02, z, 0, 0, Math.PI / 2);
        D.add(new T.CylinderGeometry(S.wheel + 0.07, S.wheel + 0.07, 0.14, 12), DARK, s * (w - 0.03), S.wheel, z, 0, 0, Math.PI / 2);
      }
    }
    D.box(w * 2 - 0.2, 0.14, 0.24, DARK, 0, 0.27, S.f - 0.08).box(w * 2 - 0.2, 0.16, 0.2, DARK, 0, 0.32, S.r + 0.06);
    D.box(w * 0.95, 0.12, 0.05, DARK, 0, S.hood - 0.36, S.f + 0.01).box(0.44, 0.15, 0.04, '#ffffff', 0, 0.52, S.r - 0.02);
    D.add(new T.CylinderGeometry(0.07, 0.07, 0.24, 6), '#c9c6d8', w * 0.55, 0.3, S.r - 0.05, Math.PI / 2);

    const wing = (y, dz, col = '#ffffff', big = false) => {
      const b = big ? D : P;
      for (const s of [1, -1]) D.box(0.07, y, 0.16, DARK, s * w * 0.6, S.deck + y / 2 - 0.03, S.r + dz);
      b.box(w * 2 - (big ? 0 : 0.2), 0.06, 0.36, col, 0, S.deck + y, S.r + dz, 0.12);
      if (big) for (const s of [1, -1]) P.box(0.05, 0.26, 0.46, '#ffffff', s * w, S.deck + y, S.r + dz);
    };
    if (id === 'hachi') {
      wing(0.14, 0.2);
      // Bicolor: mitad inferior negra
      for (const s of [1, -1]) D.box(0.04, 0.2, 1.62, DARK, s * (w + 0.0), 0.44, -0.05);
    } else if (id === 'sable') {
      wing(0.36, 0.25, DARK, true);
      D.box(w * 2 + 0.1, 0.05, 0.34, DARK, 0, 0.2, S.f - 0.02);
      for (const s of [1, -1]) D.box(0.3, 0.03, 0.5, DARK, s * 0.36, S.hood + 0.055, 1.35, 0.07);
    } else if (id === 'toro') {
      for (const s of [1, -1]) {
        D.box(0.2, 0.02, 1.62, '#fffaf0', s * 0.2, S.hood + 0.0, 1.3, 0.055).box(0.2, 0.02, 0.86, '#fffaf0', s * 0.2, S.roof + 0.005, -0.52);
        D.box(0.2, 0.02, 0.5, '#fffaf0', s * 0.2, S.deck + 0.005, -1.88);
      }
      D.box(0.62, 0.17, 0.6, DARK, 0, S.hood + 0.07, 1.15);
      wing(0.1, 0.16);
      D.add(new T.CylinderGeometry(0.07, 0.07, 0.24, 6), '#c9c6d8', -w * 0.55, 0.3, S.r - 0.05, Math.PI / 2);
    } else {
      // Una baguette en la baca, faltaría más
      D.add(new T.CapsuleGeometry(0.2, 1.7, 2, 7), '#d98f3d', 0, S.roof + 0.24, -0.4, Math.PI / 2);
      for (const z of [-1.0, -0.6, -0.2, 0.2]) D.box(0.3, 0.05, 0.09, '#ffe2a8', 0, S.roof + 0.43, z, 0, 0.6);
      for (const z of [-1, 0.2]) D.box(w * 1.6, 0.07, 0.08, DARK, 0, S.roof + 0.05, z);
      for (const s of [1, -1]) D.box(0.03, 0.2, 2.7, '#fffaf0', s * (w + 0.0), 0.72, -0.35);
    }

    this.paint = toon({ vertexColors: true, color: paint });
    const shell = P.mesh(this.paint), trim = D.mesh();
    shell.receiveShadow = true;
    this.body.add(shell, trim);

    // Luces
    const lamp = (z, y, bw, bh, color) => {
      const b = new Builder();
      for (const s of [1, -1]) b.box(bw, bh, 0.06, '#ffffff', s * (w - 0.16 - bw / 2), y, z);
      const m = b.mesh(new T.MeshBasicMaterial({ vertexColors: true, color }));
      this.body.add(m);
      return m.material;
    };
    lamp(S.f - 0.0, S.hood - 0.33, 0.32, 0.15, night ? '#fffbe0' : '#fff3c4');
    this.tail = lamp(S.r - 0.02, S.deck - 0.24, 0.36, 0.14, '#a01830');
    this.reverse = lamp(S.r - 0.03, S.deck - 0.4, 0.14, 0.09, '#d8d4e4');

    // Ruedas
    this.wheels = [];
    const tyre = new Builder(), R = S.wheel;
    tyre.add(new T.CylinderGeometry(R, R, 0.26, 12), '#2b2938', 0, 0, 0, 0, 0, Math.PI / 2);
    tyre.add(new T.CylinderGeometry(R * 0.66, R * 0.66, 0.28, 10), '#e9e6f2', 0, 0, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 5; i++) tyre.box(0.3, R * 0.36, 0.07, '#56526b', 0, Math.cos(i * 1.257) * R * 0.38, Math.sin(i * 1.257) * R * 0.38, i * 1.257);
    const tg = tyre.geometry(), tm = vertexToon();
    for (const z of [AXLE_F, AXLE_R]) for (const s of [1, -1]) {
      const pivot = new T.Group(), m = new T.Mesh(tg, tm);
      pivot.position.set(s * (w - 0.07), R, z);
      pivot.add(m);
      this.root.add(pivot);
      this.wheels.push({ pivot, m, front: z > 0, side: s });
    }

    // Llamas del nitro
    this.flames = [];
    const fg = new T.ConeGeometry(0.15, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    for (const s of id === 'toro' ? [1, -1] : [1]) for (const [col, k] of [['#39c6ff', 1], ['#ffffff', 0.55]]) {
      const f = new T.Mesh(fg, new T.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false }));
      f.position.set(s * w * 0.55, 0.3, S.r - 0.12);
      f.userData.k = k;
      f.visible = false;
      this.body.add(f);
      this.flames.push(f);
    }

    if (night) {
      const l = new T.SpotLight('#fff0c0', 260, 60, 0.5, 0.35, 1.5);
      l.position.set(0, 0.9, 1.6);
      l.target.position.set(0, -0.6, 16);
      this.root.add(l, l.target);
    }
    this.w = w;
    this.R = R;
    const [z0, z1, z2, z3] = S.cab, top = w - 0.2;
    this.outline = [[w, 0.2, S.f], [w, S.hood, S.f - 0.2], [w, 0.2, S.r], [w, S.deck, S.r], [w, S.belt, z0], [w, S.belt, z3], [top, S.roof, z1], [top, S.roof, z2]]
      .flatMap(([a, b, c]) => [[a, b, c], [-a, b, c]]);
    this.roll = this.pitch = this.rv = this.pv = 0;
    this.flash = 0;
  }

  /** Sombra del coche: envolvente convexa de su silueta proyectada en el suelo. Mucho más barata que un mapa de sombras por fotograma. */
  shadow(sun, car, pose) {
    if (!this.blob) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(48), 3).setUsage(T.DynamicDrawUsage));
      this.blob = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#141026', transparent: true, opacity: 0.42, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
      this.blob.frustumCulled = false;
      this.blob.renderOrder = 2;
      const idx = [];
      for (let i = 1; i < 15; i++) idx.push(0, i, i + 1);
      g.setIndex(idx);
      this.root.parent.add(this.blob);
    }
    const sh = Math.sin(pose.heading), ch = Math.cos(pose.heading), kx = sun.x / sun.y, kz = sun.z / sun.y;
    const pts = this.outline.map(([x, y, z]) => [sh * z + ch * x - kx * y, ch * z - sh * x - kz * y]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list) => {
      const h = [];
      for (const p of list) {
        while (h.length > 1) {
          const a = h[h.length - 2], b = h[h.length - 1];
          if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
          h.pop();
        }
        h.push(p);
      }
      h.pop();
      return h;
    };
    const hull = [...half(pts), ...half(pts.reverse())], at = this.blob.geometry.attributes.position, { tx, tz } = car.loc;
    hull.slice(0, 16).forEach(([x, z], i) => at.setXYZ(i, x, 0.04 + car.slope * (x * tx + z * tz), z));
    this.blob.geometry.setDrawRange(0, Math.max(0, hull.length - 2) * 3);
    at.needsUpdate = true;
    this.blob.position.set(pose.x, pose.y, pose.z);
  }

  setPaint(c) { this.paint.color.set(c); }

  update(dt, car, pose, track) {
    const { root, body } = this;
    // Pendiente del terreno bajo cada eje
    const sh = Math.sin(pose.heading), ch = Math.cos(pose.heading);
    const dir = sh * car.loc.tx + ch * car.loc.tz;
    root.position.set(pose.x, pose.y + car.offroad * Math.random() * 0.05 * Math.min(1, car.speed / 8), pose.z);
    root.rotation.set(-Math.atan(car.slope * dir), pose.heading, 0, 'YXZ');

    // Muelles exagerados: cuanto más cartoon, mejor
    const tr = Math.max(-0.17, Math.min(0.17, car.ay * 0.0095)), tp = Math.max(-0.1, Math.min(0.1, -car.ax * 0.008));
    this.rv += ((tr - this.roll) * 130 - this.rv * 11) * dt; this.roll += this.rv * dt;
    this.pv += ((tp - this.pitch) * 130 - this.pv * 11) * dt; this.pitch += this.pv * dt;
    body.rotation.set(this.pitch, 0, this.roll);
    body.position.y = 0.02 + Math.abs(this.roll) * 0.15 + (car.speed < 1 ? Math.sin(performance.now() * 0.05) * 0.006 : 0);

    for (const q of this.wheels) {
      q.pivot.rotation.y = q.front ? car.steer : 0;
      q.m.rotation.x += (q.front ? car.vx / this.R : car.wheel) * dt;
    }
    this.tail.color.set(car.brake > 0.05 ? '#ff3b4e' : '#a01830');
    this.reverse.color.set(car.gear < 0 ? '#ffffff' : '#b9b4c8');
    this.flash = Math.max(0, this.flash - dt * 8);
    for (const f of this.flames) {
      const on = car.nitroOn ? 1 : this.flash;
      f.visible = on > 0.05;
      f.scale.set(1, 1, f.userData.k * on * (0.8 + Math.random() * 0.7));
    }
  }

  dispose() {
    this.root.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); });
    this.root.removeFromParent();
    if (this.blob) { this.blob.geometry.dispose(); this.blob.material.dispose(); this.blob.removeFromParent(); }
  }
}
