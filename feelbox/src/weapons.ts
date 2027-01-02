import * as THREE from "three";
import { Forge, KIND, finish, forgeMaterial, rounded, type V3 } from "./forge";
import { WRIST, armMaterial, forearmMesh, gloveGeometry, upperArmMesh, type HandPose } from "./hands";
import { makeMelee } from "./knife-variants";
import type { MeleeId } from "./look";
import {
  BOLT_HOME,
  BORE,
  FRONT_D,
  KNOB,
  MUZZLE,
  REAR_D,
  SCOPE_AXIS,
  SIGHT,
  cartridge,
  dressRifle,
  radiumDot,
  rifleMaterial,
  stripper,
} from "./rifleModel";
import { flashMesh } from "./muzzleFlash";

export type RifleId = "kar" | "kar2" | "karscope" | "mosin";

export function isRifleId(id: string): id is RifleId {
  return id === "kar" || id === "kar2" || id === "karscope" || id === "mosin";
}

export function isMauser(id: RifleId) {
  return id !== "mosin";
}

export function rifleFromWeapon(w: string): RifleId {
  if (w === "mosin") return "mosin";
  if (w === "karscope") return "karscope";
  if (w === "kar2") return "kar2";
  return "kar";
}

export type RifleSpec = {
  name: string;
  mag: number;
  cycle: number;
  adsFov: number;
  /** Mouse scale while ADS. */
  adsSens: number;
  /** CoD1-style screen glass. Viewmodel hides once the zoom is in. */
  glass: boolean;
};

export const RIFLES: Record<RifleId, RifleSpec> = {
  kar: { name: "Kar98k", mag: 5, cycle: 0.74, adsFov: 52, adsSens: 0.38, glass: false },
  kar2: { name: "Kar98k-2", mag: 5, cycle: 0.74, adsFov: 52, adsSens: 0.38, glass: false },
  karscope: { name: "Kar98k Scoped", mag: 5, cycle: 0.8, adsFov: 26, adsSens: 0.26, glass: true },
  mosin: { name: "Mosin", mag: 5, cycle: 0.9, adsFov: 40, adsSens: 0.42, glass: false },
};

export type RifleView = {
  id: RifleId;
  root: THREE.Group;
  flash: THREE.Mesh;
  hipPos: THREE.Vector3;
  adsPos: THREE.Vector3;
  bolt: THREE.Group;
  rounds: THREE.Mesh[];
  clip: THREE.Group;
  /** Local points where iron ADS hands wrap the barrel. */
  adsGrip?: { left: THREE.Vector3; right: THREE.Vector3 };
  /** Extra pitch so iron ADS looks down onto the barrel, not down a tube. */
  adsPitch?: number;
};

export type RightArm = {
  root: THREE.Group;
  sleeve: THREE.Mesh;
  forearm: THREE.Mesh;
  hand: THREE.Group;
};

const mm = 0.001;

const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _yUp = new THREE.Vector3(0, 1, 0);
const _axis = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _elbow = new THREE.Vector3();
const _shoulder = new THREE.Vector3();
const _grip = new THREE.Vector3();
const _knob = new THREE.Vector3();
const _wrist = new THREE.Vector3();
const _target = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();

