/**
 * Dev-only bench: armory.html?view=hip|ads|close|lineup|bomb|knives
 * &gun=kar|karscope|mosin &bolt=0..1 &reload=0..1 &flash=1 &dot=1
 * &dist=3 &face=front|back|side &yaw= &pitch= &zoom= &tx=&ty=&tz=
 */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { makeBomb } from "./bomb";
import { forgeMaterial } from "./forge";
import { supportGlove } from "./hands";
import { sculptHead } from "./pawns/rifleman/head";
import { PALETTES } from "./pawns/rifleman/palette";
import { makeKnifeVariant, KNIFE_KINDS } from "./knife-variants";
import { packLook, resolveLook, applyLookChoice, DEFAULT_LOOK, LOOK_SLOTS } from "./look";
import { animatePawn, buildPawn, holdAim, kickPawn, poseStance, stepWalk, type Stance } from "./pawn";
import { studioEnvironment, studioLights } from "./studioLight";
import {
  RIFLES,
  applyReloadPose,
  knifeWrist,
  nadeWrist,
  poseThrow,
  makeKar98,
  makeKar98Scoped,
  makeMosin,
  makeRightArm,
  poseAmmo,
  poseArm,
  poseBolt,
  poseKnifeRest,
  poseKnifeSlash,
  reloadBoltK,
  rifleWrist,
  type RifleId,
} from "./weapons";

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const view = q.get("view") ?? "hip";
const gun = (q.get("gun") ?? "kar") as RifleId;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(num("dpr", 1));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = num("exp", 1.1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(90, innerWidth / innerHeight, 0.05, 200);
camera.rotation.order = "YXZ";
scene.add(camera);
const studio = view === "heads" || view === "close" || view === "bomb" || view === "knives";
scene.environment = studioEnvironment(renderer, studio ? "studio" : "dusk");
scene.environmentIntensity = num("env", studio ? 1 : 0.85);

if (studio) {
  scene.background = new THREE.Color(0x090b10);
  studioLights(scene);
} else {
  scene.background = new THREE.Color(0x5d6c8c);
  scene.fog = new THREE.FogExp2(0x5d6c8c, 0.017);
  scene.add(new THREE.HemisphereLight(0x8fa6d6, 0x59606e, 0.9));
  const sun = new THREE.DirectionalLight(0xffb47a, 1.5);
  sun.position.set(-14, 9, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, far: 60 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const lamp = new THREE.PointLight(0xffa24a, 46, 22, 1.8);
  lamp.position.set(3.4, 3.6, -5.6);
  scene.add(lamp);
  const snow = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ color: 0xc9d3e4, roughness: 0.9 }));
  snow.rotation.x = -Math.PI / 2;
  snow.receiveShadow = true;
  scene.add(snow);
  const wall = new THREE.MeshStandardMaterial({ color: 0x4c4440, roughness: 0.95 });
  for (const [x, z, w, h, d] of [[-11, -20, 9, 7, 12], [12, -26, 10, 9, 14], [0, -58, 40, 7, 6], [5.4, -9, 1.6, 1.4, 1.6]] as const) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall);
    m.position.set(x, h / 2, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
}

const makers = { kar: makeKar98, karscope: makeKar98Scoped, mosin: makeMosin };
const info: string[] = [];
const count = (o: THREE.Object3D) => {
  let t = 0,
    d = 0;
  o.traverse((m) => {
    if (m instanceof THREE.Mesh && !(m.material instanceof THREE.MeshBasicMaterial && !m.material.visible)) {
      t += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
      d++;
    }
  });
  return `${Math.round(t)} tris, ${d} meshes`;
};

let animate: ((t: number) => void) | null = null;

