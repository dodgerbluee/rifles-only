/**
 * Join-screen loadout: each rifle is shown twice — sights/scope and the gun body.
 * One WebGL renderer blits into the 2D canvases on the cards (context budget).
 */
import * as THREE from "three";
import { makeMelee } from "./knife-variants";
import { PRIMARY_IDS, type SecondaryId } from "./loadout";
import { prefs } from "./prefs";
import { studioEnvironment, studioLights } from "./studioLight";
import { RIFLES, makeKar98, makeKar98Two, makeKar98Scoped, makeMosin, isRifleId, poseAdsMask } from "./weapons";

type PreviewKind = "sight" | "inspect";

type Pane = {
  id: SecondaryId;
  kind: PreviewKind;
  canvas: HTMLCanvasElement;
};

const rifles = {
  kar: makeKar98(),
  kar2: makeKar98Two(),
  karscope: makeKar98Scoped(),
  mosin: makeMosin(),
} as const;

const scene = new THREE.Scene();
const studio = new THREE.Group();
studioLights(studio);
scene.add(studio);
let studioEnv: THREE.Texture | null = null;
let duskEnv: THREE.Texture | null = null;

const stage = new THREE.Group();
scene.add(stage);
for (const id of PRIMARY_IDS) {
  rifles[id].flash.visible = false;
  rifles[id].root.position.set(0, 0, 0);
  rifles[id].root.visible = false;
  stage.add(rifles[id].root);
}

const world = new THREE.Group();
world.visible = false;
{
  // A dim snowbound street to look down the sights at.
  const snow = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0xc4cedf, roughness: 0.9 }));
  snow.rotation.x = -Math.PI / 2;
  snow.position.y = -0.55;
  world.add(snow);
  const wall = new THREE.MeshStandardMaterial({ color: 0x3a3634, roughness: 0.95 });
  const roof = new THREE.MeshStandardMaterial({ color: 0xaebcd2, roughness: 0.95 });
  const pane = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(4, 1.9, 0.6) });
  const block = (mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y - 0.55, z);
    world.add(m);
  };
  for (const [x, z, w, h, d] of [[-2.6, -7, 2.4, 2.1, 3], [2.9, -8, 2.6, 2.7, 3], [-0.7, -15, 4, 1.8, 2], [4.4, -14, 3, 3.2, 3]] as const) {
    block(wall, x, h / 2, z, w, h, d);
    block(roof, x, h + 0.06, z, w + 0.2, 0.14, d + 0.2);
    for (let i = -1; i <= 1; i += 2) block(pane, x + i * w * 0.24, h * 0.55, z + d / 2 + 0.01, 0.24, 0.36, 0.02);
  }
  world.add(new THREE.HemisphereLight(0x8fa8d8, 0x5a6278, 1.1));
  const lamp = new THREE.PointLight(0xffa04a, 14, 12);
  lamp.position.set(-1, 1.2, -6);
  world.add(lamp);
}
scene.add(world);

let knife = makeMelee(prefs.look.melee);
knife.visible = false;
stage.add(knife);

const camera = new THREE.PerspectiveCamera(42, 1, 0.02, 8);

let renderer: THREE.WebGLRenderer | null = null;
let panes: Pane[] = [];
let spin = 0.6;
let visible = false;
let aspect = 2;

function refreshKnife() {
  const on = knife.visible;
  knife.removeFromParent();
  knife = makeMelee(prefs.look.melee);
  knife.visible = on;
  stage.add(knife);
}

export function setGunPreviewVisible(on: boolean) {
  visible = on;
}

export function bindGunPreview() {
  if (renderer) return;
  const canvas = document.createElement("canvas");
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  studioEnv = studioEnvironment(renderer, "studio");
  duskEnv = studioEnvironment(renderer, "dusk");
}

export function syncGunPreviews(root: HTMLElement | null) {
  panes = [];
  if (!root) return;
  for (const canvas of root.querySelectorAll<HTMLCanvasElement>("canvas[data-preview]")) {
    const id = canvas.closest("[data-gun]")?.getAttribute("data-gun");
    const kind = canvas.dataset.preview;
    if (!id || (kind !== "sight" && kind !== "inspect")) continue;
    if (id !== "knife" && !isRifleId(id)) continue;
    panes.push({ id: id as SecondaryId, kind, canvas });
  }
}