function smooth01(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

function cameraOf(obj: THREE.Object3D): THREE.Object3D | null {
  let a: THREE.Object3D | null = obj;
  while (a && !(a instanceof THREE.Camera)) a = a.parent;
  return a;
}

function cameraLocal(obj: THREE.Object3D, x: number, y: number, z: number, out: THREE.Vector3) {
  out.set(x, y, z);
  obj.updateWorldMatrix(true, false);
  obj.localToWorld(out);
  cameraOf(obj)?.worldToLocal(out);
  return out;
}

/** Orientation of `obj` in camera space. */
function cameraTurn(obj: THREE.Object3D, out: THREE.Quaternion) {
  obj.getWorldQuaternion(out);
  const cam = cameraOf(obj);
  if (cam) out.premultiply(cam.getWorldQuaternion(_qb).invert());
  return out;
}

function alignY(mesh: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
  _mid.addVectors(from, to).multiplyScalar(0.5);
  mesh.position.copy(_mid);
  _dir.subVectors(to, from);
  if (_dir.lengthSq() < 1e-8) return;
  mesh.quaternion.setFromUnitVectors(_yUp, _dir.normalize());
}

// --- Sights ---------------------------------------------------------------
// The top centre of the front post is the point of impact, on the camera axis.

const sightBlack = finish(0xffffff, 0.62, 0.55, KIND.parkerised, 0);

/** Separate matte piece, so sights stay darker than the polished receiver. */
function sightPiece(root: THREE.Group, f: Forge, at: V3, rough = 1) {
  const m = forgeMaterial();
  m.color.set(0x1c1e1a);
  m.roughness = rough;
  const mesh = new THREE.Mesh(f.geometry(), m);
  mesh.position.set(at[0] * mm, at[1] * mm, at[2] * mm);
  root.add(mesh);
  return mesh;
}

function dots(root: THREE.Group, name: string, points: [V3, number, number][]) {
  const f = new Forge();
  for (const [p, r, k] of points) radiumDot(f, p[0], p[1], p[2], r, k);
  const mesh = f.mesh(rifleMaterial(), name);
  root.add(mesh);
}

/** Outline of an open U leaf, counter clockwise from the lower left. */
function leaf(bw: number, sink: number, earH: number, topW: number, botW: number, floor: number, shoulder: number) {
  const roundH = (earH - floor) * 0.38;
  const u: [number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI + (Math.PI * i) / 14;
    u.push([Math.cos(a) * botW, floor + roundH + Math.sin(a) * roundH]);
  }
  return [
    ...rounded([[-bw, -sink], [bw, -sink], [bw, earH], [topW, earH]], [0, 0, shoulder, 0.4], 6).slice(0, -6),
    [topW, earH] as [number, number],
    ...u.reverse(),
    [-topW, earH] as [number, number],
    ...rounded([[-topW, earH], [-bw, earH], [-bw, -sink]], [0, shoulder, 0], 6).slice(1, -1),
  ];
}

/** Stock Kar iron: one flared U leaf across the tangent sight. */
function karIronRearStock(root: THREE.Group) {
  const earH = 26 * 1.85 * 0.6 * 0.5 * 0.65;
  const barW = 3,
    barH = earH * 0.7;
  const cutW = barW * 5;
  const topW = cutW * 0.5 * 1.32;
  const floorY = SIGHT - 5 - barH / 2;
  const f = new Forge();
  f.prism(sightBlack, leaf(12.6, 11, earH, topW, cutW * 0.5, 1, 3.2), 6.5, 0.55);
  const rear = sightPiece(root, f, [0, floorY, -REAR_D]);
  rear.userData.karIronRear = true;
  rear.userData.karIronNotchW = cutW * mm;
  rear.userData.karIronTopW = topW * 2 * mm;

  // The aiming bar is the front post, its tip on the line of sight.
  const b = new Forge();
  b.box(sightBlack, [0, 0, 0], [barW, barH, 3], 0.12);
  const bar = sightPiece(root, b, [0, SIGHT - barH / 2, -FRONT_D]);
  bar.userData.karPoiBar = true;
  dots(root, "sight-radium", [
    [[0, SIGHT - 1.9, -FRONT_D + 1.5], 1.05, 0.5],
    [[-10.9, floorY + earH - 3, -REAR_D + 3.3], 0.62, 0.16],
    [[10.9, floorY + earH - 3, -REAR_D + 3.3], 0.62, 0.16],
  ]);
}

/** Kar98k-2 irons are 60% of the stock leaf. */
const KAR2_SIGHT = 0.6;

/**
 * Kar98k-2: a small round U nested in a square hood. The two pieces share a
 * colour but not a sheen, so they read as separate if you look.
 */
function karIronTwo(root: THREE.Group) {
  const k = KAR2_SIGHT;
  const earH = 26 * 1.85 * 0.6 * 0.5 * 0.65 * k;
  const barW = 3 * k,
    barH = earH * 0.7;
  const cutW = barW * 5,
    botW = cutW * 0.5,
    topW = botW * 1.32;
  const earThick = 13 * k + 1.2 * k - topW;
  const bw = topW + earThick * 1.5;
  const depth = 13.5;
  const floorY = SIGHT - 5 - barH / 2;
  const f = new Forge();
  f.prism(sightBlack, leaf(bw, 11, earH, topW, botW, 1, 1.4), depth, 0.35);
  const rear = sightPiece(root, f, [0, floorY, -REAR_D]);
  Object.assign(rear.userData, {
    karIronRear: true,
    karIronNotchW: cutW * mm,
    karIronTopW: topW * 2 * mm,
    karIronOuterW: bw * 2 * mm,
    karIronDepth: depth * mm,
    karIronScale: k,
  });

  const nest = depth * 0.55,
    outside = 22;
  const hoodDepth = depth + outside - nest;
  const hoodZ = -REAR_D - (nest + outside) / 2;
  const hoodH = earH * 1.55 * 0.95;
  const hw = (bw + 13 * k) * 1.1,
    nw = (topW + 1.2 * k) * 1.22,
    ch = 2.2 * k;
  const floor = 5 - barH * 0.3;
  const g = new Forge();
  g.prism(
    sightBlack,
    [[-hw, -11], [hw, -11], [hw, hoodH - ch], [hw - ch, hoodH], [nw, hoodH], [nw, floor], [-nw, floor], [-nw, hoodH], [-hw + ch, hoodH], [-hw, hoodH - ch]],
    hoodDepth,
    0.3,
  );
  g.warp((v) => {
    // Ears slope away in front of the sighting face.
    const k = THREE.MathUtils.smoothstep(-v.z, 0, hoodDepth * 0.42);
    if (v.y > 1) v.y = 1 + (v.y - 1) * (1 - 0.5 * k);
    else v.x *= 1 - 0.12 * k;
  });
  const hood = sightPiece(root, g, [0, floorY, hoodZ], 0.8);
  Object.assign(hood.userData, {
    karIronForeU: true,
    karIronDepth: hoodDepth * mm,
    karIronOuterW: hw * 2 * mm,
    karIronHoleW: nw * 2 * mm,
    karIronChamfer: ch * mm,
    karIronNotchFloor: floor * mm,
    karIronScale: k,
  });

  const b = new Forge();
  b.box(sightBlack, [0, 0, 0], [barW, barH, 6], 0.08);
  const barZ = hoodZ - hoodDepth / 2 + 3;
  const bar = sightPiece(root, b, [0, SIGHT - barH / 2, barZ]);
  bar.userData.karPoiBar = true;
  // The true front blade hides exactly behind the bar.
  const w = new Forge();
  w.box(sightBlack, [0, 0, 0], [2.4, 6, 3], 0.12);
  sightPiece(root, w, [0, SIGHT - 3.4, -FRONT_D]).userData.karIronFront = true;
  dots(root, "sight-radium", [
    [[0, SIGHT - 1.05, barZ + 3], 0.52, 0.5],
    [[-(nw + hw) / 2, floorY + hoodH - 2.1, hoodZ + hoodDepth / 2], 0.5, 0.16],
    [[(nw + hw) / 2, floorY + hoodH - 2.1, hoodZ + hoodDepth / 2], 0.5, 0.16],
  ]);
}

function makeBolt(root: THREE.Group, id: RifleId) {
  const bolt = new THREE.Group();
  bolt.position.set(0, BORE * mm, BOLT_HOME * mm);
  bolt.userData.home = bolt.position.clone();
  const tip = new THREE.Object3D();
  const k = id === "mosin" ? KNOB.mosin : KNOB.kar;
  tip.position.set(k[0] * mm, k[1] * mm, k[2] * mm);
  bolt.add(tip);
  bolt.userData.knob = tip;
  root.add(bolt);
  return bolt;
}

/** Rifle at the hip: close enough to fill the corner, far enough to keep the bolt in view. */
const HIP = new THREE.Vector3(0.135, -0.118, -0.19);

function assemble(id: RifleId, adsPos: THREE.Vector3, irons: (root: THREE.Group) => void): RifleView {
  const root = new THREE.Group();
  root.name = `rifle-${id}`;
  const bolt = makeBolt(root, id);
  dressRifle(root, bolt, id);
  irons(root);
  const flash = flashMesh(0, BORE * mm, -(id === "mosin" ? MUZZLE.mosin : MUZZLE.kar) * mm - 0.004);
  root.add(flash);
  const { rounds, clip } = makeAmmoKit(root, id);
  const hipPos = HIP.clone();
  root.position.copy(hipPos);
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = o.receiveShadow = false;
      o.raycast = () => {};
    }
  });
  return { id, root, flash, hipPos, adsPos, bolt, rounds, clip };
}

