// Escenario: terreno, carretera, vallas y decorado de cada circuito.
import * as T from '../vendor/three.module.min.js';
import { Builder, toon, vertexToon, canvasTexture, rng, withCutaway } from './geo.js';
import { RUNOFF } from './track.js';

const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const noise = (x, z) =>
  0.5 + 0.25 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.018) + 0.15 * Math.sin(x * 0.047 + z * 0.039) + 0.1 * Math.cos(z * 0.083 - x * 0.05);

export class World {
  constructor(track) {
    this.track = track;
    this.th = track.def.theme;
    this.rand = rng(track.def.id.length * 7919 + 17);
    this.group = new T.Group();
    this.cones = [];
    this.fans = [];
    let area = 0;
    track.s.forEach((a, i) => { const b = track.at(i + 1); area += a.x * b.z - b.x * a.z; });
    this.orient = Math.sign(area);

    this.lights();
    this.sky();
    this.terrain();
    this.road();
    this.rails();
    this.gantry();
    this.signs();
    ({ sakura: () => this.sakura(), beach: () => this.beach(), city: () => this.city() })[this.th.scenery]();
    this.crowd();
    this.makeCones();
  }

  add(mesh, { cast = false, receive = false} = {}) {
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    this.group.add(mesh);
    return mesh;
  }

  addChunks(b, opts, mat = vertexToon()) { for (const c of b.chunks()) this.add(c.mesh(mat), opts); }

