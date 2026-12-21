import * as T from '../vendor/three.module.min.js';
import { TRACKS } from './tracks.js';
import { Track } from './track.js';
import { World } from './world.js';
import { CARS, PAINTS } from './cars.js';
import { CarPhysics, lerp, clamp, wrapAngle } from './physics.js';
import { CarModel } from './carmodel.js';
import { PixelRenderer } from './render.js';
import { Effects } from './effects.js';
import { DriftScore } from './score.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { cutaway, cutAspect } from './geo.js';
import { Hud, fmt, clock } from './hud.js';
import { botInput } from './bot.js';

const $ = (id) => document.getElementById(id);
const DT = 1 / 120;
const MODES = [
  { id: 'free', name: 'Sesión libre', desc: 'Sin reloj ni límites. Practica y quema rueda.' },
  { id: 'drift', name: 'Ataque de drift', desc: '90 segundos para sumar todos los puntos que puedas.' },
  { id: 'laps', name: 'Contrarreloj', desc: 'Tres vueltas. Solo cuenta el crono.' },
];
const demo = new URLSearchParams(location.search).has('demo');

// --- Ajustes y récords
const save = {
  data: { car: 'hachi', track: 'sakura', mode: 'free', paint: {}, best: {}, lines: 270, volume: 0.7, music: true, assist: 1, manual: false, camera: 0, quality: 'auto' },
  load() { try { Object.assign(this.data, JSON.parse(localStorage.getItem('derrape') || '{}')); } catch { /* sin almacenamiento */ } },
  store() { try { localStorage.setItem('derrape', JSON.stringify(this.data)); } catch { /* sin almacenamiento */ } },
};
save.load();
const cfg = save.data;
if (!CARS.some((c) => c.id === cfg.car)) cfg.car = 'hachi';
if (!TRACKS.some((t) => t.id === cfg.track)) cfg.track = 'sakura';
if (!MODES.some((m) => m.id === cfg.mode)) cfg.mode = 'free';

const camera = new T.PerspectiveCamera(60, 1, 0.3, 900);
const scene = new T.Scene();
const px = new PixelRenderer($('view'));
const hud = new Hud(), sound = new Sound();
const input = new Input(action);
sound.volume = cfg.volume; sound.musicOn = cfg.music;

const game = {
  state: 'menu', mode: cfg.mode, car: null, score: null, timeLeft: 90, lap: 1, lapTime: 0, bestLap: null,
  progress: 0, wrongWay: false, total: 0, laps: [], cones: 0,
};
let hudT = 0, track, world, model, fx, acc = 0, time = 0, last = performance.now(), camMode = cfg.camera, count = 0, shake = 0, flash = 0, excite = 0, stuck = 0;
const prev = { x: 0, y: 0, z: 0, heading: 0 }, pose = { ...prev };
const cam = { yaw: 0, y: 0, fov: 60, x: 0, z: 0, gy: 0, dist: 80 };
const CAMS = 5; // 0 isométrica, 1 persecución, 2 lejana, 3 capó, 4 cenital

function loadTrack(id) {
  const def = TRACKS.find((t) => t.id === id);
  if (world) { scene.remove(world.group); world.dispose(); fx.dispose(); }
  track = new Track(def);
  world = new World(track);
  scene.add(world.group);
  scene.fog = world.fog;
  fx = new Effects(scene, def.theme);
  hud.setTrack(track);
  loadCar(cfg.car);
}

function loadCar(id) {
  const spec = CARS.find((c) => c.id === id);
  model?.dispose();
  model = new CarModel(id, cfg.paint[id] ?? spec.color, track.def.theme.night);
  scene.add(model.root);
  game.car = new CarPhysics(spec, track);
  game.score = new DriftScore(track);
  applySettings();
  resetRun();
}

function applySettings() {
  if (game.car) { game.car.assist = cfg.assist; game.car.manual = cfg.manual; }
  setQuality(cfg.quality === 'fast' ? 2 : 0);
  sound.setVolume(cfg.volume);
  sound.setMusic(cfg.music);
  save.store();
}

// Nivel 0: todo; 1: sin sombras; 2: además, menos resolución.
let level = -1, slow = 0;
function setQuality(n) {
  level = n;
  if (world) world.sun.castShadow = n < 1;
  const lines = n > 1 ? Math.min(180, cfg.lines) : cfg.lines;
  if (px.lines !== lines) { px.lines = lines; px.resize(camera); }
}

