import { CatmullRomCurve3, Vector3 } from '../vendor/three.module.min.js';

export const RUNOFF = 3; // metros entre el borde del asfalto y el quitamiedos
const STEP = 2;

const mod = (a, n) => ((a % n) + n) % n;
const smooth = (t) => t * t * (3 - 2 * t);

/** Circuito cerrado muestreado cada ~2 m, con normales, curvatura y anchura. */
export class Track {
  constructor(def) {
    this.def = def;
    const pts = def.points;
    const curve = new CatmullRomCurve3(pts.map((p) => new Vector3(p[0], p[2], p[1])), true, 'centripetal');
    const fine = [];
    const FINE = pts.length * 60;
    for (let i = 0; i < FINE; i++) {
      const u = (i / FINE) * pts.length;
      const k = Math.floor(u);
      const w0 = pts[k][3] ?? 6.5;
      const w1 = pts[(k + 1) % pts.length][3] ?? 6.5;
      const p = curve.getPoint(i / FINE);
      fine.push({ x: p.x, y: p.y, z: p.z, hw: w0 + (w1 - w0) * smooth(u - k) });
    }
    const acc = [0];
    for (let i = 1; i <= FINE; i++) {
      const a = fine[i - 1], b = fine[i % FINE];
      acc.push(acc[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
    }
    this.length = acc[FINE];
    const n = (this.n = Math.round(this.length / STEP));
    this.step = this.length / n;
    this.s = [];
    for (let i = 0, j = 0; i < n; i++) {
      const d = i * this.step;
      while (acc[j + 1] < d) j++;
      const t = (d - acc[j]) / (acc[j + 1] - acc[j]);
      const a = fine[j], b = fine[(j + 1) % FINE];
      const L = (k) => a[k] + (b[k] - a[k]) * t;
      this.s.push({ x: L('x'), y: L('y'), z: L('z'), hw: L('hw') });
    }
    for (let i = 0; i < n; i++) {
      const a = this.at(i - 1), b = this.at(i + 1), c = this.s[i];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      c.tx = (b.x - a.x) / l;
      c.tz = (b.z - a.z) / l;
      c.nx = c.tz; // normal hacia la izquierda
      c.nz = -c.tx;
    }
    const raw = this.s.map((c, i) => {
      const a = this.at(i - 1), b = this.at(i + 1);
      return (a.tz * b.tx - a.tx * b.tz) / (2 * this.step); // + = curva a la izquierda
    });
    this.s.forEach((c, i) => {
      let k = 0;
      for (let j = -3; j <= 3; j++) k += raw[mod(i + j, n)];
      c.k = k / 7;
    });
    this.apexes = this.findApexes();
  }

  at(i) { return this.s[mod(i, this.n)]; }

  findApexes() {
    const out = [];
    for (let i = 0; i < this.n; i++) {
      const k = Math.abs(this.s[i].k);
      if (k < 1 / 48) continue;
      let top = true;
      for (let j = -10; j <= 10 && top; j++) {
        const o = Math.abs(this.at(i + j).k);
        if (o > k || (o === k && j < 0)) top = false;
      }
      if (top) out.push({ i, side: Math.sign(this.s[i].k) });
    }
    return out;
  }

  /** Proyección sobre el eje, buscando cerca de `hint` (o en todo el trazado si es < 0). */
  locate(x, z, hint = -1, out = {}) {
    let best = 1e9, bi = 0;
    const from = hint < 0 ? 0 : hint - 14, to = hint < 0 ? this.n : hint + 15;
    for (let i = from; i < to; i++) {
      const c = this.at(i);
      const d = (x - c.x) ** 2 + (z - c.z) ** 2;
      if (d < best) { best = d; bi = mod(i, this.n); }
    }
    const c = this.s[bi];
    const along = (x - c.x) * c.tx + (z - c.z) * c.tz;
    const o = this.at(bi + (along >= 0 ? 1 : -1));
    const t = Math.min(1, Math.abs(along) / this.step);
    const L = (k) => c[k] + (o[k] - c[k]) * t;
    out.i = bi;
    out.dist = bi * this.step + along;
    out.y = L('y'); out.hw = L('hw'); out.k = L('k');
    let nx = L('nx'), nz = L('nz');
    const l = Math.hypot(nx, nz);
    nx /= l; nz /= l;
    out.nx = nx; out.nz = nz; out.tx = -nz; out.tz = nx;
    out.e = (x - L('x')) * nx + (z - L('z')) * nz;
    return out;
  }

  /** Altura de la superficie conducible: plana en la calzada y con caída tras el quitamiedos. */
  heightAt(loc) {
    const over = Math.abs(loc.e) - loc.hw - 0.6;
    return over <= 0 ? loc.y : loc.y - Math.min(0.12 * over, 0.5);
  }
}
