import { describe, it, expect } from 'vitest';
import { baseFov } from '../src/world/framing.js';

describe('baseFov', () => {
  it('paisagem mantém 70°', () => {
    expect(baseFov(16 / 9)).toBe(70);
    expect(baseFov(1.2)).toBe(70);
  });
  it('retrato abre o campo vertical para as 3 faixas caberem', () => {
    const sq = baseFov(1);
    expect(sq).toBeCloseTo((2 * Math.atan(Math.tan((37.5 * Math.PI) / 180) / 1) * 180) / Math.PI, 5);
    expect(sq).toBeGreaterThan(70);
    expect(baseFov(0.75)).toBeGreaterThan(sq);
    expect(baseFov(9 / 19.5)).toBe(105);
  });
  it('nunca fica abaixo de 70°', () => {
    expect(baseFov(1.19)).toBeGreaterThanOrEqual(70);
  });
});
