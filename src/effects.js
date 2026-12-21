// Humo, chispas, pétalos y marcas de neumático.
import * as T from '../vendor/three.module.min.js';
import { toon } from './geo.js';

const _o = new T.Object3D(), _c = new T.Color();

// Las volutas pegadas a la cámara se encogen para no tapar el coche.
const near = (p, c) => Math.min(1, Math.max(0, (Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) - 2) / 4.5));

class Pool {
  constructor(scene, geo, mat, n) {
    this.n = n; this.next = 0;
    this.p = Array.from({ length: n }, () => ({ life: 0 }));
    this.mesh = new T.InstancedMesh(geo, mat, n);
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, _c.set('#fff'));
    _o.scale.setScalar(0); _o.updateMatrix();
    for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, _o.matrix);
    scene.add(this.mesh);
  }

  spawn(o) {
    const i = this.next;
    this.next = (i + 1) % this.n;
    Object.assign(this.p[i], { rx: Math.random() * 6, ry: Math.random() * 6, spin: 0, g: 0, drag: 1, max: o.life }, o);
    this.mesh.setColorAt(i, _c.set(o.color));
    this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt, size, cam) {
    let live = false;
    this.p.forEach((p, i) => {
      if (p.life <= 0) return;
      live = true;
      p.life -= dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.4; }
      p.rx += p.spin * dt;
      _o.position.set(p.x, p.y, p.z); _o.rotation.set(p.rx, p.ry, 0);
      _o.scale.setScalar(p.life > 0 ? size(1 - p.life / p.max) * p.size * (cam ? near(p, cam) : 1) : 0);
      _o.updateMatrix();
      this.mesh.setMatrixAt(i, _o.matrix);
    });
    this.mesh.visible = live;
    if (live) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const SKID = 700;

