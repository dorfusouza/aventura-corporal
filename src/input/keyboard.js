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
    reset() {
      st.lane = 0;
      st.ducking = false;
      st.jump = false;
      st.punch = false;
      st.presses = [];
    },
    dispose() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
    },
  };
}
