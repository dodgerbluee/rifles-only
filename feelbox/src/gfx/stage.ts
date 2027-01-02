import * as THREE from "three";
import type { World } from "../world";
import { dressMap } from "./dress";
import { Fx } from "./fx";
import { moodFor, sunDirection, type Mood } from "./moods";
import { lens, Pipeline, QUALITY, type Halo, type Quality } from "./pipeline";
import { makeSky } from "./sky";
import { SurfaceMap, solidOf, type Solid } from "../surface";
import { bakeSurfaces, KINDS, surfaceMaterial, world as shared, type Kind } from "./surfaces";
import { makeWeather } from "./weather";

export { lens };
export type { Quality };

let renderer: THREE.WebGLRenderer | null = null;
let pipe: Pipeline | null = null;
let halos: Halo[] = [];
let sky: THREE.Mesh | null = null;
let probe: THREE.WebGLRenderTarget | null = null;
let mood: Mood | null = null;
let clock = 0;
export const fx: Fx = typeof document === "undefined" ? (null as unknown as Fx) : new Fx();

export function initStage(r: THREE.WebGLRenderer) {
  renderer = r;
  pipe = new Pipeline(r);
  return pipe;
}

export function setQuality(q: Quality) {
  pipe?.setQuality(q);
}
/** Free the last map's GPU memory; scene removal alone leaks it. */
function strikeStage() {
  for (const o of struck.splice(0)) {
    o.traverse((c) => {
      if (c instanceof THREE.DirectionalLight) c.shadow.map?.dispose();
      if (!(c instanceof THREE.Mesh || c instanceof THREE.Points)) return;
      c.geometry.dispose();
      for (const q of [c.material].flat() as THREE.Material[]) q.dispose();
    });
  }
}
const struck: THREE.Object3D[] = [];
export const currentMood = () => mood;

let signs3d: THREE.Sprite[] = [];
export const siteSigns = () => signs3d;

let surfaces: SurfaceMap | null = null;
/** What is at this point. `open` says it lies under the sky, where snow settles. */
export function touch(p: THREE.Vector3, n: THREE.Vector3, open: boolean): Solid {
  if (open && n.y > 0.7 && mood && mood.snow > 0.3) return "snow";
  const k = surfaces?.at(p, n);
  return k ? solidOf(k) : n.y > 0.7 ? solidOf(groundHint.current) : "stone";
}
export const isCold = () => !!mood && mood.snow > 0;

/** Dress a freshly built map: surfaces, props, light, sky, weather, reflections. */
export function stageMap(scene: THREE.Scene, world: World, theme?: string) {
  if (!renderer || !pipe) return;
  const m = moodFor(world.id, theme);
  strikeStage();
  mood = m;
  for (const o of [...scene.children]) {
    if (o instanceof THREE.HemisphereLight || o instanceof THREE.DirectionalLight || o.name === "sky") scene.remove(o);
    // The hand-built map paints its sky as an unnamed sphere.
    else if (o instanceof THREE.Mesh && o.geometry instanceof THREE.SphereGeometry && o.geometry.parameters.radius > 60) scene.remove(o);
  }
  scene.background = null;
  scene.fog = null;

  // One marker per site, small enough to read as a waypoint and not a billboard.
  const marks: THREE.Sprite[] = [];
  (world.root ?? scene).traverse((o) => {
    if (o instanceof THREE.Sprite) marks.push(o);
  });
  const keep = new Set(world.sites.map((s) => [...marks].sort((a, b) => Math.hypot(a.position.x - s.x, a.position.z - s.z) - Math.hypot(b.position.x - s.x, b.position.z - s.z))[0]));
  signs3d = [...keep].filter((o): o is THREE.Sprite => !!o);
  for (const o of marks) {
    o.visible = keep.has(o);
    o.scale.setScalar(o.scale.x * 0.6);
    (o.material as THREE.SpriteMaterial).color.setScalar(0.9);
  }

  const { build, signs, halos: lamps } = dressMap(scene, world, m);
  const tex = bakeSurfaces(renderer);
  const root = new THREE.Group();
  root.name = "dressing";
  const mats = new Map<string, THREE.Material>();
  const ground = groundKind(world, m);
  const meshes = build.meshes((b) => {
    if (b === "glow") return new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    if (b === "paint" || b === "wire") return surfaceMaterial("plaster", tex, m, true);
    const kind = b === "ground" ? ground : b;
    let mat = mats.get(b);
    if (!mat) {
      mats.set(b, (mat = surfaceMaterial(kind as Kind, tex, m)));
      if (b === "ground") {
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = 1;
        mat.polygonOffsetUnits = 1;
      }
    }
    return mat;
  });
  root.add(...meshes);
  const s = signs.mesh();
  if (s) root.add(s);
  (world.root ?? scene).add(root);

  surfaces = new SurfaceMap();
  for (const mesh of meshes) {
    const b = mesh.name.slice(6);
    if (b === "ground") surfaces.add(ground, mesh.geometry);
    else if ((KINDS as string[]).includes(b) && b !== "leaf") surfaces.add(b as Kind, mesh.geometry);
  }

  bakeShelter(scene, meshes, world);
  shared.uSnow.value = m.snow;
  shared.uWet.value = m.wet;
  shared.uRain.value = m.weather === "rain" ? 1 : 0;

  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, m.fill.power);
  hemi.color.setRGB(...m.fill.sky);
  hemi.groundColor.setRGB(...m.fill.ground);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, m.sun.power);
  sun.color.setRGB(...m.sun.color);
  const { minX, maxX, minZ, maxZ } = world.bounds;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const R = Math.hypot(maxX - minX, maxZ - minZ) / 2 + 3;
  const d = sunDirection(m);
  sun.target.position.set(cx, 1, cz);
  const off = Math.max(90, R);
  sun.position.set(cx + d[0] * off, 1 + d[1] * off, cz + d[2] * off);
  sun.castShadow = true;
  const cam = sun.shadow.camera;
  cam.left = -R;
  cam.right = R;
  // A low sun sees the lot edge-on; fit the frustum so texels aren't wasted on sky.
  const v = R * Math.sin((m.sun.el * Math.PI) / 180) + 9;
  cam.top = v;
  cam.bottom = -v;
  cam.near = 5;
  cam.far = off + 110;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.075;
  sun.shadow.radius = 2.2;
  scene.add(sun, sun.target);
  pipe.setMood(m, sun);

  // Reflection probe from the bare sky, darkened below the horizon.
  sky = makeSky(m);
  const lab = new THREE.Scene();
  lab.add(sky);
  const pm = new THREE.PMREMGenerator(renderer);
  probe?.dispose();
  probe = pm.fromScene(lab, 0.02, 0.1, 10);
  pm.dispose();
  scene.environment = probe.texture;
  scene.environmentIntensity = m.env;
  scene.add(sky);
  struck.push(root, sun, sky);

  halos = lamps.map((l) => ({ pos: l.pos, color: l.color }));
  scene.add(makeWeather(m, halos.map((h) => h.pos)));
  fx.clear();
  const lum = (m.fill.sky[0] + m.fill.sky[1] + m.fill.sky[2]) / 3;
  fx.ambient.setRGB(...m.fill.sky).lerp(new THREE.Color(lum, lum, lum), 0.55).multiplyScalar(0.36 * Math.min(1.2, m.fill.power));
  fx.snowy = m.snow > 0;
  scene.add(fx.root);
}

