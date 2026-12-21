// Construcción de geometría low-poly con color por vértice y materiales toon compartidos.
import * as T from '../vendor/three.module.min.js';

const ramp = new T.DataTexture(new Uint8Array([95, 165, 255]), 3, 1, T.RedFormat);
ramp.minFilter = ramp.magFilter = T.NearestFilter;
ramp.needsUpdate = true;

export const toon = (o = {}) => new T.MeshToonMaterial({ gradientMap: ramp, ...o });
export const vertexToon = () => toon({ vertexColors: true });

/** Ventana en la vista aérea: lo que tape al coche no se dibuja. x,y en NDC, z distancia, w radio (0 = apagada). */
export const cutaway = { value: new T.Vector4(0, 0, 0, 0) };
export const cutAspect = { value: 1 };
export function withCutaway(m, packed = false) {
  m.onBeforeCompile = (s) => {
    s.uniforms.cutaway = cutaway;
    s.uniforms.cutAspect = cutAspect;
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec4 vCut;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCut = gl_Position;');
    if (packed) s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor *= vColor;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec4 vCut; uniform vec4 cutaway; uniform float cutAspect;
void main() {
  if (cutaway.w > 0. && vCut.w < cutaway.z - 2.5 && length((vCut.xy / vCut.w - cutaway.xy) * vec2(cutAspect, 1.)) < cutaway.w) discard;`);
  };
  m.customProgramCacheKey = () => `cutaway${packed}`;
  return m;
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _c = new T.Color(), _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler();
const _a = new T.Vector3(), _b = new T.Vector3(), _n = new T.Vector3();

export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; }

  /** Triángulo; si se pasa `inside`, se orienta alejándose de ese punto. */
  tri(a, b, c, color, inside) {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    _n.crossVectors(_a, _b);
    if (_n.lengthSq() < 1e-10) return;
    _n.normalize();
    if (inside && _n.x * (a[0] - inside[0]) + _n.y * (a[1] - inside[1]) + _n.z * (a[2] - inside[2]) < 0) {
      [b, c] = [c, b];
      _n.negate();
    }
    this.p.push(...a, ...b, ...c);
    _c.set(color);
    for (let i = 0; i < 3; i++) {
      this.n.push(_n.x, _n.y, _n.z);
      this.c.push(_c.r, _c.g, _c.b);
    }
  }

  quad(a, b, c, d, color, inside) {
    this.tri(a, b, c, color, inside);
    this.tri(a, c, d, color, inside);
  }

  add(geom, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const g = geom.index ? geom.toNonIndexed() : geom.clone();
    _m.compose(_a.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), Array.isArray(s) ? _b.set(...s) : _b.setScalar(s));
    g.applyMatrix4(_m);
    g.computeVertexNormals();
    _c.set(color);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      this.p.push(p[i], p[i + 1], p[i + 2]);
      this.n.push(n[i], n[i + 1], n[i + 2]);
      this.c.push(_c.r, _c.g, _c.b);
    }
    return this;
  }

  box(w, h, d, color, x, y, z, rx, ry, rz) { return this.add(new T.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }

  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    return g;
  }

  /** Divide los triángulos por celdas para que la cámara pueda descartar lo que no ve. */
  chunks(size = 130) {
    const cells = new Map();
    for (let i = 0; i < this.p.length; i += 9) {
      const key = `${Math.floor(this.p[i] / size)},${Math.floor(this.p[i + 2] / size)}`;
      let b = cells.get(key);
      if (!b) cells.set(key, (b = new Builder()));
      for (let j = i; j < i + 9; j++) { b.p.push(this.p[j]); b.n.push(this.n[j]); b.c.push(this.c[j]); }
    }
    return [...cells.values()];
  }

  mesh(material = vertexToon()) { return new T.Mesh(this.geometry(), material); }
}

export function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new T.CanvasTexture(cv);
  t.colorSpace = T.SRGBColorSpace;
  t.magFilter = t.minFilter = T.NearestFilter;
  t.generateMipmaps = false;
  return t;
}
