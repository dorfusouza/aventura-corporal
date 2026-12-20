import { describe, it, expect } from 'vitest';
import { loadRecord, saveRecord } from '../src/game/records.js';

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

describe('records', () => {
  it('começa em 0', () => {
    expect(loadRecord('easy', memoryStorage())).toBe(0);
  });
  it('salva só quando bate o recorde, separado por dificuldade', () => {
    const s = memoryStorage();
    expect(saveRecord('easy', 120.7, s)).toBe(true);
    expect(loadRecord('easy', s)).toBe(120);
    expect(saveRecord('easy', 80, s)).toBe(false);
    expect(loadRecord('easy', s)).toBe(120);
    expect(loadRecord('hard', s)).toBe(0);
  });
  it('não quebra quando o armazenamento lança erro', () => {
    const bad = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('cheio'); } };
    expect(loadRecord('easy', bad)).toBe(0);
    expect(saveRecord('easy', 50, bad)).toBe(false);
  });
});
