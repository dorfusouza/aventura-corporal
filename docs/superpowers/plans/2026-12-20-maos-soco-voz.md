# Mãos, soco com efeitos e voz masculina — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add first-person gloved hands that run, jump, duck, tilt and punch, plus a juicy punch impact (ring, sparks, flash, camera jolt, heavy thump, "POW!" comic text). Switch the voice to a more energetic, motivational male voice when the device has one.

**Architecture:**
- `src/world/hands.js` (new): pure pose math (`punchCurve`, `handPose`) plus `createHands()`, which builds two low-poly forearm+glove groups to attach to the camera.
- `src/world/impact.js` (new): `createImpact()` with ring, sparks and flash light at a world position.
- `hud.pow()` shows the comic word. `sfx` gains the `'punch'` sound. `voice.js` prefers a male pt-BR voice and gets new motivational phrases.
- `scene.js` and `main.js` wire everything together in the last task.

**Tech Stack:** three 0.187, plain JS, Vitest 5 (no jsdom; `document` is stubbed with `vi.stubGlobal` where needed; three geometries and materials can be created in Node).

Design approved in chat:
- adventurer gloves;
- glove strike plus impact plus comic text (no slow motion);
- device male voice, faster, with motivational phrases.

## Global Constraints

- Work on branch `master`. Do not switch branches.
- Hands are children of the camera and use `MeshStandardMaterial` with `fog: false`. Colors:
  - glove `'#7a4a24'`;
  - cuff `'#e8892b'`;
  - sleeve/forearm `'#3f6b8a'`.
- Hand timing:
  - punch total duration `HANDS.punchS = 0.25` s, peak at `HANDS.punchPeak = 0.08` s;
  - arm swing phase = `distance * 1.1` (rad).
- Impact durations:
  - ring `0.35` s;
  - sparks `0.5` s;
  - flash light `0.15` s;
  - punch camera jolt `0.15` s (vs `0.3` s for a miss).
- Comic words (exact): `['POW!', 'BAM!', 'TUM!', 'CRÁ!']`. The `#pow` element shows for `0.6` s.
- Voice:
  - male pt-BR voice → `rate 1.25`, `pitch 1.0`;
  - otherwise → `rate 1.35`, `pitch 1.35` (unchanged);
  - commands (`warn`) keep priority: milestone phrases are only spoken while no obstacle command is active.
- Phrases (exact):
  - `praise: ['Boa!', 'Isso aí, campeão!', 'Mandou muito!', 'Você é fera!', 'Show de bola!', 'Arrasou!']`
  - `punchPraise: ['Que golpe!', 'Pancada!', 'Na mosca!']`
  - `oops: 'Bora! Você consegue!'`
  - `start: 'Preparado? Vamos com tudo!'`
  - milestone every 100 m: `` `${m} metros! Continua assim!` ``
  - biome: `` `Bem-vindo: ${name}! Vamos com tudo!` ``
- No new npm dependencies and no new asset files.
- Commit messages are in Portuguese and end with the environment's attribution trailer.

---

### Task 1: Male energetic voice + motivational phrases

**Files:**
- Modify: `src/audio/voice.js`
- Test: `tests/voice.test.js`

**Interfaces:**
- Produces:
  - `PHRASES.praise` and `PHRASES.oops` (new values);
  - `PHRASES.punchPraise`, `PHRASES.start`;
  - `PHRASES.milestone(m)` and `PHRASES.biome(name)`, as functions;
  - `export function isMaleVoice(v)`: boolean;
  - `export function randomPunchPraise(rnd = Math.random)`;
  - `export function milestoneCrossed(prev, cur, every = 100)`: returns a number or `null`.
  - `pickVoice` now prefers male pt-BR voices.
  - `createVoice().say` uses rate 1.25 and pitch 1.0 for a male voice.

- [ ] **Step 1: Write the failing tests**