/** Karabiner 98k: walnut, blued steel, flared U and barleycorn post. */
export function makeKar98(): RifleView {
  return assemble("kar", new THREE.Vector3(0, -SIGHT * mm, -0.15), karIronRearStock);
}

/** Late-war laminate with the two-piece U iron. Same ADS pose as stock Kar. */
export function makeKar98Two(): RifleView {
  return assemble("kar2", new THREE.Vector3(0, -SIGHT * mm, -0.15), karIronTwo);
}

/** Third-person held Kar: the iron viewmodel, not a stub or scoped glass. */
export function makeWorldKar() {
  return worldGun(makeKar98());
}

/** Any of the rifles, as it looks lying on the ground. */
export function makeWorldGun(id: RifleId) {
  return worldGun(id === "mosin" ? makeMosin() : id === "kar2" ? makeKar98Two() : id === "karscope" ? makeKar98Scoped() : makeKar98());
}

function worldGun(view: RifleView) {
  view.flash.visible = false;
  view.clip.visible = false;
  for (const round of view.rounds) round.visible = false;
  const gun = view.root;
  gun.position.set(0, 0, 0);
  gun.rotation.set(0, 0, 0);
  gun.scale.setScalar(1.25);
  gun.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return gun;
}

/** Same action with ZF glass. ADS uses the screen overlay. */
export function makeKar98Scoped(): RifleView {
  return assemble("karscope", new THREE.Vector3(0, -SCOPE_AXIS * mm, -0.16), (root) => {
    const ocular = new THREE.Mesh(new THREE.TorusGeometry(0.0112, 0.0024, 12, 48), scopeRing());
    ocular.position.set(0, SCOPE_AXIS * mm, 0.0462);
    ocular.userData.karOcular = true;
    root.add(ocular);
  });
}

