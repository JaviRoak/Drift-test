// Especificaciones. Masas en kg, par en Nm, distancias en m.
export const CARS = [
  {
    id: 'hachi', name: 'Hachi 86', desc: 'Ligero y noble. El rey del puerto.', color: '#f4f1ea',
    mass: 1020, torque: 300, redline: 7800, gripF: 1.2, gripR: 1.06, brake: 11, drag: 0.5, balance: 0.53,
    bars: { Potencia: 3, Agarre: 3, Derrape: 5 },
  },
  {
    id: 'sable', name: 'Sable S', desc: 'Deportivo afilado, rápido y preciso.', color: '#2f7bff',
    mass: 1240, torque: 415, redline: 7600, gripF: 1.3, gripR: 1.18, brake: 12.5, drag: 0.46, balance: 0.52,
    bars: { Potencia: 4, Agarre: 5, Derrape: 3 },
  },
  {
    id: 'toro', name: 'Toro V8', desc: 'Par motor a lo bestia. Humo garantizado.', color: '#ff7a1a',
    mass: 1500, torque: 610, redline: 7000, gripF: 1.2, gripR: 1.06, brake: 11, drag: 0.6, balance: 0.55,
    bars: { Potencia: 5, Agarre: 3, Derrape: 4 },
  },
  {
    id: 'furgo', name: 'Furgo Kei', desc: 'Reparte pan. Y también derrapes.', color: '#ffd23f',
    mass: 880, torque: 235, redline: 8200, gripF: 1.12, gripR: 0.96, brake: 10, drag: 0.7, balance: 0.5,
    bars: { Potencia: 2, Agarre: 2, Derrape: 4 },
  },
];

export const PAINTS = ['#f4f1ea', '#2f7bff', '#ff7a1a', '#ffd23f', '#e8304a', '#25c48a', '#ff6fb5', '#8b5cf6', '#2b2d42'];
