# Aventura Corporal — Runner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir um jogo web 3D em primeira pessoa, controlado pelo corpo via webcam (MediaPipe Pose), em que o jogador atravessa 4 biomas desviando de obstáculos com pulo, agacho, troca de faixa e soco, até perder 3 vidas.

**Architecture:** Fluxo unidirecional `webcam → tracker → gestures → rules → world + hud + sfx`. `gestures.js`, `rules.js`, `spawner.js`, `records.js` e `keyboard.js` são lógica pura testada com Vitest; `scene.js`/`obstacles.js` (Three.js) e `hud.js` (DOM) apenas desenham o estado. Biomas são módulos de dados.

**Tech Stack:** Vite, JavaScript puro (ES modules), `three`, `@mediapipe/tasks-vision` (PoseLandmarker), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-20-aventura-corporal-runner-design.md`

## Global Constraints

- JavaScript puro, sem TypeScript e sem framework de UI.
- Todos os textos visíveis ao jogador em português do Brasil.
- Navegadores-alvo: Chrome e Edge recentes; roda em `localhost` via `npm run dev`.
- Nenhum arquivo de modelo 3D externo: todo o 3D é low-poly gerado por código.
- Único asset externo: o modelo `pose_landmarker_lite.task` do MediaPipe (URL do Google Storage) e o WASM do `@mediapipe/tasks-vision`, servido localmente de `public/mediapipe/wasm`.
- Todos os limites de detecção e parâmetros de jogo ficam em `src/config.js`.
- Formato da entrada por frame (gestures e teclado): `{ lane: -1|0|1, ducking: boolean, jump: boolean, punch: boolean, cadence: number, bodyVisible: boolean }`.
- 3 vidas, máximo 3; +1 vida por bioma concluído; 2 s de invulnerabilidade após erro; bioma = 500 m.
- Recorde salvo em `localStorage`, separado por dificuldade (`easy`, `hard`).
- Comandos de shell abaixo funcionam em PowerShell (Windows).

## Mapa de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `package.json`, `.gitignore`, `scripts/copy-wasm.mjs` | projeto, dependências, cópia do WASM do MediaPipe |
| `index.html`, `src/style.css` | estrutura do HUD e das telas; estilos |
| `src/config.js` | todos os parâmetros ajustáveis |
| `src/game/spawner.js` | RNG com semente e geração de obstáculos |
| `src/game/rules.js` | estado e passo da partida |
| `src/game/records.js` | recorde em `localStorage` |
| `src/pose/gestures.js` | landmarks → entrada do jogador |
| `src/pose/camera.js` | webcam e mensagens de erro |
| `src/pose/tracker.js` | PoseLandmarker |
| `src/input/keyboard.js` | teclado → entrada do jogador |
| `src/biomes/*.js` | dados dos 4 biomas e `biomeAt()` |
| `src/world/obstacles.js` | construtores low-poly de obstáculos e objetos de cenário |
| `src/world/scene.js` | renderer, câmera, pista, sincronização com o estado |
| `src/ui/hud.js` | HUD, telas, esqueleto na miniatura |
| `src/audio/sfx.js` | efeitos sonoros sintetizados |
| `src/main.js` | orquestração: fases, loop, eventos |
| `tests/*.test.js`, `tests/helpers/pose.js` | testes Vitest |

---

### Task 1: Projeto Vite, dependências e configuração

**Files:**
- Create: `package.json`, `.gitignore`, `scripts/copy-wasm.mjs`, `index.html` (temporário), `src/main.js` (temporário), `src/config.js`
- Test: `tests/config.test.js`

**Interfaces:**
- Produces: `GESTURE`, `GAME`, `CALIBRATION_MS`, `POSE_INTERVAL_MS` exportados de `src/config.js` (valores abaixo); scripts `npm run dev|build|test`.

- [ ] **Step 1: Criar `package.json`**

```json
{
  "name": "aventura-corporal",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "postinstall": "node scripts/copy-wasm.mjs"
  }
}
```

- [ ] **Step 2: Criar `scripts/copy-wasm.mjs` e `.gitignore`**

`scripts/copy-wasm.mjs`:
```js
import { cpSync, existsSync } from 'node:fs';

const src = 'node_modules/@mediapipe/tasks-vision/wasm';
if (existsSync(src)) {
  cpSync(src, 'public/mediapipe/wasm', { recursive: true });
  console.log('WASM do MediaPipe copiado para public/mediapipe/wasm');
}
```

`.gitignore`:
```
node_modules/
dist/
public/mediapipe/
```

- [ ] **Step 3: Instalar dependências**

Run:
```powershell
npm install three @mediapipe/tasks-vision
npm install -D vite vitest
node scripts/copy-wasm.mjs
```
Expected: instalação sem erros; `public/mediapipe/wasm` contém arquivos `.wasm` e `.js` (confira com `ls public/mediapipe/wasm`).

- [ ] **Step 4: Escrever o teste de configuração**

`tests/config.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { GESTURE, GAME, CALIBRATION_MS, POSE_INTERVAL_MS } from '../src/config.js';

describe('config', () => {
  it('define os dois modos com aviso mínimo menor que o inicial', () => {
    for (const mode of ['easy', 'hard']) {
      const m = GAME.modes[mode];
      expect(m.minWarn).toBeLessThanOrEqual(m.warn);
      expect(m.minGap).toBeLessThanOrEqual(m.gap);
    }
  });
  it('usa os valores de regra da especificação', () => {
    expect(GAME.maxLives).toBe(3);
    expect(GAME.biomeLength).toBe(500);
    expect(GAME.invulnerableS).toBe(2);
    expect(GAME.jumpWindowS).toBe(0.4);
    expect(GAME.modes.easy.warn).toBe(2.0);
    expect(GAME.modes.hard.warn).toBe(1.2);
    expect(GAME.modes.easy.minWarn).toBe(1.4);
    expect(GAME.modes.hard.minWarn).toBe(0.8);
    expect(CALIBRATION_MS).toBe(3000);
    expect(POSE_INTERVAL_MS).toBe(33);
  });
  it('usa os limites iniciais de detecção', () => {
    expect(GESTURE.jumpRise).toBe(0.15);
    expect(GESTURE.duckDrop).toBe(0.3);
    expect(GESTURE.laneOffset).toBe(0.6);
    expect(GESTURE.punchElbowDeg).toBe(150);
  });
});
```

- [ ] **Step 5: Rodar o teste e ver falhar**

Run: `npm test -- tests/config.test.js`
Expected: FAIL — não encontra `../src/config.js`.

- [ ] **Step 6: Criar `src/config.js`**

```js
// Todos os parâmetros ajustáveis do jogo. Distâncias de gesto em
// "tamanhos de tronco" (torso) ou "larguras de ombro" (shoulderW).
export const GESTURE = {
  smoothingAlpha: 0.5,      // 1 = sem suavização
  visibilityMin: 0.5,
  lostMs: 300,
  jumpRise: 0.15,           // torso
  jumpCooldownMs: 600,
  duckDrop: 0.3,            // torso
  laneOffset: 0.6,          // shoulderW
  laneHysteresis: 0.15,     // shoulderW
  punchMode: 'forward',     // 'forward' | 'up' (plano B)
  punchZSpeed: 3,           // torso por segundo em direção à câmera
  punchElbowDeg: 150,
  punchUpMargin: 0.2,       // torso acima do nariz (modo 'up')
  punchCooldownMs: 400,
  kneeLift: 0.25,           // torso
  cadenceWindowMs: 2000,
  mirror: true,
};

export const GAME = {
  laneWidth: 2.2,           // metros
  biomeLength: 500,
  biomeSafeStart: 40,       // sem obstáculos nos primeiros 40 m de um bioma
  biomeSafeEnd: 15,         // nem nos últimos 15 m
  spawnAhead: 150,
  maxLives: 3,
  invulnerableS: 2,
  jumpWindowS: 0.4,
  stepUp: 0.1,              // +10% velocidade / −10% aviso por bioma
  hardAccel: 2,             // resposta da velocidade à cadência (1/s)
  modes: {
    easy: { speed: 6, warn: 2.0, minWarn: 1.4, gap: 45, minGap: 30 },
    hard: { speed: 9, warn: 1.2, minWarn: 0.8, gap: 30, minGap: 18, maxCadence: 2.5 },
  },
};

export const CALIBRATION_MS = 3000;
export const POSE_INTERVAL_MS = 33;
```

- [ ] **Step 7: Rodar o teste e ver passar**

Run: `npm test -- tests/config.test.js`
Expected: PASS (3 testes).

- [ ] **Step 8: `index.html` e `src/main.js` temporários e build**

`index.html`:
```html
<!doctype html>
<html lang="pt-BR">
  <head><meta charset="UTF-8" /><title>Aventura Corporal</title></head>
  <body><script type="module" src="/src/main.js"></script></body>
</html>
```

`src/main.js`:
```js
document.body.textContent = 'Aventura Corporal — em construção';
```

Run: `npm run build`
Expected: build conclui e gera `dist/`.

- [ ] **Step 9: Commit**

```powershell
git add package.json package-lock.json .gitignore scripts index.html src tests
git commit -m "chore: projeto Vite com three, MediaPipe, Vitest e config"
```

---

### Task 2: Spawner de obstáculos com semente

**Files:**
- Create: `src/game/spawner.js`
- Test: `tests/spawner.test.js`

**Interfaces:**
- Consumes: `GAME` de `src/config.js` (`biomeLength`, `biomeSafeStart`, `biomeSafeEnd`).
- Produces:
  - `mulberry32(seed: number) → () => number` (0 ≤ x < 1)
  - `OBSTACLE_TYPES = ['jump','duck','lane','punch']`, `LANES = [-1,0,1]`
  - `createSpawner({ seed?, cfg? }) → { next(after: number, gap: number) → Obstacle }`
  - `Obstacle = { id: number, type: 'jump'|'duck'|'lane'|'punch', at: number (metros), blocked: number[] }` (`blocked` vazio exceto em `lane`)

- [ ] **Step 1: Escrever os testes**

`tests/spawner.test.js`:
```js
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
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- tests/spawner.test.js`
Expected: FAIL — módulo `src/game/spawner.js` não existe.

- [ ] **Step 3: Implementar `src/game/spawner.js`**

```js
import { GAME } from '../config.js';

export const OBSTACLE_TYPES = ['jump', 'duck', 'lane', 'punch'];
export const LANES = [-1, 0, 1];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSpawner({ seed = Date.now(), cfg = GAME } = {}) {
  const rng = mulberry32(seed);
  let nextId = 1;

  function placeAt(at) {
    const L = cfg.biomeLength;
    const within = at % L;
    if (within < cfg.biomeSafeStart) return Math.floor(at / L) * L + cfg.biomeSafeStart;
    if (within > L - cfg.biomeSafeEnd) return (Math.floor(at / L) + 1) * L + cfg.biomeSafeStart;
    return at;
  }

  function pickBlocked() {
    const lanes = [...LANES];
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }
    const count = rng() < 0.5 ? 1 : 2;
    return lanes.slice(0, count).sort((a, b) => a - b);
  }

  return {
    next(after, gap) {
      const at = placeAt(after + gap * (1 + rng() * 0.5));
      const type = OBSTACLE_TYPES[Math.floor(rng() * OBSTACLE_TYPES.length)];
      const blocked = type === 'lane' ? pickBlocked() : [];
      return { id: nextId++, type, at, blocked };
    },
  };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test -- tests/spawner.test.js`
Expected: PASS (7 testes).

- [ ] **Step 5: Commit**

```powershell
git add src/game/spawner.js tests/spawner.test.js
git commit -m "feat: spawner de obstáculos com semente"
```

---

### Task 3: Regras da partida e recorde

**Files:**
- Create: `src/game/rules.js`, `src/game/records.js`
- Test: `tests/rules.test.js`, `tests/records.test.js`

**Interfaces:**
- Consumes: `GAME` (config); `createSpawner` (Task 2) e o formato `Obstacle`.
- Produces:
  - `levelParams(difficulty: 'easy'|'hard', level: number, cfg?) → { speed, warn, gap }`
  - `createGame({ difficulty, seed?, cfg?, spawner? }) → Game`
  - `Game = { cfg, difficulty, spawner, time, distance, speed, lives, biomeIndex, obstacles: GameObstacle[], lastSpawnAt, lastJumpAt, invulnerableUntil, over }`
  - `GameObstacle = Obstacle & { warned: boolean, resolved: boolean, result: null|'hit'|'miss'|'shielded', hint: -1|0|1, arrivedAt: number|null }`
  - `step(game, input, dt: segundos) → Event[]`, onde `Event` é um de:
    `{type:'warn', obstacle}`, `{type:'hit', obstacle}`, `{type:'miss', obstacle, lives}`, `{type:'shielded', obstacle}`, `{type:'biomeChanged', biomeIndex}`, `{type:'lifeGained', lives}`, `{type:'gameOver', distance}`
  - `loadRecord(difficulty, storage?) → number`, `saveRecord(difficulty, meters, storage?) → boolean` (true = novo recorde)

- [ ] **Step 1: Escrever os testes de regras**

`tests/rules.test.js`:
```js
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
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- tests/rules.test.js`
Expected: FAIL — módulo `src/game/rules.js` não existe.

- [ ] **Step 3: Implementar `src/game/rules.js`**

```js
import { GAME } from '../config.js';
import { createSpawner } from './spawner.js';

export function levelParams(difficulty, level, cfg = GAME) {
  const m = cfg.modes[difficulty];
  return {
    speed: m.speed * (1 + cfg.stepUp * level),
    warn: Math.max(m.minWarn, m.warn * Math.pow(1 - cfg.stepUp, level)),
    gap: Math.max(m.minGap, m.gap * (1 - cfg.stepUp * level)),
  };
}

export function createGame({ difficulty = 'easy', seed, cfg = GAME, spawner } = {}) {
  return {
    cfg,
    difficulty,
    spawner: spawner ?? createSpawner({ seed, cfg }),
    time: 0,
    distance: 0,
    speed: 0,
    lives: cfg.maxLives,
    biomeIndex: 0,
    obstacles: [],
    lastSpawnAt: 0,
    lastJumpAt: -Infinity,
    invulnerableUntil: -Infinity,
    over: false,
  };
}

function nearestFreeDir(lane, blocked) {
  if (!blocked.includes(lane)) return 0;
  for (const d of [1, 2]) {
    for (const s of [-1, 1]) {
      const l = lane + s * d;
      if (l >= -1 && l <= 1 && !blocked.includes(l)) return s;
    }
  }
  return 0;
}

function resolve(g, o, ok, events) {
  o.resolved = true;
  if (ok) {
    o.result = 'hit';
    events.push({ type: 'hit', obstacle: o });
    return;
  }
  if (g.time < g.invulnerableUntil) {
    o.result = 'shielded';
    events.push({ type: 'shielded', obstacle: o });
    return;
  }
  o.result = 'miss';
  g.lives -= 1;
  g.invulnerableUntil = g.time + g.cfg.invulnerableS;
  events.push({ type: 'miss', obstacle: o, lives: g.lives });
  if (g.lives <= 0) {
    g.over = true;
    events.push({ type: 'gameOver', distance: g.distance });
  }
}

export function step(g, input, dt) {
  const events = [];
  if (g.over) return events;
  const { cfg } = g;

  g.time += dt;
  if (input.jump) g.lastJumpAt = g.time;

  // Velocidade e distância
  const cur = levelParams(g.difficulty, g.biomeIndex, cfg);
  if (g.difficulty === 'easy') {
    g.speed = cur.speed;
  } else {
    const target = Math.min(input.cadence / cfg.modes.hard.maxCadence, 1) * cur.speed;
    g.speed += (target - g.speed) * Math.min(1, dt * cfg.hardAccel);
  }
  g.distance += g.speed * dt;

  // Troca de bioma
  const biome = Math.floor(g.distance / cfg.biomeLength);
  if (biome > g.biomeIndex) {
    g.biomeIndex = biome;
    events.push({ type: 'biomeChanged', biomeIndex: biome });
    if (g.lives < cfg.maxLives) {
      g.lives += 1;
      events.push({ type: 'lifeGained', lives: g.lives });
    }
  }

  // Geração de obstáculos à frente
  const p = levelParams(g.difficulty, g.biomeIndex, cfg);
  while (g.lastSpawnAt < g.distance + cfg.spawnAhead) {
    const o = g.spawner.next(g.lastSpawnAt, p.gap);
    Object.assign(o, { warned: false, resolved: false, result: null, hint: 0, arrivedAt: null });
    g.obstacles.push(o);
    g.lastSpawnAt = o.at;
  }

  // Aviso: só o próximo obstáculo pendente
  const next = g.obstacles.find((o) => !o.resolved);
  if (next && !next.warned && next.at - g.distance <= p.warn * p.speed) {
    next.warned = true;
    if (next.type === 'lane') next.hint = nearestFreeDir(input.lane, next.blocked);
    events.push({ type: 'warn', obstacle: next });
  }

  // Soco durante o aviso
  const active = g.obstacles.find((o) => o.warned && !o.resolved);
  if (input.punch && active && active.type === 'punch') resolve(g, active, true, events);

  // Chegada dos obstáculos
  for (const o of g.obstacles) {
    if (g.over) break;
    if (o.resolved || o.at > g.distance) continue;
    if (o.arrivedAt === null) o.arrivedAt = g.time;
    let ok = null;
    if (o.type === 'jump') {
      if (g.lastJumpAt >= o.arrivedAt - cfg.jumpWindowS) ok = true;
      else if (g.time - o.arrivedAt > cfg.jumpWindowS) ok = false;
    } else if (o.type === 'duck') ok = !!input.ducking;
    else if (o.type === 'lane') ok = !o.blocked.includes(input.lane);
    else ok = false; // soco não dado a tempo
    if (ok !== null) resolve(g, o, ok, events);
  }

  g.obstacles = g.obstacles.filter((o) => !(o.resolved && o.at < g.distance - 30));
  return events;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test -- tests/rules.test.js`
Expected: PASS (17 testes).

- [ ] **Step 5: Escrever o teste de recorde**

`tests/records.test.js`:
```js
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
});
```

- [ ] **Step 6: Rodar e ver falhar**

Run: `npm test -- tests/records.test.js`
Expected: FAIL — módulo `src/game/records.js` não existe.

- [ ] **Step 7: Implementar `src/game/records.js`**

```js
const key = (difficulty) => `aventura-corporal:recorde:${difficulty}`;

export function loadRecord(difficulty, storage = globalThis.localStorage) {
  const v = Number(storage?.getItem(key(difficulty)));
  return Number.isFinite(v) ? v : 0;
}

export function saveRecord(difficulty, meters, storage = globalThis.localStorage) {
  const value = Math.floor(meters);
  if (value <= loadRecord(difficulty, storage)) return false;
  storage.setItem(key(difficulty), String(value));
  return true;
}
```

- [ ] **Step 8: Rodar todos os testes**

Run: `npm test`
Expected: PASS em config, spawner, rules e records.

- [ ] **Step 9: Commit**

```powershell
git add src/game tests/rules.test.js tests/records.test.js
git commit -m "feat: regras da partida (vidas, biomas, dificuldade) e recorde"
```

---

### Task 4: Detector de gestos — calibração, pulo, agacho, faixa e visibilidade

**Files:**
- Create: `src/pose/gestures.js`, `tests/helpers/pose.js`
- Test: `tests/gestures.test.js`

**Interfaces:**
- Consumes: `GESTURE` (config).
- Produces:
  - `LM` (índices dos landmarks), `angleDeg(a, b, c) → graus` (ângulo em `b`, usa x, y, z)
  - `createGestureDetector(overrides?) → Detector`
  - `Detector = { calibrated: boolean (getter), isVisible(lms) → boolean, addCalibrationFrame(lms), finishCalibration() → boolean, update(lms|null, tMs) → Input }`
  - `lms` = array de 33 `{ x, y, z, visibility }` normalizados (y para baixo), como o MediaPipe entrega.
  - Nesta task, `punch` sempre `false` e `cadence` sempre `0` (implementados na Task 5).

- [ ] **Step 1: Criar o helper de poses sintéticas**

`tests/helpers/pose.js`:
```js
// Pose neutra: tronco (ombros→quadril) = 0,25; largura de ombros = 0,1.
const BASE = {
  0: [0.5, 0.2],
  11: [0.45, 0.3], 12: [0.55, 0.3],
  13: [0.43, 0.4], 14: [0.57, 0.4],
  15: [0.43, 0.5], 16: [0.57, 0.5],
  23: [0.47, 0.55], 24: [0.53, 0.55],
  25: [0.47, 0.72], 26: [0.53, 0.72],
  27: [0.47, 0.9], 28: [0.53, 0.9],
};

export const ALL = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
export const UPPER = [0, 11, 12, 13, 14, 15, 16];

export function neutralPose() {
  return Array.from({ length: 33 }, (_, i) => {
    const [x, y] = BASE[i] ?? [0.5, 0.5];
    return { x, y, z: 0, visibility: 1 };
  });
}

export function move(lms, indices, { dx = 0, dy = 0, dz = 0 } = {}) {
  const out = lms.map((p) => ({ ...p }));
  for (const i of indices) {
    out[i].x += dx;
    out[i].y += dy;
    out[i].z += dz;
  }
  return out;
}

export function hidden() {
  return neutralPose().map((p) => ({ ...p, visibility: 0.1 }));
}

export function calibrated(createGestureDetector, overrides = {}) {
  const d = createGestureDetector({ smoothingAlpha: 1, ...overrides });
  for (let i = 0; i < 10; i++) d.addCalibrationFrame(neutralPose());
  d.finishCalibration();
  return d;
}
```

- [ ] **Step 2: Escrever os testes**

`tests/gestures.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { createGestureDetector, angleDeg } from '../src/pose/gestures.js';
import { neutralPose, move, hidden, calibrated, ALL, UPPER } from './helpers/pose.js';

const N = neutralPose();

describe('calibração', () => {
  it('falha com menos de 5 quadros visíveis', () => {
    const d = createGestureDetector();
    d.addCalibrationFrame(N);
    d.addCalibrationFrame(hidden());
    expect(d.finishCalibration()).toBe(false);
    expect(d.calibrated).toBe(false);
  });
  it('fica calibrado com quadros suficientes', () => {
    expect(calibrated(createGestureDetector).calibrated).toBe(true);
  });
  it('update sem calibração lança erro', () => {
    expect(() => createGestureDetector().update(N, 0)).toThrow();
  });
});

describe('angleDeg', () => {
  it('mede 90° e 180°', () => {
    expect(angleDeg({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90);
    expect(angleDeg({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(180);
  });
});

describe('pulo', () => {
  it('dispara uma vez por pulo e respeita o intervalo mínimo', () => {
    const d = calibrated(createGestureDetector);
    const up = move(N, ALL, { dy: -0.05 });
    expect(d.update(N, 0).jump).toBe(false);
    expect(d.update(up, 33).jump).toBe(true);
    expect(d.update(up, 66).jump).toBe(false);
    d.update(N, 100);
    expect(d.update(up, 200).jump).toBe(false); // 167 ms < 600 ms
    d.update(N, 400);
    expect(d.update(up, 700).jump).toBe(true);
  });
  it('erguer só o tronco não é pulo', () => {
    const d = calibrated(createGestureDetector);
    d.update(N, 0);
    expect(d.update(move(N, [...UPPER, 23, 24], { dy: -0.05 }), 33).jump).toBe(false);
  });
});

describe('agacho', () => {
  it('cabeça e quadril abaixados = agachado', () => {
    const d = calibrated(createGestureDetector);
    d.update(N, 0);
    expect(d.update(move(N, [...UPPER, 23, 24], { dy: 0.08 }), 33).ducking).toBe(true);
    expect(d.update(N, 66).ducking).toBe(false);
  });
  it('inclinar o tronco não é agacho', () => {
    const d = calibrated(createGestureDetector);
    d.update(N, 0);
    const lean = d.update(move(N, UPPER, { dy: 0.1 }), 33);
    expect(lean.ducking).toBe(false);
    expect(lean.jump).toBe(false);
  });
});

describe('faixa (imagem espelhada)', () => {
  it('troca de faixa com histerese', () => {
    const d = calibrated(createGestureDetector);
    expect(d.update(N, 0).lane).toBe(0);
    // x da imagem diminui = jogador foi para a própria direita
    expect(d.update(move(N, ALL, { dx: -0.07 }), 33).lane).toBe(1);
    expect(d.update(move(N, ALL, { dx: -0.05 }), 66).lane).toBe(1); // 0,5 > 0,45: mantém
    expect(d.update(move(N, ALL, { dx: -0.04 }), 99).lane).toBe(0);
    expect(d.update(move(N, ALL, { dx: 0.07 }), 132).lane).toBe(-1);
  });
});

describe('visibilidade', () => {
  it('só considera o corpo perdido depois de 300 ms', () => {
    const d = calibrated(createGestureDetector);
    expect(d.update(N, 0).bodyVisible).toBe(true);
    expect(d.update(hidden(), 100).bodyVisible).toBe(true);
    expect(d.update(hidden(), 300).bodyVisible).toBe(true);
    expect(d.update(hidden(), 450).bodyVisible).toBe(false);
    expect(d.update(null, 500).bodyVisible).toBe(false);
    expect(d.update(N, 533).bodyVisible).toBe(true);
  });
  it('mantém a faixa enquanto o corpo some', () => {
    const d = calibrated(createGestureDetector);
    d.update(move(N, ALL, { dx: -0.07 }), 0);
    expect(d.update(hidden(), 500).lane).toBe(1);
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `npm test -- tests/gestures.test.js`
Expected: FAIL — módulo `src/pose/gestures.js` não existe.

- [ ] **Step 4: Implementar `src/pose/gestures.js`**

```js
import { GESTURE } from '../config.js';

export const LM = {
  NOSE: 0,
  L_SHOULDER: 11, R_SHOULDER: 12,
  L_ELBOW: 13, R_ELBOW: 14,
  L_WRIST: 15, R_WRIST: 16,
  L_HIP: 23, R_HIP: 24,
  L_KNEE: 25, R_KNEE: 26,
  L_ANKLE: 27, R_ANKLE: 28,
};

const KEYPOINTS = [LM.L_SHOULDER, LM.R_SHOULDER, LM.L_HIP, LM.R_HIP, LM.L_ANKLE, LM.R_ANKLE];

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z ?? 0) + (b.z ?? 0)) / 2 });
const dist2d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function angleDeg(a, b, c) {
  const v1 = [a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0)];
  const v2 = [c.x - b.x, c.y - b.y, (c.z ?? 0) - (b.z ?? 0)];
  const dot = v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2];
  const m = Math.hypot(...v1) * Math.hypot(...v2);
  if (m === 0) return 0;
  return (Math.acos(Math.min(1, Math.max(-1, dot / m))) * 180) / Math.PI;
}

function measure(lms) {
  const hip = mid(lms[LM.L_HIP], lms[LM.R_HIP]);
  const shoulders = mid(lms[LM.L_SHOULDER], lms[LM.R_SHOULDER]);
  return {
    hip,
    headY: lms[LM.NOSE].y,
    ankleY: (lms[LM.L_ANKLE].y + lms[LM.R_ANKLE].y) / 2,
    torso: dist2d(shoulders, hip),
    shoulderW: Math.abs(lms[LM.L_SHOULDER].x - lms[LM.R_SHOULDER].x),
    kneeLY: lms[LM.L_KNEE].y,
    kneeRY: lms[LM.R_KNEE].y,
  };
}

export function createGestureDetector(overrides = {}) {
  const cfg = { ...GESTURE, ...overrides };
  let base = null;
  let calib = [];
  let smooth = null;
  let lastT = null;
  let lostSince = null;
  let visible = false;
  let lane = 0;
  let jumpArmed = true;
  let lastJump = -Infinity;

  const isVisible = (lms) =>
    !!lms && KEYPOINTS.every((i) => (lms[i]?.visibility ?? 1) >= cfg.visibilityMin);

  function smoothFrame(lms) {
    if (!smooth) {
      smooth = lms.map((p) => ({ x: p.x, y: p.y, z: p.z ?? 0, visibility: p.visibility ?? 1 }));
      return smooth;
    }
    const a = cfg.smoothingAlpha;
    for (let i = 0; i < lms.length; i++) {
      const s = smooth[i], p = lms[i];
      s.x += a * (p.x - s.x);
      s.y += a * (p.y - s.y);
      s.z += a * ((p.z ?? 0) - s.z);
      s.visibility = p.visibility ?? 1;
    }
    return smooth;
  }

  function detectJump(m, tMs) {
    const rise = (base.hipY - m.hip.y) / base.torso;
    const ankleRise = (base.ankleY - m.ankleY) / base.torso;
    if (rise >= cfg.jumpRise && ankleRise >= cfg.jumpRise) {
      if (jumpArmed && tMs - lastJump >= cfg.jumpCooldownMs) {
        jumpArmed = false;
        lastJump = tMs;
        return true;
      }
    } else if (rise < cfg.jumpRise / 2) {
      jumpArmed = true;
    }
    return false;
  }

  function detectLane(m) {
    const sign = cfg.mirror ? -1 : 1;
    const dx = (sign * (m.hip.x - base.hipX)) / base.shoulderW;
    const on = cfg.laneOffset;
    const off = cfg.laneOffset - cfg.laneHysteresis;
    if (lane === 0) {
      if (dx > on) lane = 1;
      else if (dx < -on) lane = -1;
    } else if (lane === 1 && dx < off) {
      lane = dx < -on ? -1 : 0;
    } else if (lane === -1 && dx > -off) {
      lane = dx > on ? 1 : 0;
    }
    return lane;
  }

  return {
    get calibrated() {
      return base !== null;
    },
    isVisible,
    addCalibrationFrame(lms) {
      if (isVisible(lms)) calib.push(measure(lms));
    },
    finishCalibration() {
      if (calib.length < 5) {
        calib = [];
        return false;
      }
      const avg = (f) => calib.reduce((s, m) => s + f(m), 0) / calib.length;
      base = {
        hipX: avg((m) => m.hip.x),
        hipY: avg((m) => m.hip.y),
        headY: avg((m) => m.headY),
        ankleY: avg((m) => m.ankleY),
        torso: avg((m) => m.torso),
        shoulderW: avg((m) => m.shoulderW),
        kneeLY: avg((m) => m.kneeLY),
        kneeRY: avg((m) => m.kneeRY),
      };
      calib = [];
      smooth = null;
      return true;
    },
    update(raw, tMs) {
      if (!base) throw new Error('Detector de gestos não calibrado');
      lastT = tMs;
      const out = { lane, ducking: false, jump: false, punch: false, cadence: 0, bodyVisible: visible };

      if (!isVisible(raw)) {
        if (lostSince === null) lostSince = tMs;
        if (tMs - lostSince > cfg.lostMs) visible = false;
        out.bodyVisible = visible;
        return out;
      }
      lostSince = null;
      visible = true;
      out.bodyVisible = true;

      const lms = smoothFrame(raw);
      const m = measure(lms);
      out.jump = detectJump(m, tMs);
      out.ducking =
        (m.headY - base.headY) / base.torso >= cfg.duckDrop &&
        (m.hip.y - base.hipY) / base.torso >= cfg.duckDrop;
      out.lane = detectLane(m);
      return out;
    },
  };
}
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npm test -- tests/gestures.test.js`
Expected: PASS (11 testes).

- [ ] **Step 6: Commit**

```powershell
git add src/pose/gestures.js tests/gestures.test.js tests/helpers/pose.js
git commit -m "feat: detector de gestos com calibração, pulo, agacho e faixa"
```

---

### Task 5: Detector de gestos — soco e corrida

**Files:**
- Modify: `src/pose/gestures.js`
- Test: `tests/gestures.test.js` (acrescentar ao final)

**Interfaces:**
- Consumes: detector da Task 4.
- Produces: `update()` passa a preencher `punch` (modos `'forward'` e `'up'` via `GESTURE.punchMode`) e `cadence` (passos/s na janela `cadenceWindowMs`; continua decaindo quando o corpo some).

- [ ] **Step 1: Acrescentar os testes ao final de `tests/gestures.test.js`**

```js
describe('soco', () => {
  const punchFrom = (p) => move(move(p, [15], { dz: -0.05 }), [13], { dz: -0.025 });

  it('punho avançando rápido com braço esticado = soco', () => {
    const d = calibrated(createGestureDetector);
    d.update(N, 0);
    expect(d.update(punchFrom(N), 33).punch).toBe(true);
  });
  it('braço dobrado não conta', () => {
    const d = calibrated(createGestureDetector);
    const bent = move(N, [13], { dx: 0.07, dy: -0.05 });
    d.update(bent, 0);
    expect(d.update(move(bent, [15], { dz: -0.05 }), 33).punch).toBe(false);
  });
  it('respeita o intervalo mínimo entre socos', () => {
    const d = calibrated(createGestureDetector);
    d.update(N, 0);
    expect(d.update(punchFrom(N), 33).punch).toBe(true);
    d.update(N, 66);
    expect(d.update(punchFrom(N), 99).punch).toBe(false);
  });
  it('modo "up": punho acima da cabeça, uma vez por gesto', () => {
    const d = calibrated(createGestureDetector, { punchMode: 'up' });
    const up = move(N, [15], { dy: -0.4 });
    d.update(N, 0);
    expect(d.update(up, 33).punch).toBe(true);
    expect(d.update(up, 66).punch).toBe(false);
    d.update(N, 100);
    expect(d.update(up, 600).punch).toBe(true);
  });
});

describe('corrida', () => {
  const L = move(N, [25], { dy: -0.07 });
  const R = move(N, [26], { dy: -0.07 });

  it('joelhos alternados a cada 400 ms = 2,5 passos/s', () => {
    const d = calibrated(createGestureDetector);
    let t = 0;
    let last;
    d.update(N, t);
    for (const p of [L, N, R, N, L, N, R, N, L, N]) {
      t += 200;
      last = d.update(p, t);
    }
    expect(last.cadence).toBeCloseTo(2.5);
  });
  it('repetir o mesmo joelho conta um passo só', () => {
    const d = calibrated(createGestureDetector);
    let t = 0;
    let last;
    d.update(N, t);
    for (const p of [L, N, L, N, L, N]) {
      t += 200;
      last = d.update(p, t);
    }
    expect(last.cadence).toBeCloseTo(0.5);
  });
  it('a cadência cai a zero quando você para', () => {
    const d = calibrated(createGestureDetector);
    d.update(N, 0);
    d.update(L, 200);
    d.update(N, 400);
    d.update(R, 600);
    expect(d.update(N, 5000).cadence).toBe(0);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- tests/gestures.test.js`
Expected: FAIL nos testes de soco e corrida (`punch` sempre `false`, `cadence` sempre `0`).

- [ ] **Step 3: Implementar soco e corrida em `src/pose/gestures.js`**

Logo abaixo de `const KEYPOINTS = [...]`, acrescentar:
```js
const ARMS = [
  [LM.L_SHOULDER, LM.L_ELBOW, LM.L_WRIST],
  [LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST],
];
```

Dentro de `createGestureDetector`, logo abaixo de `let lastJump = -Infinity;`, acrescentar:
```js
  let lastPunch = -Infinity;
  let punchArmed = true;
  let prevWristZ = null;
  const kneeUp = { L: false, R: false };
  let lastStepSide = null;
  const steps = [];

  function detectPunch(lms, tMs, dtS) {
    let candidate = false;
    if (cfg.punchMode === 'up') {
      const limit = lms[LM.NOSE].y - cfg.punchUpMargin * base.torso;
      const up = lms[LM.L_WRIST].y < limit || lms[LM.R_WRIST].y < limit;
      candidate = up && punchArmed;
      punchArmed = !up;
    } else if (prevWristZ && dtS > 0) {
      for (const [s, e, w] of ARMS) {
        const speed = (prevWristZ[w] - lms[w].z) / dtS / base.torso;
        if (speed >= cfg.punchZSpeed && angleDeg(lms[s], lms[e], lms[w]) >= cfg.punchElbowDeg) {
          candidate = true;
        }
      }
    }
    prevWristZ = { [LM.L_WRIST]: lms[LM.L_WRIST].z, [LM.R_WRIST]: lms[LM.R_WRIST].z };
    if (candidate && tMs - lastPunch >= cfg.punchCooldownMs) {
      lastPunch = tMs;
      return true;
    }
    return false;
  }

  function trackKnees(lms, tMs) {
    for (const [side, idx, baseY] of [['L', LM.L_KNEE, base.kneeLY], ['R', LM.R_KNEE, base.kneeRY]]) {
      const lift = (baseY - lms[idx].y) / base.torso;
      if (!kneeUp[side] && lift >= cfg.kneeLift) {
        kneeUp[side] = true;
        if (lastStepSide !== side) {
          steps.push(tMs);
          lastStepSide = side;
        }
      } else if (kneeUp[side] && lift < cfg.kneeLift / 2) {
        kneeUp[side] = false;
      }
    }
  }

  function cadence(tMs) {
    while (steps.length && tMs - steps[0] > cfg.cadenceWindowMs) steps.shift();
    return steps.length / (cfg.cadenceWindowMs / 1000);
  }
```

Em `update`, trocar a linha `lastT = tMs;` por:
```js
      const dtS = lastT === null ? 0 : (tMs - lastT) / 1000;
      lastT = tMs;
```

No ramo `if (!isVisible(raw)) { ... }`, antes de `return out;`, acrescentar:
```js
        out.cadence = cadence(tMs);
        prevWristZ = null;
```

No final de `update`, trocar `return out;` (o último) por:
```js
      out.punch = detectPunch(lms, tMs, dtS);
      trackKnees(lms, tMs);
      out.cadence = cadence(tMs);
      return out;
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test -- tests/gestures.test.js`
Expected: PASS (18 testes).

- [ ] **Step 5: Commit**

```powershell
git add src/pose/gestures.js tests/gestures.test.js
git commit -m "feat: detecção de soco (frontal e para o alto) e cadência de corrida"
```

---

### Task 6: Controle pelo teclado

**Files:**
- Create: `src/input/keyboard.js`
- Test: `tests/keyboard.test.js`

**Interfaces:**
- Produces: `createKeyboardInput(target = window, now = () => performance.now()) → { read() → Input, dispose() }`. `jump`/`punch` valem `true` uma única vez por tecla; `cadence` = toques de W nos últimos 2 s ÷ 2; `bodyVisible` sempre `true`. Teclas: ⬅/➡ faixa, Espaço pula, ⬇ segurado agacha, F soco, W corre. (P é tratado em `main.js`.)

- [ ] **Step 1: Escrever os testes**

`tests/keyboard.test.js`:
```js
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
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- tests/keyboard.test.js`
Expected: FAIL — módulo `src/input/keyboard.js` não existe.

- [ ] **Step 3: Implementar `src/input/keyboard.js`**

```js
export function createKeyboardInput(target = globalThis.window, now = () => performance.now()) {
  const st = { lane: 0, ducking: false, jump: false, punch: false, presses: [] };

  function onDown(e) {
    if (e.repeat) return;
    switch (e.code) {
      case 'ArrowLeft': st.lane = Math.max(-1, st.lane - 1); break;
      case 'ArrowRight': st.lane = Math.min(1, st.lane + 1); break;
      case 'Space': st.jump = true; break;
      case 'ArrowDown': st.ducking = true; break;
      case 'KeyF': st.punch = true; break;
      case 'KeyW': st.presses.push(now()); break;
      default: return;
    }
    e.preventDefault?.();
  }

  function onUp(e) {
    if (e.code === 'ArrowDown') st.ducking = false;
  }

  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);

  return {
    read() {
      const t = now();
      st.presses = st.presses.filter((p) => t - p <= 2000);
      const out = {
        lane: st.lane,
        ducking: st.ducking,
        jump: st.jump,
        punch: st.punch,
        cadence: st.presses.length / 2,
        bodyVisible: true,
      };
      st.jump = false;
      st.punch = false;
      return out;
    },
    dispose() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
    },
  };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test -- tests/keyboard.test.js`
Expected: PASS (5 testes).

- [ ] **Step 5: Commit**

```powershell
git add src/input tests/keyboard.test.js
git commit -m "feat: controle alternativo pelo teclado"
```

---

### Task 7: Biomas e construtores low-poly

**Files:**
- Create: `src/world/obstacles.js`, `src/biomes/floresta.js`, `src/biomes/canion.js`, `src/biomes/caverna.js`, `src/biomes/templo.js`, `src/biomes/index.js`
- Test: `tests/biomes.test.js`

**Interfaces:**
- Consumes: `GAME.laneWidth`; formato `Obstacle` (Task 2); `mulberry32` (Task 2).
- Produces:
  - `Biome = { id, name, sky, fog: { color, near, far }, ground, path, line, light: { sun, ambient }, props: [{ kind, color, weight }], obstacles: { jump|duck|lane|punch: { shape, color } } }`
  - `BIOMES: Biome[]` (ordem floresta, cânion, caverna, templo), `biomeAt(index) → Biome` (cíclico)
  - `OBSTACLE_SHAPES` (log, lowrock, beam, arch, boulder, pillar, crate, crystal), `PROP_KINDS` (pine, rock, cactus, crystal, column)
  - `buildObstacle(obstacle, biome) → THREE.Group` (com `userData.id`), `buildProp(kind, color, rng) → THREE.Object3D`, `disposeObject(obj)`

- [ ] **Step 1: Escrever os testes**

`tests/biomes.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { BIOMES, biomeAt } from '../src/biomes/index.js';
import { OBSTACLE_SHAPES, PROP_KINDS, buildObstacle, buildProp } from '../src/world/obstacles.js';
import { mulberry32 } from '../src/game/spawner.js';

describe('biomas', () => {
  it('há 4 biomas na ordem da expedição e biomeAt é cíclico', () => {
    expect(BIOMES.map((b) => b.id)).toEqual(['floresta', 'canion', 'caverna', 'templo']);
    expect(biomeAt(4).id).toBe('floresta');
    expect(biomeAt(6).id).toBe('caverna');
  });
  it.each(BIOMES.map((b) => [b.id, b]))('%s tem dados completos e formas conhecidas', (_, b) => {
    for (const k of ['name', 'sky', 'ground', 'path', 'line']) expect(b[k]).toBeTruthy();
    expect(b.fog.far).toBeGreaterThan(b.fog.near);
    expect(b.props.length).toBeGreaterThan(0);
    for (const p of b.props) expect(PROP_KINDS[p.kind]).toBeTypeOf('function');
    for (const type of ['jump', 'duck', 'lane', 'punch']) {
      expect(OBSTACLE_SHAPES[b.obstacles[type].shape]).toBeTypeOf('function');
    }
  });
  it.each(BIOMES.map((b) => [b.id, b]))('%s constrói os 4 obstáculos e os objetos de cenário', (_, b) => {
    for (const type of ['jump', 'duck', 'lane', 'punch']) {
      const g = buildObstacle({ id: 7, type, at: 50, blocked: [0, 1] }, b);
      expect(g.userData.id).toBe(7);
      expect(g.children.length).toBeGreaterThan(0);
    }
    const rng = mulberry32(1);
    for (const p of b.props) expect(buildProp(p.kind, p.color, rng)).toBeTruthy();
  });
  it('obstáculo de faixa só ocupa as faixas bloqueadas', () => {
    const g = buildObstacle({ id: 1, type: 'lane', at: 10, blocked: [-1] }, BIOMES[0]);
    expect(g.children.length).toBe(1);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- tests/biomes.test.js`
Expected: FAIL — módulos não existem.

- [ ] **Step 3: Implementar `src/world/obstacles.js`**

```js
import * as THREE from 'three';
import { GAME } from '../config.js';

const W = GAME.laneWidth;
const TRACK = W * 3;
const LANES = [-1, 0, 1];

function mesh(geometry, color, glow = false) {
  const material = new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: 0.9,
    ...(glow ? { emissive: color, emissiveIntensity: 0.6 } : {}),
  });
  return new THREE.Mesh(geometry, material);
}

function place(obj, x, y, z = 0) {
  obj.position.set(x, y, z);
  return obj;
}

function post(side, color, w, h) {
  return place(mesh(new THREE.BoxGeometry(w, h, w), color), side * (TRACK / 2 + w), h / 2);
}

// Alturas: câmera em pé 1,6 m; agachada ~0,9 m. Obstáculos altos têm a base em ≥1,3 m.
export const OBSTACLE_SHAPES = {
  log: (c) => {
    const m = mesh(new THREE.CylinderGeometry(0.35, 0.4, TRACK, 9), c);
    m.rotation.z = Math.PI / 2;
    return [place(m, 0, 0.38)];
  },
  lowrock: (c) =>
    LANES.map((l) => {
      const m = mesh(new THREE.DodecahedronGeometry(0.7), c);
      m.scale.set(1.3, 0.55, 1);
      return place(m, l * W, 0.35);
    }),
  beam: (c) => [
    place(mesh(new THREE.BoxGeometry(TRACK + 1.2, 0.45, 0.5), c), 0, 1.55),
    post(-1, c, 0.4, 1.8),
    post(1, c, 0.4, 1.8),
  ],
  arch: (c) => [
    place(mesh(new THREE.BoxGeometry(TRACK + 2, 0.8, 0.9), c), 0, 1.75),
    post(-1, c, 0.8, 2.2),
    post(1, c, 0.8, 2.2),
  ],
  boulder: (c, o) => o.blocked.map((l) => place(mesh(new THREE.IcosahedronGeometry(1.0, 0), c), l * W, 1.0)),
  pillar: (c, o) =>
    o.blocked.map((l) => place(mesh(new THREE.CylinderGeometry(0.75, 0.85, 3.2, 8), c), l * W, 1.6)),
  crate: (c) => LANES.map((l) => place(mesh(new THREE.BoxGeometry(1.5, 1.5, 0.6), c), l * W, 1.2)),
  crystal: (c) =>
    LANES.map((l) => {
      const m = mesh(new THREE.OctahedronGeometry(0.9), c, true);
      m.scale.set(0.8, 1.4, 0.5);
      return place(m, l * W, 1.3);
    }),
};

export const PROP_KINDS = {
  pine: (c, rng) => {
    const g = new THREE.Group();
    const h = 3 + rng() * 3;
    g.add(place(mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.2, 6), '#5b3a1c'), 0, 0.6));
    g.add(place(mesh(new THREE.ConeGeometry(1.2 + rng(), h, 7), c), 0, 1.2 + h / 2));
    return g;
  },
  rock: (c, rng) => {
    const s = 0.6 + rng() * 1.6;
    const m = mesh(new THREE.DodecahedronGeometry(s), c);
    m.scale.y = 0.6 + rng() * 0.5;
    m.rotation.y = rng() * Math.PI * 2;
    return place(m, 0, s * 0.4);
  },
  cactus: (c, rng) => {
    const g = new THREE.Group();
    const h = 2 + rng() * 2;
    g.add(place(mesh(new THREE.CylinderGeometry(0.3, 0.35, h, 7), c), 0, h / 2));
    const arm = mesh(new THREE.CylinderGeometry(0.18, 0.18, 1, 6), c);
    g.add(place(arm, 0.45, h * 0.6));
    return g;
  },
  crystal: (c, rng) => {
    const h = 1 + rng() * 3;
    const m = mesh(new THREE.OctahedronGeometry(0.6), c, true);
    m.scale.set(0.6, h, 0.6);
    m.rotation.z = (rng() - 0.5) * 0.5;
    return place(m, 0, h * 0.5);
  },
  column: (c, rng) => {
    const g = new THREE.Group();
    const h = 4 + rng() * 3;
    g.add(place(mesh(new THREE.CylinderGeometry(0.6, 0.7, h, 10), c), 0, h / 2));
    g.add(place(mesh(new THREE.BoxGeometry(1.8, 0.4, 1.8), c), 0, h + 0.2));
    return g;
  },
};

export function buildObstacle(obstacle, biome) {
  const spec = biome.obstacles[obstacle.type];
  const builder = OBSTACLE_SHAPES[spec.shape];
  if (!builder) throw new Error(`Forma de obstáculo desconhecida: ${spec.shape}`);
  const group = new THREE.Group();
  group.add(...builder(spec.color, obstacle));
  group.userData.id = obstacle.id;
  return group;
}

export function buildProp(kind, color, rng) {
  const builder = PROP_KINDS[kind];
  if (!builder) throw new Error(`Objeto de cenário desconhecido: ${kind}`);
  return builder(color, rng);
}

export function disposeObject(obj) {
  obj.traverse((n) => {
    n.geometry?.dispose();
    n.material?.dispose();
  });
}
```

- [ ] **Step 4: Criar os 4 biomas e o índice**

`src/biomes/floresta.js`:
```js
export default {
  id: 'floresta',
  name: 'Floresta',
  sky: '#8fd3ff',
  fog: { color: '#a8d8c0', near: 25, far: 150 },
  ground: '#4f8a3c',
  path: '#8b6b45',
  line: '#e9d9a6',
  light: { sun: '#fff4d6', ambient: '#9fc5a8' },
  props: [
    { kind: 'pine', color: '#2e6b34', weight: 0.7 },
    { kind: 'rock', color: '#7d7d74', weight: 0.3 },
  ],
  obstacles: {
    jump: { shape: 'log', color: '#7a4a24' },
    duck: { shape: 'beam', color: '#5b3a1c' },
    lane: { shape: 'boulder', color: '#8a8a80' },
    punch: { shape: 'crate', color: '#c58a3e' },
  },
};
```

`src/biomes/canion.js`:
```js
export default {
  id: 'canion',
  name: 'Cânion',
  sky: '#f4b778',
  fog: { color: '#f0c49a', near: 30, far: 170 },
  ground: '#c8794a',
  path: '#e0a56f',
  line: '#fff1d6',
  light: { sun: '#ffe0b0', ambient: '#d99a6c' },
  props: [
    { kind: 'rock', color: '#b5603a', weight: 0.6 },
    { kind: 'cactus', color: '#5f8f3e', weight: 0.4 },
  ],
  obstacles: {
    jump: { shape: 'lowrock', color: '#9c4f2e' },
    duck: { shape: 'arch', color: '#a85a35' },
    lane: { shape: 'boulder', color: '#8c4a2b' },
    punch: { shape: 'crate', color: '#d9a45b' },
  },
};
```

`src/biomes/caverna.js`:
```js
export default {
  id: 'caverna',
  name: 'Caverna de Cristais',
  sky: '#1a1030',
  fog: { color: '#2a1a45', near: 12, far: 95 },
  ground: '#3a2f4a',
  path: '#544468',
  line: '#7ef0ff',
  light: { sun: '#b8a6ff', ambient: '#4a3a70' },
  props: [
    { kind: 'crystal', color: '#5ee0ff', weight: 0.6 },
    { kind: 'rock', color: '#4b3f5e', weight: 0.4 },
  ],
  obstacles: {
    jump: { shape: 'lowrock', color: '#5a4a72' },
    duck: { shape: 'beam', color: '#463a5c' },
    lane: { shape: 'pillar', color: '#6b5a88' },
    punch: { shape: 'crystal', color: '#ff6ad5' },
  },
};
```

`src/biomes/templo.js`:
```js
export default {
  id: 'templo',
  name: 'Templo Antigo',
  sky: '#e9d8a6',
  fog: { color: '#e3cf98', near: 25, far: 150 },
  ground: '#9c8a5a',
  path: '#b59b6b',
  line: '#f5e6b8',
  light: { sun: '#fff0c8', ambient: '#bba977' },
  props: [
    { kind: 'column', color: '#d4c39a', weight: 0.6 },
    { kind: 'rock', color: '#8f8466', weight: 0.4 },
  ],
  obstacles: {
    jump: { shape: 'log', color: '#8a6a3a' },
    duck: { shape: 'arch', color: '#c9b78a' },
    lane: { shape: 'pillar', color: '#d4c39a' },
    punch: { shape: 'crystal', color: '#ffc53d' },
  },
};
```

`src/biomes/index.js`:
```js
import floresta from './floresta.js';
import canion from './canion.js';
import caverna from './caverna.js';
import templo from './templo.js';

// Para uma expansão: crie um arquivo de bioma e acrescente-o aqui.
export const BIOMES = [floresta, canion, caverna, templo];

export function biomeAt(index) {
  return BIOMES[((index % BIOMES.length) + BIOMES.length) % BIOMES.length];
}
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npm test -- tests/biomes.test.js`
Expected: PASS (10 testes).

- [ ] **Step 6: Commit**

```powershell
git add src/world/obstacles.js src/biomes tests/biomes.test.js
git commit -m "feat: 4 biomas e construtores low-poly de obstáculos e cenário"
```

---

### Task 8: HUD, telas e efeitos sonoros

**Files:**
- Modify (substituir inteiro): `index.html`, `src/main.js` (temporário para conferir o visual)
- Create: `src/style.css`, `src/ui/hud.js`, `src/audio/sfx.js`
- Test: `tests/hud.test.js`

**Interfaces:**
- Consumes: formato `GameObstacle` (`type`, `hint`).
- Produces:
  - `commandLabel(obstacle) → string`
  - `createHud() → { show(name|null), setLives(n, max?), setMeters(m), setCommand(obstacle|null, progress?), flash(), banner(title, sub?), setCalibText(t), setPause(title, sub), setOver({ meters, record, isNew }), setRecords({ easy, hard }), setError(msg), showCam(on), drawSkeleton(lms|null, ok) }`
  - `show(name)`: `name` ∈ `'menu'|'loading'|'calib'|'pause'|'over'|'error'`, ou `null` (só o jogo).
  - `createSfx() → { unlock(), play(name) }`, `name` ∈ `'warn'|'hit'|'miss'|'biome'|'over'`.

- [ ] **Step 1: Escrever o teste de rótulos**

`tests/hud.test.js`:
```js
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
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- tests/hud.test.js`
Expected: FAIL — módulo `src/ui/hud.js` não existe.

- [ ] **Step 3: Substituir `index.html`**

```html
<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Aventura Corporal</title>
  </head>
  <body>
    <canvas id="world"></canvas>

    <div id="hud" class="hidden">
      <div id="lives"></div>
      <div id="meters">0 m</div>
      <div id="command" class="hidden"><div class="ring"></div><span class="label"></span></div>
    </div>

    <div id="cam" class="hidden">
      <video id="video" playsinline muted></video>
      <canvas id="skeleton" width="320" height="240"></canvas>
    </div>

    <div id="flash"></div>
    <div id="banner" class="hidden"><h2></h2><p></p></div>

    <section id="screen-menu" class="screen">
      <h1>Aventura Corporal</h1>
      <p class="sub">Corra, pule, agache e soque para atravessar a expedição!</p>
      <div class="buttons">
        <button data-start="easy">Easy<small>avanço automático</small></button>
        <button data-start="hard">Hard<small>corra no lugar</small></button>
      </div>
      <label class="kb"><input type="checkbox" id="kb-mode" /> Jogar pelo teclado</label>
      <p class="records">Recorde Easy: <b id="rec-easy">0</b> m · Recorde Hard: <b id="rec-hard">0</b> m</p>
      <p class="help">Teclado: ⬅ ➡ faixa · Espaço pula · ⬇ agacha · F soco · W corre (Hard) · P pausa</p>
    </section>

    <section id="screen-loading" class="screen hidden"><h2>Preparando a câmera…</h2></section>

    <section id="screen-calib" class="screen hidden see-through">
      <h2 id="calib-text"></h2>
      <p>Fique de frente, com o corpo inteiro na tela, a 2–3 m da câmera.</p>
    </section>

    <section id="screen-pause" class="screen hidden see-through">
      <h2 id="pause-title">Pausado</h2>
      <p id="pause-sub"></p>
    </section>

    <section id="screen-over" class="screen hidden">
      <h2>Fim da expedição</h2>
      <p class="big"><span id="over-meters">0</span> m</p>
      <p id="over-record"></p>
      <div class="buttons">
        <button id="btn-again">Jogar de novo</button>
        <button id="btn-menu">Menu</button>
      </div>
    </section>

    <section id="screen-error" class="screen hidden">
      <h2>Ops!</h2>
      <p id="error-text"></p>
      <div class="buttons">
        <button id="btn-retry">Tentar novamente</button>
        <button id="btn-keyboard">Jogar pelo teclado</button>
      </div>
    </section>

    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

- [ ] **Step 4: Criar `src/style.css`**

```css
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; overflow: hidden; background: #000;
  font-family: system-ui, 'Segoe UI', sans-serif; color: #fff; }
#world { position: fixed; inset: 0; width: 100%; height: 100%; display: block; }
.hidden { display: none !important; }

#hud { position: fixed; inset: 0; pointer-events: none; }
#lives { position: absolute; top: 16px; left: 20px; font-size: 40px; color: #ff4d6d;
  text-shadow: 0 2px 6px #0008; letter-spacing: 4px; }
#meters { position: absolute; top: 16px; right: 24px; font-size: 44px; font-weight: 800;
  color: #b6ff5c; text-shadow: 0 2px 8px #000a; }
#command { position: absolute; top: 24px; left: 50%; transform: translateX(-50%);
  width: 220px; height: 220px; display: grid; place-items: center; }
#command .ring { position: absolute; inset: 0; border-radius: 50%;
  background: conic-gradient(#ffd34d calc(var(--p, 1) * 360deg), #ffffff22 0);
  -webkit-mask: radial-gradient(circle, transparent 58%, #000 60%);
          mask: radial-gradient(circle, transparent 58%, #000 60%); }
#command .label { position: relative; font-size: 30px; font-weight: 900; text-align: center;
  background: #000a; padding: 10px 16px; border-radius: 14px; }

#cam { position: fixed; right: 16px; bottom: 16px; width: 240px; height: 180px;
  border: 3px solid #7cff6b; border-radius: 12px; overflow: hidden; background: #000; }
#cam.lost { border-color: #ff5555; }
#cam video, #cam canvas { position: absolute; inset: 0; width: 100%; height: 100%;
  object-fit: cover; transform: scaleX(-1); }

#flash { position: fixed; inset: 0; pointer-events: none; background: #ff2a2a; opacity: 0; }
#flash.on { animation: flash 0.5s ease-out; }
@keyframes flash { from { opacity: 0.55; } to { opacity: 0; } }

#banner { position: fixed; top: 38%; left: 0; right: 0; text-align: center; pointer-events: none;
  animation: banner 2s ease-in-out forwards; }
#banner h2 { font-size: 72px; margin: 0; text-shadow: 0 4px 16px #000c; }
#banner p { font-size: 40px; margin: 8px 0 0; color: #ff8fa3; text-shadow: 0 2px 8px #000c; }
@keyframes banner { 0% { opacity: 0; transform: scale(0.8); } 15%, 80% { opacity: 1; transform: scale(1); }
  100% { opacity: 0; } }

.screen { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center;
  justify-content: center; gap: 12px; text-align: center; padding: 24px;
  background: radial-gradient(circle at 50% 30%, #1f5f4acc, #06140fee); }
.screen.see-through { background: #0007; }
.screen h1 { font-size: 64px; margin: 0; color: #b6ff5c; text-shadow: 0 4px 16px #000; }
.screen h2 { font-size: 48px; margin: 0; }
.screen p { font-size: 20px; margin: 0; max-width: 640px; }
.screen .big { font-size: 80px; font-weight: 900; color: #b6ff5c; }
.buttons { display: flex; gap: 16px; margin: 16px 0; }
button { font: inherit; font-size: 26px; font-weight: 800; padding: 16px 32px; border: 0;
  border-radius: 16px; background: #ffd34d; color: #1b1b1b; cursor: pointer; display: grid; }
button small { font-size: 14px; font-weight: 600; opacity: 0.75; }
button:hover { filter: brightness(1.1); }
.kb { font-size: 18px; cursor: pointer; }
.records { color: #ffd34d; }
.help { opacity: 0.7; font-size: 15px !important; }
```

- [ ] **Step 5: Criar `src/ui/hud.js`**

```js
const $ = (id) => document.getElementById(id);

const SCREENS = ['menu', 'loading', 'calib', 'pause', 'over', 'error'];
const COMMANDS = { jump: '⬆ PULE', duck: '⬇ AGACHE', punch: '👊 SOCO' };
const LANE_HINT = { '-1': '⬅ ESQUERDA', 0: '✔ FIQUE', 1: '➡ DIREITA' };
const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
];

export function commandLabel(o) {
  return o.type === 'lane' ? LANE_HINT[o.hint] : COMMANDS[o.type];
}

export function createHud() {
  const ctx = $('skeleton').getContext('2d');
  let bannerTimer = null;

  return {
    show(name) {
      for (const s of SCREENS) $(`screen-${s}`).classList.toggle('hidden', s !== name);
      $('hud').classList.toggle('hidden', ['menu', 'loading', 'error'].includes(name));
    },
    setLives(n, max = 3) {
      $('lives').textContent = '❤'.repeat(Math.max(0, n)) + '♡'.repeat(Math.max(0, max - n));
    },
    setMeters(m) {
      $('meters').textContent = `${Math.floor(m)} m`;
    },
    setCommand(o, progress = 0) {
      const el = $('command');
      if (!o) {
        el.classList.add('hidden');
        return;
      }
      el.classList.remove('hidden');
      el.querySelector('.label').textContent = commandLabel(o);
      el.style.setProperty('--p', String(Math.max(0, Math.min(1, progress))));
    },
    flash() {
      const f = $('flash');
      f.classList.remove('on');
      void f.offsetWidth; // reinicia a animação
      f.classList.add('on');
    },
    banner(title, sub = '') {
      const b = $('banner');
      b.querySelector('h2').textContent = title;
      b.querySelector('p').textContent = sub;
      b.classList.add('hidden');
      void b.offsetWidth;
      b.classList.remove('hidden');
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => b.classList.add('hidden'), 2000);
    },
    setCalibText(t) {
      $('calib-text').textContent = t;
    },
    setPause(title, sub) {
      $('pause-title').textContent = title;
      $('pause-sub').textContent = sub;
    },
    setOver({ meters, record, isNew }) {
      $('over-meters').textContent = String(meters);
      $('over-record').textContent = isNew ? '🏆 Novo recorde!' : `Recorde: ${record} m`;
    },
    setRecords({ easy, hard }) {
      $('rec-easy').textContent = String(easy);
      $('rec-hard').textContent = String(hard);
    },
    setError(msg) {
      $('error-text').textContent = msg;
    },
    showCam(on) {
      $('cam').classList.toggle('hidden', !on);
    },
    drawSkeleton(lms, ok) {
      const c = ctx.canvas;
      ctx.clearRect(0, 0, c.width, c.height);
      $('cam').classList.toggle('lost', !ok);
      if (!lms) return;
      ctx.strokeStyle = ok ? '#7cff6b' : '#ff5555';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (const [a, b] of BONES) {
        ctx.moveTo(lms[a].x * c.width, lms[a].y * c.height);
        ctx.lineTo(lms[b].x * c.width, lms[b].y * c.height);
      }
      ctx.stroke();
    },
  };
}
```

- [ ] **Step 6: Criar `src/audio/sfx.js`**

```js
export function createSfx() {
  let ctx = null;

  function tone(freq, dur, type = 'sine', delay = 0, volume = 0.2) {
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  const RECIPES = {
    warn: () => tone(880, 0.12, 'square', 0, 0.12),
    hit: () => { tone(660, 0.08); tone(990, 0.12, 'sine', 0.08); },
    miss: () => tone(150, 0.35, 'sawtooth', 0, 0.25),
    biome: () => [523, 659, 784].forEach((f, i) => tone(f, 0.16, 'triangle', i * 0.12)),
    over: () => [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'triangle', i * 0.25)),
  };

  return {
    unlock() {
      ctx ??= new AudioContext();
      ctx.resume();
    },
    play(name) {
      if (ctx) RECIPES[name]?.();
    },
  };
}
```

- [ ] **Step 7: Rodar o teste e ver passar**

Run: `npm test -- tests/hud.test.js`
Expected: PASS (2 testes).

- [ ] **Step 8: `src/main.js` temporário para conferir o visual**

```js
import './style.css';
import { createHud } from './ui/hud.js';

const hud = createHud();
hud.setRecords({ easy: 0, hard: 0 });
hud.show('menu');
```

Run: `npm run dev` e abra `http://localhost:5173` no Chrome.
Expected: tela de menu com o título "Aventura Corporal", botões Easy e Hard, a caixa "Jogar pelo teclado", os recordes e a ajuda do teclado. Pare o servidor (Ctrl+C).

- [ ] **Step 9: Commit**

```powershell
git add index.html src/style.css src/ui src/audio src/main.js tests/hud.test.js
git commit -m "feat: HUD, telas e efeitos sonoros"
```

---

### Task 9: Mundo 3D, câmera/pose e orquestração do jogo

**Files:**
- Create: `src/world/scene.js`, `src/pose/camera.js`, `src/pose/tracker.js`
- Modify (substituir inteiro): `src/main.js`
- Test: `tests/camera.test.js`

**Interfaces:**
- Consumes: tudo das Tasks 1–8.
- Produces:
  - `createWorld(canvas) → { reset(biome), setBiome(biome), sync(game, input, dt), render(), resize() }`
  - `startCamera(video) → Promise<MediaStream>`, `cameraErrorMessage(err) → string`
  - `createTracker() → Promise<{ detect(video, tMs) → lms|null }>`

- [ ] **Step 1: Escrever o teste das mensagens de erro da câmera**

`tests/camera.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { cameraErrorMessage } from '../src/pose/camera.js';

describe('cameraErrorMessage', () => {
  it('explica cada erro comum em português', () => {
    expect(cameraErrorMessage({ name: 'NotAllowedError' })).toMatch(/negado/);
    expect(cameraErrorMessage({ name: 'NotFoundError' })).toMatch(/Nenhuma câmera/);
    expect(cameraErrorMessage({ name: 'NotReadableError' })).toMatch(/outro programa/);
    expect(cameraErrorMessage(new Error('falhou'))).toMatch(/falhou/);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- tests/camera.test.js`
Expected: FAIL — módulo `src/pose/camera.js` não existe.

- [ ] **Step 3: Implementar `src/pose/camera.js`**

```js
export async function startCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw Object.assign(new Error('Este navegador não dá acesso à câmera.'), { name: 'Unsupported' });
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: 640, height: 480, facingMode: 'user' },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();
  return stream;
}

export function cameraErrorMessage(err) {
  switch (err?.name) {
    case 'NotAllowedError':
      return 'O acesso à câmera foi negado. Libere a câmera no ícone de cadeado da barra de endereço e tente de novo.';
    case 'NotFoundError':
      return 'Nenhuma câmera foi encontrada. Conecte uma webcam ou jogue pelo teclado.';
    case 'NotReadableError':
      return 'A câmera está sendo usada por outro programa. Feche-o e tente de novo.';
    default:
      return `Não foi possível iniciar a câmera ou o modelo de pose (${err?.message ?? err}).`;
  }
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test -- tests/camera.test.js`
Expected: PASS.

- [ ] **Step 5: Implementar `src/pose/tracker.js`**

```js
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';

export async function createTracker() {
  const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
  const make = (delegate) =>
    PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
    });

  let landmarker;
  try {
    landmarker = await make('GPU');
  } catch {
    landmarker = await make('CPU');
  }

  let lastTs = -1;
  return {
    detect(video, tMs) {
      if (video.readyState < 2) return null;
      const ts = Math.max(Math.round(tMs), lastTs + 1); // timestamps estritamente crescentes
      lastTs = ts;
      const result = landmarker.detectForVideo(video, ts);
      return result.landmarks?.[0] ?? null;
    },
  };
}
```

- [ ] **Step 6: Implementar `src/world/scene.js`**

```js
import * as THREE from 'three';
import { GAME } from '../config.js';
import { biomeAt } from '../biomes/index.js';
import { mulberry32 } from '../game/spawner.js';
import { buildObstacle, buildProp, disposeObject } from './obstacles.js';

const W = GAME.laneWidth;
const TRACK = W * 3;
const EYE = 1.6;
const DUCK = -0.7;
const JUMP_S = 0.6;
const PROP_SPAN = 220;
const PROP_COUNT = 70;
const DASH_GAP = 6;
const DASH_COUNT = 40;

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 300);
  camera.rotation.x = -0.08;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.2);
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(5, 10, 3);
  scene.add(hemi, sun);

  const groundMat = new THREE.MeshStandardMaterial({ flatShading: true });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 400), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -150;

  const pathMat = new THREE.MeshStandardMaterial({ flatShading: true });
  const path = new THREE.Mesh(new THREE.PlaneGeometry(TRACK + 0.6, 400), pathMat);
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.01, -150);
  scene.add(ground, path);

  const dashMat = new THREE.MeshBasicMaterial();
  const dashGeo = new THREE.PlaneGeometry(0.12, 2);
  const dashes = [];
  for (const x of [-W / 2, W / 2]) {
    for (let i = 0; i < DASH_COUNT; i++) {
      const d = new THREE.Mesh(dashGeo, dashMat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(x, 0.02, 0);
      d.userData.i = i;
      dashes.push(d);
      scene.add(d);
    }
  }

  const props = new THREE.Group();
  const obstacleGroup = new THREE.Group();
  scene.add(props, obstacleGroup);
  const meshes = new Map(); // id do obstáculo → Group

  const cam = { x: 0, duck: 0, jumpT: Infinity };

  function rebuildProps(biome) {
    for (const p of [...props.children]) {
      props.remove(p);
      disposeObject(p);
    }
    const rng = mulberry32([...biome.id].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7));
    const total = biome.props.reduce((s, p) => s + p.weight, 0);
    for (let i = 0; i < PROP_COUNT; i++) {
      let r = rng() * total;
      const spec = biome.props.find((p) => (r -= p.weight) <= 0) ?? biome.props[0];
      const obj = buildProp(spec.kind, spec.color, rng);
      const side = i % 2 === 0 ? 1 : -1;
      obj.position.x = side * (TRACK / 2 + 2.5 + rng() * 22);
      obj.userData.baseZ = rng() * PROP_SPAN;
      props.add(obj);
    }
  }

  function setBiome(biome) {
    scene.background = new THREE.Color(biome.sky);
    scene.fog = new THREE.Fog(biome.fog.color, biome.fog.near, biome.fog.far);
    groundMat.color.set(biome.ground);
    pathMat.color.set(biome.path);
    dashMat.color.set(biome.line);
    hemi.color.set(biome.light.ambient);
    sun.color.set(biome.light.sun);
    rebuildProps(biome);
  }

  function clearObstacles() {
    for (const m of meshes.values()) {
      obstacleGroup.remove(m);
      disposeObject(m);
    }
    meshes.clear();
  }

  function placeScenery(distance) {
    const offset = distance % DASH_GAP;
    for (const d of dashes) d.position.z = -d.userData.i * DASH_GAP + offset;
    for (const p of props.children) {
      p.position.z = ((p.userData.baseZ + distance) % PROP_SPAN) - (PROP_SPAN - 20);
    }
  }

  return {
    reset(biome) {
      clearObstacles();
      cam.x = 0;
      cam.duck = 0;
      cam.jumpT = Infinity;
      setBiome(biome);
      placeScenery(0);
      camera.position.set(0, EYE, 0);
    },
    setBiome,
    sync(game, input, dt) {
      const live = new Set();
      for (const o of game.obstacles) {
        live.add(o.id);
        let m = meshes.get(o.id);
        if (!m) {
          m = buildObstacle(o, biomeAt(Math.floor(o.at / GAME.biomeLength)));
          meshes.set(o.id, m);
          obstacleGroup.add(m);
        }
        m.position.z = -(o.at - game.distance);
        m.visible = !(o.type === 'punch' && o.result === 'hit'); // quebrado pelo soco
      }
      for (const [id, m] of meshes) {
        if (!live.has(id)) {
          obstacleGroup.remove(m);
          disposeObject(m);
          meshes.delete(id);
        }
      }

      placeScenery(game.distance);

      if (input.jump) cam.jumpT = 0;
      cam.jumpT += dt;
      const jumpY = cam.jumpT < JUMP_S ? Math.sin((Math.PI * cam.jumpT) / JUMP_S) * 0.9 : 0;
      cam.duck += ((input.ducking ? DUCK : 0) - cam.duck) * Math.min(1, dt * 12);
      cam.x += (input.lane * W - cam.x) * Math.min(1, dt * 10);
      const bob = Math.sin(game.distance * 2.2) * 0.05 * Math.min(game.speed / 6, 1);
      camera.position.set(cam.x, EYE + jumpY + cam.duck + bob, 0);
    },
    render() {
      renderer.render(scene, camera);
    },
    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
  };
}
```

- [ ] **Step 7: Substituir `src/main.js`**

```js
import './style.css';
import { CALIBRATION_MS, POSE_INTERVAL_MS } from './config.js';
import { createHud } from './ui/hud.js';
import { createSfx } from './audio/sfx.js';
import { createWorld } from './world/scene.js';
import { biomeAt } from './biomes/index.js';
import { createKeyboardInput } from './input/keyboard.js';
import { createGame, step, levelParams } from './game/rules.js';
import { loadRecord, saveRecord } from './game/records.js';
import { createGestureDetector } from './pose/gestures.js';
import { startCamera, cameraErrorMessage } from './pose/camera.js';
import { createTracker } from './pose/tracker.js';

const $ = (id) => document.getElementById(id);
const hud = createHud();
const sfx = createSfx();
const world = createWorld($('world'));
const keyboard = createKeyboardInput(window);
const video = $('video');

const NEUTRAL_INPUT = { lane: 0, ducking: false, jump: false, punch: false, cadence: 0, bodyVisible: true };

const app = {
  phase: 'menu', // menu | loading | error | calibrating | playing | paused | resuming | over
  mode: 'camera', // camera | keyboard
  difficulty: 'easy',
  game: null,
  detector: null,
  tracker: null,
  cameraReady: false,
  landmarks: null,
  lastPoseAt: -Infinity,
  poseInput: NEUTRAL_INPUT,
  pendingJump: false,
  pendingPunch: false,
  calibEnd: 0,
  resumeAt: 0,
  pauseReason: null,
};

function showMenu() {
  app.phase = 'menu';
  hud.showCam(false);
  hud.setRecords({ easy: loadRecord('easy'), hard: loadRecord('hard') });
  hud.show('menu');
}

async function ensureCamera() {
  if (app.cameraReady) return true;
  app.phase = 'loading';
  hud.show('loading');
  try {
    await startCamera(video);
    app.tracker ??= await createTracker();
    app.cameraReady = true;
    return true;
  } catch (err) {
    console.error(err);
    app.phase = 'error';
    hud.setError(cameraErrorMessage(err));
    hud.show('error');
    return false;
  }
}

async function start(difficulty, mode) {
  sfx.unlock();
  app.difficulty = difficulty;
  app.mode = mode;
  hud.showCam(mode === 'camera');
  if (mode === 'camera') {
    if (!(await ensureCamera())) return;
    startCalibration(performance.now());
  } else {
    startGame();
  }
}

function startCalibration(now) {
  app.detector = createGestureDetector();
  app.calibEnd = now + CALIBRATION_MS;
  app.phase = 'calibrating';
  hud.setCalibText('Procurando você…');
  hud.show('calib');
}

function startGame() {
  app.game = createGame({ difficulty: app.difficulty });
  app.poseInput = NEUTRAL_INPUT;
  app.pendingJump = app.pendingPunch = false;
  keyboard.read(); // descarta teclas apertadas no menu
  world.reset(biomeAt(0));
  hud.setLives(app.game.lives);
  hud.setMeters(0);
  hud.setCommand(null);
  hud.show(null);
  hud.banner(biomeAt(0).name, 'A expedição começou!');
  app.phase = 'playing';
}

function pause(reason) {
  app.phase = 'paused';
  app.pauseReason = reason;
  if (reason === 'body') {
    hud.setPause('Volte para a frente da câmera', 'O jogo continua quando você aparecer inteiro na tela.');
  } else {
    hud.setPause('Pausado', 'Aperte P para continuar.');
  }
  hud.show('pause');
}

function resume(now) {
  app.phase = 'resuming';
  app.resumeAt = now + 3000;
  hud.show('pause');
}

function endGame() {
  const meters = Math.floor(app.game.distance);
  const isNew = saveRecord(app.difficulty, meters);
  hud.setOver({ meters, record: loadRecord(app.difficulty), isNew });
  hud.setCommand(null);
  hud.show('over');
  sfx.play('over');
  app.phase = 'over';
}

function samplePose(now) {
  if (app.mode !== 'camera' || !app.cameraReady || now - app.lastPoseAt < POSE_INTERVAL_MS) return;
  app.lastPoseAt = now;
  app.landmarks = app.tracker.detect(video, now);
  if (app.detector?.calibrated) {
    app.poseInput = app.detector.update(app.landmarks, now);
    app.pendingJump ||= app.poseInput.jump;
    app.pendingPunch ||= app.poseInput.punch;
  }
  const ok = app.detector?.calibrated ? app.poseInput.bodyVisible : !!app.landmarks;
  hud.drawSkeleton(app.landmarks, ok);
}

function readInput() {
  if (app.mode === 'keyboard') return keyboard.read();
  const input = { ...app.poseInput, jump: app.pendingJump, punch: app.pendingPunch };
  app.pendingJump = app.pendingPunch = false;
  return input;
}

function handleEvent(ev) {
  switch (ev.type) {
    case 'warn': sfx.play('warn'); break;
    case 'hit': sfx.play('hit'); break;
    case 'miss': sfx.play('miss'); hud.flash(); break;
    case 'biomeChanged': {
      const b = biomeAt(ev.biomeIndex);
      world.setBiome(b);
      hud.banner(b.name);
      sfx.play('biome');
      break;
    }
    case 'lifeGained': hud.banner(biomeAt(app.game.biomeIndex).name, '+1 ❤'); break;
    case 'gameOver': endGame(); break;
  }
}

function tickCalibration(now) {
  const lms = app.landmarks;
  if (!app.detector.isVisible(lms)) {
    app.detector = createGestureDetector();
    app.calibEnd = now + CALIBRATION_MS;
    hud.setCalibText('Procurando você…');
    return;
  }
  app.detector.addCalibrationFrame(lms);
  const left = Math.ceil((app.calibEnd - now) / 1000);
  hud.setCalibText(left > 0 ? `Fique parado… ${left}` : 'Pronto!');
  if (now >= app.calibEnd) {
    if (app.detector.finishCalibration()) startGame();
    else startCalibration(now);
  }
}

function tickGame(dt) {
  const input = readInput();
  if (app.mode === 'camera' && !input.bodyVisible) {
    pause('body');
    return;
  }
  const g = app.game;
  for (const ev of step(g, input, dt)) handleEvent(ev);
  if (app.phase !== 'playing') return;

  const p = levelParams(g.difficulty, g.biomeIndex, g.cfg);
  const active = g.obstacles.find((o) => o.warned && !o.resolved);
  hud.setCommand(active ?? null, active ? (active.at - g.distance) / (p.warn * p.speed) : 0);
  hud.setLives(g.lives);
  hud.setMeters(g.distance);
  world.sync(g, input, dt);
}

function tickPaused(now) {
  if (app.pauseReason === 'body' && app.poseInput.bodyVisible) resume(now);
}

function tickResuming(now) {
  if (app.mode === 'camera' && !app.poseInput.bodyVisible) {
    pause('body');
    return;
  }
  hud.setPause(`Continuando em ${Math.max(1, Math.ceil((app.resumeAt - now) / 1000))}…`, '');
  if (now >= app.resumeAt) {
    app.pendingJump = app.pendingPunch = false;
    keyboard.read();
    hud.show(null);
    app.phase = 'playing';
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  samplePose(now);
  if (app.phase === 'calibrating') tickCalibration(now);
  else if (app.phase === 'playing') tickGame(dt);
  else if (app.phase === 'paused') tickPaused(now);
  else if (app.phase === 'resuming') tickResuming(now);
  world.render();
  requestAnimationFrame(frame);
}

document.querySelectorAll('[data-start]').forEach((btn) =>
  btn.addEventListener('click', () => start(btn.dataset.start, $('kb-mode').checked ? 'keyboard' : 'camera')),
);
$('btn-again').addEventListener('click', () => start(app.difficulty, app.mode));
$('btn-menu').addEventListener('click', showMenu);
$('btn-retry').addEventListener('click', () => start(app.difficulty, 'camera'));
$('btn-keyboard').addEventListener('click', () => start(app.difficulty, 'keyboard'));

window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyP') return;
  if (app.phase === 'playing') pause('manual');
  else if (app.phase === 'paused' && app.pauseReason === 'manual') resume(performance.now());
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && app.phase === 'playing') pause('manual');
});
window.addEventListener('resize', () => world.resize());

world.reset(biomeAt(0));
world.resize();
showMenu();
requestAnimationFrame(frame);
```

- [ ] **Step 8: Rodar todos os testes e o build**

Run:
```powershell
npm test
npm run build
```
Expected: todos os testes passam; o build conclui sem erros.

- [ ] **Step 9: Partida completa pelo teclado**

Run: `npm run dev`, abra `http://localhost:5173`, marque "Jogar pelo teclado" e clique em **Easy**.
Expected:
- A pista da floresta aparece em 1ª pessoa, com as faixas tracejadas e as árvores passando.
- O banner "Floresta — A expedição começou!" aparece e some em ~2 s.
- Os metros sobem e os comandos aparecem no alto com o anel e o bipe.
- Espaço, ⬇, ⬅/➡ e F resolvem os obstáculos; o caixote some no soco.
- Errar pisca a tela de vermelho e tira um coração.
- P pausa e retoma com "Continuando em 3…".
- Em 500 m o cenário vira o cânion, com o banner (e "+1 ❤" se faltava vida).
- Ao perder as 3 vidas, aparece a tela de fim com os metros e o recorde, que também aparece no menu.

Repita em **Hard**: sem apertar W, o personagem fica parado; apertando W rápido e repetidamente, ele avança.

- [ ] **Step 10: Partida pela câmera**

Desmarque "Jogar pelo teclado", clique em **Easy** e permita a câmera.
Expected: a miniatura com o esqueleto aparece; a calibração conta "Fique parado… 3, 2, 1"; o jogo começa; sair do quadro pausa com "Volte para a frente da câmera"; voltar retoma com a contagem.
Negue a permissão da câmera numa segunda tentativa (ícone de cadeado → bloquear) e confira a tela "Ops!" com a mensagem de acesso negado e os botões.

- [ ] **Step 11: Commit**

```powershell
git add src tests/camera.test.js
git commit -m "feat: mundo 3D, câmera com MediaPipe e loop do jogo"
```

---

### Task 11: Música gerada por código, com tema por bioma

> Executar **depois da Task 9 e antes da Task 10** (a Task 10 é manual e calibra o jogo já completo).

**Files:**
- Create: `src/audio/music.js`
- Modify: `src/audio/sfx.js` (expor o AudioContext), `src/biomes/floresta.js`, `src/biomes/canion.js`, `src/biomes/caverna.js`, `src/biomes/templo.js` (campo `music`), `src/main.js` (integração), `index.html` (ajuda do teclado)
- Test: `tests/music.test.js`

**Interfaces:**
- Consumes: `createSfx()` (Task 8), `BIOMES`/`biomeAt` (Task 7), `levelParams` (Task 3), fases e `handleEvent` de `main.js` (Task 9).
- Produces:
  - `Theme = { bpm, root (MIDI), scale: number[] (semitons), progression: number[] (graus por compasso), bassWave, leadWave, kick: string(16), hat: string(16), bass: string(16), melody: string(32) }`. Nos padrões, `x` = toca e `.` = pausa; na melodia, dígito = grau da escala somado ao grau do acorde do compasso.
  - Cada `Biome` ganha `music: Theme`.
  - `midiToFreq(midi) → Hz`, `scaleNote(theme, degree, octave?) → midi`, `barNotes(theme, bar) → Note[]`, com `Note = { step: 0..15, voice: 'kick'|'hat'|'bass'|'lead', midi?, len? }`
  - `createMusic(getContext: () => AudioContext|null) → { play(theme), stop(), setTempo(mult), toggleMute() → boolean }`
  - `createSfx()` passa a devolver também `context() → AudioContext|null`.

- [ ] **Step 1: Escrever os testes**

`tests/music.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { midiToFreq, scaleNote, barNotes, createMusic } from '../src/audio/music.js';
import { BIOMES } from '../src/biomes/index.js';

const theme = {
  bpm: 120, root: 60, scale: [0, 2, 4, 7, 9], progression: [0, 3],
  bassWave: 'sine', leadWave: 'triangle',
  kick: 'x...x...x...x...', hat: '..x...x...x...x.', bass: 'x.......x.......',
  melody: '0...2...........4...............',
};

describe('midiToFreq', () => {
  it('lá 440 e oitavas', () => {
    expect(midiToFreq(69)).toBeCloseTo(440);
    expect(midiToFreq(81)).toBeCloseTo(880);
  });
});

describe('scaleNote', () => {
  it('sobe pela escala e passa de oitava', () => {
    expect(scaleNote(theme, 0)).toBe(60);
    expect(scaleNote(theme, 2)).toBe(64);
    expect(scaleNote(theme, 5)).toBe(72);
    expect(scaleNote(theme, 0, -1)).toBe(48);
  });
});

describe('barNotes', () => {
  it('gera bateria, baixo e melodia nos passos marcados', () => {
    const n = barNotes(theme, 0);
    expect(n.filter((x) => x.voice === 'kick').map((x) => x.step)).toEqual([0, 4, 8, 12]);
    expect(n.filter((x) => x.voice === 'hat').map((x) => x.step)).toEqual([2, 6, 10, 14]);
    expect(n.filter((x) => x.voice === 'bass')).toEqual([
      { step: 0, voice: 'bass', midi: 48, len: 2 },
      { step: 8, voice: 'bass', midi: 48, len: 2 },
    ]);
    expect(n.filter((x) => x.voice === 'lead')).toEqual([
      { step: 0, voice: 'lead', midi: 72, len: 1 },
      { step: 4, voice: 'lead', midi: 76, len: 1 },
    ]);
  });
  it('o segundo compasso usa a segunda metade da melodia e o próximo grau da progressão', () => {
    const n = barNotes(theme, 1);
    expect(n.filter((x) => x.voice === 'bass')[0].midi).toBe(scaleNote(theme, 3, -1));
    expect(n.filter((x) => x.voice === 'lead')).toEqual([{ step: 0, voice: 'lead', midi: scaleNote(theme, 7, 1), len: 1 }]);
  });
});

describe('temas dos biomas', () => {
  it.each(BIOMES.map((b) => [b.id, b.music]))('%s tem um tema válido', (_, m) => {
    expect(m.bpm).toBeGreaterThan(60);
    expect(m.scale[0]).toBe(0);
    expect(m.progression.length).toBeGreaterThan(0);
    for (const k of ['kick', 'hat', 'bass']) expect(m[k]).toMatch(/^[x.]{16}$/);
    expect(m.melody).toMatch(/^[0-7.]{32}$/);
    expect(['sine', 'square', 'triangle', 'sawtooth']).toContain(m.bassWave);
    expect(['sine', 'square', 'triangle', 'sawtooth']).toContain(m.leadWave);
  });
  it('cada bioma tem um tema diferente', () => {
    expect(new Set(BIOMES.map((b) => b.music.bpm)).size).toBe(BIOMES.length);
  });
});

describe('createMusic sem áudio liberado', () => {
  it('não quebra quando ainda não há AudioContext', () => {
    const m = createMusic(() => null);
    expect(() => { m.play(theme); m.setTempo(1.2); m.stop(); }).not.toThrow();
    expect(m.toggleMute()).toBe(true);
    expect(m.toggleMute()).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- tests/music.test.js`
Expected: FAIL — módulo `src/audio/music.js` não existe.

- [ ] **Step 3: Implementar `src/audio/music.js`**

```js
const VOLUME = 0.12;
const LOOKAHEAD_S = 0.12;
const TICK_MS = 25;

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function scaleNote(theme, degree, octave = 0) {
  const n = theme.scale.length;
  const o = Math.floor(degree / n);
  const i = ((degree % n) + n) % n;
  return theme.root + theme.scale[i] + 12 * (o + octave);
}

export function barNotes(theme, bar) {
  const chord = theme.progression[bar % theme.progression.length];
  const half = (bar % 2) * 16;
  const notes = [];
  for (let s = 0; s < 16; s++) {
    if (theme.kick[s] === 'x') notes.push({ step: s, voice: 'kick' });
    if (theme.hat[s] === 'x') notes.push({ step: s, voice: 'hat' });
    if (theme.bass[s] === 'x') notes.push({ step: s, voice: 'bass', midi: scaleNote(theme, chord, -1), len: 2 });
    const m = theme.melody[half + s];
    if (m !== '.') notes.push({ step: s, voice: 'lead', midi: scaleNote(theme, chord + Number(m), 1), len: 1 });
  }
  return notes;
}

function makeNoise(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function createMusic(getContext) {
  let theme = null;
  let timer = null;
  let step = 0;
  let bar = 0;
  let nextTime = 0;
  let current = [];
  let tempo = 1;
  let muted = false;
  let master = null;
  let noise = null;

  const stepDur = () => 60 / (theme.bpm * tempo) / 4;

  function ensure() {
    const ctx = getContext();
    if (!ctx) return null;
    if (!master) {
      master = ctx.createGain();
      master.gain.value = muted ? 0 : VOLUME;
      master.connect(ctx.destination);
      noise = makeNoise(ctx);
    }
    return ctx;
  }

  function envelope(ctx, t, peak, dur) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    g.connect(master);
    return g;
  }

  function playNote(ctx, note, t) {
    const sd = stepDur();
    if (note.voice === 'kick') {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      osc.connect(envelope(ctx, t, 0.9, 0.15));
      osc.start(t);
      osc.stop(t + 0.16);
    } else if (note.voice === 'hat') {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7000;
      src.connect(hp).connect(envelope(ctx, t, 0.25, 0.04));
      src.start(t);
      src.stop(t + 0.05);
    } else {
      const osc = ctx.createOscillator();
      osc.type = note.voice === 'bass' ? theme.bassWave : theme.leadWave;
      osc.frequency.setValueAtTime(midiToFreq(note.midi), t);
      const dur = note.len * sd * 0.95;
      osc.connect(envelope(ctx, t, note.voice === 'bass' ? 0.45 : 0.18, dur));
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
  }

  function schedule() {
    const ctx = getContext();
    if (!ctx || !theme) return;
    while (nextTime < ctx.currentTime + LOOKAHEAD_S) {
      if (step === 0) current = barNotes(theme, bar);
      for (const n of current) if (n.step === step) playNote(ctx, n, nextTime);
      nextTime += stepDur();
      step = (step + 1) % 16;
      if (step === 0) bar += 1;
    }
  }

  return {
    play(newTheme) {
      const ctx = ensure();
      if (!ctx) return;
      theme = newTheme;
      step = 0;
      bar = 0;
      nextTime = ctx.currentTime + 0.05;
      clearInterval(timer);
      timer = setInterval(schedule, TICK_MS);
    },
    stop() {
      clearInterval(timer);
      timer = null;
    },
    setTempo(mult) {
      tempo = Math.min(1.3, Math.max(0.8, mult));
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : VOLUME;
      return muted;
    },
  };
}
```

- [ ] **Step 4: Acrescentar o tema `music` a cada bioma**

Em cada arquivo de bioma, acrescente a chave `music` ao objeto exportado (logo depois de `obstacles`):

`src/biomes/floresta.js`:
```js
  music: {
    bpm: 110, root: 60, scale: [0, 2, 4, 7, 9], progression: [0, 3, 4, 2],
    bassWave: 'sine', leadWave: 'triangle',
    kick: 'x...x...x...x...', hat: '..x...x...x...x.', bass: 'x.....x.x.......',
    melody: '0.2.4.2.3...2...0.2.4.5.4.2.1...',
  },
```

`src/biomes/canion.js`:
```js
  music: {
    bpm: 120, root: 57, scale: [0, 3, 5, 7, 10], progression: [0, 0, 3, 2],
    bassWave: 'triangle', leadWave: 'square',
    kick: 'x..x..x.x..x..x.', hat: 'x.x.x.x.x.x.x.x.', bass: 'x..x..x.x..x....',
    melody: '4...3.2.0.......2.3.4...2.......',
  },
```

`src/biomes/caverna.js`:
```js
  music: {
    bpm: 92, root: 50, scale: [0, 2, 3, 5, 7, 8, 10], progression: [0, 5, 3, 4],
    bassWave: 'sine', leadWave: 'sine',
    kick: 'x.......x.......', hat: '....x.......x...', bass: 'x.......x...x...',
    melody: '0...4...3.......2...5...4.......',
  },
```

`src/biomes/templo.js`:
```js
  music: {
    bpm: 104, root: 52, scale: [0, 1, 4, 5, 7, 8, 10], progression: [0, 1, 0, 6],
    bassWave: 'triangle', leadWave: 'sawtooth',
    kick: 'x...x.x.x...x...', hat: '..x...x...x...xx', bass: 'x...x...x...x.x.',
    melody: '4.5.4.2.1...0...2.4.5.6.5.4.2...',
  },
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npm test -- tests/music.test.js`
Expected: PASS (10 testes).

- [ ] **Step 6: Expor o AudioContext em `src/audio/sfx.js`**

No objeto devolvido por `createSfx`, acrescente o método:
```js
    context() {
      return ctx;
    },
```

- [ ] **Step 7: Integrar em `src/main.js`**

1. Import, junto aos outros:
```js
import { createMusic } from './audio/music.js';
```
2. Logo depois de `const sfx = createSfx();`:
```js
const music = createMusic(() => sfx.context());
```
3. Em `startGame()`, logo antes de `app.phase = 'playing';`:
```js
  music.play(biomeAt(0).music);
```
4. Em `pause(reason)`, como primeira linha:
```js
  music.stop();
```
5. Em `endGame()`, como primeira linha:
```js
  music.stop();
```
6. Em `showMenu()`, como primeira linha:
```js
  music.stop();
```
7. Em `handleEvent`, no `case 'biomeChanged'`, logo depois de `world.setBiome(b);`:
```js
      music.play(b.music);
```
8. Em `tickResuming(now)`, dentro do `if (now >= app.resumeAt) { ... }`, logo antes de `app.phase = 'playing';`:
```js
    music.play(biomeAt(app.game.biomeIndex).music);
```
9. Em `tickGame(dt)`, logo depois de `world.sync(g, input, dt);`:
```js
  const effort = g.difficulty === 'hard' ? 0.85 + 0.15 * Math.min(1, g.speed / p.speed) : 1;
  music.setTempo((1 + 0.05 * g.biomeIndex) * effort);
```
10. No listener de `keydown` da janela, trocar a primeira linha `if (e.code !== 'KeyP') return;` por:
```js
  if (e.code === 'KeyM') {
    music.toggleMute();
    return;
  }
  if (e.code !== 'KeyP') return;
```

- [ ] **Step 8: Atualizar a ajuda do teclado em `index.html`**

Trocar
```html
      <p class="help">Teclado: ⬅ ➡ faixa · Espaço pula · ⬇ agacha · F soco · W corre (Hard) · P pausa</p>
```
por
```html
      <p class="help">Teclado: ⬅ ➡ faixa · Espaço pula · ⬇ agacha · F soco · W corre (Hard) · P pausa · M música</p>
```

- [ ] **Step 9: Rodar todos os testes e o build**

Run:
```powershell
npm test
npm run build
```
Expected: todos os testes passam; o build conclui sem erros.

- [ ] **Step 10: Conferir no navegador**

Run: `npm run dev`, abra `http://localhost:5173`, marque "Jogar pelo teclado" e clique em **Easy**.
Expected: a música da floresta toca ao começar; P pausa a música e a retomada a reinicia; M liga e desliga; em 500 m a música troca para o tema do cânion; no fim de jogo e no menu ela para.

- [ ] **Step 11: Commit**

```powershell
git add src/audio src/biomes src/main.js index.html tests/music.test.js
git commit -m "feat: música gerada por código com tema por bioma"
```

---

### Task 12: Voz falando os comandos

> Executar **depois da Task 11**. Motivo: crianças pequenas nem sempre conseguem ler o comando na tela.

**Files:**
- Create: `src/audio/voice.js`
- Modify: `src/main.js` (falar no aviso, tecla V), `index.html` (ajuda do teclado)
- Test: `tests/voice.test.js`

**Interfaces:**
- Consumes: formato `GameObstacle` (`type`, `hint`) e o evento `warn` de `rules.step` (Task 3); `handleEvent` e o listener de `keydown` de `main.js` (Tasks 9 e 11).
- Produces:
  - `PHRASES = { jump: 'Pula!', duck: 'Agacha!', punch: 'Soco!', left: 'Esquerda!', right: 'Direita!', stay: 'Fica!' }`
  - `phraseFor(obstacle) → string`
  - `pickVoice(voices: SpeechSynthesisVoice[]) → voice|null` (prefere `pt-BR`, depois qualquer `pt*`)
  - `createVoice(synth = speechSynthesis) → { say(text), toggle() → boolean (true = ligada) }`. Sem `speechSynthesis` disponível, vira no-op.

- [ ] **Step 1: Escrever os testes**

`tests/voice.test.js`:
```js
import { describe, it, expect, beforeAll } from 'vitest';
import { PHRASES, phraseFor, pickVoice, createVoice } from '../src/audio/voice.js';

beforeAll(() => {
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text; }
  };
});

function fakeSynth(voices = []) {
  return {
    spoken: [],
    cancelled: 0,
    getVoices: () => voices,
    addEventListener() {},
    cancel() { this.cancelled++; },
    speak(u) { this.spoken.push(u); },
  };
}

describe('phraseFor', () => {
  it('fala o comando de cada obstáculo', () => {
    expect(phraseFor({ type: 'jump' })).toBe('Pula!');
    expect(phraseFor({ type: 'duck' })).toBe('Agacha!');
    expect(phraseFor({ type: 'punch' })).toBe('Soco!');
    expect(phraseFor({ type: 'lane', hint: -1 })).toBe('Esquerda!');
    expect(phraseFor({ type: 'lane', hint: 1 })).toBe('Direita!');
    expect(phraseFor({ type: 'lane', hint: 0 })).toBe('Fica!');
  });
});

describe('pickVoice', () => {
  it('prefere pt-BR, depois qualquer português', () => {
    const br = { lang: 'pt-BR', name: 'Maria' };
    const pt = { lang: 'pt-PT', name: 'Helia' };
    const en = { lang: 'en-US', name: 'Zira' };
    expect(pickVoice([en, pt, br])).toBe(br);
    expect(pickVoice([en, pt])).toBe(pt);
    expect(pickVoice([en])).toBe(null);
  });
});

describe('createVoice', () => {
  it('fala em pt-BR, interrompendo a fala anterior', () => {
    const br = { lang: 'pt-BR', name: 'Maria' };
    const s = fakeSynth([br]);
    const v = createVoice(s);
    v.say(PHRASES.jump);
    expect(s.cancelled).toBe(1);
    expect(s.spoken).toHaveLength(1);
    expect(s.spoken[0].text).toBe('Pula!');
    expect(s.spoken[0].lang).toBe('pt-BR');
    expect(s.spoken[0].voice).toBe(br);
  });
  it('desligada não fala', () => {
    const s = fakeSynth();
    const v = createVoice(s);
    expect(v.toggle()).toBe(false);
    v.say('Pula!');
    expect(s.spoken).toHaveLength(0);
    expect(v.toggle()).toBe(true);
  });
  it('sem speechSynthesis não quebra', () => {
    const v = createVoice(undefined);
    expect(() => v.say('Pula!')).not.toThrow();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- tests/voice.test.js`
Expected: FAIL — módulo `src/audio/voice.js` não existe.

- [ ] **Step 3: Implementar `src/audio/voice.js`**

```js
export const PHRASES = {
  jump: 'Pula!',
  duck: 'Agacha!',
  punch: 'Soco!',
  left: 'Esquerda!',
  right: 'Direita!',
  stay: 'Fica!',
};

export function phraseFor(o) {
  if (o.type === 'lane') {
    if (o.hint < 0) return PHRASES.left;
    if (o.hint > 0) return PHRASES.right;
    return PHRASES.stay;
  }
  return PHRASES[o.type];
}

export function pickVoice(voices) {
  return (
    voices.find((v) => v.lang === 'pt-BR') ??
    voices.find((v) => v.lang?.toLowerCase().startsWith('pt')) ??
    null
  );
}

export function createVoice(synth = globalThis.speechSynthesis) {
  let enabled = true;
  let voice = null;
  const load = () => {
    voice = pickVoice(synth?.getVoices?.() ?? []);
  };
  load();
  synth?.addEventListener?.('voiceschanged', load);

  return {
    say(text) {
      if (!synth || !enabled || !text) return;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'pt-BR';
      if (voice) u.voice = voice;
      u.rate = 1.2;
      u.pitch = 1.1;
      synth.speak(u);
    },
    toggle() {
      enabled = !enabled;
      if (!enabled) synth?.cancel();
      return enabled;
    },
  };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test -- tests/voice.test.js`
Expected: PASS (6 testes).

- [ ] **Step 5: Integrar em `src/main.js`**

1. Import, junto aos outros:
```js
import { createVoice, phraseFor } from './audio/voice.js';
```
2. Logo depois da linha `const music = createMusic(() => sfx.context());`:
```js
const voice = createVoice();
```
3. Em `handleEvent`, trocar
```js
    case 'warn': sfx.play('warn'); break;
```
por
```js
    case 'warn': sfx.play('warn'); voice.say(phraseFor(ev.obstacle)); break;
```
4. No listener de `keydown` da janela, logo antes do bloco `if (e.code === 'KeyM') {`:
```js
  if (e.code === 'KeyV') {
    voice.toggle();
    return;
  }
```

- [ ] **Step 6: Atualizar a ajuda do teclado em `index.html`**

Trocar ` · M música</p>` por ` · M música · V voz</p>` na linha `<p class="help">…`.

- [ ] **Step 7: Rodar todos os testes e o build**

Run:
```powershell
npm test
npm run build
```
Expected: todos os testes passam; o build conclui sem erros.

- [ ] **Step 8: Commit**

```powershell
git add src/audio/voice.js src/main.js index.html tests/voice.test.js
git commit -m "feat: voz em português falando os comandos"
```

---

### Task 10: Calibração com a webcam real

**Files:**
- Modify: `src/config.js` (somente valores de `GESTURE`, conforme os testes)

**Interfaces:**
- Consumes: jogo completo da Task 9.
- Produces: limites de `GESTURE` ajustados para adulto e criança; `punchMode` definido.

- [ ] **Step 1: Teste dos movimentos com um adulto (Easy, câmera)**

A 2–3 m da câmera, faça cada movimento 10 vezes quando o comando aparecer e anote os acertos:

| Movimento | Acertos / 10 | Falsos disparos? |
|---|---|---|
| Pular | | |
| Agachar | | |
| Passo para a esquerda | | |
| Passo para a direita | | |
| Soco frontal | | |

Meta: ≥ 9/10 em cada um e nenhum disparo falso ao ficar parado ou se inclinar.

- [ ] **Step 2: Ajustar os limites que falharem**

Regras de ajuste em `src/config.js` (`GESTURE`):
- Pulo não detectado → reduza `jumpRise` em 0,03 por vez (mínimo 0,08). Pulo falso → aumente.
- Agacho não detectado → reduza `duckDrop` em 0,05 por vez (mínimo 0,15).
- Troca de faixa difícil → reduza `laneOffset` em 0,1; faixa "piscando" → aumente `laneHysteresis` em 0,05.
- Soco frontal < 9/10 depois de reduzir `punchZSpeed` até 1,5 → troque `punchMode` para `'up'` (plano B da especificação) e repita o teste com o soco para o alto.
- Detecção atrasada → aumente `smoothingAlpha` para 0,7; tremida → reduza para 0,35.

Rode `npm test` depois de cada ajuste para garantir que nada quebrou (os testes fixam só os valores iniciais em `tests/config.test.js`; atualize esse teste para os novos valores quando mudar `jumpRise`, `duckDrop`, `laneOffset` ou `punchElbowDeg`).

- [ ] **Step 3: Teste de corrida (Hard, câmera)**

Corra no lugar por 30 s em ritmo moderado e depois pare.
Expected: a velocidade sobe em poucos segundos e cai até zero ao parar. Se a corrida não for reconhecida, reduza `kneeLift` em 0,05 por vez (mínimo 0,12).

- [ ] **Step 4: Teste com uma criança (se possível)**

Repita os Steps 1 e 3 com uma criança no modo Easy. Se algo falhar só com ela, ajuste no sentido de facilitar e repita o teste com o adulto para conferir que não surgiram disparos falsos.

- [ ] **Step 5: Conferir o desempenho**

Com o jogo rodando pela câmera, abra o DevTools (F12) → aba Performance → grave 10 s.
Expected: render perto de 60 fps. Se ficar abaixo de 45 fps, reduza `PROP_COUNT` em `src/world/scene.js` para 40.

- [ ] **Step 6: Commit**

```powershell
git add src/config.js tests/config.test.js src/world/scene.js
git commit -m "tune: limites de detecção calibrados com webcam real"
```