function scopeRing() {
  return new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.55, metalness: 0.7 });
}

/** Mosin-Nagant 91/30: long barrel, straight bolt, a small peep you look through. */
export function makeMosin(): RifleView {
  const adsPos = new THREE.Vector3(0, -SIGHT * mm, -0.16);
  return assemble("mosin", adsPos, (root) => {
    const ringZ = -52;
    const R = 3.3,
      tube = 0.46;
    const steel = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.5, metalness: 0.7 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R * mm, tube * mm, 12, 48), steel);
    ring.renderOrder = 3;
    ring.position.set(0, SIGHT * mm, ringZ * mm);
    root.add(ring);
    // Stem on a clamp over the receiver ring.
    const f = new Forge();
    const foot = BORE + 12.6 - SIGHT,
      neck = -R - tube + 0.3;
    f.rod(sightBlack, [0, foot, 0], [0, neck, 0], 0.95, 16, 0.1, 0.62);
    f.turn(sightBlack, [0, foot - 0.6, 0], [0, 1, 0], [[0, 4.4], [1.6, 4.2], [2.6, 2.6], [3, 1]], 24, 0.3);
    f.box(sightBlack, [0, foot - 0.2, 0], [13, 1.8, 8], 0.5);
    sightPiece(root, f, [0, SIGHT, ringZ]);
    const p = new Forge();
    const h = 7;
    p.prism(sightBlack, [[-1.7, -h], [1.7, -h], [1.25, 0], [-1.25, 0]], 3, 0.12);
    const fd = MUZZLE.mosin - 18;
    sightPiece(root, p, [0, SIGHT, -fd]).userData.karIronFront = true;
    dots(root, "sight-radium", [[[0, SIGHT - 1.5, -fd + 1.5], 0.95, 0.5]]);
  });
}

export function makeKnife(kind: MeleeId | number = "clip"): THREE.Group {
  return makeMelee(kind);
}

// --- Arms -----------------------------------------------------------------

const UPPER = 0.235,
  FORE = 0.205;
/** What the right hand is holding, set by the wrist helpers just before poseArm. */
const hold: { pose: HandPose; turn: THREE.Quaternion } = { pose: "fist", turn: new THREE.Quaternion() };