function groundKind(world: World, m: Mood): Kind {
  if (world.id === "harbor") return "asphalt";
  if (m.skyline === "desert") return "sand";
  // Dressed stone belongs on walls; a quarry floor is dust and rubble.
  return groundHint.current === "lime" ? "dirt" : groundHint.current;
}
/** Set by the finishing step from the material the layout asked for. */
export const groundHint: { current: Kind } = { current: "dirt" };

function bakeShelter(scene: THREE.Scene, meshes: THREE.Mesh[], world: World) {
  const { minX, maxX, minZ, maxZ } = world.bounds;
  const pad = Math.max(10, world.margin ?? 0);
  const w = maxX - minX + pad * 2;
  const d = maxZ - minZ + pad * 2;
  const rt = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, format: THREE.RGBAFormat });
  const cam = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 0, 120);
  cam.position.set((minX + maxX) / 2, 60, (minZ + maxZ) / 2);
  cam.up.set(0, 0, 1);
  cam.lookAt(cam.position.x, 0, cam.position.z);
  // Looking down with +z up mirrors x; flip so texture space matches world xz.
  cam.left = w / 2;
  cam.right = -w / 2;
  cam.updateProjectionMatrix();
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: "varying float vY; void main(){ vec4 p=modelMatrix*vec4(position,1.); vY=p.y; gl_Position=projectionMatrix*viewMatrix*p; }",
    fragmentShader: "varying float vY; void main(){ gl_FragColor=vec4(vY,0.,0.,1.); }",
  });
  const lab = new THREE.Scene();
  const parents = meshes.map((m) => m.parent);
  lab.add(...meshes.filter((m) => m.name !== "world-glow" && m.name !== "world-wire"));
  lab.overrideMaterial = mat;
  const r = renderer!;
  const prev = r.getClearColor(new THREE.Color());
  const pa = r.getClearAlpha();
  r.setClearColor(0x000000, 1);
  r.setRenderTarget(rt);
  r.clear();
  r.render(lab, cam);
  r.setRenderTarget(null);
  r.setClearColor(prev, pa);
  meshes.forEach((m, i) => parents[i]?.add(m));
  mat.dispose();
  shared.uTop.value?.dispose();
  shared.uTop.value = rt.texture;
  shared.uTopBox.value.set(minX - pad, minZ - pad, w, d);
  void scene;
}

const eye = new THREE.Vector3();
export function tickStage(dt: number, camera: THREE.Camera) {
  clock += dt;
  shared.uClock.value = clock;
  if (sky) (sky.material as THREE.ShaderMaterial).uniforms.uTime!.value = clock;
  fx.update(dt);
  lens.kick = Math.max(0, lens.kick - dt * 6);
  if (!pipe) return;
  camera.getWorldPosition(eye);
  pipe.setHalos([...halos].sort((a, b) => a.pos.distanceToSquared(eye) - b.pos.distanceToSquared(eye)));
}

export function drawStage(scene: THREE.Scene, camera: THREE.PerspectiveCamera, gun?: () => void) {
  pipe!.render(scene, camera, clock, gun);
}

export function setPlumes(list: Parameters<Pipeline["setPlumes"]>[0]) {
  pipe?.setPlumes(list);
}

/** Pull first-person meshes in front of the world so a barrel never pokes through a wall. */
export function frontSlice(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.front) return;
    o.userData.front = true;
    o.receiveShadow = true;
    o.castShadow = false;
    o.onBeforeRender = (r) => (r.getContext() as WebGL2RenderingContext).depthRange(0, 0.05);
    o.onAfterRender = (r) => (r.getContext() as WebGL2RenderingContext).depthRange(0, 1);
  });
}
void QUALITY;