  lights() {
    const { th } = this;
    const hemi = new T.HemisphereLight(th.ambient[0], th.ambient[1], th.ambient[2]);
    const sun = (this.sun = new T.DirectionalLight(th.sun, th.sunPower));
    this.sunDir = new T.Vector3(...th.sunDir).normalize();
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 260 });
    sun.shadow.bias = -0.0015;
    sun.shadow.normalBias = 0.06;
    this.group.add(hemi, sun, sun.target);
    this.fog = new T.Fog(th.fog[0], th.fog[1], th.fog[2]);
  }

  sky() {
    const { th } = this;
    const col = (c) => new T.Color(c);
    const mat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: {
        a: { value: col(th.sky[0]) }, b: { value: col(th.sky[1]) }, c: { value: col(th.sky[2]) },
        sun: { value: this.sunDir }, sunCol: { value: col(th.night ? '#fff6d8' : '#fff1b8') }, night: { value: th.night ? 1 : 0 },
      },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `
        varying vec3 d; uniform vec3 a,b,c,sun,sunCol; uniform float night;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
        void main(){
          vec3 v = normalize(d);
          float h = floor(clamp(v.y*1.5+.08,0.,1.)*11.)/11.;
          vec3 col = h<.35 ? mix(c,b,h/.35) : mix(b,a,(h-.35)/.65);
          vec3 s = normalize(vec3(sun.x, night>.5 ? .42 : .3, sun.z));
          float k = dot(v,s);
          if(k>.992) col = sunCol; else if(k>.985) col = mix(col,sunCol,.45); else if(k>.968) col = mix(col,sunCol,.2);
          if(night>.5 && k>.9925 && dot(v, normalize(s+vec3(.05,.03,0.)))>.9925) col = mix(b,a,.6);
          if(night>.5 && v.y>.12 && hash(floor(v*70.))>.991) col += vec3(.8);
          gl_FragColor = vec4(col,1.);
        }`,
    });
    this.dome = this.add(new T.Mesh(new T.SphereGeometry(700, 24, 16), mat));
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    if (th.night) return;

    const b = new Builder(), ico = new T.IcosahedronGeometry(1, 1);
    for (const [x, y, z, s] of [[0, 0, 0, 10], [10, -2, 1, 7], [-11, -2, 0, 7.5], [4, 4, -2, 7], [-19, -4, 0, 4], [18, -4, 0, 4]])
      b.add(ico, '#ffffff', x, y, z, 0, 0, 0, [s, s * 0.7, s * 0.8]);
    const items = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.28 + this.rand() * 0.3, r = 330 + this.rand() * 120;
      items.push({ x: Math.cos(a) * r, y: 95 + this.rand() * 70, z: Math.sin(a) * r, ry: -a + Math.PI / 2, s: 1.3 + this.rand() * 1.5 });
    }
    this.scatter(b, items, { material: toon({ vertexColors: true, fog: false, emissive: '#8f8fa8' }), cast: false });
  }

  /** Distancia al borde del asfalto y altura base del terreno. */
  field(x, z) {
    const { s } = this.track;
    let best = 1e9, bi = 0, sw = 0, sy = 0;
    for (let i = 0; i < s.length; i++) {
      const d2 = (x - s[i].x) ** 2 + (z - s[i].z) ** 2;
      if (d2 < best) { best = d2; bi = i; }
      const w = 1 / (d2 * d2 + 1);
      sw += w; sy += w * s[i].y;
    }
    const c = s[bi], d = Math.sqrt(best) - c.hw;
    const e = (x - c.x) * c.nx + (z - c.z) * c.nz;
    return { d, y: c.y + (sy / sw - c.y) * smooth((d - 9) / 10), inside: e * this.orient < 0, c };
  }

  height(x, z, f = this.field(x, z)) {
    const { th } = this;
    let y = f.y - 0.95 * (1 - smooth((f.d - 10) / 10)) - 0.02;
    y += th.hills * noise(x, z) * smooth((f.d - 13) / (f.inside ? 90 : 130)) * (f.inside ? 0.7 : 1);
    if (th.sea && !f.inside) y += (-7 - y) * smooth((f.d - 14) / 46);
    return y;
  }

  terrain() {
    const { th, rand } = this;
    const N = 118, S = 760, cell = S / N, P = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const edge = i % N === 0 || j % N === 0;
      const x = -S / 2 + i * cell + (edge ? 0 : (rand() - 0.5) * cell * 0.4);
      const z = -S / 2 + j * cell + (edge ? 0 : (rand() - 0.5) * cell * 0.4);
      const f = this.field(x, z);
      P.push([x, this.height(x, z, f), z, f.inside && f.d > 7]);
    }
    const b = new Builder();
    const lush = ['#8fd069', '#7fc45c', '#9bd873'];
    const face = (p, q, r) => {
      const ys = [p[1], q[1], r[1]];
      const steep = (Math.max(...ys) - Math.min(...ys)) / cell;
      const set = th.sea && p[3] && q[3] && r[3] ? lush : th.ground;
      const col = steep > 0.75 ? th.rock : set[(rand() * set.length) | 0];
      b.tri(p.slice(0, 3), q.slice(0, 3), r.slice(0, 3), col);
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = P[j * (N + 1) + i], c = P[j * (N + 1) + i + 1], d = P[(j + 1) * (N + 1) + i], e = P[(j + 1) * (N + 1) + i + 1];
      face(a, d, c); face(c, d, e);
    }
    this.addChunks(b, { receive: true });
    if (th.sea) {
      this.water = this.add(new T.Mesh(new T.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2), new T.ShaderMaterial({
        fog: false, uniforms: { t: { value: 0 }, a: { value: new T.Color('#1fa9d6') }, b: { value: new T.Color('#46cbe4') }, w: { value: new T.Color('#f4ffff') }, fc: { value: new T.Color(th.fog[0]) } },
        vertexShader: 'varying vec3 p; varying float z; void main(){ p=position; vec4 m=modelViewMatrix*vec4(position,1.); z=-m.z; gl_Position=projectionMatrix*m; }',
        fragmentShader: `varying vec3 p; varying float z; uniform float t; uniform vec3 a,b,w,fc;
          void main(){ vec2 q=floor(p.xz*1.2)/1.2;
            float n=sin(q.x*.16+t*.7)+sin(q.y*.21-t*.5)+sin((q.x+q.y)*.09+t*.4)+.5*sin((q.x-q.y)*.5+t);
            vec3 c = n>2.55 ? w : n>.7 ? b : a;
            gl_FragColor=vec4(mix(c,fc,smoothstep(160.,620.,z)),1.); }`,
      })));
      this.water.position.y = 0;
    }
  }

  /** Barre una sección [[desplazamiento, altura]...] a lo largo del trazado. */
  sweep(b, side, section, color, filter) {
    const { track } = this;
    for (let i = 0; i < track.n; i++) {
      if (filter && !filter(i)) continue;
      const p = track.at(i), q = track.at(i + 1);
      const pt = (c, [o, y]) => {
        let off = c.hw + o;
        // En el interior de las curvas cerradas la banda no puede pasar del centro de giro.
        if (c.k * side > 0) off = Math.min(off, 1 / Math.abs(c.k) - 0.6);
        return [c.x + c.nx * off * side, c.y + y, c.z + c.nz * off * side];
      };
      for (let j = 0; j < section.length - 1; j++) {
        const a = pt(p, section[j]), d = pt(p, section[j + 1]), e = pt(q, section[j]), f = pt(q, section[j + 1]);
        const col = typeof color === 'function' ? color(i, j) : color;
        if (side > 0) b.quad(a, e, f, d, col); else b.quad(a, d, f, e, col);
      }
    }
  }

  road() {
    const { track, th } = this;
    const pos = [], uv = [];
    for (let i = 0; i < track.n; i++) {
      const p = track.at(i), q = track.at(i + 1);
      const v = (c, s) => [c.x + c.nx * c.hw * s, c.y, c.z + c.nz * c.hw * s];
      const a = v(p, 1), b = v(p, -1), c = v(q, 1), d = v(q, -1);
      for (const t of [a, b, c, b, d, c]) { pos.push(...t); uv.push(t[0] / 14, t[2] / 14); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const base = new T.Color(th.road), r = rng(5);
    const tex = canvasTexture(64, 64, (x) => {
      for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) {
        const k = r(), c = base.clone().multiplyScalar(k > 0.93 ? 1.18 : k < 0.08 ? 0.84 : 1);
        x.fillStyle = `#${c.getHexString()}`;
        x.fillRect(i, j, 1, 1);
      }
    });
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    this.add(new T.Mesh(g, toon({ map: tex })), { receive: true });

    const sh = new Builder();
    for (const side of [1, -1]) this.sweep(sh, side, [[0, 0], [0.6, 0], [3.2, -0.3], [8, -1.3]], th.shoulder);
    this.addChunks(sh, { receive: true });

    const dec = new Builder();
    const white = th.night ? '#e9e6ff' : '#fbf7ee', tight = (i) => Math.abs(track.at(i).k) > 1 / 75;
    for (const side of [1, -1]) {
      this.sweep(dec, side, [[-0.65, 0.02], [-0.3, 0.02]], white, (i) => !tight(i));
      const alt = th.night ? ['#ff3d9a', '#f2efff'] : ['#e8344a', '#fff8ee'];
      this.sweep(dec, side, [[-0.35, 0.02], [0.2, 0.1], [0.75, 0.03]], (i) => alt[(i >> 1) & 1], tight);
    }
    // Línea central discontinua
    const mid = th.scenery === 'beach' ? '#ffd23f' : white;
    for (let i = 0; i < track.n; i++) {
      if (i % 5 > 1) continue;
      const p = track.at(i), q = track.at(i + 1), o = 0.16;
      const v = (c, s) => [c.x + c.nx * s, c.y + 0.02, c.z + c.nz * s];
      dec.quad(v(p, o), v(p, -o), v(q, -o), v(q, o), mid);
    }
    // Meta ajedrezada
    const p = track.at(0), q = track.at(1), cols = 12;
    for (let r2 = 0; r2 < 3; r2++) for (let c = 0; c < cols; c++) {
      const v = (u, w) => {
        const o = p.hw * (1 - (2 * u) / cols), t = w / 3;
        return [p.x + (q.x - p.x) * t + p.nx * o, p.y + 0.03 + (q.y - p.y) * t, p.z + (q.z - p.z) * t + p.nz * o];
      };
      dec.quad(v(c, r2), v(c + 1, r2), v(c + 1, r2 + 1), v(c, r2 + 1), (r2 + c) % 2 ? '#23213a' : '#ffffff');
    }
    const m = toon({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.addChunks(dec, { receive: true }, m);
  }

  rails() {
    const { track, th } = this;
    const b = new Builder(), o = RUNOFF;
    for (const side of [1, -1]) {
      if (th.night) {
        this.sweep(b, side, [[o, -0.4], [o + 0.12, 0.35], [o + 0.2, 0.8], [o + 0.5, 0.8], [o + 0.7, -0.5]],
          (i, j) => (j === 1 ? ((i >> 2) & 1 ? '#ff4fa3' : '#39e6ff') : '#8e8ab8'));
      } else {
        const paint = th.scenery === 'beach' ? ['#ffffff', '#35b7e8'] : ['#f2eee6', '#f2eee6'];
        this.sweep(b, side, [[o + 0.12, 0.3], [o, 0.42], [o, 0.68], [o + 0.12, 0.8], [o + 0.24, 0.8], [o + 0.24, 0.3]], (i) => paint[(i >> 2) & 1]);
      }
    }
    const mat = vertexToon();
    mat.side = T.DoubleSide;
    this.addChunks(b, { cast: true, receive: true }, mat);
    if (th.night) return;
    const post = new Builder().box(0.16, 1.1, 0.16, '#a59fb3', 0, 0.2, 0), items = [];
    for (let i = 0; i < track.n; i += 2) for (const side of [1, -1]) items.push(this.beside(i, side, o + 0.32, -0.3));
    this.scatter(post, items);
  }

  /** Posición junto a la pista, con orientación mirando a quien se acerca. */
  beside(i, side, off, dy = 0) {
    const c = this.track.at(i);
    const w = (c.hw + off) * side;
    return { x: c.x + c.nx * w, y: c.y + dy, z: c.z + c.nz * w, ry: Math.atan2(-c.tx, -c.tz), s: 1 };
  }

  scatter(builder, items, { material = withCutaway(vertexToon()), cast = true, split = true } = {}) {
    if (!items.length) return null;
    const geo = builder.geometry ? builder.geometry() : builder;
    const cells = new Map();
    for (const p of items) {
      const key = split ? `${Math.floor(p.x / 130)},${Math.floor(p.z / 130)}` : '';
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(p);
    }
    const o = new T.Object3D();
    let mesh;
    for (const list of cells.values()) {
      mesh = new T.InstancedMesh(geo, material, list.length);
      list.forEach((p, i) => {
        o.position.set(p.x, p.y, p.z);
        o.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0);
        if (Array.isArray(p.s)) o.scale.set(...p.s); else o.scale.setScalar(p.s ?? 1);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        if (p.color) mesh.setColorAt(i, new T.Color(p.color));
      });
      mesh.computeBoundingSphere();
      this.add(mesh, { cast });
    }
    return mesh;
  }

  /** Puntos aleatorios a cierta distancia del asfalto. */
  spots(count, min, max, ok) {
    const out = [];
    for (let k = 0; k < count * 14 && out.length < count; k++) {
      const x = (this.rand() - 0.5) * 640, z = (this.rand() - 0.5) * 640;
      const f = this.field(x, z);
      if (f.d < min || f.d > max || (ok && !ok(f, x, z))) continue;
      const y = this.height(x, z, f);
      if (this.th.sea && y < 0.6) continue;
      out.push({ x, y: y - 0.3, z, ry: this.rand() * 6.28, s: 0.8 + this.rand() * 0.6, d: f.d });
    }
    return out;
  }

  gantry() {
    const { track, th } = this, c = track.at(0), b = new Builder();
    const w = c.hw + RUNOFF + 0.8, post = th.night ? '#5b57a8' : '#e8344a';
    for (const s of [1, -1]) {
      b.box(0.6, 7, 0.6, post, s * w, 3.2, 0);
      b.box(1.3, 0.9, 1.3, '#fff8ee', s * w, 0.2, 0);
    }
    b.box(w * 2 + 0.6, 0.35, 0.7, post, 0, 5.1, 0).box(w * 2 + 0.6, 0.35, 0.7, post, 0, 6.9, 0);
    const mesh = this.add(b.mesh(withCutaway(vertexToon())), { cast: true });
    const ry = Math.atan2(c.tx, c.tz);
    mesh.position.set(c.x, c.y, c.z);
    mesh.rotation.y = ry;
    const tex = canvasTexture(192, 18, (x, W, H) => {
      x.fillStyle = '#23213a'; x.fillRect(0, 0, W, H);
      for (let i = 0; i < 48; i++) {
        if (i > 7 && i < 40) continue;
        for (let j = 0; j < 5; j++) if ((i + j) % 2) { x.fillStyle = '#fff'; x.fillRect(i * 4, j * 4, 4, 4); }
      }
      x.fillStyle = '#ffd23f'; x.font = '20px Jersey'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('¡DERRAPE!', W / 2, H / 2 + 1);
    });
    const sign = this.add(new T.Mesh(new T.PlaneGeometry(w * 2, 1.5), withCutaway(new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }))));
    sign.position.set(c.x - c.tx * 0.4, c.y + 6, c.z - c.tz * 0.4);
    sign.rotation.y = ry + Math.PI;
  }

  signs() {
    const { track, th } = this;
    const make = (dir) => {
      const b = new Builder();
      b.box(0.14, 1.6, 0.14, '#6d6880', 0, 0.6, 0).box(1.7, 1.15, 0.12, th.night ? '#39e6ff' : '#e8344a', 0, 1.75, 0);
      const ink = th.night ? '#23213a' : '#ffffff';
      // dir=1 señala a la izquierda del conductor (-x en el cartel, que lo mira de frente)
      for (const o of [-0.35, 0.3]) for (const s of [1, -1])
        b.box(0.62, 0.2, 0.05, ink, o, 1.75 + s * 0.2, 0.08, 0, 0, -s * dir * 0.75);
      return b;
    };
    const left = [], right = [];
    for (let i = 0; i < track.n; i += 4) {
      const k = track.at(i).k;
      if (Math.abs(k) < 1 / 42) continue;
      (k > 0 ? left : right).push(this.beside(i, -Math.sign(k), RUNOFF + 1, -0.3));
    }
    this.scatter(make(1), left);
    this.scatter(make(-1), right);

    // Postes de vértice (zonas de clip)
    const p = new Builder();
    ['#ff7a1a', '#ffffff', '#ff7a1a', '#ffffff', '#ff7a1a'].forEach((c, j) => p.box(0.22, 0.26, 0.22, c, 0, 0.13 + j * 0.26, 0));
    this.scatter(p, track.apexes.map((a) => this.beside(a.i, a.side, 1.3)));
  }

  sakura() {
    const ico = new T.IcosahedronGeometry(1, 0), trunk = new T.CylinderGeometry(0.18, 0.34, 3, 5);
    const near = (f) => f.d < 60 || this.rand() < 0.35;
    for (const [tones, n] of [[['#ff9ec7', '#ffb7d5', '#ff86b6'], 170], [['#ffd0e0', '#ffe3ec', '#ffbdd4'], 120]]) {
      const b = new Builder().add(trunk, '#6b4252', 0, 1.5, 0);
      b.add(ico, tones[0], 0, 4.1, 0, 0.3, 0, 0, [2.1, 1.6, 2]).add(ico, tones[1], 1.2, 3.5, 0.6, 0, 1, 0, 1.3)
        .add(ico, tones[2], -1.2, 3.6, -0.5, 1, 0, 0.4, 1.4).add(ico, tones[1], 0.1, 5.1, -0.4, 0, 0.5, 0, 1.2);
      this.scatter(b, this.spots(n, RUNOFF + 5, 150, near));
    }
    const cone = (r) => new T.ConeGeometry(r, 2.6, 6), pine = new Builder().add(trunk, '#5b3f3f', 0, 1, 0);
    pine.add(cone(2), '#3f7d58', 0, 3, 0).add(cone(1.6), '#4a8f63', 0, 4.4, 0, 0, 0.5).add(cone(1.1), '#57a26f', 0, 5.8, 0);
    this.scatter(pine, this.spots(260, RUNOFF + 9, 230));
    this.rocks('#9a8896');

    // Toriis sobre la carretera
    const items = [];
    for (const u of [0.22, 0.56, 0.86]) {
      const i = Math.round(u * this.track.n), c = this.track.at(i);
      items.push({ x: c.x, y: c.y, z: c.z, ry: Math.atan2(c.tx, c.tz), s: [(c.hw + RUNOFF + 0.9) / 5, 1, 1] });
    }
    const t = new Builder(), red = '#e2432f';
    for (const s of [1, -1]) t.box(0.5, 7.4, 0.8, red, s * 5, 3.2, 0).box(0.7, 0.8, 1.1, '#2f2a40', s * 5, 0, 0);
    t.box(10.8, 0.5, 0.6, red, 0, 5.4, 0).box(12.4, 0.6, 1, red, 0, 6.9, 0).box(12.9, 0.35, 1.3, '#2f2a40', 0, 7.35, 0).box(0.8, 1, 0.4, '#ffd23f', 0, 6.1, 0);
    this.scatter(t, items);

    // Farolillos de piedra
    const l = new Builder().box(0.7, 0.3, 0.7, '#a8a0b0', 0, 0.1, 0).box(0.3, 0.9, 0.3, '#a8a0b0', 0, 0.7, 0)
      .box(0.6, 0.45, 0.6, '#ffe28a', 0, 1.35, 0).add(new T.ConeGeometry(0.7, 0.45, 4), '#8d8598', 0, 1.8, 0, 0, Math.PI / 4);
    const li = [];
    for (let i = 9; i < this.track.n; i += 22) li.push(this.beside(i, i % 4 < 2 ? 1 : -1, RUNOFF + 1.6, -0.4));
    this.scatter(l, li);
  }

  rocks(color) {
    const r = new Builder().add(new T.DodecahedronGeometry(1, 0), color, 0, 0.3, 0, 0.4, 0.2, 0, [1.3, 0.9, 1]);
    this.scatter(r, this.spots(70, RUNOFF + 5, 120));
  }

  beach() {
    const palm = new Builder();
    for (let i = 0; i < 6; i++) palm.box(0.42 - i * 0.03, 1.15, 0.42 - i * 0.03, i % 2 ? '#a8754a' : '#b98556', 0.03 * i * i, 0.5 + i * 1.05, 0, 0, 0, -0.06 * i);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.28, c = i % 2 ? '#3fae5a' : '#57c46a', cx = Math.cos(a), sz = Math.sin(a), o = [0.75, 6.4, 0];
      const m = [o[0] + cx * 1.7, 6.75, sz * 1.7], e = [o[0] + cx * 3.3, 5.3, sz * 3.3], w = [-sz * 0.6, 0, cx * 0.6];
      for (const s of [1, -1]) {
        const k = [m[0] + w[0] * s, 6.35, m[2] + w[2] * s];
        palm.tri(o, k, m, c, [o[0], 0, 0]); palm.tri(m, k, e, c, [o[0], 0, 0]);
      }
    }
    for (const a of [0, 2, 4]) palm.box(0.35, 0.35, 0.35, '#7a4a2b', 0.75 + Math.cos(a) * 0.35, 6.1, Math.sin(a) * 0.35);
    const mat = withCutaway(vertexToon());
    mat.side = T.DoubleSide;
    this.scatter(palm, this.spots(230, RUNOFF + 5, 80), { material: mat });

    const bush = new Builder(), ico = new T.IcosahedronGeometry(1, 0);
    bush.add(ico, '#5cb85c', 0, 0.6, 0).add(ico, '#6fcb68', 0.9, 0.4, 0.3, 0, 0, 0, 0.7).add(ico, '#ff7fa8', 0.2, 1.4, 0.2, 0, 0, 0, 0.3);
    this.scatter(bush, this.spots(120, RUNOFF + 5, 80, (f) => f.inside));
    this.rocks('#d3b27c');

    ['#ff5d6c', '#ffd23f', '#35b7e8'].forEach((c) => {
      const u = new Builder().box(0.12, 2.6, 0.12, '#fff8ee', 0, 1.2, 0).add(new T.ConeGeometry(1.9, 0.8, 8), c, 0, 2.7, 0)
        .box(0.8, 0.15, 1.9, '#ffffff', 1.4, 0.45, 0).box(0.8, 0.15, 0.8, c, 1.4, 0.75, -1.1, 0.7);
      this.scatter(u, this.spots(22, RUNOFF + 7, 30, (f) => !f.inside));
    });
    const hut = (wall, roof) => new Builder().box(6, 3.4, 5, wall, 0, 1.6, 0).add(new T.ConeGeometry(5.2, 2.2, 4), roof, 0, 4.4, 0, 0, Math.PI / 4)
      .box(1.2, 2.2, 0.1, '#6b4a3a', 0, 1.1, 2.55).box(1.1, 1, 0.1, '#7fd4f5', -1.9, 1.9, 2.55).box(1.1, 1, 0.1, '#7fd4f5', 1.9, 1.9, 2.55);
    this.scatter(hut('#fff3dc', '#ff7a5c'), this.spots(9, RUNOFF + 11, 55, (f) => f.inside));
    this.scatter(hut('#bfeaf2', '#2f7bff'), this.spots(8, RUNOFF + 11, 55, (f) => f.inside));
    // Veleros
    const boat = new Builder().box(1.6, 0.9, 5, '#ffffff', 0, 0.3, 0).box(0.15, 7, 0.15, '#7a4a2b', 0, 4, 0);
    boat.tri([0, 1.5, -0.2], [0, 7.3, -0.2], [0, 1.5, -2.6], '#ff5d6c'); boat.tri([0, 1.5, 0.2], [0, 6.6, 0.2], [0, 1.5, 2.2], '#ffd23f');
    const bi = [];
    for (let i = 0; i < 12; i++) { const a = i * 0.55, r = 290 + this.rand() * 90; bi.push({ x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, ry: this.rand() * 6, s: 2 }); }
    this.scatter(boat, bi, { material: mat });
  }

  city() {
    const { track, rand } = this;
    const win = ['#ffe28a', '#ff9ed2', '#7ff0ff'].map((lit) => canvasTexture(32, 64, (x) => {
      x.fillStyle = '#000'; x.fillRect(0, 0, 32, 64);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) {
        x.fillStyle = rand() < 0.48 ? lit : '#15132c';
        x.fillRect(i * 8 + 2, j * 8 + 2, 4, 5);
      }
    }));
    win.forEach((t) => { t.wrapS = t.wrapT = T.RepeatWrapping; });
    const placed = [];
    // Dos juegos de edificios: rascacielos para las cámaras a ras de suelo y bajos para la aérea.
    const sets = [0, 1].map(() => ({ geo: [[], [], []], caps: new Builder(), neon: new Builder() }));
    const tones = ['#554f8c', '#6a4f97', '#3f5590', '#7a4a86', '#4a4580'];
    const tryAt = (x, z, w, d, tall, ry) => {
      const r = Math.hypot(w, d) / 2;
      const f = this.field(x, z);
      if (f.d < r + RUNOFF + 1.5) return;
      for (const p of placed) if (Math.hypot(p.x - x, p.z - z) < (p.r + r) * 0.86) return;
      placed.push({ x, z, r });
      const k = (rand() * 3) | 0, tone = new T.Color(tones[(rand() * tones.length) | 0]);
      const neonCol = rand() < 0.6 ? ['#ff3d9a', '#39e6ff', '#ffd23f', '#8dff6a'][(rand() * 4) | 0] : null;
      sets.forEach(({ geo, caps, neon }, low) => {
        const h = low ? 5 + (tall % 7) : tall;
        const g = new T.BoxGeometry(w, h, d).toNonIndexed(), uv = g.attributes.uv, nm = g.attributes.normal, col = [];
        for (let i = 0; i < uv.count; i++) {
          const side = Math.abs(nm.getX(i)) > 0.5 ? d : w;
          if (Math.abs(nm.getY(i)) > 0.5) uv.setXY(i, 0, 0); else uv.setXY(i, (uv.getX(i) * Math.round(side / 2.5)) / 4, (uv.getY(i) * Math.round(h / 3)) / 8);
          col.push(tone.r, tone.g, tone.b);
        }
        g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        g.rotateY(ry); g.translate(x, h / 2 - 1.2, z);
        geo[k].push(g);
        caps.box(w * 0.5, 2, d * 0.5, '#8a80c0', x, h - 0.4, z, 0, ry, 0).box(w + 0.5, 0.6, d + 0.5, '#8a80c0', x, h - 1.2, z, 0, ry, 0);
        if (neonCol) {
          const sx = Math.sin(ry), cz = Math.cos(ry);
          for (const s of [1, -1]) neon.box(1.1, h * 0.35, 0.4, neonCol, x + sx * (d / 2 + 0.3) * s + cz * w * 0.3, h * 0.5, z + cz * (d / 2 + 0.3) * s - sx * w * 0.3, 0, ry, 0);
        }
      });
    };
    for (let i = 0; i < track.n; i += 3) for (const side of [1, -1]) {
      const c = track.at(i), w = 9 + rand() * 8, d = 9 + rand() * 6, off = c.hw + RUNOFF + 2.5 + Math.hypot(w, d) / 2 + rand() * 3;
      tryAt(c.x + c.nx * off * side, c.z + c.nz * off * side, w, d, 12 + rand() * 26, Math.atan2(c.nx, c.nz));
    }
    for (let i = 0; i < 260; i++) tryAt((rand() - 0.5) * 620, (rand() - 0.5) * 620, 14 + rand() * 12, 14 + rand() * 12, 25 + rand() * 60, 0);
    this.skyline = sets.map(({ geo, caps, neon }) => {
      const group = new T.Group(), put = (m) => group.add(m);
      this.group.add(group);
      geo.forEach((list, k) => {
        const g = new T.BufferGeometry();
        for (const name of ['position', 'normal', 'uv', 'color']) {
          const size = name === 'uv' ? 2 : 3, all = new Float32Array(list.reduce((s, q) => s + q.attributes[name].array.length, 0));
          let o = 0;
          for (const q of list) { all.set(q.attributes[name].array, o); o += q.attributes[name].array.length; }
          g.setAttribute(name, new T.BufferAttribute(all, size));
        }
        put(new T.Mesh(g, withCutaway(toon({ vertexColors: true, emissiveMap: win[k], emissive: '#ffffff', emissiveIntensity: 0.95 }))));
      });
      put(caps.mesh(withCutaway(vertexToon())));
      put(neon.mesh(withCutaway(new T.MeshBasicMaterial({ vertexColors: true }))));
      return group;
    });
    this.setAerial(true);

    // Farolas con su charco de luz
    const lamp = new Builder().box(0.2, 6.5, 0.2, '#8d86c9', 0, 3, 0).box(0.2, 0.2, 2.6, '#8d86c9', 0, 6.2, 1.2);
    const bulb = new Builder().box(0.5, 0.2, 1, '#fff3c0', 0, 6.05, 2.2);
    const at = [], pool = [];
    for (let i = 5; i < track.n; i += 13) {
      const side = ((i / 13) | 0) % 2 ? 1 : -1, c = track.at(i), p = this.beside(i, side, RUNOFF + 1.1);
      p.ry = Math.atan2(-c.nx * side, -c.nz * side);
      at.push(p);
      const q = this.beside(i, side, 0.4, 0.05);
      pool.push({ ...q, ry: 0, s: 1 });
    }
    this.scatter(lamp, at);
    this.scatter(bulb, at, { material: new T.MeshBasicMaterial({ vertexColors: true }), cast: false });
    const disc = new T.CircleGeometry(6.5, 14).rotateX(-Math.PI / 2);
    for (const s of [1, 0.6]) this.scatter(disc, pool.map((p) => ({ ...p, y: p.y + (1 - s) * 0.05, s })), {
      cast: false,
      material: new T.MeshBasicMaterial({ color: '#ffca7a', transparent: true, opacity: 0.17, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    });
  }

  setAerial(on) {
    if (this.skyline) { this.skyline[0].visible = !on; this.skyline[1].visible = on; }
  }

  crowd() {
    const { track, rand } = this;
    const b = new Builder().box(0.55, 0.75, 0.35, '#ffffff', 0, 0.95, 0).box(0.42, 0.42, 0.42, '#ffd7b0', 0, 1.55, 0)
      .box(0.46, 0.16, 0.46, '#3a2c3a', 0, 1.8, 0).box(0.2, 0.6, 0.25, '#3b3f6b', 0.15, 0.3, 0).box(0.2, 0.6, 0.25, '#3b3f6b', -0.15, 0.3, 0)
      .box(0.16, 0.6, 0.16, '#ffd7b0', 0.38, 1.5, 0, 0, 0, -0.3).box(0.16, 0.6, 0.16, '#ffd7b0', -0.38, 1.5, 0, 0, 0, 0.3);
    const shirts = ['#ff5d6c', '#ffd23f', '#35b7e8', '#8dff6a', '#ffffff', '#c58bff', '#ff9d3f'];
    const items = [];
    const group = (i, side, n) => {
      for (let j = 0; j < n; j++) {
        const p = this.beside(i + ((rand() * 7) | 0) - 3, side, RUNOFF + 1.5 + rand() * 1.6, -0.5), c = track.at(i);
        p.ry = Math.atan2(-c.nx * side, -c.nz * side) + rand() - 0.5;
        p.color = shirts[(rand() * shirts.length) | 0];
        items.push(p);
      }
    };
    group(4, 1, 9); group(4, -1, 9);
    track.apexes.forEach((a, j) => { if (j % 2 === 0) group(a.i, -a.side, 6); });
    this.fanMesh = this.scatter(b, items, { split: false });
    this.fans = items.map((p) => ({ ...p, f: rand() * 6 }));
  }

  makeCones() {
    const { track } = this;
    const b = new Builder().box(0.62, 0.08, 0.62, '#e8562a', 0, 0.04, 0).add(new T.CylinderGeometry(0.16, 0.24, 0.3, 6), '#ff7a1a', 0, 0.22, 0)
      .add(new T.CylinderGeometry(0.11, 0.16, 0.2, 6), '#ffffff', 0, 0.47, 0).add(new T.CylinderGeometry(0.04, 0.11, 0.22, 6), '#ff7a1a', 0, 0.68, 0);
    track.apexes.forEach((a) => {
      for (const d of [-9, -7, 7, 9]) this.pushCone(this.beside(a.i + d, a.side, 1.2), a.i + d);
    });
    for (let i = 0; i < track.n; i += 3) if (track.at(i).hw > 10.6) this.pushCone(this.beside(i, 1, -track.at(i).hw), i);
    this.coneMesh = this.scatter(b, this.cones, { split: false });
    this.coneMesh.frustumCulled = false;
  }

  pushCone(p, i) { this.cones.push({ ...p, i, home: { ...p }, vx: 0, vy: 0, vz: 0, spin: 0, rx: 0, live: false, hit: false }); }

  resetCones() {
    for (const c of this.cones) Object.assign(c, c.home, { rx: 0, live: false, hit: false });
    this.conesDirty = true;
  }

  /** Devuelve cuántos conos acaba de golpear el coche. */
  updateCones(dt, car, wx, wz) {
    let hits = 0;
    const sh = Math.sin(car.heading), ch = Math.cos(car.heading);
    for (const c of this.cones) {
      if (!c.hit) {
        const dx = c.x - car.x, dz = c.z - car.z;
        if (dx * dx + dz * dz > 9) continue;
        const f = dx * sh + dz * ch, l = dx * ch - dz * sh;
        if (Math.abs(f) > 2.3 || Math.abs(l) > 1.15 || car.speed < 1) continue;
        c.hit = c.live = true;
        c.vx = wx * 1.15 + (Math.random() - 0.5) * 5; c.vz = wz * 1.15 + (Math.random() - 0.5) * 5;
        c.vy = 3 + car.speed * 0.2; c.spin = 6 + Math.random() * 10;
        c.floor = c.y;
        hits++;
      }
      if (!c.live) continue;
      c.vy -= 18 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += c.spin * dt;
      if (c.y < c.floor) {
        c.y = c.floor; c.vy = Math.abs(c.vy) * 0.4; c.vx *= 0.6; c.vz *= 0.6; c.spin *= 0.5;
        if (c.vy < 0.8) { c.live = false; c.rx = Math.PI / 2; c.y = c.floor + 0.25; }
      }
      this.conesDirty = true;
    }
    return hits;
  }

  update(dt, time, focus, camera, excite) {
    this.dome.position.copy(camera.position);
    if (this.water) this.water.material.uniforms.t.value = time;
    // Sombra: la cámara de luz sigue al coche a saltos de texel para que no vibre.
    const s = this.sun, k = 96 / 1024 * 8;
    s.target.position.set(Math.round(focus.x / k) * k, focus.y, Math.round(focus.z / k) * k);
    s.position.copy(s.target.position).addScaledVector(this.sunDir, 130);

    const o = (this._o ??= new T.Object3D());
    this.fans.forEach((p, i) => {
      if ((p.x - focus.x) ** 2 + (p.z - focus.z) ** 2 > 4900) return;
      const hop = Math.abs(Math.sin(time * (4 + excite * 5) + p.f)) * (0.1 + excite * 0.55);
      o.position.set(p.x, p.y + hop, p.z); o.rotation.set(0, p.ry, 0); o.updateMatrix();
      this.fanMesh.setMatrixAt(i, o.matrix);
    });
    this.fanMesh.instanceMatrix.needsUpdate = true;
    if (this.conesDirty) {
      this.cones.forEach((c, i) => {
        o.position.set(c.x, c.y, c.z); o.rotation.set(c.rx, c.ry, 0); o.updateMatrix();
        this.coneMesh.setMatrixAt(i, o.matrix);
      });
      this.coneMesh.instanceMatrix.needsUpdate = true;
      this.conesDirty = false;
    }
  }

  dispose() {
    this.group.traverse((m) => {
      m.geometry?.dispose();
      if (m.isInstancedMesh) m.dispose();
      if (m.material) { m.material.map?.dispose(); m.material.emissiveMap?.dispose(); m.material.dispose(); }
    });
    this.sun.shadow.map?.dispose();
  }
}
