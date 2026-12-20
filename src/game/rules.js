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
