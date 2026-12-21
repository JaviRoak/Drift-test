// Marcador en pantalla: velocímetro, minimapa, combo y rótulos de cómic.
const $ = (id) => document.getElementById(id);
export const fmt = (n) => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' });
export const clock = (t) => (t == null || !isFinite(t) ? '--:--.--' : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`);

const put = (el, v) => { if (el._v !== v) { el._v = v; el.textContent = v; } };

export class Hud {
  constructor() {
    this.g = $('gauge').getContext('2d');
    this.m = $('map').getContext('2d');
    this.shown = 0;
  }

  setTrack(track) {
    this.track = track;
    const xs = track.s.map((c) => c.x), zs = track.s.map((c) => c.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const k = 78 / Math.max(x1 - x0, z1 - z0);
    // Norte arriba con +x a la izquierda: así las curvas a izquierda se ven a izquierda
    this.map = (x, z) => [48 - (x - (x0 + x1) / 2) * k, 48 - (z - (z0 + z1) / 2) * k];
    const bg = (this.bg = document.createElement('canvas'));
    bg.width = bg.height = 96;
    const c = bg.getContext('2d');
    for (const [col, w] of [['#1b1830', 8], ['#fffaf0', 4]]) {
      c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'round'; c.beginPath();
      track.s.forEach((p) => c.lineTo(...this.map(p.x, p.z)));
      c.closePath(); c.stroke();
    }
    const [sx, sy] = this.map(track.s[0].x, track.s[0].z);
    c.fillStyle = '#ff3d5e'; c.fillRect(sx - 1, sy - 5, 3, 10);
  }

  gauge(car) {
    const { g } = this, x = Math.min(1.02, car.rpm / car.spec.redline);
    g.clearRect(0, 0, 96, 96);
    const a0 = Math.PI * 0.75, span = Math.PI * 1.5, N = 22;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), a = a0 + span * t, on = t <= x;
      g.fillStyle = on ? (t > 0.86 ? '#ff3d5e' : t > 0.66 ? '#ffd23f' : '#4be3a0') : 'rgba(27,24,48,.75)';
      const r = 41;
      g.fillRect(Math.round(48 + Math.cos(a) * r) - 3, Math.round(48 + Math.sin(a) * r) - 3, 6, 6);
    }
    put($('speed'), String(Math.round(car.speed * 3.6)));
    put($('gear'), car.gear < 0 ? 'R' : String(car.gear));
    $('nitro').style.width = `${Math.round(car.nitro * 100)}%`;
  }

  minimap(car) {
    const { m } = this, [x, y] = this.map(car.x, car.z);
    m.clearRect(0, 0, 96, 96);
    m.drawImage(this.bg, 0, 0);
    m.fillStyle = '#1b1830'; m.fillRect(Math.round(x) - 4, Math.round(y) - 4, 8, 8);
    m.fillStyle = '#ff7a1a'; m.fillRect(Math.round(x) - 3, Math.round(y) - 3, 6, 6);
  }

  update(game) {
    const { car, score, mode } = game;
    this.gauge(car);
    this.minimap(car);
    this.shown += (score.total - this.shown) * 0.18;
    if (Math.abs(score.total - this.shown) < 1) this.shown = score.total;
    put($('total'), fmt(this.shown));
    $('combo').classList.toggle('show', score.combo > 60);
    if (score.combo > 0) {
      put($('combo-pts'), fmt(score.combo));
      put($('combo-mult'), `x${score.mult}`);
      put($('angle'), `${Math.round(Math.abs(car.driftAngle) * 57.3)}°`);
      $('combo-bar').style.width = `${Math.max(0, Math.min(1, score.timer / 1.5)) * 100}%`;
      $('combo').dataset.lvl = score.mult >= 6 ? 3 : score.mult >= 3 ? 2 : 1;
    }
    put($('info-a'), mode === 'drift' ? clock(Math.max(0, game.timeLeft)) : clock(game.lapTime));
    put($('info-al'), mode === 'drift' ? 'Tiempo' : 'Vuelta');
    put($('info-b'), mode === 'laps' ? `${Math.min(game.lap, 3)}/3` : mode === 'free' ? clock(game.bestLap) : fmt(score.best));
    put($('info-bl'), mode === 'laps' ? 'Vueltas' : mode === 'free' ? 'Mejor vuelta' : 'Mejor combo');
    $('info').classList.toggle('hurry', mode === 'drift' && game.timeLeft < 10);
    $('wrong').hidden = !game.wrongWay;
  }

  pop(text, sub = '', kind = '') {
    if (!text && !sub) return;
    const el = document.createElement('div');
    el.className = `pop ${kind}`;
    el.style.setProperty('--r', `${(Math.random() * 14 - 7).toFixed(1)}deg`);
    el.style.setProperty('--x', `${(Math.random() * 30 - 15).toFixed(1)}vw`);
    const b = document.createElement('b'), s = document.createElement('span');
    b.textContent = text; s.textContent = sub;
    el.append(...(text ? [b] : []), ...(sub ? [s] : []));
    const box = $('pops');
    while (box.children.length > 3) box.firstChild.remove();
    box.append(el);
    setTimeout(() => el.remove(), 1300);
  }

  big(text) {
    const el = $('big');
    el.textContent = text;
    el.classList.remove('go');
    void el.offsetWidth;
    if (text) el.classList.add('go');
  }
}
