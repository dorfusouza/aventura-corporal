export default {
  id: 'canion',
  name: 'Cânion',
  sky: '#f4b778',
  fog: { color: '#f0c49a', near: 30, far: 170 },
  ground: '#c8794a',
  path: '#e0a56f',
  line: '#fff1d6',
  light: { sun: '#ffe0b0', ambient: '#d99a6c' },
  props: [
    { kind: 'rock', color: '#b5603a', weight: 0.6 },
    { kind: 'cactus', color: '#5f8f3e', weight: 0.4 },
  ],
  obstacles: {
    jump: { shape: 'lowrock', color: '#9c4f2e' },
    duck: { shape: 'arch', color: '#a85a35' },
    lane: { shape: 'boulder', color: '#8c4a2b' },
    punch: { shape: 'crate', color: '#d9a45b' },
  },
};
