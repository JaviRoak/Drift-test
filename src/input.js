// Teclado, mando y controles táctiles unificados.
const KEYS = {
  KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'hand', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyN: 'nitro',
};
const ACTIONS = { KeyE: 'up', KeyQ: 'down', KeyC: 'camera', KeyR: 'reset', KeyM: 'music', Escape: 'pause', KeyP: 'pause' };

export class Input {
  constructor(onAction) {
    this.onAction = onAction;
    this.down = new Set();
    this.touch = new Set();
    this.steer = 0;
    this.shift = 0;
    this.pad = {};
    addEventListener('keydown', (e) => {
      if (KEYS[e.code]) {
        this.down.add(e.code);
        if (this.driving) e.preventDefault();
      } else if (ACTIONS[e.code] && !e.repeat) this.act(ACTIONS[e.code]);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => { this.down.clear(); this.touch.clear(); });

    for (const b of document.querySelectorAll('[data-touch]')) {
      const id = b.dataset.touch;
      const off = () => { this.touch.delete(id); b.classList.remove('on'); };
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        this.touch.add(id); b.classList.add('on');
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  act(a) {
    if (a === 'up') this.shift = 1;
    else if (a === 'down') this.shift = -1;
    else this.onAction(a);
  }

  has(name) {
    if (this.touch.has(name)) return true;
    for (const c of this.down) if (KEYS[c] === name) return true;
    return false;
  }

  /** Se llama una vez por fotograma. */
  poll(dt) {
    const gp = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected);
    let axis = 0, gas = 0, brake = 0, hand = false, nitro = false;
    if (gp) {
      const b = (i) => gp.buttons[i]?.value ?? 0, x = gp.axes[0] ?? 0;
      axis = Math.abs(x) > 0.12 ? -Math.sign(x) * ((Math.abs(x) - 0.12) / 0.88) ** 1.3 : 0;
      gas = b(7); brake = b(6); hand = b(0) > 0.5; nitro = b(2) > 0.5;
      for (const [i, a] of [[5, 'up'], [4, 'down'], [3, 'camera'], [8, 'reset'], [9, 'pause']]) {
        const on = b(i) > 0.5;
        if (on && !this.pad[i]) this.act(a);
        this.pad[i] = on;
      }
    }
    const digital = (this.has('left') ? 1 : 0) - (this.has('right') ? 1 : 0);
    if (digital) {
      // Las teclas giran progresivamente; al cambiar de lado responden más rápido.
      const rate = digital * this.steer < 0 ? 9 : 4.2;
      this.steer += Math.max(-rate * dt, Math.min(rate * dt, digital - this.steer));
    } else if (axis) this.steer = axis;
    else this.steer += Math.max(-7 * dt, Math.min(7 * dt, -this.steer));

    const s = this.shift;
    this.shift = 0;
    return {
      steer: this.steer, throttle: Math.max(gas, this.has('gas') ? 1 : 0), brake: Math.max(brake, this.has('brake') ? 1 : 0),
      handbrake: hand || this.has('hand'), nitro: nitro || this.has('nitro'), shift: s,
    };
  }
}