Append to `tests/voice.test.js`, and add `isMaleVoice, randomPunchPraise, milestoneCrossed` to its import from `../src/audio/voice.js`:
```js
describe('voz masculina', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it('reconhece vozes masculinas pt-BR pelo nome', () => {
    expect(isMaleVoice({ name: 'Microsoft Antonio Online (Natural) - Portuguese (Brazil)' })).toBe(true);
    expect(isMaleVoice({ name: 'Microsoft Daniel - Portuguese (Brazil)' })).toBe(true);
    expect(isMaleVoice({ name: 'Microsoft Donato Online (Natural)' })).toBe(true);
    expect(isMaleVoice({ name: 'Microsoft Maria - Portuguese (Brazil)' })).toBe(false);
    expect(isMaleVoice({ name: 'Google português do Brasil' })).toBe(false);
    expect(isMaleVoice(null)).toBe(false);
  });
  it('prefere masculina neural, depois masculina comum, sobre feminina neural', () => {
    const maria = { lang: 'pt-BR', name: 'Microsoft Maria - Portuguese (Brazil)' };
    const francisca = { lang: 'pt-BR', name: 'Microsoft Francisca Online (Natural)' };
    const daniel = { lang: 'pt-BR', name: 'Microsoft Daniel - Portuguese (Brazil)' };
    const antonio = { lang: 'pt-BR', name: 'Microsoft Antonio Online (Natural) - Portuguese (Brazil)' };
    expect(pickVoice([maria, francisca, daniel, antonio])).toBe(antonio);
    expect(pickVoice([maria, francisca, daniel])).toBe(daniel);
    expect(pickVoice([maria, francisca])).toBe(francisca);
  });
  it('voz masculina fala mais rápido sem afinar', () => {
    const daniel = { lang: 'pt-BR', name: 'Microsoft Daniel - Portuguese (Brazil)' };
    const s = fakeSynth([daniel]);
    createVoice(s).say('Pula!');
    vi.runAllTimers();
    expect(s.spoken[0].voice).toBe(daniel);
    expect(s.spoken[0].rate).toBe(1.25);
    expect(s.spoken[0].pitch).toBe(1);
  });
});

describe('frases motivacionais', () => {
  it('textos novos', () => {
    expect(PHRASES.praise).toEqual(['Boa!', 'Isso aí, campeão!', 'Mandou muito!', 'Você é fera!', 'Show de bola!', 'Arrasou!']);
    expect(PHRASES.oops).toBe('Bora! Você consegue!');
    expect(PHRASES.start).toBe('Preparado? Vamos com tudo!');
    expect(PHRASES.milestone(200)).toBe('200 metros! Continua assim!');
    expect(PHRASES.biome('Cânion')).toBe('Bem-vindo: Cânion! Vamos com tudo!');
  });
  it('elogio do soco', () => {
    expect(randomPunchPraise(() => 0)).toBe('Que golpe!');
    expect(randomPunchPraise(() => 0.99)).toBe('Na mosca!');
  });
  it('marco a cada 100 m', () => {
    expect(milestoneCrossed(99.5, 100.2)).toBe(100);
    expect(milestoneCrossed(150, 160)).toBeNull();
    expect(milestoneCrossed(199, 201)).toBe(200);
    expect(milestoneCrossed(0, 5)).toBeNull();
    expect(milestoneCrossed(40, 60, 50)).toBe(50);
  });
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run tests/voice.test.js`
Expected: FAIL. `isMaleVoice`, `randomPunchPraise` and `milestoneCrossed` are not exported, and the phrases differ.

- [ ] **Step 3: Implement in `src/audio/voice.js`**

In `PHRASES`:
- replace `praise` with `['Boa!', 'Isso aí, campeão!', 'Mandou muito!', 'Você é fera!', 'Show de bola!', 'Arrasou!']`;
- replace `oops` with `'Bora! Você consegue!'`;
- add these entries after `go`:
```js
  punchPraise: ['Que golpe!', 'Pancada!', 'Na mosca!'],
  start: 'Preparado? Vamos com tudo!',
  milestone: (m) => `${m} metros! Continua assim!`,
  biome: (name) => `Bem-vindo: ${name}! Vamos com tudo!`,
```

