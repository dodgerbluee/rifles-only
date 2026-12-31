/**
 * Lighting for weapon previews, portraits and the dev armory: a small painted
 * environment (softboxes or a blue-hour sky) baked to a PMREM so metals have
 * something real to reflect, plus matching key, fill and practical lights.
 */
import * as THREE from "three";

export type StudioMood = "studio" | "dusk";

const sky = /* glsl */ `
varying vec3 vDir;
uniform vec3 zenith, horizon, ground, glow;
uniform vec3 glowDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = mix(horizon, zenith, pow(clamp(h, 0., 1.), .55));
  c = mix(c, ground, smoothstep(.02, -.16, h));
  float g = max(dot(normalize(d * vec3(1., 2.4, 1.)), normalize(glowDir)), 0.);
  c += glow * (pow(g, 6.) * .55 + pow(g, 48.) * 2.2) * smoothstep(-.12, .02, h);
  gl_FragColor = vec4(c, 1.);
}`;

function dome(mood: StudioMood) {
  const dusk = mood === "dusk";
  const col = (r: number, g: number, b: number) => ({ value: new THREE.Color().setRGB(r, g, b) });
  return new THREE.Mesh(
    new THREE.SphereGeometry(20, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        zenith: dusk ? col(0.075, 0.13, 0.27) : col(0.03, 0.036, 0.05),
        horizon: dusk ? col(0.36, 0.42, 0.58) : col(0.07, 0.078, 0.1),
        ground: dusk ? col(0.17, 0.2, 0.27) : col(0.018, 0.018, 0.02),
        glow: dusk ? col(2.4, 1.0, 0.36) : col(0.2, 0.11, 0.05),
        glowDir: { value: new THREE.Vector3(-0.7, 0.05, -0.72) },
      },
      vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
      fragmentShader: sky,
    }),
  );
}

/** Bake the environment for `renderer`. Use as scene.environment. */
export function studioEnvironment(renderer: THREE.WebGLRenderer, mood: StudioMood = "studio") {
  const s = new THREE.Scene();
  s.add(dome(mood));
  const card = (x: number, y: number, z: number, w: number, h: number, r: number, g: number, b: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(r, g, b), side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  if (mood === "studio") {
    // Long overhead strip, cool side box and a warm practical low behind.
    card(-1.5, 7, 1.5, 9, 1.5, 9, 9.4, 10.4);
    card(7, 2.2, 3.5, 2.2, 5.5, 2.4, 3.1, 4.6);
    card(-7, 1.4, -3, 1.4, 5, 7.6, 3.5, 1.1);
    card(-5, 3, 6, 5, 5, 0.9, 1, 1.25);
    card(2, -5, 5, 9, 5, 0.3, 0.32, 0.4);
  } else {
    card(8, 4.5, -6, 1.5, 1.2, 34, 16, 5);
    card(-9, 3, 5, 2, 1.6, 9, 4.2, 1.3);
  }
  const p = new THREE.PMREMGenerator(renderer);
  const rt = p.fromScene(s, mood === "studio" ? 0.012 : 0.02);
  p.dispose();
  s.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return rt.texture;
}

/** Key, cool fill and warm kicker for product shots. */
export function studioLights(scene: THREE.Object3D) {
  const key = new THREE.DirectionalLight(0xeaf0ff, 2.1);
  key.position.set(-1.6, 3.2, 2.4);
  const kick = new THREE.DirectionalLight(0xff9a44, 2.6);
  kick.position.set(-2.4, 0.9, -2.8);
  const rim = new THREE.DirectionalLight(0x86a9ff, 1.7);
  rim.position.set(3.2, 1.4, -1.8);
  scene.add(key, kick, rim, new THREE.HemisphereLight(0x8ea2c8, 0x1c1814, 0.5));
}
