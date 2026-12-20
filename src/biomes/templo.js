export default {
  id: 'templo',
  name: 'Templo Antigo',
  sky: '#e9d8a6',
  fog: { color: '#e3cf98', near: 25, far: 150 },
  ground: '#9c8a5a',
  path: '#b59b6b',
  line: '#f5e6b8',
  light: { sun: '#fff0c8', ambient: '#bba977' },
  props: [
    { kind: 'column', color: '#d4c39a', weight: 0.6 },
    { kind: 'rock', color: '#8f8466', weight: 0.4 },
  ],
  obstacles: {
    jump: { shape: 'log', color: '#8a6a3a' },
    duck: { shape: 'arch', color: '#c9b78a' },
    lane: { shape: 'pillar', color: '#d4c39a' },
    punch: { shape: 'crystal', color: '#ffc53d' },
  },
};
