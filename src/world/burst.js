const DURATION = 0.5;

export function createBurst(group) {
  const body = group.getObjectByName('body') ?? group;
  const marker = group.getObjectByName('marker');
  if (marker) marker.visible = false;
  const pieces = body.children.map((p, i) => ({
    p,
    v: { x: (p.position.x !== 0 ? p.position.x : i - 1) * 1.5 + (Math.random() - 0.5), y: 4 + Math.random() * 2, z: 2 + Math.random() * 2 },
    spin: (Math.random() - 0.5) * 10,
    s0: p.scale.clone(),
  }));
  let t = 0;
  return {
    update(dt) {
      t += dt;
      const k = Math.min(1, t / DURATION);
      for (const q of pieces) {
        q.v.y -= 12 * dt;
        q.p.position.x += q.v.x * dt;
        q.p.position.y += q.v.y * dt;
        q.p.position.z += q.v.z * dt;
        q.p.rotation.x += q.spin * dt;
        q.p.scale.copy(q.s0).multiplyScalar(1 - k * 0.9);
      }
      return t < DURATION;
    },
  };
}