Add after `randomPraise`:
```js
export function randomPunchPraise(rnd = Math.random) {
  return PHRASES.punchPraise[Math.floor(rnd() * PHRASES.punchPraise.length)];
}

export function milestoneCrossed(prev, cur, every = 100) {
  const a = Math.floor(prev / every);
  const b = Math.floor(cur / every);
  return b > a && b > 0 ? b * every : null;
}

const MALE = /antonio|donato|fabio|daniel|humberto|julio|nicolau|valerio|ricardo/i;

export function isMaleVoice(v) {
  return !!v && MALE.test(v.name ?? '');
}
```

Replace `pickVoice` with:
```js
export function pickVoice(voices) {
  const isBR = (v) => v.lang?.toLowerCase().replace('_', '-') === 'pt-br';
  const br = voices.filter(isBR);
  const neural = (v) => /natural|online/i.test(v.name ?? '');
  return (
    br.find((v) => isMaleVoice(v) && neural(v)) ??
    br.find(isMaleVoice) ??
    br.find(neural) ??
    br.find((v) => /google/i.test(v.name ?? '')) ??
    br[0] ??
    voices.find((v) => v.lang?.toLowerCase().startsWith('pt')) ??
    null
  );
}
```

In `createVoice().say`, replace the `u.rate = 1.35;` and `u.pitch = 1.35;` lines with:
```js
      const male = isMaleVoice(voice);
      u.rate = male ? 1.25 : 1.35;
      u.pitch = male ? 1.0 : 1.35;
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run tests/voice.test.js`, then `npm test`.
Expected: all pass. The existing `randomPraise(() => 0.99)` test still returns `'Arrasou!'`, because it is still the last item. If another existing test asserts the old `oops` text, update it to the new value.

- [ ] **Step 5: Commit**

```bash
git add src/audio/voice.js tests/voice.test.js
git commit -m "feat: voz masculina mais enérgica e frases motivacionais"
```

---

### Task 2: First-person gloves (hands.js)

**Files:**
- Create: `src/world/hands.js`
- Test: `tests/hands.test.js`

**Interfaces:**
- Produces:
  - `export const HANDS = { punchS: 0.25, punchPeak: 0.08 }`
  - `export function punchCurve(t)`: returns 0..1. It is 0 outside `[0, punchS]`, rises linearly to 1 at `punchPeak`, and falls linearly to 0 at `punchS`.
  - `export function handPose(side, s)`: `side` is `-1` (left) or `1` (right). `s = { distance, speed, jumpY, duck, tilt, idleT, punchT, punchSide }`. Returns `{ x, y, z, rx, rz }` in camera space.
  - `export function createHands()`: returns `{ object, punch(), update(dt, s) }`.
    - `object` is a `THREE.Group` holding two children named `'hand-left'` and `'hand-right'`.
    - `punch()` starts a strike with the next glove. Sides alternate, and the first strike is right.
    - `update(dt, s)` advances the punch timer and applies `handPose` to both hands. Here `s` has no `punchT`/`punchSide`/`idleT`; the hands object keeps those itself.

- [ ] **Step 1: Write the failing tests**

Create `tests/hands.test.js`:
```js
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
});
```

- [ ] **Step 2: Run to verify fail**

Run: `npx vitest run tests/hands.test.js`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/world/hands.js`**

```js
import * as THREE from 'three';

export const HANDS = { punchS: 0.25, punchPeak: 0.08 };

const BASE = { x: 0.3, y: -0.34, z: -0.6 };
const PUNCH_TO = { x: 0.04, y: -0.16, z: -0.95 };
const SWING_Z = 0.1;
const SWING_Y = 0.03;

