export const CONTROL_MODES = ['camera', 'keyboard', 'touch'];
const KEY = 'aventura-corporal:controls';

export function loadControls(fallback, storage) {
  try {
    const v = (storage ?? globalThis.localStorage).getItem(KEY);
    return CONTROL_MODES.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

export function saveControls(mode, storage) {
  try {
    (storage ?? globalThis.localStorage).setItem(KEY, mode);
  } catch {
    /* sem armazenamento: vale só nesta sessão */
  }
}
