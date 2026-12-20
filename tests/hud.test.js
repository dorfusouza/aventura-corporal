import { describe, it, expect } from 'vitest';
import { commandLabel } from '../src/ui/hud.js';

describe('commandLabel', () => {
  it('mostra o comando de cada obstáculo', () => {
    expect(commandLabel({ type: 'jump' })).toBe('⬆ PULE');
    expect(commandLabel({ type: 'duck' })).toBe('⬇ AGACHE');
    expect(commandLabel({ type: 'punch' })).toBe('👊 SOCO');
  });
  it('mostra a direção da faixa livre', () => {
    expect(commandLabel({ type: 'lane', hint: -1 })).toBe('⬅ ESQUERDA');
    expect(commandLabel({ type: 'lane', hint: 1 })).toBe('➡ DIREITA');
    expect(commandLabel({ type: 'lane', hint: 0 })).toBe('✔ FIQUE');
  });
});