function makeArm(side: 1 | -1): RightArm {
  const root = new THREE.Group();
  root.userData.armSide = side;
  const sleeve = upperArmMesh(UPPER * 1000);
  const forearm = forearmMesh(FORE * 1000);
  const hand = new THREE.Group();
  for (const pose of ["grip", "bolt", "fist", "can"] as const) {
    const m = new THREE.Mesh(gloveGeometry(pose), armMaterial());
    m.name = pose;
    m.castShadow = m.receiveShadow = false;
    m.raycast = () => {};
    hand.add(m);
  }
  root.add(sleeve, forearm, hand);
  root.visible = false;
  return { root, sleeve, forearm, hand };
}

/** First-person right arm: wool sleeve, knit cuff, leather glove. Parented to the camera. */
export function makeRightArm(): RightArm {
  return makeArm(1);
}

export function makeLeftArm(): RightArm {
  return makeArm(-1);
}

function makeAmmoKit(root: THREE.Group, id: RifleId) {
  // Staggered in the open magazine, seen when the bolt is back.
  const one = new Forge();
  cartridge(one, [0, 0, 14]);
  const geo = one.geometry();
  const rounds: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const r = new THREE.Mesh(geo, rifleMaterial());
    const up = 4 - i;
    r.position.set((isMauser(id) ? (up % 2 ? 3.6 : -3.6) : 0) * mm, (BORE - 10.5 - up * (isMauser(id) ? 4.4 : 6.6)) * mm, -14 * mm);
    root.add(r);
    rounds.push(r);
  }
  const f = new Forge();
  f.at([0, 0, 2.4], [-Math.PI / 2, 0, 0], () => stripper(f));
  for (let i = 0; i < 5; i++) cartridge(f, [0, 16 - i * 8, 6]);
  const clip = new THREE.Group();
  clip.add(f.mesh(rifleMaterial(), "stripper-clip"));
  clip.visible = false;
  root.add(clip);
  // Newest round is the top of the stack.
  return { rounds: rounds.reverse(), clip };
}

/**
 * Bolt cycle k=0..1. Closed at both ends.
 * Lift the handle, draw back, slam home, turn down. The rifle rocks with the
 * work: hard at the hip, barely at all down the sights.
 */
export function poseBolt(view: RifleView, k: number) {
  const bolt = view.bolt;
  const home = bolt.userData.home as THREE.Vector3;
  const t = Math.min(1, Math.max(0, k));
  let lift = 0;
  let pull = 0;
  if (t > 0 && t < 1) {
    if (t < 0.12) {
      lift = 0;
    } else if (t < 0.28) {
      lift = smooth01((t - 0.12) / 0.16);
    } else if (t < 0.5) {
      lift = 1;
      pull = smooth01((t - 0.28) / 0.22);
    } else if (t < 0.58) {
      lift = 1;
      pull = 1;
    } else if (t < 0.8) {
      lift = 1;
      pull = 1 - smooth01((t - 0.58) / 0.22);
    } else {
      lift = 1 - smooth01((t - 0.8) / 0.2);
    }
  }
  const mosin = view.id === "mosin";
  bolt.position.copy(home);
  bolt.position.z += (mosin ? 0.048 : 0.044) * pull;
  bolt.rotation.set(0, 0, lift * (mosin ? 1.25 : Math.PI / 2));
  // The cocking piece slides but never turns with the handle.
  const shroud = bolt.userData.shroud as THREE.Object3D | undefined;
  if (shroud) shroud.rotation.z = -bolt.rotation.z;
  if (lift || pull) {
    const w = Math.abs(view.root.position.x) > 0.07 ? 1 : 0.22;
    const slam = t > 0.7 && t < 0.86 ? Math.sin(((t - 0.7) / 0.16) * Math.PI) : 0;
    view.root.rotation.z += (0.12 * lift + 0.05 * pull) * w;
    view.root.rotation.x += (0.075 * pull - 0.03 * slam) * w;
    view.root.rotation.y -= 0.05 * pull * w;
  }
}

