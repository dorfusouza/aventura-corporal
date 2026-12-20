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
    punch: () => { tone(95, 0.2, 'sine', 0, 0.55); tone(55, 0.28, 'triangle', 0, 0.45); tone(1400, 0.04, 'square', 0, 0.07); },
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
    context() {
      return ctx;
    },
  };
}
