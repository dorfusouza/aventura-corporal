const LANDSCAPE = 1.2;
const H_HALF = (37.5 * Math.PI) / 180;

export function baseFov(aspect) {
  if (aspect >= LANDSCAPE) return 70;
  const v = (2 * Math.atan(Math.tan(H_HALF) / aspect) * 180) / Math.PI;
  return Math.min(105, Math.max(70, v));
}
