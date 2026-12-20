import { describe, it, expect } from 'vitest';
import { IMPACT, createImpact } from '../src/world/impact.js';

describe('impacto do soco', () => {
  it('cria anel, faíscas e clarão no ponto e some depois', () => {
    expect(IMPACT).toEqual({ ringS: 0.35, sparkS: 0.5, flashS: 0.15 });
    const fx = createImpact();
    expect(fx.object.getObjectByName('impact-flash').intensity).toBe(0);
    fx.spawn(1, 1, -6);
    expect(fx.active()).toBe(1);
    const ring = fx.object.getObjectByName('impact-ring');
    const sparks = fx.object.getObjectByName('impact-sparks');
    const flash = fx.object.getObjectByName('impact-flash');
    expect(ring.position.toArray()).toEqual([1, 1, -6]);
    expect(flash.intensity).toBeGreaterThan(0);
    fx.update(0.2);
    expect(ring.scale.x).toBeGreaterThan(1);
    expect(flash.intensity).toBe(0);
    expect(sparks.material.opacity).toBeLessThan(1);
    fx.update(0.4);
    expect(fx.active()).toBe(0);
    expect(fx.object.children.length).toBe(1);
    expect(fx.object.children[0].name).toBe('impact-flash');
  });
  it('vários impactos convivem', () => {
    const fx = createImpact();
    fx.spawn(0, 1, -5);
    fx.update(0.1);
    fx.spawn(2, 1, -5);
    expect(fx.active()).toBe(2);
    fx.update(0.45);
    expect(fx.active()).toBe(1);
  });
});
