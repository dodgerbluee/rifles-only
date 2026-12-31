/**
 * Muzzle flash: a hot core, a ragged star across the bore and tongues of gas
 * thrown forward. Colours are HDR so the core blooms. Every time the mesh is
 * shown it takes a new roll and shape, then burns down over ~50 ms.
 */
import * as THREE from "three";

const vertex = /* glsl */ `
attribute vec3 kind; // sheet, phase, aspect
varying vec2 vUv2;
varying vec3 vKind;
uniform float uRoll, uAge, uSize;
void main() {
  vUv2 = uv * 2. - 1.;
  vKind = kind;
  float c = cos(uRoll), s = sin(uRoll);
  float puff = uSize * (.72 + .5 * smoothstep(0., .4, uAge));
  vec3 p = position * vec3(puff, puff, uSize * (.8 + .5 * uAge));
  p.xy = mat2(c, s, -s, c) * p.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;

const fragment = /* glsl */ `
varying vec2 vUv2;
varying vec3 vKind;
uniform float uSeed, uAge;
float h(float n) { return fract(sin(n * 91.7 + uSeed * 37.3) * 43758.5); }
float n1(float x) { float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(h(i), h(i+1.), f); }
float n2(vec2 p) { return n1(p.x + 17. * floor(p.y)) * (1. - fract(p.y)) + n1(p.x + 17. * floor(p.y + 1.)) * fract(p.y); }
void main() {
  vec2 p = vUv2;
  float heat;
  if (vKind.x < .5) {
    float r = length(p), a = atan(p.y, p.x);
    // Five uneven petals with ragged tips.
    float petal = pow(abs(cos(a * 2.5 + .6 * sin(a + uSeed * 6.))), 5.);
    float reach = .2 + (.34 + .5 * h(floor((a + 3.1416) / 1.2566))) * petal + .1 * n1(a * 9. + 40.);
    heat = smoothstep(reach, reach * .12, r) * (.75 + .5 * n2(vec2(a * 5., r * 7.)));
    heat += .95 * exp(-r * r * 42.) + .16 * exp(-r * r * 6.);
  } else {
    // Tongue: u runs forward from the crown.
    float u = p.x * .5 + .5;
    float w = .52 * pow(sin(3.1416 * pow(u, .52)), .8) * (.7 + .6 * n1(u * 7. + vKind.y * 9.));
    float e = abs(p.y + .16 * (n1(u * 5. + 3.) - .5)) / max(w, .02);
    heat = smoothstep(1., .1, e) * (1. - u * .75) * (.6 + .7 * n2(vec2(u * 9., p.y * 6. + vKind.y)));
  }
  heat *= 1. - smoothstep(.55, 1., max(abs(p.x), abs(p.y)));
  heat *= 1. - .72 * uAge;
  vec3 col = mix(vec3(1.5, .2, .02), vec3(5., 1.7, .34), smoothstep(.04, .42, heat));
  col = mix(col, vec3(15., 10.5, 5.6), smoothstep(.42, 1., heat));
  gl_FragColor = vec4(col * smoothstep(0., .3, heat), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function flashMesh(x: number, y: number, z: number) {
  const pos: number[] = [],
    uv: number[] = [],
    kind: number[] = [],
    idx: number[] = [];
  const sheet = (corners: [number, number, number][], k: [number, number, number]) => {
    const b = pos.length / 3;
    corners.forEach((c, i) => {
      pos.push(...c);
      uv.push(i === 1 || i === 2 ? 1 : 0, i > 1 ? 1 : 0);
      kind.push(...k);
    });
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const s = 0.13;
  sheet([[-s, -s, -0.012], [s, -s, -0.012], [s, s, -0.012], [-s, s, -0.012]], [0, 0, 1]);
  sheet([[-s * 0.6, -s * 0.6, -0.05], [s * 0.6, -s * 0.6, -0.05], [s * 0.6, s * 0.6, -0.05], [-s * 0.6, s * 0.6, -0.05]], [0, 1, 1]);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3,
      c = Math.cos(a) * 0.05,
      d = Math.sin(a) * 0.05;
    sheet([[-c, -d, 0.004], [-c, -d, -0.24], [c, d, -0.24], [c, d, 0.004]], [1, i, 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("kind", new THREE.Float32BufferAttribute(kind, 3));
  g.setIndex(idx);
  const uniforms = { uRoll: { value: 0 }, uSeed: { value: 0.3 }, uAge: { value: 0 }, uSize: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = "muzzle-flash";
  mesh.position.set(x, y, z);
  mesh.visible = false;
  mesh.frustumCulled = false;
  let last = -1e4,
    born = 0;
  mesh.onBeforeRender = () => {
    const now = performance.now();
    if (now - last > 70) {
      born = now;
      uniforms.uRoll.value = Math.random() * Math.PI * 2;
      uniforms.uSeed.value = Math.random();
      uniforms.uSize.value = 0.85 + Math.random() * 0.4;
    }
    last = now;
    uniforms.uAge.value = mesh.userData.freeze ? 0.15 : Math.min(1, (now - born) / 60);
    mat.uniformsNeedUpdate = true;
  };
  return mesh;
}
