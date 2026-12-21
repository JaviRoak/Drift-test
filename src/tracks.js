// Trazados y ambientación. Cada punto: [x, z, altura, semiancho opcional]. Metros.
export const TRACKS = [
  {
    id: 'sakura', name: 'Monte Sakura', desc: 'Puerto de montaña con horquillas y pétalos',
    medals: [15000, 35000, 70000],
    points: [
      [0, -130, 0], [60, -132, 1], [118, -118, 3], [150, -72, 5], [128, -28, 8], [78, -22, 10],
      [48, 8, 12], [74, 42, 14], [126, 50, 16], [152, 92, 17], [122, 134, 16, 9], [66, 138, 14, 13],
      [14, 120, 12, 9], [-14, 78, 10], [-8, 28, 8], [-44, -4, 7], [-84, 22, 6], [-92, 74, 6],
      [-134, 98, 5], [-168, 62, 4], [-164, 4, 3], [-138, -48, 2], [-146, -98, 1], [-108, -134, 0], [-54, -130, 0],
    ],
    theme: {
      sky: ['#3f6fd1', '#ff9e9e', '#ffe0a8'], sun: '#ffd9a0', sunDir: [-0.65, 0.55, 0.35], sunPower: 2.9,
      ambient: ['#c6c2ff', '#8a6a78', 1.7], fog: ['#ffc3a6', 120, 460],
      ground: ['#7fb65a', '#6aa350', '#93c464'], rock: '#8c7b86', road: '#5d5a70', shoulder: '#9ac46a',
      scenery: 'sakura', hills: 46, petals: true, night: false,
    },
  },
  {
    id: 'bahia', name: 'Bahía Caracola', desc: 'Costa rápida, curvones anchos y mucho sol',
    medals: [18000, 42000, 85000],
    points: [
      [0, -150, 2, 8], [80, -152, 2, 8], [150, -130, 2, 8], [186, -74, 3, 9], [170, -10, 4, 9], [118, 22, 5, 8],
      [108, 74, 6, 8], [138, 124, 5, 8], [112, 176, 4, 10], [48, 186, 3, 14], [-6, 160, 3, 12], [-24, 104, 4, 8],
      [-64, 66, 6, 8], [-120, 82, 7, 8], [-172, 58, 6, 9], [-184, -4, 4, 9], [-140, -40, 3, 8], [-128, -88, 2, 8],
      [-96, -136, 2, 8], [-48, -150, 2, 8],
    ],
    theme: {
      sky: ['#1f86e0', '#7fd4f5', '#e6fbf0'], sun: '#fff3d0', sunDir: [0.5, 0.8, -0.35], sunPower: 3.1,
      ambient: ['#cfeaff', '#c9a870', 1.8], fog: ['#bfeaf2', 180, 620],
      ground: ['#efd694', '#e6c981', '#f5e2ab'], rock: '#c9a56d', road: '#666b7c', shoulder: '#f3dfa2',
      scenery: 'beach', hills: 10, sea: true, night: false,
    },
  },
  {
    id: 'neon', name: 'Neón City', desc: 'Avenidas nocturnas, esquinas de 90° y plazas',
    medals: [16000, 38000, 78000],
    points: [
      [0, -120, 0, 8], [70, -120, 0, 8], [128, -118, 0, 8], [150, -92, 0, 9], [150, -40, 0, 8], [140, -8, 0, 9],
      [96, 2, 0, 8], [64, 16, 0, 9], [58, 56, 0, 9], [84, 80, 0, 11], [114, 118, 0, 12], [84, 158, 0, 11],
      [24, 158, 0, 8], [-30, 152, 0, 8], [-48, 122, 0, 9], [-48, 70, 0, 8], [-62, 42, 0, 9], [-110, 36, 0, 8],
      [-142, 14, 0, 9], [-146, -34, 0, 8], [-120, -62, 0, 9], [-88, -76, 0, 9], [-76, -108, 0, 9], [-44, -121, 0, 8],
    ],
    theme: {
      sky: ['#0b0a2a', '#38206b', '#b03a8c'], sun: '#9fb0ff', sunDir: [0.45, 0.8, 0.4], sunPower: 1.7,
      ambient: ['#a29af0', '#5a3a7a', 2.3], fog: ['#4b2470', 90, 420],
      ground: ['#3d3a5c', '#383555', '#434064'], rock: '#403c60', road: '#3a3a55', shoulder: '#6d6890',
      scenery: 'city', hills: 0, night: true,
    },
  },
];
