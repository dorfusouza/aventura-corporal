import { describe, it, expect } from 'vitest';
import { noise2 } from '../src/world/terrain.js';

describe('noise2', () => {
  it('é determinístico e limitado', () => {
    expect(noise2(1.3, 4.2)).toBe(noise2(1.3, 4.2));
    for (let i = 0; i < 200; i++) {
      const v = noise2(i * 0.37, i * 1.91);
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
  it('varia suavemente', () => {
    expect(Math.abs(noise2(5, 5) - noise2(5.01, 5))).toBeLessThan(0.05);
  });
});