// En automático baja un nivel si la partida pasa segundo y medio por debajo de ~42 fps.
function watchSpeed(ms) {
  if (cfg.quality !== 'auto' || level > 1 || game.state !== 'race' || ms > 400) return;
  slow = Math.max(0, slow + (ms > 24 ? ms : -ms * 1.5));
  if (slow > 1500) { slow = 0; setQuality(level + 1); }
}

function place(index) {
  game.car.reset(index);
  Object.assign(prev, { x: game.car.x, y: game.car.y, z: game.car.z, heading: game.car.heading });
  cam.yaw = game.car.heading;
  cam.x = game.car.x; cam.z = game.car.z; cam.gy = game.car.y;
}

function resetRun() {
  const { car, score } = game;
  car.nitro = 0.4;
  place(-6);
  score.reset();
  world.resetCones();
  fx.clearSkids();
  hud.shown = 0;
  Object.assign(game, { mode: cfg.mode, timeLeft: 90, lap: 1, lapTime: 0, total: 0, laps: [], cones: 0, progress: -6 * track.step, lastDist: car.loc.dist, wrongWay: false });
  game.bestLap = cfg.best[`${track.def.id}:lap`] ?? null;
  acc = 0;
}

function setState(s) {
  game.state = s;
  document.body.dataset.state = s;
  input.driving = s === 'race' || s === 'count';
}

function startRace() {
  sound.start();
  resetRun();
  $('pops').replaceChildren();
  document.activeElement?.blur();
  count = 3.6;
  game.tick = 4;
  setState('count');
}

function action(a) {
  if ($('settings').open) return;
  if (a === 'camera' && input.driving) { cfg.camera = camMode = (camMode + 1) % CAMS; save.store(); }
  if (a === 'music') { cfg.music = !cfg.music; applySettings(); syncSettings(); }
  if (a === 'reset' && game.state === 'race') {
    game.score.crash();
    place(game.car.loc.i);
  }
  if (a === 'pause') {
    if (game.state === 'race') pause();
    else if (game.state === 'pause') setState('race');
  }
}
function pause() { if (game.state === 'race') { setState('pause'); $('resume').focus(); } }

// --- Simulación
function onScore(e) {
  const pts = e.points ? (e.points > 0 ? '+' : '') + fmt(e.points) : '';
  hud.pop(e.text, pts, e.type);
  if (e.type === 'bank') { sound.bank(); excite = 1; }
  else if (e.type === 'lost') sound.lost();
  else { sound.bonus(e.type === 'mult' ? game.score.mult : 5); excite = Math.max(excite, 0.8); }
}

function simulate(ctl) {
  const { car, score } = game;
  Object.assign(prev, { x: car.x, y: car.y, z: car.z, heading: car.heading });
  car.step(DT, ctl);
  score.update(DT, car);
  for (const e of car.events.splice(0)) {
    if (e.type === 'hit') {
      const s = Math.sin(car.heading), c = Math.cos(car.heading), d = e.side * 1.1;
      fx.spark(car.x + car.loc.nx * d, car.y + 0.6, car.z + car.loc.nz * d, s * car.vx, c * car.vx, Math.min(26, 4 + e.force * 2) | 0);
      sound.crash(e.force);
      shake = Math.min(1, shake + e.force * 0.08);
      if (e.force > 4) {
        score.crash();
        hud.pop(['¡CRASH!', '¡PUM!', '¡BONK!', '¡CLONC!'][(Math.random() * 4) | 0], '', 'crash');
        flash = Math.min(0.6, e.force * 0.05);
      }
    } else if (e.up) { sound.shiftUp(); if (car.throttle > 0.5) model.flash = 0.7; }
  }
  score.events.splice(0).forEach(onScore);

  // Vueltas y sentido
  let d = car.loc.dist - game.lastDist;
  game.lastDist = car.loc.dist;
  if (d > track.length / 2) d -= track.length;
  if (d < -track.length / 2) d += track.length;
  game.progress += d;
  game.lapTime += DT;
  game.total += DT;
  const along = Math.sin(car.heading) * car.loc.tx + Math.cos(car.heading) * car.loc.tz;
  game.wrongT = along < -0.4 && car.vx > 4 ? (game.wrongT || 0) + DT : 0;
  game.wrongWay = game.wrongT > 1.2;
  if (game.progress >= game.lap * track.length) lapDone();

  if (game.mode === 'drift') {
    game.timeLeft -= DT;
    // Con el reloj a cero se deja terminar el combo en curso.
    if (game.timeLeft <= 0 && (score.combo === 0 || game.timeLeft < -12)) { score.bank(); finish(); }
  }
}

