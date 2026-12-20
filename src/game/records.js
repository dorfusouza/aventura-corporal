const key = (difficulty) => `aventura-corporal:recorde:${difficulty}`;

export function loadRecord(difficulty, storage) {
  try {
    const s = storage ?? globalThis.localStorage;
    const v = Number(s?.getItem(key(difficulty)));
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

export function saveRecord(difficulty, meters, storage) {
  const value = Math.floor(meters);
  if (value <= loadRecord(difficulty, storage)) return false;
  try {
    const s = storage ?? globalThis.localStorage;
    s.setItem(key(difficulty), String(value));
    return true;
  } catch {
    return false;
  }
}