/** Stripper in, rounds pressed down, bolt works. k=0 start, 1 done. */
export function poseAmmo(view: RifleView, mag: number, magMax: number, reloadK = 0) {
  const k = Math.min(1, Math.max(0, reloadK));
  view.root.userData.reloadK = k;
  let shown = mag;
  if (k > 0.32) {
    const fill = Math.min(1, (k - 0.32) / 0.36);
    shown = mag + Math.round((magMax - mag) * fill);
  }
  for (let i = 0; i < view.rounds.length; i++) view.rounds[i]!.visible = i >= view.rounds.length - shown;

  const clip = view.clip;
  if (k <= 0.1 || k >= 0.78) {
    clip.visible = false;
    return;
  }
  clip.visible = true;
  // Up from the belt, seat in the guide, thumb the stack down, flick clear.
  const seat = smooth01((k - 0.12) / 0.2);
  const press = smooth01((k - 0.36) / 0.28);
  const flick = smooth01((k - 0.68) / 0.1);
  const y = (BORE + 32) * mm;
  clip.position.set(
    0.11 * (1 - seat) + 0.09 * flick,
    y - 0.16 * (1 - seat) ** 1.4 + 0.05 * Math.sin(seat * Math.PI) - 0.038 * press + 0.07 * flick,
    -0.002 + 0.07 * (1 - seat) + 0.03 * flick,
  );
  clip.rotation.set(0.5 * (1 - seat) - 0.4 * flick, 0.3 * (1 - seat), -0.7 * (1 - seat) - 1.4 * flick);
}

export function reloadBoltK(k: number) {
  const t = Math.min(1, Math.max(0, k));
  if (t < 0.2) return (t / 0.2) * 0.5;
  if (t < 0.72) return 0.5;
  return 0.5 + ((t - 0.72) / 0.28) * 0.5;
}

/**
 * Cant the action toward the eye while loading. Eases in, holds through the
 * clip with a push at each thumb stroke, and settles before the bolt closes.
 */
export function applyReloadPose(root: THREE.Group, id: RifleId, k: number) {
  const t = Math.min(1, Math.max(0, k));
  const hold = smooth01(t / 0.2) * (1 - smooth01((t - 0.68) / 0.26));
  const push = t > 0.36 && t < 0.66 ? Math.sin(((t - 0.36) / 0.3) * Math.PI) : 0;
  const m = isMauser(id) ? 1 : 0.8;
  root.position.x -= hold * 0.006;
  root.position.y -= (hold * 0.006 + push * 0.004) * m;
  root.rotation.z += hold * 0.3 * m;
  root.rotation.x += (hold * 0.16 - push * 0.05) * m;
  root.rotation.y += hold * 0.12 * m;
}

/**
 * Overhand toss along -Z. k=0 hold, cocks back, snaps forward.
 * Pass `drop` for a shorter downward flick. Hides the nade near the end.
 */
export function poseThrow(nade: THREE.Group, k: number, drop = false) {
  const t = Math.min(1, Math.max(0, k));
  if (drop) {
    const e = smooth01(t);
    nade.position.set(0.2 + e * 0.04, -0.2 - e * 0.2, -0.38 - e * 0.16);
    nade.rotation.set(0.2 + e * 0.85, 0.08, 0.22);
    nade.visible = t < 0.72;
    return;
  }
  const cock = t < 0.28 ? smooth01(t / 0.28) : 1 - smooth01((t - 0.28) / 0.22);
  const snap = t < 0.26 ? 0 : smooth01((t - 0.26) / 0.42);
  nade.position.set(0.2 + snap * 0.02, -0.16 + cock * 0.1 - snap * 0.04, -0.34 + cock * 0.14 - snap * 0.52);
  nade.rotation.set(0.15 + cock * 0.45 - snap * 1.25, 0.12, 0.28 - snap * 0.45);
  nade.visible = t < 0.7;
}

export function poseKnifeRest(knife: THREE.Group) {
  knife.rotation.set(-0.62, 0.5, 0.42);
  knife.position.set(0.18, -0.12, -0.28);
}

/** Diagonal cut across the camera, blade leading. k=0..1. */
export function poseKnifeSlash(knife: THREE.Group, k: number) {
  const e = smooth01(k);
  const lift = Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);
  knife.position.set(0.3 - e * 0.52, -0.1 + lift * 0.05 - e * 0.06, -0.31 - lift * 0.13);
  knife.rotation.set(-0.5 - lift * 0.75, 0.7 - e * 1.3, -0.35 + e * 1.75);
}