export function punchCurve(t) {
  if (!(t > 0) || t >= HANDS.punchS) return 0;
  if (t <= HANDS.punchPeak) return t / HANDS.punchPeak;
  return 1 - (t - HANDS.punchPeak) / (HANDS.punchS - HANDS.punchPeak);
}

export function handPose(side, s) {
  const k = Math.min((s.speed ?? 0) / 6, 1);
  const wave = Math.sin((s.distance ?? 0) * 1.1) * side;
  const duckK = Math.max(-1, Math.min(0, (s.duck ?? 0) / 0.7)); // -1..0
  let x = side * BASE.x * (1 + duckK * 0.25);
  let y = BASE.y + Math.abs(wave) * SWING_Y * k + (s.jumpY ?? 0) * 0.15 + duckK * 0.08 + Math.sin((s.idleT ?? 0) * 2) * 0.008;
  let z = BASE.z + wave * SWING_Z * k;
  let rx = -0.35 + wave * 0.25 * k;
  const rz = -(s.tilt ?? 0) * 0.5;
  if (s.punchSide === side) {
    const p = punchCurve(s.punchT);
    x += (side * PUNCH_TO.x - x) * p;
    y += (PUNCH_TO.y - y) * p;
    z += (PUNCH_TO.z - z) * p;
    rx += (0 - rx) * p;
  }
  return { x, y, z, rx, rz };
}

function buildHand(name) {
  const g = new THREE.Group();
  g.name = name;
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, fog: false });
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.42, 7), mat('#3f6b8a'));
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.z = 0.24;
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.06, 7), mat('#e8892b'));
  cuff.rotation.x = Math.PI / 2;
  cuff.position.z = 0.04;
  const glove = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.13), mat('#7a4a24'));
  glove.position.z = -0.05;
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.07), mat('#7a4a24'));
  thumb.position.set(0, 0.06, -0.03);
  g.add(sleeve, cuff, glove, thumb);
  return g;
}

export function createHands() {
  const object = new THREE.Group();
  const right = buildHand('hand-right');
  const left = buildHand('hand-left');
  thumbInward(right, 1);
  thumbInward(left, -1);
  object.add(right, left);
  let punchT = Infinity;
  let punchSide = -1;
  let idleT = 0;

  function thumbInward(hand, side) {
    hand.children[3].position.x = -side * 0.05;
  }

  function apply(hand, side, s) {
    const p = handPose(side, { ...s, idleT, punchT, punchSide });
    hand.position.set(p.x, p.y, p.z);
    hand.rotation.set(p.rx, 0, p.rz);
  }

  return {
    object,
    punch() {
      punchSide = -punchSide;
      punchT = 0;
    },
    update(dt, s) {
      punchT += dt;
      idleT += dt;
      apply(right, 1, s);
      apply(left, -1, s);
    },
  };
}
```
Note: the first `punch()` flips `punchSide` from -1 to 1, so the first strike is right, as the test expects. Before any punch, `punchT` is `Infinity`, so `punchCurve` returns 0 and the hands rest.

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run tests/hands.test.js`, then `npm test`.
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/world/hands.js tests/hands.test.js
git commit -m "feat: luvas em primeira pessoa com balanço, pulo, agachar e soco"
```

---

### Task 3: Punch impact, POW text and thump sound

**Files:**
- Create: `src/world/impact.js`
- Modify: `src/ui/hud.js` (add `powWord` and `pow()`)
- Modify: `src/audio/sfx.js` (add `punch` recipe)
- Modify: `index.html` (add the `#pow` element)
- Modify: `src/style.css` (`#pow` styles)
- Test: `tests/impact.test.js`, `tests/hud.test.js`