export function tickGunPreview(dt: number) {
  if (!visible) return;
  spin += dt * 0.55;
}

function pose(id: SecondaryId, kind: PreviewKind) {
  for (const rifleId of PRIMARY_IDS) rifles[rifleId].root.visible = false;
  knife.visible = false;
  world.visible = false;
  studio.visible = true;
  scene.environment = studioEnv;
  scene.background = null;
  camera.far = 8;
  if (id === "knife") {
    knife.visible = true;
    // Laid across the card, turning just enough to run light down the blade.
    knife.position.set(0, 0, 0);
    knife.rotation.set(0.25, 0.35 * Math.sin(spin * 1.3), aspect < 0.9 ? -0.42 : -Math.PI / 2 + 0.16);
    frame(aspect < 0.9 ? 0.1 : 0.21, aspect < 0.9 ? 0.18 : 0.075, _side.set(0, 0.1, 1), aspect < 0.9 ? _mid.set(0.03, 0.055, 0) : _mid.set(0.055, 0, 0));
    return;
  }
  if (!isRifleId(id)) return;
  const hold = rifles[id];
  poseAdsMask(hold, false);
  if (kind === "sight") {
    world.visible = true;
    studio.visible = false;
    scene.environment = scene.background = duskEnv;
    camera.far = 24;
    if (RIFLES[id].glass) {
      camera.fov = 26;
      camera.near = 0.08;
      camera.position.set(0, 0.14, 0.9);
      camera.lookAt(0.12, 0.02, -6);
      return;
    }
    hold.root.visible = true;
    hold.root.position.copy(hold.adsPos);
    hold.root.rotation.set(hold.adsPitch ?? 0, 0, 0);
    poseAdsMask(hold, !!hold.adsGrip);
    camera.fov = hold.adsGrip ? 80 : RIFLES[id].adsFov;
    camera.near = 0.02;
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    camera.rotation.order = "YXZ";
    return;
  }
  hold.root.visible = true;
  hold.root.position.set(0, 0, 0);
  hold.root.rotation.set(0, 0, 0);
  // Bolt side, filling the card end to end, swaying so the steel stays alive.
  // Squarer cards get a rising three-quarter view, which fills them better.
  const square = aspect < 1.8;
  const yaw = Math.PI / 2 + (square ? -0.62 : 0) + (square ? 0.16 : 0.3) * Math.sin(spin * 0.8);
  if (square) hold.root.rotation.x = 0.3;
  frame(square ? 0.36 : 0.45, 0.12, _side.set(Math.sin(yaw), 0.2, Math.cos(yaw)), _mid.set(0, square ? 0.03 : 0, -0.165));
}

const _side = new THREE.Vector3();
const _mid = new THREE.Vector3();

/** Back the camera off along `dir` until a half-width and half-height both fit. */
function frame(halfW: number, halfH: number, dir: THREE.Vector3, at: THREE.Vector3) {
  camera.fov = 24;
  camera.near = 0.05;
  const t = Math.tan((camera.fov * Math.PI) / 360);
  const d = Math.max(halfW / (t * aspect), halfH / t) + 0.05;
  camera.position.copy(at).addScaledVector(dir.normalize(), d);
  camera.lookAt(at);
}

function blit(dest: HTMLCanvasElement) {
  if (!renderer) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const cssW = dest.clientWidth;
  const cssH = dest.clientHeight;
  if (cssW < 2 || cssH < 2) return;
  const w = Math.max(2, Math.floor(cssW * dpr));
  const h = Math.max(2, Math.floor(cssH * dpr));
  if (dest.width !== w || dest.height !== h) {
    dest.width = w;
    dest.height = h;
  }
  const gl = renderer.domElement;
  if (gl.width !== w || gl.height !== h) renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const ctx = dest.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const back = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.5, w * 0.62);
  back.addColorStop(0, "#2b323d");
  back.addColorStop(1, "#0b0d12");
  ctx.fillStyle = back;
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(gl, 0, 0, w, h);
}

export function renderGunPreview() {
  if (!renderer || !visible) return;
  if (knife.userData.melee !== prefs.look.melee) refreshKnife();
  for (const pane of panes) {
    aspect = Math.max(0.2, pane.canvas.clientWidth / Math.max(1, pane.canvas.clientHeight));
    pose(pane.id, pane.kind);
    blit(pane.canvas);
  }
}