function lapDone() {
  const t = game.lapTime, key = `${track.def.id}:lap`;
  const record = !cfg.best[key] || t < cfg.best[key];
  if (record && !demo) { cfg.best[key] = t; save.store(); }
  game.bestLap = cfg.best[key] ?? t;
  game.laps.push(t);
  hud.pop(record ? '¡RÉCORD!' : `VUELTA ${game.lap}`, clock(t), 'bank');
  sound.bank();
  game.lap++;
  game.lapTime = 0;
  if (game.mode === 'laps' && game.lap > 3) finish();
}

function finish() {
  if (game.state !== 'race') return;
  setState('results');
  const rows = [], { score } = game, id = track.def.id;
  let title = '¡Tiempo!', medal = '';
  if (game.mode === 'drift') {
    const key = `${id}:drift`, old = cfg.best[key] ?? 0, rec = score.total > old;
    if (rec) cfg.best[key] = score.total;
    const n = track.def.medals.filter((m) => score.total >= m).length;
    medal = ['none', 'bronze', 'silver', 'gold'][n];
    title = ['¡A seguir practicando!', '¡Medalla de bronce!', '¡Medalla de plata!', '¡Medalla de oro!'][n];
    rows.push(['Puntuación', fmt(score.total)], ['Mejor combo', fmt(score.best)], [rec ? '¡Nuevo récord!' : 'Récord', fmt(cfg.best[key] ?? 0)]);
    if (n < 3) rows.push(['Siguiente medalla', fmt(track.def.medals[n])]);
  } else {
    title = '¡Meta!';
    game.laps.forEach((t, i) => rows.push([`Vuelta ${i + 1}`, clock(t)]));
    const sum = game.laps.reduce((a, b) => a + b, 0), key = `${id}:laps`, rec = !cfg.best[key] || sum < cfg.best[key];
    if (rec) cfg.best[key] = sum;
    rows.push(['Total', clock(sum)], [rec ? '¡Nuevo récord!' : 'Récord', clock(cfg.best[key])]);
  }
  if (!demo) save.store();
  $('res-title').textContent = title;
  $('medal').className = medal;
  $('res-rows').replaceChildren(...rows.map(([a, b]) => {
    const r = document.createElement('div'), l = document.createElement('span'), v = document.createElement('b');
    l.textContent = a; v.textContent = b; r.append(l, v);
    return r;
  }));
  syncMenu();
  $('again').focus();
}

// --- Cámara
// Cambia lo que depende de mirar desde el aire: niebla, planos de recorte, edificios y ventana.
let aerial = null;
function setView(iso) {
  if (aerial === iso && world.aerial === iso) return;
  aerial = world.aerial = iso;
  world.setAerial(iso);
  const [, near, far] = track.def.theme.fog;
  scene.fog.near = near + (iso ? 90 : 0); scene.fog.far = far + (iso ? 90 : 0);
  camera.near = iso ? 25 : 0.3;
  px.u.fade.value = iso ? 3 : 1;
  px.u.edge.value = iso ? 0.0085 : 0.07;
  if (!iso) cutaway.value.w = 0;
}

