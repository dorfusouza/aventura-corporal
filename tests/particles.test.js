import { describe, it, expect } from 'vitest';
import { createParticles } from '../src/world/particles.js';

const biome = { particles: { kind: 'leaves', color: '#7fb34a', count: 220 } };
const range = (p) => p.object.geometry.drawRange.count;

describe('particles', () => {
  it('setBiome usa a contagem do bioma e setDensity a reduz', () => {
    const p = createParticles();
    p.setBiome(biome);
    expect(range(p)).toBe(220);
    p.setDensity(0.5);
    expect(range(p)).toBe(110);
    p.setDensity(1);
    expect(range(p)).toBe(220);
  });
  it('limita a 300 partículas', () => {
    const p = createParticles();
    p.setBiome({ particles: { kind: 'dust', color: '#fff', count: 999 } });
    expect(range(p)).toBe(300);
  });
  it('update mantém posições dentro dos limites', () => {
    for (const kind of ['leaves', 'dust', 'fireflies', 'embers']) {
      const p = createParticles();
      p.setBiome({ particles: { kind, color: '#fff', count: 200 } });
      for (let s = 0; s < 600; s++) p.update(1 / 30, 12, 0);
      const a = p.object.geometry.attributes.position.array;
      for (let i = 0; i < 200; i++) {
        expect(Math.abs(a[i * 3])).toBeLessThanOrEqual(19);
        expect(a[i * 3 + 1]).toBeGreaterThanOrEqual(-0.5);
        expect(a[i * 3 + 1]).toBeLessThanOrEqual(13.5);
        expect(a[i * 3 + 2]).toBeLessThanOrEqual(5);
        expect(a[i * 3 + 2]).toBeGreaterThanOrEqual(-61);
      }
    }
  });
  it('setDensity ao crescer reposiciona as partículas reveladas', () => {
    const p = createParticles();
    p.setBiome(biome);
    p.setDensity(0.5);
    const a = p.object.geometry.attributes.position.array;
    a.fill(9999, 110 * 3, 220 * 3);
    p.setDensity(1);
    for (let i = 110; i < 220; i++) expect(Math.abs(a[i * 3])).toBeLessThanOrEqual(15);
  });
  it('partículas recicladas reaparecem na borda distante', () => {
    const p = createParticles();
    p.setBiome({ particles: { kind: 'dust', color: '#fff', count: 200 } });
    const a = p.object.geometry.attributes.position.array;
    a[2] = 4.9; // prestes a passar da câmera
    p.update(0.1, 12, 0);
    expect(a[2]).toBeLessThanOrEqual(-55);
    expect(a[2]).toBeGreaterThanOrEqual(-61);
  });
});
