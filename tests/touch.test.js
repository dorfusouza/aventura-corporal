import { describe, it, expect } from 'vitest';
import { TOUCH, classifyGesture, createTouchInput } from '../src/input/touch.js';
import { CONTROL_MODES, loadControls, saveControls } from '../src/input/controls.js';

function fakeTarget() {
  const h = {};
  return {
    h,
    addEventListener: (t, f) => { (h[t] ??= []).push(f); },
    removeEventListener: (t, f) => { h[t] = (h[t] ?? []).filter((g) => g !== f); },
    fire: (t, e) => (h[t] ?? []).forEach((f) => f({ pointerId: 1, pointerType: 'touch', button: 0, preventDefault() {}, ...e })),
  };
}

function setup() {
  let t = 0;
  const target = fakeTarget();
  const pad = fakeTarget();
  const input = createTouchInput(target, { now: () => t, runPad: pad });
  const swipe = (dx, dy, ms = 120) => {
    target.fire('pointerdown', { clientX: 100, clientY: 100 });
    t += ms;
    target.fire('pointerup', { clientX: 100 + dx, clientY: 100 + dy });
  };
  return { input, target, pad, swipe, advance: (ms) => { t += ms; } };
}

describe('classifyGesture', () => {
  it('reconhece toques e deslizes', () => {
    expect(TOUCH).toEqual({ swipeMin: 40, tapMax: 15, tapMs: 300, duckMs: 900 });
    expect(classifyGesture(3, -4, 120)).toBe('tap');
    expect(classifyGesture(3, -4, 500)).toBeNull(); // toque longo não soca
    expect(classifyGesture(-60, 10, 150)).toBe('left');
    expect(classifyGesture(60, -10, 150)).toBe('right');
    expect(classifyGesture(5, -80, 150)).toBe('up');
    expect(classifyGesture(-5, 80, 150)).toBe('down');
    expect(classifyGesture(25, 0, 150)).toBeNull(); // pequeno demais
  });
});

describe('createTouchInput', () => {
  it('desliza para trocar de faixa dentro de -1..1', () => {
    const { input, swipe } = setup();
    swipe(-60, 0);
    expect(input.read().lane).toBe(-1);
    swipe(-60, 0);
    expect(input.read().lane).toBe(-1);
    swipe(60, 0);
    swipe(60, 0);
    expect(input.read().lane).toBe(1);
  });
  it('deslize para cima pula uma vez; toque soca uma vez', () => {
    const { input, swipe } = setup();
    swipe(0, -80);
    expect(input.read().jump).toBe(true);
    expect(input.read().jump).toBe(false);
    swipe(2, 2);
    expect(input.read().punch).toBe(true);
    expect(input.read().punch).toBe(false);
  });
  it('deslize para baixo agacha por duckMs; pular cancela', () => {
    const { input, swipe, advance } = setup();
    swipe(0, 80);
    expect(input.read().ducking).toBe(true);
    advance(TOUCH.duckMs + 1);
    expect(input.read().ducking).toBe(false);
    swipe(0, 80);
    swipe(0, -80);
    expect(input.read().ducking).toBe(false);
  });
  it('toques no botão de correr contam a cadência dos últimos 2 s', () => {
    const { input, pad, advance } = setup();
    for (let i = 0; i < 4; i++) { pad.fire('pointerdown', {}); advance(250); }
    expect(input.read().cadence).toBe(2);
    advance(2500);
    expect(input.read().cadence).toBe(0);
    expect(input.read().bodyVisible).toBe(true);
  });
  it('pointercancel descarta o gesto; reset zera; dispose solta os eventos', () => {
    const { input, target, swipe } = setup();
    target.fire('pointerdown', { clientX: 0, clientY: 0 });
    target.fire('pointercancel', {});
    target.fire('pointerup', { clientX: -90, clientY: 0 });
    expect(input.read().lane).toBe(0);
    swipe(60, 0);
    input.reset();
    expect(input.read()).toEqual({ lane: 0, ducking: false, jump: false, punch: false, cadence: 0, bodyVisible: true });
    input.dispose();
    expect(target.h.pointerdown).toEqual([]);
  });
});

describe('modo de controle salvo', () => {
  const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
  it('salva e lê; valor desconhecido usa o padrão', () => {
    expect(CONTROL_MODES).toEqual(['camera', 'keyboard', 'touch']);
    const st = store();
    expect(loadControls('camera', st)).toBe('camera');
    saveControls('touch', st);
    expect(loadControls('camera', st)).toBe('touch');
    st.setItem('aventura-corporal:controls', 'joystick');
    expect(loadControls('keyboard', st)).toBe('keyboard');
    const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
    expect(loadControls('touch', bad)).toBe('touch');
    expect(() => saveControls('touch', bad)).not.toThrow();
  });
});