export class Effects {
  constructor(scene, theme) {
    this.group = new T.Group();
    scene.add(this.group);
    this.theme = theme;
    // Volutas opacas que crecen y se encogen, como en los dibujos animados
    this.smoke = new Pool(this.group, new T.IcosahedronGeometry(1, 1), toon({ emissive: theme.night ? '#4a3f7a' : '#5f5c70' }), 130);
    this.sparks = new Pool(this.group, new T.BoxGeometry(0.1, 0.1, 0.1), new T.MeshBasicMaterial({ transparent: true, depthWrite: false }), 90);
    this.acc = 0;

    this.skids = [0, 1].map(() => {
      const g = new T.BufferGeometry();
      const pos = new T.BufferAttribute(new Float32Array(SKID * 12), 3).setUsage(T.DynamicDrawUsage);
      const idx = [];
      for (let i = 0; i < SKID; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
      g.setAttribute('position', pos);
      g.setIndex(idx);
      const m = new T.Mesh(g, this.skidMat ??= new T.MeshBasicMaterial({
        color: theme.night ? '#0d0b1e' : '#1d1a2c', transparent: true, opacity: 0.6, depthWrite: false, side: T.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      }));
      m.frustumCulled = false;
      m.renderOrder = 1;
      this.group.add(m);
      return { pos, i: 0, last: null };
    });

    if (theme.petals) {
      const g = new T.PlaneGeometry(0.16, 0.12);
      this.petals = new T.InstancedMesh(g, new T.MeshBasicMaterial({ color: '#ffb3d1', transparent: true, depthWrite: false, side: T.DoubleSide }), 170);
      this.petals.frustumCulled = false;
      this.pp = Array.from({ length: 170 }, () => [0, 0, 0, Math.random() * 6].map((v, k) => (k < 3 ? Math.random() * 40 : v)));
      this.group.add(this.petals);
    }
  }

  spark(x, y, z, vx, vz, n, colors = ['#fff3a0', '#ffb23f', '#ff7a1a']) {
    for (let i = 0; i < n; i++) this.sparks.spawn({
      x, y, z, vx: vx * 0.5 + (Math.random() - 0.5) * 9, vy: 1 + Math.random() * 6, vz: vz * 0.5 + (Math.random() - 0.5) * 9,
      g: 16, drag: 0.6, spin: 9, floor: y - 0.4, life: 0.3 + Math.random() * 0.5, size: 0.8 + Math.random() * 1.6, color: colors[(Math.random() * colors.length) | 0],
    });
  }

  puff(x, y, z, vx, vz, size, color, life = 1) {
    this.smoke.spawn({
      x, y, z, vx: vx + (Math.random() - 0.5) * 2, vy: 0.8 + Math.random() * 1.3, vz: vz + (Math.random() - 0.5) * 2,
      drag: 1.8, spin: 0.8, life: life * (0.7 + Math.random() * 0.6), size: size * (0.7 + Math.random() * 0.6), color,
    });
  }

  car(dt, car, model, track, wx, wz) {
    const sh = Math.sin(car.heading), ch = Math.cos(car.heading);
    const slide = car.speed > 2 || car.throttle > 0.3 ? car.slipR : 0;
    const dirt = car.offroad > 0.6, power = Math.min(1, (slide - 2.5) / 9);
    this.acc += dirt ? (car.speed > 4 ? dt * 22 : 0) : power > 0 ? dt * (12 + power * 36) : 0;
    const rear = (s) => [car.x - sh * 1.3 + ch * s * model.w * 0.92, car.z - ch * 1.3 - sh * s * model.w * 0.92];
    while (this.acc > 1) {
      this.acc--;
      const s = Math.random() < 0.5 ? 1 : -1, [x, z] = rear(s);
      const n = this.theme.night, col = dirt ? this.theme.shoulder : n ? ['#b9a6ff', '#ff9ed8', '#a6e4ff'][(Math.random() * 3) | 0] : ['#ffffff', '#f3eef8'][(Math.random() * 2) | 0];
      this.puff(x, car.y + 0.2, z, wx * 0.3 + ch * s * 2.2, wz * 0.3 - sh * s * 2.2, dirt ? 0.35 : 0.36 + power * 0.42, col, dirt ? 0.6 : 0.65 + power * 0.65);
    }
    // Marcas
    this.skids.forEach((k, j) => {
      const on = slide > 2.6 && !dirt;
      if (!on) { k.last = null; return; }
      const [x, z] = rear(j ? -1 : 1), y = car.y + 0.035;
      if (!k.last) { k.last = { x, y, z, a: null }; return; }
      const dx = x - k.last.x, dz = z - k.last.z, d = Math.hypot(dx, dz);
      if (d < 0.35) return;
      const nx = (dz / d) * 0.13, nz = (-dx / d) * 0.13;
      const a = d < 3 ? k.last.a ?? [k.last.x + nx, k.last.y, k.last.z + nz, k.last.x - nx, k.last.y, k.last.z - nz] : null;
      const b = [x + nx, y, z + nz, x - nx, y, z - nz];
      if (a) {
        k.pos.array.set([...a, ...b], k.i * 12);
        k.pos.addUpdateRange(k.i * 12, 12);
        k.i = (k.i + 1) % SKID;
        k.pos.needsUpdate = true;
      }
      k.last = { x, y, z, a: b };
    });
  }

  clearSkids() { this.skids.forEach((k) => { k.pos.array.fill(0); k.pos.clearUpdateRanges(); k.pos.needsUpdate = true; k.last = null; }); }

  update(dt, time, cam) {
    this.smoke.update(dt, (t) => (t < 0.35 ? 0.35 + (t / 0.35) * 0.65 : Math.sqrt(1 - (t - 0.35) / 0.65)), cam);
    this.sparks.update(dt, (t) => 1 - t * 0.7);
    if (!this.petals) return;
    const wrap = (v, c) => c - 20 + ((((v - c + 20) % 40) + 40) % 40);
    this.pp.forEach((p, i) => {
      _o.position.set(wrap(p[0] + time * 1.8 + Math.sin(time + p[3]) * 0.8, cam.x), wrap(p[1] - time * 1.5, cam.y), wrap(p[2] + time * 0.9, cam.z));
      _o.rotation.set(time * 2 + p[3], p[3], time + p[3]); _o.scale.setScalar(1); _o.updateMatrix();
      this.petals.setMatrixAt(i, _o.matrix);
    });
    this.petals.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.group.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); if (m.isInstancedMesh) m.dispose(); });
    this.group.removeFromParent();
  }
}
