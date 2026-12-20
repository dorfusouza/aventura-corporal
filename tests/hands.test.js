import { describe, it, expect } from 'vitest';
import { HANDS, punchCurve, handPose, createHands } from '../src/world/hands.js';

const still = { distance: 0, speed: 0, jumpY: 0, duck: 0, tilt: 0, idleT: 0, punchT: Infinity, punchSide: 1 };

describe('punchCurve', () => {
  it('sobe até o pico e volta a zero', () => {
    expect(HANDS).toEqual({ punchS: 0.25, punchPeak: 0.08 });
    expect(punchCurve(-0.01)).toBe(0);
    expect(punchCurve(0)).toBe(0);
    expect(punchCurve(0.04)).toBeCloseTo(0.5);
    expect(punchCurve(0.08)).toBeCloseTo(1);
    expect(punchCurve(0.165)).toBeCloseTo(0.5);
    expect(punchCurve(0.25)).toBe(0);
    expect(punchCurve(Infinity)).toBe(0);
  });
});

describe('handPose', () => {
  it('mãos paradas ficam espelhadas nos cantos de baixo', () => {
    const r = handPose(1, still);
    const l = handPose(-1, still);
    expect(r.x).toBeGreaterThan(0.2);
    expect(l.x).toBeCloseTo(-r.x);
    expect(r.y).toBeLessThan(-0.2);
    expect(r.z).toBeLessThan(-0.4);
    expect(r.y).toBeCloseTo(l.y);
  });
  it('correndo, as mãos balançam em oposição', () => {
    const s = { ...still, speed: 6, distance: Math.PI / 2 / 1.1 };
    const r = handPose(1, s);
    const l = handPose(-1, s);
    const base = handPose(1, still);
    expect(r.z - base.z).toBeCloseTo(-(l.z - base.z));
    expect(Math.abs(r.z - base.z)).toBeGreaterThan(0.05);
  });
  it('sem velocidade não há balanço', () => {
    const r = handPose(1, { ...still, distance: 1.4 });
    expect(r.z).toBeCloseTo(handPose(1, still).z);
  });
  it('pulo sobe e agachar desce e aproxima as mãos', () => {
    const base = handPose(1, still);
    expect(handPose(1, { ...still, jumpY: 0.9 }).y).toBeGreaterThan(base.y);
    const d = handPose(1, { ...still, duck: -0.7 });
    expect(d.y).toBeLessThan(base.y);
    expect(d.x).toBeLessThan(base.x);
  });
  it('inclina para o lado do movimento', () => {
    expect(handPose(1, { ...still, tilt: 0.3 }).rz).toBeLessThan(0);
    expect(handPose(1, { ...still, tilt: -0.3 }).rz).toBeGreaterThan(0);
  });
  it('no pico do soco a mão do golpe vai ao centro e à frente; a outra fica', () => {
    const s = { ...still, punchT: HANDS.punchPeak, punchSide: 1 };
    const r = handPose(1, s);
    const base = handPose(1, still);
    expect(Math.abs(r.x)).toBeLessThan(0.1);
    expect(r.z).toBeLessThan(base.z - 0.2);
    expect(handPose(-1, s)).toEqual(handPose(-1, still));
  });
});

describe('createHands', () => {
  it('cria as duas luvas e alterna o lado do soco', () => {
    const h = createHands();
    const right = h.object.getObjectByName('hand-right');
    const left = h.object.getObjectByName('hand-left');
    expect(right && left).toBeTruthy();
    const s = { distance: 0, speed: 0, jumpY: 0, duck: 0, tilt: 0 };
    h.update(0, s);
    const rest = right.position.z;
    h.punch();
    h.update(HANDS.punchPeak, s);
    expect(right.position.z).toBeLessThan(rest - 0.2);
    h.update(1, s);
    expect(right.position.z).toBeCloseTo(rest, 2);
    h.punch();
    h.update(HANDS.punchPeak, s);
    expect(left.position.z).toBeLessThan(rest - 0.2);
  });
  it('já nasce na pose de repouso, sem update', () => {
    const h = createHands();
    expect(h.object.getObjectByName('hand-right').position.z).toBeLessThan(-0.4);
  });
  it('reset volta as luvas ao repouso após um soco', () => {
    const h = createHands();
    const right = h.object.getObjectByName('hand-right');
    const s = { distance: 0, speed: 0, jumpY: 0, duck: 0, tilt: 0 };
    const rest = right.position.z;
    h.punch();
    h.update(HANDS.punchPeak, s);
    expect(right.position.z).toBeLessThan(rest - 0.2);
    h.reset();
    expect(right.position.z).toBeCloseTo(rest, 2);
  });
});