// Isométrica: orientación fija a 45°, teleobjetivo (casi sin perspectiva) y encuadre adelantado a la marcha.
const ISO = { yaw: Math.PI / 4, pitch: 0.82, fov: 20 };
const ndc = new T.Vector3();
function isoCamera(dt) {
  const { car } = game, v = car.speed, k = 1 - Math.exp(-dt * 3.2);
  const sh = Math.sin(car.heading), ch = Math.cos(car.heading);
  const wx = sh * car.vx + ch * car.vy, wz = ch * car.vx - sh * car.vy;
  cam.lx = lerp(cam.lx ?? 0, wx * 0.3, k); cam.lz = lerp(cam.lz ?? 0, wz * 0.3, k);
  cam.gy = lerp(cam.gy, pose.y, 1 - Math.exp(-dt * 6));
  cam.dist = lerp(cam.dist, (72 + v * 0.75) * (camera.aspect < 1 ? 1.3 : 1), 1 - Math.exp(-dt * 1.6));
  shake = Math.max(0, shake - dt * 2.4);
  const j = shake * shake * 1.6, jx = (Math.random() - 0.5) * j, jz = (Math.random() - 0.5) * j;
  look.set(pose.x + cam.lx + jx, cam.gy, pose.z + cam.lz + jz);
  const h = Math.cos(ISO.pitch) * cam.dist;
  camera.position.set(look.x - Math.sin(ISO.yaw) * h, look.y + Math.sin(ISO.pitch) * cam.dist, look.z - Math.cos(ISO.yaw) * h);
  camera.fov = ISO.fov;
  camera.lookAt(look);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  ndc.set(pose.x, pose.y + 0.7, pose.z);
  const d = ndc.distanceTo(camera.position);
  ndc.project(camera);
  cutaway.value.set(ndc.x, ndc.y, d, 0.36);
  cutAspect.value = camera.aspect;
}

const look = new T.Vector3(), want = new T.Vector3(), camLoc = {};
function moveCamera(dt) {
  const { car, state } = game;
  const iso = camMode === 0 && state !== 'menu';
  setView(iso);
  if (state === 'menu') {
    const a = time * 0.22 + 0.6, wide = innerWidth > innerHeight, r = 7.4;
    camera.position.set(pose.x + Math.sin(a) * r, pose.y + 1.9 + Math.sin(time * 0.3) * 0.4, pose.z + Math.cos(a) * r);
    // El coche queda a la derecha del panel en apaisado y por encima en vertical
    const side = wide ? 2.1 : 0;
    look.set(pose.x - Math.cos(a) * side, pose.y + (wide ? 0.7 : -1.4), pose.z + Math.sin(a) * side);
    camera.fov = wide ? 46 : 62;
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    return;
  }
  if (iso) { isoCamera(dt); return; }
  const v = car.speed, sh = Math.sin(pose.heading), ch = Math.cos(pose.heading);
  // La cámara mira entre el rumbo y la dirección real de la marcha: enseña el costado al derrapar.
  const travel = pose.heading - (v > 5 && car.vx > 0 ? clamp(car.driftAngle, -1.1, 1.1) * 0.62 : 0);
  cam.yaw += wrapAngle(travel - cam.yaw) * (1 - Math.exp(-dt * 7));
  const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
  let fov = 62 + clamp(v / 50, 0, 1) * 16 + (car.nitroOn ? 9 : 0);
  if (camMode === 3) {
    camera.position.set(pose.x + sh * model.eye[1], pose.y + model.eye[0], pose.z + ch * model.eye[1]);
    look.set(pose.x + sh * 20, pose.y + 0.4 + car.slope * 20 * (sh * car.loc.tx + ch * car.loc.tz), pose.z + ch * 20);
    fov += 6;
  } else if (camMode === 4) {
    camera.position.set(pose.x - s * 13, pose.y + 27, pose.z - c * 13);
    look.set(pose.x + s * 5, pose.y, pose.z + c * 5);
    fov = 52;
  } else {
    const back = ((camMode === 2 ? 8.4 : 5.7) + v * 0.018) * (camera.aspect < 1 ? 1.55 : 1), up = camMode === 2 ? 3.6 : 2.25;
    want.set(pose.x - s * back, pose.y + up, pose.z - c * back);
    track.locate(want.x, want.z, car.loc.i, camLoc);
    want.y = Math.max(want.y, camLoc.y + 1.3);
    cam.y = Math.abs(want.y - cam.y) > 6 ? want.y : lerp(cam.y, want.y, 1 - Math.exp(-dt * 10));
    camera.position.set(want.x, cam.y, want.z);
    look.set(pose.x + s * 3.2, pose.y + 0.95, pose.z + c * 3.2);
  }
  shake = Math.max(0, shake - dt * 2.4);
  const k = shake * shake * 0.5 + (car.nitroOn ? 0.02 : 0) + car.offroad * Math.min(1, v / 20) * 0.03;
  camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k; camera.position.z += (Math.random() - 0.5) * k;
  cam.fov = lerp(cam.fov, fov, 1 - Math.exp(-dt * 6));
  camera.fov = cam.fov;
  camera.lookAt(look);
  camera.rotateZ(clamp(-car.r * v * 0.0011, -0.045, 0.045));
  camera.updateProjectionMatrix();
}

