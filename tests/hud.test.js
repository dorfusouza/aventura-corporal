import { describe, it, expect, vi, afterEach } from 'vitest';
import { commandLabel, createHud } from '../src/ui/hud.js';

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

describe('setCommand', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('define a cor do anel pelo tipo de comando', () => {
    const props = {};
    const command = {
      classList: { add() {}, remove() {} },
      querySelector: () => ({ textContent: '' }),
      style: {
        setProperty: (k, v) => { props[k] = v; },
        getPropertyValue: (k) => props[k] ?? '',
      },
    };
    const canvas = { getContext: () => ({}) };
    vi.stubGlobal('document', { getElementById: (id) => (id === 'command' ? command : canvas) });
    createHud().setCommand({ type: 'duck', hint: 0 }, 0.5);
    expect(document.getElementById('command').style.getPropertyValue('--cmd')).toBe('#4da6ff');
  });
});
