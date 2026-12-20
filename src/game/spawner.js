import { GAME } from '../config.js';

export const OBSTACLE_TYPES = ['jump', 'duck', 'lane', 'punch'];
export const LANES = [-1, 0, 1];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSpawner({ seed = Date.now(), cfg = GAME } = {}) {
  const rng = mulberry32(seed);
  let nextId = 1;

  function placeAt(at) {
    const L = cfg.biomeLength;
    const within = at % L;
    if (within < cfg.biomeSafeStart) return Math.floor(at / L) * L + cfg.biomeSafeStart;
    if (within > L - cfg.biomeSafeEnd) return (Math.floor(at / L) + 1) * L + cfg.biomeSafeStart;
    return at;
  }

  function pickBlocked() {
    const lanes = [...LANES];
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }
    const count = rng() < 0.5 ? 1 : 2;
    return lanes.slice(0, count).sort((a, b) => a - b);
  }

  return {
    next(after, gap) {
      const at = placeAt(after + gap * (1 + rng() * 0.5));
      const type = OBSTACLE_TYPES[Math.floor(rng() * OBSTACLE_TYPES.length)];
      const blocked = type === 'lane' ? pickBlocked() : [];
      return { id: nextId++, type, at, blocked };
    },
  };
}
