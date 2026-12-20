export default {
  id: 'floresta',
  name: 'Floresta',
  sky: '#8fd3ff',
  fog: { color: '#a8d8c0', near: 25, far: 150 },
  ground: '#4f8a3c',
  path: '#8b6b45',
  line: '#e9d9a6',
  light: { sun: '#fff4d6', ambient: '#9fc5a8' },
  props: [
    { kind: 'pine', color: '#2e6b34', weight: 0.7 },
    { kind: 'rock', color: '#7d7d74', weight: 0.3 },
  ],
  obstacles: {
    jump: { shape: 'log', color: '#7a4a24' },
    duck: { shape: 'beam', color: '#5b3a1c' },
    lane: { shape: 'boulder', color: '#8a8a80' },
    punch: { shape: 'crate', color: '#c58a3e' },
  },
  music: {
    bpm: 128, root: 60, scale: [0, 2, 4, 7, 9], progression: [0, 3, 4, 2],
    bassWave: 'sawtooth', leadWave: 'square',
    kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: 'x.x.x.x.x.x.x.x.', arp: 'x.x.x.x.x.x.x.x.',
    melody: '0.2.4.2.3...2...0.2.4.5.4.2.1...',
  },
};
