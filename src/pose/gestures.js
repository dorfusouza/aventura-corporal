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

const ARMS = [
  [LM.L_SHOULDER, LM.L_ELBOW, LM.L_WRIST],
  [LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST],
];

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
      visible = true;
      return true;
    },
    update(raw, tMs) {
      if (!base) throw new Error('Detector de gestos não calibrado');
      const dtS = lastT === null ? 0 : (tMs - lastT) / 1000;
      lastT = tMs;
      const out = { lane, ducking: false, jump: false, punch: false, cadence: 0, bodyVisible: visible };

      if (!isVisible(raw)) {
        if (lostSince === null) lostSince = tMs;
        if (tMs - lostSince > cfg.lostMs) visible = false;
        out.bodyVisible = visible;
        out.cadence = cadence(tMs);
        prevWristZ = null;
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
      out.punch = detectPunch(lms, tMs, dtS);
      trackKnees(lms, tMs);
      out.cadence = cadence(tMs);
      return out;
    },
  };
}
