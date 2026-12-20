import { describe, it, expect } from 'vitest';
import { createKeyboardInput } from '../src/input/keyboard.js';

function key(target, type, code, repeat = false) {
  const e = new Event(type);
  Object.assign(e, { code, repeat });
  target.dispatchEvent(e);
}

describe('teclado', () => {
  it('setas mudam a faixa dentro de −1..1', () => {
    const t = new EventTarget();
    const kb = createKeyboardInput(t, () => 0);
    key(t, 'keydown', 'ArrowLeft');
    key(t, 'keydown', 'ArrowLeft');
    expect(kb.read().lane).toBe(-1);
    key(t, 'keydown', 'ArrowRight');
    key(t, 'keydown', 'ArrowRight');
    key(t, 'keydown', 'ArrowRight');
    expect(kb.read().lane).toBe(1);
  });
  it('Espaço e F valem uma vez por toque', () => {
    const t = new EventTarget();
    const kb = createKeyboardInput(t, () => 0);
    key(t, 'keydown', 'Space');
    key(t, 'keydown', 'KeyF');
    const first = kb.read();
    expect(first.jump).toBe(true);
    expect(first.punch).toBe(true);
    const second = kb.read();
    expect(second.jump).toBe(false);
    expect(second.punch).toBe(false);
  });
  it('seta para baixo agacha enquanto segurada', () => {
    const t = new EventTarget();
    const kb = createKeyboardInput(t, () => 0);
    key(t, 'keydown', 'ArrowDown');
    expect(kb.read().ducking).toBe(true);
    key(t, 'keyup', 'ArrowDown');
    expect(kb.read().ducking).toBe(false);
  });
  it('W conta passos por segundo numa janela de 2 s, ignorando repetição automática', () => {
    const t = new EventTarget();
    let now = 0;
    const kb = createKeyboardInput(t, () => now);
    for (let i = 0; i < 4; i++) key(t, 'keydown', 'KeyW');
    key(t, 'keydown', 'KeyW', true);
    expect(kb.read().cadence).toBe(2);
    now = 2500;
    expect(kb.read().cadence).toBe(0);
  });
  it('corpo sempre visível', () => {
    const kb = createKeyboardInput(new EventTarget(), () => 0);
    expect(kb.read().bodyVisible).toBe(true);
  });
  it('reset limpa faixa, agachar, pulo, soco e passos', () => {
    const t = new EventTarget();
    const kb = createKeyboardInput(t, () => 0);
    key(t, 'keydown', 'ArrowLeft');
    key(t, 'keydown', 'ArrowDown');
    key(t, 'keydown', 'Space');
    key(t, 'keydown', 'KeyF');
    key(t, 'keydown', 'KeyW');
    kb.reset();
    expect(kb.read()).toEqual({ lane: 0, ducking: false, jump: false, punch: false, cadence: 0, bodyVisible: true });
  });
});