if (view === "hip" || view === "ads") {
  camera.position.set(0, 1.64, 0);
  const r = makers[gun]();
  camera.add(r.root);
  const support = supportGlove();
  r.root.add(support);
  const arm = makeRightArm();
  camera.add(arm.root);
  info.push(`rifle ${count(r.root)}`, `arm ${count(arm.root)}`);
  const key = new THREE.PointLight(0xf2e8d4, 0.7, 1.35);
  key.position.set(-0.14, 0.09, 0.02);
  camera.add(key);
  const knifeIdx = q.has("knife") ? num("knife", 0) : -1;
  const knife = knifeIdx >= 0 ? makeKnifeVariant(knifeIdx) : null;
  if (knife) camera.add(knife);
  const ads = view === "ads";
  const can = new THREE.Group();
  can.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 20), new THREE.MeshStandardMaterial({ color: 0x4c5a40, roughness: 0.6 })));
  can.visible = false;
  camera.add(can);
  const pose = (bolt: number, reload: number, slash: number) => {
    camera.fov = ads ? RIFLES[gun].adsFov : 90;
    camera.updateProjectionMatrix();
    r.root.position.copy(ads ? r.adsPos : r.hipPos);
    r.root.rotation.set(ads ? 0 : 0.1, ads ? 0 : 0.22, ads ? 0 : 0.06);
    if (reload > 0) {
      if (!ads) applyReloadPose(r.root, gun, reload);
      poseBolt(r, reloadBoltK(reload));
    } else poseBolt(r, bolt);
    poseAmmo(r, reload > 0 ? 0 : 5, 5, reload);
    r.flash.visible = q.get("flash") === "1";
    r.flash.userData.freeze = true;
    const toss = q.has("throw");
    support.visible = !knife && !toss;
    r.root.visible = !knife && !toss;
    arm.root.visible = true;
    camera.updateMatrixWorld(true);
    if (toss) {
      // &throw=0..1 : a stand-in can, for the hand.
      can.visible = true;
      poseThrow(can, num("throw", 0));
      can.updateMatrixWorld(true);
      poseArm(arm, nadeWrist(can));
    } else if (knife) {
      if (slash > 0) poseKnifeSlash(knife, slash);
      else poseKnifeRest(knife);
      knife.updateMatrixWorld(true);
      poseArm(arm, knifeWrist(knife));
    } else poseArm(arm, rifleWrist(r, reload > 0 ? reloadBoltK(reload) : bolt));
  };
  pose(num("bolt", 0), num("reload", 0), num("slash", 0));
  if (q.get("play") === "1") animate = (t) => pose((t / 0.74) % 1.6, 0, 0);
  if (q.get("dot") === "1") document.querySelector<HTMLElement>("#dot")!.style.display = "block";
} else if (view === "close") {
  const r = makers[gun]();
  r.root.position.set(0, 0, 0);
  poseBolt(r, num("bolt", 0));
  poseAmmo(r, num("mag", 5), 5, num("reload", 0));
  scene.add(r.root);
  if (q.get("hands") === "1") {
    const s = supportGlove();
    s.visible = true;
    r.root.add(s);
    info.push(`support ${count(s)}`);
  }
  info.push(count(r.root));
  const yaw = num("yaw", -0.9),
    pitch = num("pitch", 0.35),
    d = num("zoom", 0.7);
  const at = new THREE.Vector3(num("tx", 0), num("ty", 0.02), num("tz", -0.12));
  camera.fov = 32;
  camera.near = 0.01;
  camera.updateProjectionMatrix();
  camera.position.set(at.x + d * Math.sin(yaw) * Math.cos(pitch), at.y + d * Math.sin(pitch), at.z + d * Math.cos(yaw) * Math.cos(pitch));
  camera.lookAt(at);
} else if (view === "heads") {
  // &slot=hair&cell=2&yaw=0.5 : every option of one slot, heads only.
  const slot = (q.get("slot") ?? "face") as "face";
  const opts = LOOK_SLOTS.find((s) => s.key === slot)!.options;
  const cols = num("cols", Math.ceil(opts.length / 2));
  const mat = forgeMaterial({ glow: 7 });
  let ms = 0;
  opts.forEach((o, i) => {
    const look = applyLookChoice(resolveLook(q.get("base") ?? DEFAULT_LOOK), slot, o.id);
    const t = performance.now();
    const m = sculptHead(look, PALETTES.ember, num("cell", 2)).mesh(mat);
    ms += performance.now() - t;
    m.position.set(((i % cols) - (cols - 1) / 2) * 0.3, -Math.floor(i / cols) * 0.36, 0);
    m.rotation.y = Math.PI + num("yaw", 0.45);
    scene.add(m);
    if (!i) info.push(count(m));
  });
  info.push(`${Math.round(ms / opts.length)} ms each`);
  const front = new THREE.DirectionalLight(0xfff0e0, 2);
  front.position.set(1.5, 1.6, 4);
  scene.add(front);
  camera.fov = 22;
  camera.position.set(0, -0.18 - (Math.ceil(opts.length / cols) - 2) * 0.18, num("zoom", 2.4));
  camera.updateProjectionMatrix();
} else if (view === "bomb") {
  const b = makeBomb();
  b.pulse(num("t", 0.1), (q.get("mode") ?? "planted") as "planted");
  scene.add(b.root);
  info.push(count(b.root));
  const yaw = num("yaw", 0.5),
    d = num("zoom", 0.9);
  camera.fov = 32;
  camera.updateProjectionMatrix();
  camera.position.set(d * Math.sin(yaw), num("pitch", 0.45), d * Math.cos(yaw));
  camera.lookAt(0, 0.05, 0);
} else if (view === "knives") {
  KNIFE_KINDS.forEach((_, i) => {
    const k = makeKnifeVariant(i);
    k.position.set((i - 5) * 0.115, 0, 0);
    k.rotation.y = num("yaw", 0.5);
    scene.add(k);
  });
  camera.fov = 30;
  camera.position.set(0, 0.05, 1.4);
  camera.lookAt(0, 0.05, 0);
  camera.updateProjectionMatrix();
} else {
  const d = num("dist", 3);
  const face = q.get("face") ?? "front";
  const n = num("n", 4);
  const actors: THREE.Group[] = [];
  const stance = (q.get("stance") ?? "stand") as Stance;
  const slot = q.get("slot");
  const opts = LOOK_SLOTS.find((s) => s.key === slot)?.options;
  for (let i = 0; i < n * 2; i++) {
    const root = new THREE.Group();
    const team = (q.get("team") ?? (i < n ? "ember" : "stone")) as "ember" | "stone";
    const look = q.get("look") ?? (opts ? packLook(applyLookChoice(resolveLook(q.get("base") ?? DEFAULT_LOOK), slot as "hat", opts[i % opts.length]!.id)) : undefined);
    buildPawn(root, team, i, look);
    root.position.set((i - n + 0.5) * num("gap", 0.86), 0, -d);
    root.rotation.y = (face === "front" ? Math.PI : face === "side" ? Math.PI / 2 : 0) + num("turn", 0);
    const w = num("walk", -1);
    if (w >= 0) {
      root.userData.gait = w + i;
      stepWalk(root, 0, true);
    }
    poseStance(root, stance);
    holdAim(root, num("aim", 0));
    scene.add(root);
    actors.push(root);
    if (!i) info.push(`soldier ${count(root)}`);
  }
  // &act=run|walk|strafe|back|turn|die|shoot&at=seconds plays a motion to that moment. Without `at` it loops.
  const act = q.get("act");
  if (act) {
    const speed = num("speed", act === "run" ? 5.8 : act === "walk" ? 1.6 : 3);
    const home = actors.map((a) => ({ x: a.position.x, yaw: a.rotation.y }));
    const way = act === "strafe" ? Math.PI / 2 : act === "back" ? Math.PI : 0;
    const play = (t: number, dt: number) =>
      actors.forEach((a, i) => {
        const h = home[i]!;
        const moving = ["run", "walk", "strafe", "back"].includes(act);
        if (act === "turn") a.rotation.y = h.yaw + Math.sin(t * 1.6) * 1.5;
        const course = h.yaw + way;
        if (moving) {
          a.position.x -= Math.sin(course) * speed * dt;
          a.position.z -= Math.cos(course) * speed * dt;
        }
        if (act === "shoot" && Math.floor(t / 1.5) !== Math.floor((t - dt) / 1.5)) kickPawn(a);
        animatePawn(a, dt, { stance: act === "die" && t % 3 > 0.5 + i * num("lag", 0) ? "down" : stance, aim: num("aim", 0) > 0 || act === "shoot", pitch: num("look", 0) });
      });
    const keep = new THREE.Vector3();
    const follow = () => {
      // The treadmill: the camera rides along.
      keep.copy(actors[0]!.position);
      camera.position.x += keep.x - last.x;
      camera.position.z += keep.z - last.z;
      last.copy(keep);
    };
    const last = actors[0]!.position.clone();
    let clock = 0;
    const step = () => {
      clock += 1 / 60;
      play(clock, 1 / 60);
      follow();
    };
    if (q.has("at")) queueMicrotask(() => { for (let i = 0; i < num("at", 1) * 60; i++) step(); });
    else animate = step;
  }
  camera.position.set(0, num("ey", 1.5), 0);
  camera.fov = num("fov", 50);
  camera.updateProjectionMatrix();
  camera.lookAt(num("lx", 0), num("ly", d < 6 ? 0.95 : 1.1), -d);
}

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.5, 1));
composer.addPass(new OutputPass());

let frames = 0;
const t0 = performance.now();
function frame() {
  animate?.((performance.now() - t0) / 1000);
  composer.render();
  frames++;
  (window as unknown as { bench: unknown }).bench = { frames, info, fps: (frames / (performance.now() - t0)) * 1000, calls: renderer.info.render.calls };
  requestAnimationFrame(frame);
}
frame();
