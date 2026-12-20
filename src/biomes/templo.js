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
    jump: { shape: 'kBlock', color: '#b8a888', fallback: 'lowrock' },
    duck: { shape: 'kColumnBeam', color: '#cbb994', fallback: 'beam' },
    lane: { shape: 'kColumn', color: '#d8c8a0', fallback: 'pillar' },
    punch: { shape: 'vase', color: '#b0884a', fallback: 'crate' },
  },
  music: {
    bpm: 126, root: 52, scale: [0, 1, 4, 5, 7, 8, 10], progression: [0, 1, 0, 6],
    bassWave: 'sawtooth', leadWave: 'square',
    kick: 'x...x...x..xx...', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.x.x.x.x.x.x.x.', arp: 'x..x..x.x..x..x.',
    melody: '4.5.4.2.1...0...2.4.5.6.5.4.2...',
  },
};
