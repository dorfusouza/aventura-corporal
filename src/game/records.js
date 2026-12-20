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
