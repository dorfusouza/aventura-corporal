// Pose neutra: tronco (ombros→quadril) = 0,25; largura de ombros = 0,1.
const BASE = {
  0: [0.5, 0.2],
  11: [0.45, 0.3], 12: [0.55, 0.3],
  13: [0.43, 0.4], 14: [0.57, 0.4],
  15: [0.43, 0.5], 16: [0.57, 0.5],
  23: [0.47, 0.55], 24: [0.53, 0.55],
  25: [0.47, 0.72], 26: [0.53, 0.72],
  27: [0.47, 0.9], 28: [0.53, 0.9],
};

export const ALL = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
export const UPPER = [0, 11, 12, 13, 14, 15, 16];

export function neutralPose() {
  return Array.from({ length: 33 }, (_, i) => {
    const [x, y] = BASE[i] ?? [0.5, 0.5];
    return { x, y, z: 0, visibility: 1 };
  });
}

export function move(lms, indices, { dx = 0, dy = 0, dz = 0 } = {}) {
  const out = lms.map((p) => ({ ...p }));
  for (const i of indices) {
    out[i].x += dx;
    out[i].y += dy;
    out[i].z += dz;
  }
  return out;
}

export function hidden() {
  return neutralPose().map((p) => ({ ...p, visibility: 0.1 }));
}

export function calibrated(createGestureDetector, overrides = {}) {
  const d = createGestureDetector({ smoothingAlpha: 1, ...overrides });
  for (let i = 0; i < 10; i++) d.addCalibrationFrame(neutralPose());
  d.finishCalibration();
  return d;
}
