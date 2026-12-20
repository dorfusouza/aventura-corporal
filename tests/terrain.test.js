import { describe, it, expect } from 'vitest';
import { noise2, reliefHeight, createTerrain } from '../src/world/terrain.js';

describe('reliefHeight', () => {
  it('é zero na trilha e positivo longe dela', () => {
    for (let z = -50; z < 50; z += 3.7) expect(reliefHeight(0, z)).toBe(0);
    let max = 0;
    for (let z = -50; z < 50; z += 1.3) max = Math.max(max, reliefHeight(30, z));
    expect(max).toBeGreaterThan(0);
  });
  it('heightAt acompanha a rolagem do chão', () => {
    const t = createTerrain(6.6);
    t.scroll(13.5);
    expect(t.heightAt(25, -30)).toBeCloseTo(reliefHeight(25, -30 - (-180 + 13.5), 6.6), 10);
    t.scroll(0);
    expect(t.heightAt(25, -30)).toBeCloseTo(reliefHeight(25, -30 + 180, 6.6), 10);
    expect(t.heightAt(0, -30)).toBe(0);
  });
  it('repete a cada 40 m (rolagem sem costura)', () => {
    expect(reliefHeight(20, 7.3)).toBeCloseTo(reliefHeight(20, 47.3), 10);
  });
});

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
  it('com período, repete em z', () => {
    for (const P of [3, 5]) {
      for (let i = 0; i < 30; i++) {
        const x = i * 0.71, z = i * 0.43 - 3;
        expect(noise2(x, z, P)).toBeCloseTo(noise2(x, z + P, P), 10);
      }
    }
  });
});