**Interfaces:**
- Produces:
  - `export const IMPACT = { ringS: 0.35, sparkS: 0.5, flashS: 0.15 }`
  - `export function createImpact()`: returns `{ object, spawn(x, y, z), update(dt), active() }`. `object` is a `THREE.Group` added to the scene. `active()` returns the number of live effects.
  - `export const POW_WORDS = ['POW!', 'BAM!', 'TUM!', 'CRÁ!']` and `export function powWord(rnd = Math.random)` in `src/ui/hud.js`
  - `hud.pow()`: shows a random word in `#pow` for 0.6 s.
  - `sfx.play('punch')`

- [ ] **Step 1: Write the failing tests**

Create `tests/impact.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { IMPACT, createImpact } from '../src/world/impact.js';

describe('impacto do soco', () => {
  it('cria anel, faíscas e clarão no ponto e some depois', () => {
    expect(IMPACT).toEqual({ ringS: 0.35, sparkS: 0.5, flashS: 0.15 });
    const fx = createImpact();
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
    expect(fx.object.children.length).toBe(0);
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
```

Append to `tests/hud.test.js`, and add `powWord, POW_WORDS` to its import from `../src/ui/hud.js`:
```js
describe('powWord', () => {
  it('sorteia uma onomatopeia de quadrinho', () => {
    expect(POW_WORDS).toEqual(['POW!', 'BAM!', 'TUM!', 'CRÁ!']);
    expect(powWord(() => 0)).toBe('POW!');
    expect(powWord(() => 0.99)).toBe('CRÁ!');
  });
});
```

- [ ] **Step 2: Run to verify fail**

Run: `npx vitest run tests/impact.test.js tests/hud.test.js`
Expected: FAIL (module/exports missing).

- [ ] **Step 3: Implement `src/world/impact.js`**

```js
import * as THREE from 'three';

export const IMPACT = { ringS: 0.35, sparkS: 0.5, flashS: 0.15 };
const SPARKS = 24;
const LIFE = Math.max(IMPACT.ringS, IMPACT.sparkS);

export function createImpact() {
  const object = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(0.35, 0.5, 32);
  const live = [];

  function spawn(x, y, z) {
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: '#ffa53a', transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    );
    ring.name = 'impact-ring';
    ring.position.set(x, y, z);

    const pos = new Float32Array(SPARKS * 3);
    const vel = new Float32Array(SPARKS * 3);
    for (let i = 0; i < SPARKS; i++) {
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 4;
      vel[i * 3] = Math.cos(a) * sp;
      vel[i * 3 + 1] = Math.sin(a) * sp + 2;
      vel[i * 3 + 2] = 1 + Math.random() * 3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const sparks = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: '#ffe066', size: 0.12, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    );
    sparks.name = 'impact-sparks';
    sparks.frustumCulled = false;

    const flash = new THREE.PointLight('#ffffff', 30, 10);
    flash.name = 'impact-flash';
    flash.position.set(x, y + 0.3, z + 1);

    object.add(ring, sparks, flash);
    live.push({ t: 0, ring, sparks, vel, flash });
  }

  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const e = live[i];
      e.t += dt;
      const r = Math.min(1, e.t / IMPACT.ringS);
      e.ring.scale.setScalar(1 + r * 5);
      e.ring.material.opacity = 1 - r;
      const s = Math.min(1, e.t / IMPACT.sparkS);
      const p = e.sparks.geometry.attributes.position.array;
      for (let j = 0; j < SPARKS; j++) {
        e.vel[j * 3 + 1] -= 14 * dt;
        p[j * 3] += e.vel[j * 3] * dt;
        p[j * 3 + 1] += e.vel[j * 3 + 1] * dt;
        p[j * 3 + 2] += e.vel[j * 3 + 2] * dt;
      }
      e.sparks.geometry.attributes.position.needsUpdate = true;
      e.sparks.material.opacity = 1 - s;
      e.flash.intensity = e.t < IMPACT.flashS ? 30 * (1 - e.t / IMPACT.flashS) : 0;
      if (e.t >= LIFE) {
        object.remove(e.ring, e.sparks, e.flash);
        e.ring.material.dispose();
        e.sparks.geometry.dispose();
        e.sparks.material.dispose();
        e.flash.dispose?.();
        live.splice(i, 1);
      }
    }
  }

  return { object, spawn, update, active: () => live.length };
}
```

