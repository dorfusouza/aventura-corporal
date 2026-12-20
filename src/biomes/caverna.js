export default {
  id: 'caverna',
  name: 'Caverna de Cristais',
  sky: '#1a1030',
  fog: { color: '#2a1a45', near: 12, far: 95 },
  ground: '#3a2f4a',
  path: '#544468',
  line: '#7ef0ff',
  light: { sun: '#b8a6ff', ambient: '#4a3a70' },
  props: [
    { kind: 'crystal', color: '#5ee0ff', weight: 0.6 },
    { kind: 'rock', color: '#4b3f5e', weight: 0.4 },
  ],
  obstacles: {
    jump: { shape: 'lowcrystal', color: '#7ef0ff' },
    duck: { shape: 'kStalactites', color: '#7a68a8', fallback: 'beam' },
    lane: { shape: 'kStonePillar', color: '#8a78c0', fallback: 'pillar' },
    punch: { shape: 'crystal', color: '#ff6ad5' },
  },
  music: {
    bpm: 120, root: 50, scale: [0, 2, 3, 5, 7, 8, 10], progression: [0, 5, 3, 4],
    bassWave: 'square', leadWave: 'triangle',
    kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...xx', bass: 'x..x..x.x..x..x.', arp: 'x.x.x.x.x.x.x.x.',
    melody: '0...4...3.......2...5...4.......',
  },
};