/** Wrist joint for the right hand. Also picks the glove pose used by poseArm. */
export function rifleWrist(view: RifleView, boltK: number, out = _wrist) {
  const g = WRIST.grip,
    b = WRIST.bolt;
  cameraTurn(view.root, hold.turn);
  cameraLocal(view.root, g[0] * mm, g[1] * mm, g[2] * mm, _grip);
  const k = Number(view.root.userData.reloadK) || 0;
  const feed = k > 0 && k < 1 ? smooth01((k - 0.2) / 0.07) * (1 - smooth01((k - 0.7) / 0.06)) : 0;
  const follow = Math.max(boltFollow(boltK), feed);
  hold.pose = follow > 0.35 ? "bolt" : "grip";
  if (follow <= 0) return out.copy(_grip);
  const tip = view.bolt.userData.knob as THREE.Object3D;
  // The hand keeps the rifle's axes while the knob swings under it.
  tip.updateWorldMatrix(true, false);
  _knob.setFromMatrixPosition(tip.matrixWorld);
  view.root.worldToLocal(_knob);
  if (feed > 0) {
    _target.copy(view.clip.position);
    _target.y += 0.012;
    _target.x += 0.004;
    _knob.lerp(_target, feed);
  }
  cameraLocal(view.root, _knob.x + b[0] * mm, _knob.y + b[1] * mm, _knob.z + b[2] * mm, _knob);
  return out.copy(_grip).lerp(_knob, follow);
}

export function poseAdsMask(view: RifleView, on: boolean) {
  void view;
  void on;
}

/** Palm on the left or right of the iron barrel. */
export function adsWrist(view: RifleView, side: 1 | -1, out = _wrist) {
  const grip = view.adsGrip;
  if (!grip) return rifleWrist(view, 0, out);
  const p = side < 0 ? grip.left : grip.right;
  return cameraLocal(view.root, p.x, p.y, p.z, out);
}

export function knifeWrist(knife: THREE.Group, out = _wrist) {
  const w = WRIST.fist;
  hold.pose = "fist";
  cameraTurn(knife, hold.turn);
  return cameraLocal(knife, w[0] * mm, -0.052 + w[1] * mm, w[2] * mm, out);
}

export function nadeWrist(nade: THREE.Group, out = _wrist) {
  const w = WRIST.can;
  hold.pose = "can";
  cameraTurn(nade, hold.turn);
  return cameraLocal(nade, w[0] * mm, w[1] * mm, w[2] * mm, out);
}

function boltFollow(k: number) {
  if (k <= 0.1 || k >= 0.94) return 0;
  if (k < 0.26) return smooth01((k - 0.1) / 0.16);
  if (k < 0.8) return 1;
  return 1 - smooth01((k - 0.8) / 0.14);
}

/** Two-bone IK so the palm sits at camera-local `wrist`. */
export function poseArm(arm: RightArm, wrist: THREE.Vector3, roll = 0) {
  const side = (arm.root.userData.armSide as number) || 1;
  _target.copy(wrist);
  _shoulder.set(0.27 * side, -0.32, 0.17);
  _pole.set(0.5 * side, -0.6, 0.02);
  const lenA = UPPER;
  const lenB = FORE;
  _dir.subVectors(_target, _shoulder);
  let dist = _dir.length();
  if (dist < 1e-4) dist = 1e-4;
  const reach = lenA + lenB - 0.012;
  if (dist > reach) {
    _dir.multiplyScalar(reach / dist);
    // Too far: bring the shoulder forward so the cuff stays on the glove.
    _elbow.copy(_target).addScaledVector(_dir, -lenB / reach);
    _shoulder.copy(_elbow).addScaledVector(_dir, -lenA / reach);
  } else {
    const cosA = THREE.MathUtils.clamp((lenA * lenA + dist * dist - lenB * lenB) / (2 * lenA * dist), -1, 1);
    const ang = Math.acos(cosA);
    _dir.multiplyScalar(1 / dist);
    _pole.sub(_shoulder);
    _axis.crossVectors(_dir, _pole);
    if (_axis.lengthSq() < 1e-6) _axis.set(0, 0, 1);
    else _axis.normalize();
    _q.setFromAxisAngle(_axis, ang);
    _elbow.copy(_dir).applyQuaternion(_q).multiplyScalar(lenA).add(_shoulder);
  }
  alignY(arm.sleeve, _shoulder, _elbow);
  alignY(arm.forearm, _elbow, _target);
  arm.hand.position.copy(_target);
  arm.hand.quaternion.copy(hold.turn);
  if (roll) arm.hand.quaternion.multiply(_qa.setFromAxisAngle(_axis.set(0, 1, 0), roll * 0.3));
  for (const m of arm.hand.children) m.visible = m.name === hold.pose;
}
