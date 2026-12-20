export const TUTORIAL = {
  hitCooldown: 0.8,
  stationCooldown: 1.2,
  idleRepeat: 6,
  runSeconds: 5,
  runMinCadence: 1.0,
};

export const STATIONS = [
  { id: 'jump', reps: 3, obstacle: { type: 'jump', blocked: [], hint: 0 } },
  { id: 'duck', reps: 3, obstacle: { type: 'duck', blocked: [], hint: 0 } },
  { id: 'left', reps: 3, obstacle: { type: 'lane', blocked: [0, 1], hint: -1 } },
  { id: 'right', reps: 3, obstacle: { type: 'lane', blocked: [-1, 0], hint: 1 } },
  { id: 'punch', reps: 3, obstacle: { type: 'punch', blocked: [], hint: 0 } },
  { id: 'run', seconds: TUTORIAL.runSeconds, obstacle: null },
];

export function createTutorial() {
  return {
    index: 0,
    count: 0,
    runTime: 0,
    cooldown: 0,
    pending: null,
    idle: 0,
    prevLane: 0,
    prevDucking: false,
    rep: 0,
    done: false,
  };
}

export function currentStation(st) {
  return st.done ? null : STATIONS[st.index];
}

export function startTutorial(st) {
  return [{ type: 'instruct', station: STATIONS[st.index] }];
}

function finishStation(st, events) {
  const station = STATIONS[st.index];
  events.push({ type: 'stationDone', station });
  st.rep++;
  if (st.index === STATIONS.length - 1) {
    st.done = true;
    st.pending = null;
    st.cooldown = 0;
    events.push({ type: 'done' });
    return;
  }
  st.pending = 'station';
  st.cooldown = TUTORIAL.stationCooldown;
}

function detect(station, st, input) {
  switch (station.id) {
    case 'jump': return input.jump;
    case 'duck': return input.ducking && !st.prevDucking;
    case 'left': return input.lane === -1 && st.prevLane !== -1;
    case 'right': return input.lane === 1 && st.prevLane !== 1;
    case 'punch': return input.punch;
    default: return false;
  }
}

export function stepTutorial(st, input, dt) {
  const events = [];
  if (st.done) return events;
  const station = STATIONS[st.index];

  if (st.pending) {
    st.cooldown -= dt;
    st.prevLane = input.lane;
    st.prevDucking = input.ducking;
    if (st.cooldown > 1e-9) return events;
    if (st.pending === 'station') {
      st.index++;
      st.count = 0;
      st.runTime = 0;
      st.idle = 0;
      events.push({ type: 'instruct', station: STATIONS[st.index] });
    }
    st.pending = null;
    st.cooldown = 0;
    return events;
  }

  if (station.id === 'run') {
    if (input.cadence >= TUTORIAL.runMinCadence) {
      st.runTime = Math.min(station.seconds, st.runTime + dt);
      st.idle = 0;
      if (st.runTime >= station.seconds - 1e-9) finishStation(st, events);
    } else {
      st.idle += dt;
    }
  } else if (detect(station, st, input)) {
    st.count++;
    st.idle = 0;
    st.rep++;
    events.push({ type: 'hit', station, count: st.count, total: station.reps });
    if (st.count >= station.reps) {
      finishStation(st, events);
    } else {
      if (station.id === 'left' || station.id === 'right') events.push({ type: 'center' });
      st.pending = 'hit';
      st.cooldown = TUTORIAL.hitCooldown;
    }
  } else {
    st.idle += dt;
  }

  st.prevLane = input.lane;
  st.prevDucking = input.ducking;

  if (!st.done && !st.pending && st.idle >= TUTORIAL.idleRepeat - 1e-9) {
    st.idle = 0;
    events.push({ type: 'instruct', station });
  }
  return events;
}

export function skipStation(st) {
  if (st.done) return [];
  if (st.pending === 'station') {
    // a estação atual já terminou e espera o intervalo: encerra a pausa e instrui a próxima
    st.index++;
    st.count = 0;
    st.runTime = 0;
    st.idle = 0;
    st.pending = null;
    st.cooldown = 0;
    return [{ type: 'instruct', station: STATIONS[st.index] }];
  }
  const events = [];
  st.pending = null;
  st.cooldown = 0;
  finishStation(st, events);
  return events;
}