- [ ] **Step 4: Implement the HUD, sound, markup and styles**

`src/ui/hud.js`:

1. Add after the `LANE_HINT` constant:
```js
export const POW_WORDS = ['POW!', 'BAM!', 'TUM!', 'CRÁ!'];

export function powWord(rnd = Math.random) {
  return POW_WORDS[Math.floor(rnd() * POW_WORDS.length)];
}
```
2. Inside `createHud`, add `let powTimer = null;` next to `let bannerTimer = null;`.
3. Add this method after `flash()`:
```js
    pow() {
      const el = $('pow');
      el.textContent = powWord();
      el.style.setProperty('--rot', `${Math.round(Math.random() * 24 - 12)}deg`);
      el.classList.remove('on');
      void el.offsetWidth; // reinicia a animação
      el.classList.add('on');
      clearTimeout(powTimer);
      powTimer = setTimeout(() => el.classList.remove('on'), 600);
    },
```

`src/audio/sfx.js`: add to `RECIPES`:
```js
    punch: () => { tone(95, 0.2, 'sine', 0, 0.55); tone(55, 0.28, 'triangle', 0, 0.45); tone(1400, 0.04, 'square', 0, 0.07); },
```

`index.html`: add right after the `<div id="flash"></div>` line (find it with grep):
```html
    <div id="pow"></div>
```

`src/style.css`: append:
```css
#pow { position: fixed; top: 30%; left: 0; right: 0; text-align: center; pointer-events: none; opacity: 0;
  font: 900 110px/1 'Arial Black', Impact, sans-serif; color: #ffe14d; -webkit-text-stroke: 6px #1a1a1a;
  paint-order: stroke fill; text-shadow: 8px 8px 0 #e8452b; }
#pow.on { animation: pow 0.6s ease-out forwards; }
@keyframes pow {
  0% { opacity: 0; transform: rotate(var(--rot, 0deg)) scale(0.3); }
  18% { opacity: 1; transform: rotate(var(--rot, 0deg)) scale(1.15); }
  70% { opacity: 1; transform: rotate(var(--rot, 0deg)) scale(1); }
  100% { opacity: 0; transform: rotate(var(--rot, 0deg)) scale(1.05); }
}
```

- [ ] **Step 5: Run to verify pass**

Run: `npx vitest run tests/impact.test.js tests/hud.test.js`, then `npm test` and `npm run build`.
Expected: all pass; build OK.

- [ ] **Step 6: Commit**

```bash
git add src/world/impact.js src/ui/hud.js src/audio/sfx.js index.html src/style.css tests/impact.test.js tests/hud.test.js
git commit -m "feat: impacto do soco com anel, faíscas, clarão, POW e pancada"
```

---

### Task 4: Wire hands, impact and new voice into the game

**Files:**
- Modify: `src/world/scene.js`
- Modify: `src/main.js`

**Interfaces:**
- Consumes:
  - `createHands()` from Task 2 (`object`, `punch()`, `update(dt, s)`);
  - `createImpact()` from Task 3 (`object`, `spawn(x, y, z)`, `update(dt)`);
  - `hud.pow()`, `sfx.play('punch')`;
  - from Task 1: `PHRASES.start`, `PHRASES.milestone`, `PHRASES.biome`, `randomPunchPraise`, `milestoneCrossed`.

- [ ] **Step 1: scene.js — hands on the camera**

