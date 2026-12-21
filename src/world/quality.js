export const QUALITY = {
  high: { shadows: true, bloom: true, pixelRatio: 1.5, particles: 1, clouds: true },
  low: { shadows: false, bloom: false, pixelRatio: 1, particles: 0.5, clouds: false },
};

const KEY = 'aventura-corporal:quality';

export function loadQuality(storage, fallback = 'high') {
  try {
    const v = (storage ?? globalThis.localStorage).getItem(KEY);
    return v === 'low' || v === 'high' ? v : fallback;
  } catch {
    return fallback;
  }
}

export function saveQuality(level, storage) {
  try {
    (storage ?? globalThis.localStorage).setItem(KEY, level);
  } catch {
    /* sem armazenamento: fica só nesta sessão */
  }
}

export function createQualityMonitor({ minFps = 40, holdS = 3 } = {}) {
  let winT = 0, winFrames = 0, lowFor = 0, fired = false;
  return {
    sample(dt) {
      if (fired) return false;
      winT += dt;
      winFrames += 1;
      if (winT < 0.5) return false;
      const fps = winFrames / winT;
      lowFor = fps < minFps ? lowFor + winT : 0;
      winT = 0;
      winFrames = 0;
      if (lowFor >= holdS) {
        fired = true;
        return true;
      }
      return false;
    },
    reset() {
      winT = winFrames = lowFor = 0;
      fired = false;
    },
  };
}