// --- Bucle
function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last, dt = Math.min(0.1, ms / 1000);
  watchSpeed(ms);
  last = now;
  advance(dt);
  px.render(scene, camera);
}

function advance(dt) {
  const { car, state } = game;
  const ctl = input.poll(dt);
  if (state === 'pause') { sound.update(car, false); return; }
  time += dt;

  if (state === 'count') {
    count -= dt;
    const n = Math.ceil(count - 0.6);
    if (n !== game.tick) {
      game.tick = n;
      hud.big(n > 0 ? String(n) : '¡YA!');
      sound.count(n <= 0);
      if (n <= 0) setState('race');
    }
    // Acelerón en parado
    car.throttle = ctl.throttle;
    car.rpm += ((ctl.throttle ? car.spec.redline * (0.8 + Math.random() * 0.1) : 950) - car.rpm) * Math.min(1, dt * 7);
  }
  if (game.state === 'race') {
    const drive = demo ? null : ctl;
    acc += dt;
    while (acc >= DT && game.state === 'race') {
      simulate(drive ?? botInput(car));
      if (drive) drive.shift = 0;
      acc -= DT;
    }
    stuck = car.speed < 1 && ctl.throttle ? stuck + dt : 0;
    if (stuck > 4) { hud.pop('', 'Pulsa R para volver a pista'); stuck = 0; }
  } else if (state === 'results') {
    Object.assign(prev, { x: car.x, y: car.y, z: car.z, heading: car.heading });
    acc = Math.min(acc + dt, 0.05);
    while (acc >= DT) {
      Object.assign(prev, { x: car.x, y: car.y, z: car.z, heading: car.heading });
      car.step(DT, { steer: 0, throttle: 0, brake: car.vx > 1 ? 0.6 : 0, handbrake: false, nitro: false, shift: 0 });
      acc -= DT;
    }
    car.events.length = 0;
  }
  const t = clamp(acc / DT, 0, 1);
  pose.x = lerp(prev.x, car.x, t); pose.y = lerp(prev.y, car.y, t); pose.z = lerp(prev.z, car.z, t);
  pose.heading = prev.heading + wrapAngle(car.heading - prev.heading) * t;

  const sh = Math.sin(car.heading), ch = Math.cos(car.heading);
  const wx = sh * car.vx + ch * car.vy, wz = ch * car.vx - sh * car.vy;
  model.update(dt, car, pose);
  if (game.state === 'race' || state === 'results') {
    fx.car(dt, car, model, track, wx, wz);
    const hits = world.updateCones(dt, car, wx, wz);
    if (hits) { sound.cone(); shake = Math.min(1, shake + 0.2); game.cones += hits; hud.pop('¡TOC!', hits > 1 ? `x${hits}` : '', 'cone'); }
  } else if (state === 'count' && ctl.throttle) {
    if (Math.random() < dt * 25) fx.puff(pose.x - sh * 1.4 + ch * (Math.random() - 0.5) * 1.6, pose.y + 0.2, pose.z - ch * 1.4 - sh * (Math.random() - 0.5) * 1.6, -sh * 2, -ch * 2, 0.6, '#ffffff', 0.8);
  }
  excite = Math.max(0, Math.max(excite - dt * 0.6, game.score.active ? 0.6 : 0));
  world.update(dt, time, pose, camera, excite);
  moveCamera(dt);
  fx.update(dt, time, camera.position);
  flash = Math.max(0, flash - dt * 4);
  px.u.flash.value = flash;
  px.u.time.value = time;
  px.u.speed.value = input.driving ? clamp((car.speed - 30) / 30, 0, camMode ? 0.6 : 0.35) + (car.nitroOn ? 0.4 : 0) : 0;
  sound.update(car, input.driving || state === 'results');
  // El marcador va a 30 Hz: repintar texto con contorno es caro.
  hudT += dt;
  if (input.driving && hudT > 0.032) { hudT = 0; hud.update(game); }
}

