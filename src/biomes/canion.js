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
    jump: { shape: 'kStoneLow', color: '#d08a5a', fallback: 'lowrock' },
    duck: { shape: 'kStoneArch', color: '#c9774a', fallback: 'arch' },
    lane: { shape: 'kStonePillar', color: '#b8643c', fallback: 'pillar' },
    punch: { shape: 'vase', color: '#c0643a', fallback: 'crate' },
  },
  music: {
    bpm: 136, root: 57, scale: [0, 3, 5, 7, 10], progression: [0, 0, 3, 2],
    bassWave: 'sawtooth', leadWave: 'sawtooth',
    kick: 'x...x...x...x.x.', snare: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', bass: 'x.x.x.x.x.x.x.x.', arp: 'xxxxxxxxxxxxxxxx',
    melody: '4...3.2.0.......2.3.4...2.......',
  },
};
