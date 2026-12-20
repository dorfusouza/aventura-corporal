import { describe, it, expect } from 'vitest';
import { createGame, step, levelParams } from '../src/game/rules.js';

const idle = (o = {}) => ({ lane: 0, ducking: false, jump: false, punch: false, cadence: 0, bodyVisible: true, ...o });

function scripted(list) {
  let id = 1000;
  return { next: () => list.shift() ?? { id: id++, type: 'jump', at: 1e9, blocked: [] } };
}

function run(g, seconds, inputFn = () => idle(), dt = 0.05) {
  const events = [];
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) events.push(...step(g, inputFn(g), dt));
  return events;
}

const types = (evs) => evs.map((e) => e.type);
const game = (list, difficulty = 'easy') => createGame({ difficulty, spawner: scripted(list) });

describe('levelParams', () => {
  it('aplica +10% de velocidade e −10% de aviso por nível, com mínimos', () => {
    expect(levelParams('easy', 0)).toEqual({ speed: 6, warn: 2, gap: 45 });
    const l2 = levelParams('easy', 2);
    expect(l2.speed).toBeCloseTo(7.2);
    expect(l2.warn).toBeCloseTo(1.62);
    expect(levelParams('hard', 10).warn).toBe(0.8);
    expect(levelParams('hard', 10).gap).toBe(18);
  });
});

describe('movimento', () => {
  it('Easy avança sozinho a 6 m/s', () => {
    const g = game([]);
    run(g, 1);
    expect(g.distance).toBeCloseTo(6, 1);
  });
  it('Hard parado não sai do lugar e não perde vida', () => {
    const g = game([{ id: 1, type: 'jump', at: 40, blocked: [] }], 'hard');
    run(g, 30);
    expect(g.distance).toBe(0);
    expect(g.lives).toBe(3);
  });
  it('Hard correndo a 2,5 passos/s chega perto de 9 m/s', () => {
    const g = game([], 'hard');
    run(g, 5, () => idle({ cadence: 2.5 }));
    expect(g.speed).toBeGreaterThan(8.5);
  });
});

describe('comandos', () => {
  it('avisa quando o obstáculo entra na distância de aviso (2 s × 6 m/s = 12 m)', () => {
    const g = game([{ id: 1, type: 'jump', at: 40, blocked: [] }]);
    expect(types(run(g, 4.5))).not.toContain('warn');
    expect(types(run(g, 0.3))).toContain('warn');
  });
  it('pulo perto da chegada acerta', () => {
    const g = game([{ id: 1, type: 'jump', at: 30, blocked: [] }]);
    let jumped = false;
    const evs = run(g, 7, (g) => {
      if (!jumped && g.distance >= 29.5) { jumped = true; return idle({ jump: true }); }
      return idle();
    });
    expect(types(evs)).toContain('hit');
    expect(g.lives).toBe(3);
  });
  it('pulo até 0,4 s depois da chegada ainda acerta', () => {
    const g = game([{ id: 1, type: 'jump', at: 30, blocked: [] }]);
    let jumped = false;
    const evs = run(g, 7, (g) => {
      if (!jumped && g.distance >= 31) { jumped = true; return idle({ jump: true }); }
      return idle();
    });
    expect(types(evs)).toContain('hit');
  });
  it('sem pulo perde uma vida', () => {
    const g = game([{ id: 1, type: 'jump', at: 30, blocked: [] }]);
    const evs = run(g, 7);
    expect(types(evs)).toContain('miss');
    expect(g.lives).toBe(2);
  });
  it('agachado na chegada acerta; em pé erra', () => {
    const ok = game([{ id: 1, type: 'duck', at: 30, blocked: [] }]);
    expect(types(run(ok, 6, (g) => idle({ ducking: g.distance >= 28 })))).toContain('hit');
    const bad = game([{ id: 1, type: 'duck', at: 30, blocked: [] }]);
    expect(types(run(bad, 6))).toContain('miss');
  });
  it('faixa livre acerta; faixa bloqueada erra', () => {
    const ok = game([{ id: 1, type: 'lane', at: 30, blocked: [0] }]);
    expect(types(run(ok, 6, () => idle({ lane: 1 })))).toContain('hit');
    const bad = game([{ id: 1, type: 'lane', at: 30, blocked: [0] }]);
    expect(types(run(bad, 6))).toContain('miss');
  });
  it('a dica de faixa aponta para a faixa livre mais próxima', () => {
    const a = game([{ id: 1, type: 'lane', at: 30, blocked: [0] }]);
    const warnA = run(a, 4).find((e) => e.type === 'warn');
    expect(warnA.obstacle.hint).toBe(-1);
    const b = game([{ id: 1, type: 'lane', at: 30, blocked: [-1, 0] }]);
    const warnB = run(b, 4).find((e) => e.type === 'warn');
    expect(warnB.obstacle.hint).toBe(1);
  });
  it('soco durante o aviso quebra o obstáculo', () => {
    const g = game([{ id: 1, type: 'punch', at: 30, blocked: [] }]);
    const evs = run(g, 6, (g) => idle({ punch: g.distance >= 25 && g.distance < 25.3 }));
    expect(types(evs)).toContain('hit');
    expect(g.lives).toBe(3);
  });
  it('soco antes do aviso não conta', () => {
    const g = game([{ id: 1, type: 'punch', at: 30, blocked: [] }]);
    const evs = run(g, 6, (g) => idle({ punch: g.distance < 5 }));
    expect(types(evs)).toContain('miss');
  });
});

describe('vidas', () => {
  it('erro dentro da invulnerabilidade não tira vida', () => {
    const g = game([
      { id: 1, type: 'jump', at: 30, blocked: [] },
      { id: 2, type: 'jump', at: 36, blocked: [] },
    ]);
    const evs = run(g, 8);
    expect(types(evs)).toContain('shielded');
    expect(g.lives).toBe(2);
  });
  it('três erros encerram a partida', () => {
    const g = game([
      { id: 1, type: 'jump', at: 30, blocked: [] },
      { id: 2, type: 'jump', at: 60, blocked: [] },
      { id: 3, type: 'jump', at: 90, blocked: [] },
    ]);
    const evs = run(g, 17);
    expect(g.lives).toBe(0);
    expect(g.over).toBe(true);
    expect(types(evs)).toContain('gameOver');
    expect(step(g, idle(), 0.05)).toEqual([]);
  });
});

describe('biomas', () => {
  it('troca de bioma a cada 500 m sem passar de 3 vidas', () => {
    const g = game([]);
    const evs = run(g, 85);
    expect(evs.find((e) => e.type === 'biomeChanged').biomeIndex).toBe(1);
    expect(types(evs)).not.toContain('lifeGained');
    expect(g.lives).toBe(3);
    expect(g.speed).toBeCloseTo(6.6);
  });
  it('concluir um bioma devolve uma vida', () => {
    const g = game([]);
    g.lives = 2;
    const evs = run(g, 85);
    expect(types(evs)).toContain('lifeGained');
    expect(g.lives).toBe(3);
  });
});