// --- Menú
function option(parent, items, key, onPick) {
  $(parent).replaceChildren(...items.map((it) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = it.id;
    b.textContent = it.name;
    b.onclick = () => { if (cfg[key] === it.id) return; cfg[key] = it.id; sound.click(); save.store(); onPick?.(it.id); syncMenu(); };
    return b;
  }));
}

function syncMenu() {
  const spec = CARS.find((c) => c.id === cfg.car), tr = TRACKS.find((t) => t.id === cfg.track), md = MODES.find((m) => m.id === cfg.mode);
  for (const [p, v] of [['cars', cfg.car], ['tracks', cfg.track], ['modes', cfg.mode]])
    for (const b of $(p).children) b.setAttribute('aria-pressed', b.dataset.id === v);
  $('car-desc').textContent = spec.desc;
  $('track-desc').textContent = tr.desc;
  const best = cfg.best[`${tr.id}:${{ free: 'lap', drift: 'drift', laps: 'laps' }[md.id]}`];
  $('mode-desc').textContent = md.desc + (best ? ` Récord: ${md.id === 'drift' ? fmt(best) : clock(best)}.` : '');
  $('bars').replaceChildren(...Object.entries(spec.bars).map(([k, n]) => {
    const r = document.createElement('div'), l = document.createElement('span');
    l.textContent = k;
    r.append(l, ...Array.from({ length: 5 }, (_, i) => { const p = document.createElement('i'); if (i < n) p.className = 'on'; return p; }));
    return r;
  }));
  const cur = cfg.paint[spec.id] ?? spec.color;
  $('paints').replaceChildren(...PAINTS.map((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.style.background = c;
    b.setAttribute('aria-label', `Pintura ${i + 1}`);
    b.setAttribute('aria-pressed', c === cur);
    b.onclick = () => { cfg.paint[spec.id] = c; model.setPaint(c); save.store(); sound.click(); syncMenu(); $('paints').children[i].focus(); };
    return b;
  }));
}

function syncSettings() {
  $('set-lines').value = cfg.lines; $('set-vol').value = cfg.volume; $('set-music').checked = cfg.music;
  $('set-assist').value = cfg.assist; $('set-manual').checked = cfg.manual; $('set-quality').value = cfg.quality;
}

function setup() {
  option('cars', CARS, 'car', loadCar);
  option('tracks', TRACKS, 'track', (id) => {
    $('loading').hidden = false;
    setTimeout(() => { loadTrack(id); $('loading').hidden = true; }, 40);
  });
  option('modes', MODES, 'mode');
  syncMenu();
  syncSettings();
  $('start').onclick = startRace;
  $('resume').onclick = () => setState('race');
  for (const id of ['restart', 'again']) $(id).onclick = startRace;
  const toMenu = () => { resetRun(); syncMenu(); setState('menu'); };
  for (const id of ['quit', 'res-menu']) $(id).onclick = toMenu;
  $('btn-pause').onclick = pause;
  $('btn-cam').onclick = () => action('camera');
  const dlg = $('settings');
  for (const b of document.querySelectorAll('[data-open-settings]')) b.onclick = () => { syncSettings(); dlg.showModal(); };
  dlg.oninput = () => {
    cfg.lines = +$('set-lines').value; cfg.volume = +$('set-vol').value; cfg.music = $('set-music').checked;
    cfg.assist = +$('set-assist').value; cfg.manual = $('set-manual').checked;
    cfg.quality = $('set-quality').value;
    applySettings();
  };
  addEventListener('resize', () => px.resize(camera));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); sound.ctx?.suspend(); } else sound.ctx?.resume(); });
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') document.body.classList.add('touch'); });
  if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
}

async function boot() {
  try { await document.fonts.load('20px Jersey'); } catch { /* se usa la fuente de reserva */ }
  px.lines = cfg.lines;
  px.resize(camera);
  setup();
  loadTrack(cfg.track);
  setState('menu');
  $('loading').hidden = true;
  if (demo) { startRace(); window.__game = { game, advance, px, scene, camera, cfg, loadTrack, loadCar, startRace, cam: (n) => { camMode = n; }, setQuality }; }
  requestAnimationFrame(frame);
}
boot().catch((e) => {
  console.error(e);
  $('loading').hidden = false;
  $('loading').textContent = 'No se pudo iniciar el juego: hace falta un navegador con WebGL 2.';
});