- Import `createHands` from `./hands.js` and `createImpact` from `./impact.js`.
- After `camera.add(wind);`, add:
```js
  const hands = createHands();
  camera.add(hands.object);
  const impact = createImpact();
  scene.add(impact.object);
  let shakeMax = 0.3;
```
- In `shake()`, set both `shakeT = 0.3;` and `shakeMax = 0.3;`.
- In the shake block of `sync`, replace `(Math.max(shakeT, 0) / 0.3) * 0.16` with `(Math.max(shakeT, 0) / shakeMax) * 0.16`.
- In `sync`, where a burst is created for a punch hit (the `if (!bursts.has(o.id) && !burstDone.has(o.id)) bursts.set(...)` line), turn it into a block. The burst still starts, plus the impact spawns at the obstacle and the camera jolts:
```js
          if (!bursts.has(o.id) && !burstDone.has(o.id)) {
            bursts.set(o.id, createBurst(m));
            impact.spawn(m.position.x, 1.0, m.position.z + 0.6);
            shakeT = 0.15;
            shakeMax = 0.15;
          }
```
- In `sync`, right after `if (input.jump) cam.jumpT = 0;`, add `if (input.punch) hands.punch();`.
- After the `camera.position.set(cam.x, EYE + jumpY + cam.duck + bob, 0);` line (before the shake block), add:
```js
      hands.update(dt, {
        distance: game.distance,
        speed: game.speed,
        jumpY,
        duck: cam.duck,
        tilt: Math.max(-0.3, Math.min(0.3, (input.lane * W - cam.x) * 0.15)),
      });
      impact.update(dt);
```
- In `reset(biome)`, also clear running effects: call `impact.update(10);`. That ages every live effect past its life, so each one removes itself.

- [ ] **Step 2: main.js — sounds, POW, voice**

- Change the voice import to also bring in `randomPunchPraise` and `milestoneCrossed`.
- `startGame()`: after `music.play(biomeAt(0).music);`, add `voice.say(PHRASES.start);` and `app.lastMeters = 0;`.
- `handleEvent` `case 'hit'`. Replace the case body so punches get the heavy thump, POW and punch praise:
```js
    case 'hit':
      if (ev.obstacle.type === 'punch') {
        sfx.play('punch');
        hud.pow();
        voice.say(randomPunchPraise());
        music.duck();
      } else {
        sfx.play('hit');
        if (Math.random() < 0.5) { voice.say(randomPraise()); music.duck(); }
      }
      break;
```
- `case 'biomeChanged'`: replace `` voice.say(`Bem-vindo: ${b.name}!`); `` with `voice.say(PHRASES.biome(b.name));`.
- `tickGame`: after `hud.setCommand(active ?? null, …)`, add the milestone voice. It speaks only when no command is active, so commands keep priority:
```js
  const mark = milestoneCrossed(app.lastMeters ?? 0, g.distance);
  app.lastMeters = g.distance;
  if (mark && !active) { voice.say(PHRASES.milestone(mark)); music.duck(); }
```
- Tutorial, `handleTutorialEvent` `case 'hit'`: when the station is `punch`, play `sfx.play('punch')` and `hud.pow()` instead of `sfx.play('hit')`. Keep the existing praise and voice logic otherwise. Concretely, replace `sfx.play('hit');` in that case with:
```js
      if (ev.station.id === 'punch') { sfx.play('punch'); hud.pow(); } else sfx.play('hit');
```

- [ ] **Step 3: Verify**

Run: `npm test` (all pass) and `npm run build` (OK).

- [ ] **Step 4: Commit**

```bash
git add src/world/scene.js src/main.js
git commit -m "feat: liga luvas, impacto do soco e voz motivacional ao jogo"
```

---

### Task 5: Controller browser check

Not an implementer task. In keyboard mode, check that:
- the gloves are visible in the bottom corners and swing while running;
- F punches with alternating gloves;
- punching the punch obstacle shows ring/sparks/flash, POW and a camera jolt;
- jump raises the hands and duck lowers them;
- the tutorial punch station shows the effects;
- `pickVoice` chooses Daniel on this machine;
- there are no console errors.
