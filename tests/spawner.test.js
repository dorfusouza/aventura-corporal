import { describe, it, expect } from 'vitest';
import { createSpawner, mulberry32, OBSTACLE_TYPES, LANES } from '../src/game/spawner.js';
import { GAME } from '../src/config.js';

function generate(seed, n, gap = 30) {
  const sp = createSpawner({ seed });
  const list = [];
  let after = 0;
  for (let i = 0; i < n; i++) {
    const o = sp.next(after, gap);
    list.push(o);
    after = o.at;
  }
  return list;
}

describe('mulberry32', () => {
  it('é determinístico e fica em [0, 1)', () => {
    const a = mulberry32(42), b = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('createSpawner', () => {
  it('gera a mesma sequência para a mesma semente', () => {
    expect(generate(7, 50)).toEqual(generate(7, 50));
  });
  it('respeita o espaçamento mínimo', () => {
    const list = generate(1, 200, 30);
    for (let i = 1; i < list.length; i++) {
      expect(list[i].at - list[i - 1].at).toBeGreaterThanOrEqual(30);
    }
  });
  it('não coloca obstáculos nas bordas dos biomas', () => {
    for (const o of generate(3, 300)) {
      const within = o.at % GAME.biomeLength;
      expect(within).toBeGreaterThanOrEqual(GAME.biomeSafeStart);
      expect(within).toBeLessThanOrEqual(GAME.biomeLength - GAME.biomeSafeEnd);
    }
  });
  it('bloqueios de faixa deixam ao menos uma faixa livre', () => {
    const lanes = generate(5, 300).filter((o) => o.type === 'lane');
    expect(lanes.length).toBeGreaterThan(0);
    for (const o of lanes) {
      expect(o.blocked.length).toBeGreaterThanOrEqual(1);
      expect(o.blocked.length).toBeLessThanOrEqual(2);
      expect(new Set(o.blocked).size).toBe(o.blocked.length);
      for (const l of o.blocked) expect(LANES).toContain(l);
    }
  });
  it('só obstáculos de faixa têm bloqueios', () => {
    for (const o of generate(9, 100)) if (o.type !== 'lane') expect(o.blocked).toEqual([]);
  });
  it('produz os 4 tipos e ids crescentes', () => {
    const list = generate(11, 200);
    expect(new Set(list.map((o) => o.type))).toEqual(new Set(OBSTACLE_TYPES));
    list.forEach((o, i) => expect(o.id).toBe(i + 1));
  });
});
