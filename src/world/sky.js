import * as THREE from 'three';

export function createSky() {
  const uniforms = {
    top: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0.3, 0.35, -1).normalize() },
    sunOn: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunColor; uniform vec3 sunDir; uniform float sunOn; varying vec3 vDir;
      void main(){ float h = clamp(vDir.y * 1.6 + 0.1, 0.0, 1.0); vec3 col = mix(horizon, top, h);
      float d = max(dot(normalize(vDir), sunDir), 0.0); col += sunOn * sunColor * (pow(d, 900.0) * 1.5 + pow(d, 12.0) * 0.25);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 16), mat);
  dome.renderOrder = -1;

  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.55, flatShading: true, fog: false });
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(4 + (j % 2) * 2, 0), cloudMat);
      s.position.set(j * 4.5 - 7, (j % 2) * 1.5, (j % 3) - 1);
      s.scale.y = 0.55;
      c.add(s);
    }
    c.position.set((i - 4) * 40 + (i % 2) * 15, 45 + (i % 3) * 8, -160 - (i % 4) * 25);
    clouds.add(c);
  }
  const object = new THREE.Group();
  object.add(dome, clouds);
  let cloudsWanted = true;
  let cloudsBiome = true;

  return {
    object,
    setBiome(b) {
      uniforms.top.value.set(b.skyTop);
      uniforms.horizon.value.set(b.skyHorizon);
      uniforms.sunOn.value = b.sunColor ? 1 : 0;
      if (b.sunColor) uniforms.sunColor.value.set(b.sunColor);
      cloudsBiome = !!b.clouds;
      clouds.visible = cloudsBiome && cloudsWanted;
    },
    setClouds(on) {
      cloudsWanted = on;
      clouds.visible = cloudsBiome && cloudsWanted;
    },
    update(dt) {
      for (const c of clouds.children) {
        c.position.x += dt * 1.5;
        if (c.position.x > 260) c.position.x = -260;
      }
    },
  };
}
