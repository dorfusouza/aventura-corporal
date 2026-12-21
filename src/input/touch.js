export const TOUCH = { swipeMin: 40, tapMax: 15, tapMs: 300, duckMs: 900 };

export function classifyGesture(dx, dy, ms) {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax < TOUCH.tapMax && ay < TOUCH.tapMax) return ms <= TOUCH.tapMs ? 'tap' : null;
  if (Math.max(ax, ay) < TOUCH.swipeMin) return null;
  if (ax > ay) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

export function createTouchInput(target, { now = () => performance.now(), runPad = null } = {}) {
  const st = { lane: 0, duckUntil: -Infinity, jump: false, punch: false, presses: [] };
  const starts = new Map(); // pointerId → { x, y, t }

  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    starts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now() });
  }

  function onUp(e) {
    const s = starts.get(e.pointerId);
    if (!s) return;
    starts.delete(e.pointerId);
    switch (classifyGesture(e.clientX - s.x, e.clientY - s.y, now() - s.t)) {
      case 'left': st.lane = Math.max(-1, st.lane - 1); break;
      case 'right': st.lane = Math.min(1, st.lane + 1); break;
      case 'up': st.jump = true; st.duckUntil = -Infinity; break;
      case 'down': st.duckUntil = now() + TOUCH.duckMs; break;
      case 'tap': st.punch = true; break;
      default: return;
    }
    e.preventDefault?.();
  }

  function onCancel(e) {
    starts.delete(e.pointerId);
  }

  function onRun(e) {
    e.preventDefault?.();
    st.presses.push(now());
  }

  target.addEventListener('pointerdown', onDown);
  target.addEventListener('pointerup', onUp);
  target.addEventListener('pointercancel', onCancel);
  runPad?.addEventListener('pointerdown', onRun);

  return {
    read() {
      const t = now();
      st.presses = st.presses.filter((p) => t - p <= 2000);
      const out = {
        lane: st.lane,
        ducking: t < st.duckUntil,
        jump: st.jump,
        punch: st.punch,
        cadence: st.presses.length / 2,
        bodyVisible: true,
      };
      st.jump = false;
      st.punch = false;
      return out;
    },
    reset() {
      st.lane = 0;
      st.duckUntil = -Infinity;
      st.jump = false;
      st.punch = false;
      st.presses = [];
      starts.clear();
    },
    dispose() {
      target.removeEventListener('pointerdown', onDown);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onCancel);
      runPad?.removeEventListener('pointerdown', onRun);
    },
  };
}
