import * as THREE from "three";
import { ANKLE, ARM, GRIPS, HIP_X, HIP_Y, SHIN, SPINE, THIGH, WAIST, along, bend, bindBack, shoulderAt } from "./bones";

/**
 * How a soldier moves. The caller says where the pawn is and what it is doing; this keeps
 * the feet planted, the weight over them, the hands on the rifle and every change eased.
 *
 * The pose is a pure function of the state, so a still pawn solves to the same place
 * twice. Poses are worked out in the root's frame: metres, feet at 0, facing -Z.
 */

export type Stance = "stand" | "crouch" | "prone" | "down";

export type Joints = {
  pelvis: THREE.Group;
  /** The torso's hit mesh, and the chest bone. */
  body: THREE.Object3D;
  head: THREE.Object3D;
  /** The rifle, a child of `body`. */
  held: THREE.Object3D;
  /** +X side, then -X. */
  hips: THREE.Object3D[];
  knees: THREE.Object3D[];
  feet: THREE.Object3D[];
  uppers: THREE.Object3D[];
  fores: THREE.Object3D[];
  hands: THREE.Object3D[];
};

export type Act = {
  stance: Stance;
  /** Rifle up and eye behind the sights. */
  aim?: boolean;
  /** Look, in the camera's sense: up is positive. */
  pitch?: number;
};

type State = {
  stance: Stance;
  known: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Ground velocity in the pawn's own frame: +X right, -Z ahead. */
  vx: number;
  vz: number;
  stride: number;
  /** How far into walking the legs are, and how far the feet follow the travel. Eased, so a dead start does not snap. */
  go: number;
  step: number;
  aim: number;
  pitch: number;
  crouch: number;
  prone: number;
  /** Body weight thrown about by starting, stopping and turning. */
  leanX: number;
  leanZ: number;
  hips: number;
  turn: number;
  kick: number;
  /** Seconds the rifle stays up after a shot from the hip. */
  raised: number;
  hurt: number;
  hurtSide: number;
  /** 0 standing, 1 on the ground. */
  fall: number;
  way: number;
  /** Where the shot is pushing, in the pawn's own frame. NaN when nobody said. */
  shove: number;
  clock: number;
  seed: number;
};

const fresh = (seed: number): State => ({
  stance: "stand", known: false, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, stride: 0, go: 0, step: 0, aim: 0, pitch: 0, crouch: 0, prone: 0,
  leanX: 0, leanZ: 0, hips: 0, turn: 0, kick: 0, raised: 0, hurt: 0, hurtSide: 1, fall: 0, way: 0, shove: NaN, clock: 0, seed,
});

const TAU = Math.PI * 2;
/** Seconds to hit the ground. */
const FALL = 0.72;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const ramp = (x: number, a: number, b: number) => ease(clamp((x - a) / (b - a), 0, 1));
const toward = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Metres one full left-right cycle covers. People lengthen their stride as well as quickening it. */
export const cycleAt = (speed: number) => clamp(0.95 + 0.42 * speed, 1, 3.4);

const states = new WeakMap<THREE.Object3D, State>();
const rigs = new WeakMap<THREE.Object3D, Joints>();

export function rigPawn(root: THREE.Object3D, joints: Joints, seed = 0) {
  rigs.set(root, joints);
  states.set(root, fresh(seed));
  solve(root, joints, states.get(root)!);
}

export const isRigged = (root: THREE.Object3D) => rigs.has(root);

/** Hold a fixed pose at once. */
export function holdStance(root: THREE.Object3D, stance: Stance) {
  const s = states.get(root),
    j = rigs.get(root);
  if (!s || !j) return;
  s.stance = stance;
  s.crouch = stance === "crouch" ? 1 : 0;
  s.prone = stance === "prone" ? 1 : 0;
  s.fall = stance === "down" ? 1 : 0;
  solve(root, j, s);
}

/** Freeze mid-stride at the root's `gait`, for benches and portraits. */
export function holdStride(root: THREE.Object3D, moving: boolean, speed = 3.2) {
  const s = states.get(root),
    j = rigs.get(root);
  if (!s || !j) return;
  s.stride = moving ? speed : 0;
  s.vx = 0;
  s.vz = moving ? -speed : 0;
  s.go = s.step = moving ? 1 : 0;
  solve(root, j, s);
}

export function holdAim(root: THREE.Object3D, aim: number) {
  const s = states.get(root),
    j = rigs.get(root);
  if (!s || !j) return;
  s.aim = aim;
  solve(root, j, s);
}

/** The shot kicks the shoulder back, then the bolt is worked. */
export function kickPawn(root: THREE.Object3D) {
  const s = states.get(root);
  if (s) s.kick = s.raised = 1;
}

/** The ways a body can go down: 0 is onto the back. */
const WAYS = [0, Math.PI, 0.7, Math.PI - 0.8];
export function wayFrom(shove: number) {
  let best = 0;
  for (let i = 1; i < WAYS.length; i++) if (Math.abs(wrap(WAYS[i]! - shove)) < Math.abs(wrap(WAYS[best]! - shove))) best = i;
  return best;
}

/** Push along a world direction. If this is the shot that drops them, they fall with it. */
export function shovePawn(root: THREE.Object3D, dx: number, dz: number) {
  const s = states.get(root);
  if (!s) return;
  const c = Math.cos(root.rotation.y),
    n = Math.sin(root.rotation.y);
  s.shove = Math.atan2(dx * c - dz * n, dx * n + dz * c);
}

export function flinchPawn(root: THREE.Object3D) {
  const s = states.get(root);
  if (!s) return;
  s.hurt = 1;
  s.hurtSide = -s.hurtSide;
}

/** Forget where the pawn was, so a respawn does not look like a sprint. */
export function settlePawn(root: THREE.Object3D) {
  const s = states.get(root);
  if (s) states.set(root, { ...fresh(s.seed), clock: s.clock, way: s.way });
}

/** One frame: reads the root's position and heading, and eases the body after them. */
export function movePawn(root: THREE.Object3D, dt: number, act: Act) {
  const s = states.get(root),
    j = rigs.get(root);
  if (!s || !j) return;
  root.rotation.order = "YXZ";
  root.rotation.x = root.rotation.z = 0;
  const { x, y, z } = root.position,
    yaw = root.rotation.y;
  let dx = x - s.x,
    dz = z - s.z;
  let spin = wrap(yaw - s.yaw);
  if (!s.known || Math.hypot(dx, dz) > 1.2 || Math.abs(y - s.y) > 2.5) dx = dz = spin = 0;
  Object.assign(s, { known: true, x, y, z, yaw });
  if (!(dt > 0)) return solve(root, j, s);
  dt = Math.min(dt, 0.25);

  const down = act.stance === "down";
  if (down && s.fall === 0) {
    const luck = Math.sin(s.seed * 12.9 + s.clock * 7.3) * 0.5 + 0.5;
    s.way = Number.isNaN(s.shove) ? Math.floor(luck * 3.999) : wayFrom(s.shove);
    s.shove = NaN;
  }
  if (!down && s.fall > 0) Object.assign(s, { fall: 0, vx: 0, vz: 0, kick: 0, hurt: 0 });
  s.stance = act.stance;
  s.clock += dt;
  s.fall = down ? Math.min(1, s.fall + dt / FALL) : 0;
  s.crouch = toward(s.crouch, act.stance === "crouch" ? 1 : 0, 11, dt);
  s.prone = toward(s.prone, act.stance === "prone" ? 1 : 0, 8, dt);
  s.raised = Math.max(0, s.raised - dt / 1.3);
  const aim = !down && (act.aim || s.raised > 0);
  s.aim = toward(s.aim, aim ? 1 : 0, s.raised > 0.8 ? 30 : aim ? 12 : 6, dt);
  s.pitch = toward(s.pitch, clamp(act.pitch ?? 0, -1.2, 1.2), 16, dt);
  s.kick = Math.max(0, s.kick - dt / 0.95);
  s.hurt = Math.max(0, s.hurt - dt / 0.38);
  if (down) return solve(root, j, s);

  const c = Math.cos(yaw),
    n = Math.sin(yaw);
  const wantX = (dx * c - dz * n) / dt,
    wantZ = (dx * n + dz * c) / dt;
  const wasX = s.vx,
    wasZ = s.vz;
  s.vx = toward(s.vx, wantX, 11, dt);
  s.vz = toward(s.vz, wantZ, 11, dt);
  const speed = Math.hypot(s.vx, s.vz);
  // Feet shuffle round when turning on the spot.
  s.turn = toward(s.turn, spin / dt, 9, dt);
  const shuffle = clamp(Math.abs(s.turn) * 0.28, 0, 0.9) * (1 - ramp(speed, 0.2, 1));
  s.stride = Math.max(speed, shuffle);
  const u = root.userData as { gait?: number };
  const gone = Math.max(Math.min(Math.hypot(dx, dz), speed * dt * 1.6), shuffle * dt);
  if (s.stride > 0.12) u.gait = (Number(u.gait) || 0) + (gone / cycleAt(s.stride)) * TAU;

  const go = ramp(s.stride, 0.12, 0.9);
  s.go = toward(s.go, go, 13, dt);
  s.step = toward(s.step, go * ramp(speed, 0.05, 0.5), 13, dt);

  // Weight trails a change of pace and leads a steady run.
  const ax = clamp((s.vx - wasX) / dt, -22, 22),
    az = clamp((s.vz - wasZ) / dt, -22, 22);
  s.leanX = toward(s.leanX, s.vx * 0.016 + ax * 0.007 - s.turn * speed * 0.005, 8, dt);
  s.leanZ = toward(s.leanZ, s.vz * (s.vz < 0 ? 0.034 : 0.014) + az * 0.008, 8, dt);

  // Hips follow the feet: into a strafe, and square on again when backing up.
  let way = Math.atan2(-s.vx, -s.vz);
  if (Math.abs(way) > 1.75) way = wrap(way - Math.PI);
  s.hips = toward(s.hips, clamp(way, -1, 1) * 0.62 * ramp(speed, 0.3, 1.6), 9, dt);
  solve(root, j, s);
}

const v = () => new THREE.Vector3();
const q = () => new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);
const euler = new THREE.Euler(0, 0, 0, "YXZ");
const turned = (out: THREE.Quaternion, pitch: number, yaw: number, roll = 0) => out.setFromEuler(euler.set(pitch, yaw, roll, "YXZ"));

const pelvisP = v(), pelvisQ = q(), chestP = v(), chestQ = q(), bare = q(), lie = q(), axis = v();
const heldP = v(), heldQ = q(), aimP = v(), aimQ = q(), P = v(), A = v(), K = v(), pole = v(), back = v(), dir = v(), dir2 = v();
const hipQ = q(), footQ = q(), inv = q(), tmpQ = q(), gripQ = q();

/** Rifle carries: where the butt sits against an unturned chest, and where the muzzle points. */
const AIM = { x: 0.112, y: 0.322, z: -0.075, yaw: 0.05, pitch: 0, roll: 0 };
const LOW = { x: 0.158, y: 0.222, z: -0.105, yaw: 0.4, pitch: -0.5, roll: 0.05 };
const PORT = { x: 0.2, y: 0.01, z: -0.15, yaw: 1.08, pitch: 0.44, roll: -0.12 };
const PRONE = { x: 0.11, y: 0.25, z: -0.14, yaw: 0.03, pitch: 0.02, roll: 0 };

const shoulder = [shoulderAt(1), shoulderAt(-1)];
/** Hands off the rifle keep the wrist they had on it at rest. */
const WRIST = [1, -1].map((d) => {
  const back = bindBack(d);
  return along(q(), ARM.foreDir(d), back).invert().multiply(turned(q(), d > 0 ? -0.75 : -0.9, d > 0 ? 0.35 : 0.15));
});

function solve(root: THREE.Object3D, j: Joints, s: State) {
  const gait = Number(root.userData.gait) || 0;
  const go = s.go;
  const run = ramp(s.stride, 1.8, 4.6) * (1 - s.crouch);
  const up = 1 - s.prone;
  const breath = Math.sin(s.clock * 1.55 + s.seed);
  const idle = Math.sin(s.clock * 0.47 + s.seed * 2.3);
  const still = 1 - go;

  const speed = Math.max(0.001, Math.hypot(s.vx, s.vz));
  const hx = s.vx / speed,
    hz = s.vz / speed;

  // --- Gait. A foot is down for `duty` of the cycle, and slides back exactly as fast as
  // the ground does. The +X foot lands at gait = pi/2, the other half a cycle later.
  const cycle = cycleAt(s.stride);
  const reach = mix(0.54, 0.74, ramp(s.stride, 0.8, 5)) * (1 - 0.14 * s.crouch);
  // A runner lands nearly under the hips and drives off well behind them.
  const trail = mix(0.02, 0.1, run);
  const duty = Math.min(0.62, reach / cycle);
  const mid = gait - Math.PI / 2 - Math.PI * duty;
  const swingArm = Math.sin(gait) * go;

  // --- Pelvis.
  const crouched = s.crouch * up;
  const bob = Math.cos(mid * 2) * mix(0.014, -0.034, run) * go;
  const hipY = mix(HIP_Y - 0.018 - 0.004 * go - 0.03 * run, 0.545, crouched) + bob + breath * 0.0025 * still - s.hurt * 0.03;
  const slip = Math.cos(mid) * mix(0.022, 0.012, run) * go + idle * 0.012 * still;
  const bladed = mix(0.16, 0.34, s.aim) * (1 - run * 0.8) * up;
  const hipYaw = s.hips - bladed * 0.55 * (1 - Math.abs(s.hips)) + 0.13 * swingArm;
  pelvisP.set(slip, hipY, 0.015 * s.aim);
  turned(pelvisQ, s.leanZ * 0.45 - crouched * 0.1, hipYaw, -s.leanX * 0.4 - Math.cos(mid) * 0.045 * go);

  // --- Chest: counters the hips, leans into the run, and sits behind the rifle.
  const sway = Math.sin(s.clock * 0.8 + s.seed * 1.7);
  const jolt = Math.sin(Math.min(1, (1 - s.kick) * 6) * Math.PI) * (s.kick > 0 ? 1 : 0);
  const lean = s.leanZ - crouched * 0.26 - s.aim * 0.05 - 0.03 + breath * 0.008 + jolt * 0.06 + s.pitch * 0.35 + s.hurt * 0.2;
  const roll = -s.leanX + Math.cos(mid) * 0.025 * go + s.hurt * 0.14 * s.hurtSide;
  const chestYaw = -bladed - 0.11 * swingArm * (1 - 0.5 * s.aim) + s.hurt * 0.22 * s.hurtSide;
  turned(chestQ, lean, chestYaw, roll);
  turned(bare, lean, 0, roll);
  chestP.set(0, WAIST, 0).applyQuaternion(pelvisQ).add(pelvisP);
  chestP.add(P.set(0, SPINE, 0).applyQuaternion(chestQ));

  if (s.prone > 0.001) {
    const k = ease(s.prone);
    const crawl = swingArm * 0.14;
    pelvisP.lerp(P.set(crawl * 0.1, 0.13, 0.42), k);
    pelvisQ.slerp(turned(tmpQ, -1.5, crawl), k);
    turned(tmpQ, -1.24, -0.05 - crawl, 0);
    chestQ.slerp(tmpQ, k);
    bare.slerp(tmpQ, k);
    chestP.lerp(P.set(0, 0.2, 0.13), k);
  }

  // --- Falling. Knees go first, then the trunk tips about the feet.
  const fall = s.fall;
  const tip = fall ? Math.pow(ramp(fall, 0.05, 1), 1.25) : 0;
  const buckle = fall ? ramp(fall, 0, 0.62) : 0;
  const face = WAYS[s.way]!; // 0 is onto the back
  if (fall) {
    const fx = Math.sin(face),
      fz = Math.cos(face);
    axis.set(fz, 0, -fx);
    const onBack = Math.cos(face) > 0;
    lie.setFromAxisAngle(axis, (Math.PI / 2) * (onBack ? 0.9 : 1.02) * tip);
    const twist = (s.way - 1.5) * 0.16 * tip;
    pelvisQ.premultiply(lie).multiply(turned(tmpQ, 0, twist));
    chestQ.premultiply(lie).multiply(turned(tmpQ, 0, -twist));
    bare.premultiply(lie);
    const bounce = Math.sin(ramp(fall, 0.82, 1) * Math.PI) * 0.018;
    pelvisP.y = mix(mix(pelvisP.y, 0.5, buckle), onBack ? 0.17 : 0.14, tip) + bounce;
    pelvisP.x += fx * 0.22 * tip;
    pelvisP.z += fz * 0.22 * tip;
    chestP.set(0, WAIST, 0).applyQuaternion(pelvisQ).add(pelvisP);
    chestP.add(P.set(0, SPINE, 0).applyQuaternion(chestQ));
    chestP.y = Math.max(chestP.y, (onBack ? 0.27 : 0.16) * tip);
  }

  j.pelvis.position.copy(pelvisP);
  j.pelvis.quaternion.copy(pelvisQ);
  j.body.position.copy(chestP);
  j.body.quaternion.copy(chestQ);
  inv.copy(chestQ).invert();

  // --- Head stays level and on target while the body works under it.
  const cheek = s.aim * up;
  turned(tmpQ, s.pitch * 0.85 - cheek * 0.07 + sway * 0.012 * still + s.hurt * 0.12, idle * 0.13 * still * (1 - s.aim) * up, -cheek * 0.15 + roll * 0.3);
  if (fall) tmpQ.slerp(footQ.copy(chestQ).multiply(turned(gripQ, -0.2, 0.55 * (s.way % 2 ? 1 : -1))), ramp(fall, 0.1, 0.7));
  j.head.quaternion.copy(inv).multiply(tmpQ);
  j.head.position.set(0, 0.122, -0.036).applyQuaternion(j.head.quaternion);
  j.head.position.x += cheek * 0.014;
  j.head.position.y += 0.302 - cheek * 0.008;
  j.head.position.z -= 0.018 + cheek * 0.01;

  // --- Rifle: at the shoulder, lowered when walking, across the chest at a run.
  const port = run * (1 - s.aim) * up;
  const carry = (k: "x" | "y" | "z" | "yaw" | "pitch" | "roll") => mix(mix(mix(LOW[k], PORT[k], port), AIM[k], s.aim), PRONE[k], s.prone);
  // The bolt: a quick tip of the rifle off the shoulder and back, after the recoil.
  const work = s.kick > 0 && s.kick < 0.82 ? Math.sin((1 - s.kick / 0.82) * Math.PI) : 0;
  heldP.set(carry("x") + swingArm * 0.018 * port, carry("y") - work * 0.03 + Math.cos(mid * 2) * 0.012 * port, carry("z") + jolt * 0.045);
  const steady = s.pitch * mix(mix(0.5, 0.12, port), 1, Math.max(s.aim, s.prone));
  turned(heldQ, carry("pitch") + steady + jolt * 0.07 + work * 0.1 + breath * 0.006 + Math.sin(gait * 2) * 0.03 * port, carry("yaw") + swingArm * 0.07 * (1 - s.aim) + sway * 0.008, carry("roll") - work * 0.28);
  if (s.prone < 0.999) {
    // Sighting turns about the shoulder, so a steep shot keeps the butt in its pocket.
    heldP.applyQuaternion(bare).add(chestP);
    if (s.prone > 0.001) heldP.lerp(P.set(PRONE.x, PRONE.y, PRONE.z), ease(s.prone));
  }
  if (fall) {
    // It leaves the hands and comes to rest beside the body.
    const k = ramp(fall, 0.12, 0.85);
    const side = s.way % 2 ? -1 : 1;
    heldP.lerp(P.set(side * 0.55, 0.05, 0.3), k);
    heldQ.slerp(turned(tmpQ, 0.02, side * 0.5, 1.45), k);
  }
  // World-ish to the chest's own frame.
  aimP.copy(heldP).sub(chestP).applyQuaternion(inv);
  aimQ.copy(inv).multiply(heldQ);
  // Getting up or down can carry it out of reach. Hug it in rather than let go.
  if (!fall)
    for (const i of [0, 1, 0, 1]) {
      P.copy(GRIPS[i]!).applyQuaternion(aimQ).add(aimP).sub(shoulder[i]!);
      const over = P.length() - (ARM.upper + ARM.fore) * 0.985;
      if (over > 0) aimP.addScaledVector(P.normalize(), -over);
    }
  j.held.position.copy(aimP);
  j.held.quaternion.copy(aimQ);

  // --- Arms reach for their grips from wherever the shoulders are.
  const limp = fall ? ramp(fall, 0.1, 0.6) : 0;
  for (let i = 0; i < 2; i++) {
    const d = i ? -1 : 1;
    const a = shoulder[i]!;
    A.copy(GRIPS[i]!).applyQuaternion(aimQ).add(aimP);
    if (i === 0) A.add(P.set(0.02, 0.03, 0.05).multiplyScalar(work));
    // Arms end up flung out on the ground, which is behind a soldier lying face up.
    const ground = Math.cos(face) > 0 ? 0.17 : -0.1;
    if (limp) A.lerp(P.set(d * (0.5 - 0.1 * i), i === s.way % 2 ? 0.34 : -0.16, ground), limp);
    pole.set(d > 0 ? 0.72 : -0.4, -0.72, d > 0 ? 0.25 : 0.12);
    if (limp) pole.lerp(P.set(d, i === s.way % 2 ? -0.5 : 0.1, ground), limp);
    pole.x += port * d * 0.25;
    bend(K, a, A, ARM.upper, ARM.fore, pole);
    dir.subVectors(K, a).normalize();
    dir2.subVectors(A, K).normalize();
    back.subVectors(dir, dir2);
    if (back.lengthSq() < 1e-3) back.copy(pole);
    const upper = j.uppers[i]!,
      fore = j.fores[i]!,
      hand = j.hands[i]!;
    upper.position.copy(a);
    along(upper.quaternion, dir, back);
    fore.position.copy(K);
    along(fore.quaternion, dir2, back);
    hand.quaternion.copy(aimQ);
    if (limp) hand.quaternion.slerp(gripQ.copy(fore.quaternion).multiply(WRIST[i]!), limp);
    // The glove is modelled around the rifle, so hang it from its own wrist.
    hand.position.copy(GRIPS[i]!).applyQuaternion(hand.quaternion).negate().add(A);
  }

  // --- Legs.
  const wide = mix(mix(0.115, 0.07, run), 0.15, crouched);
  for (let i = 0; i < 2; i++) {
    const d = i ? -1 : 1;
    P.set(d * HIP_X, 0, 0).applyQuaternion(pelvisQ).add(pelvisP);
    let t = (gait - (i ? Math.PI * 1.5 : Math.PI / 2)) / TAU;
    t -= Math.floor(t);
    let along0: number, lift: number, heel: number;
    if (t < duty) {
      const k = t / duty;
      along0 = reach * (0.5 - k) - trail;
      const off = ramp(k, mix(0.58, 0.45, run), 1);
      heel = -off * mix(0.55, 0.9, run) + (1 - ramp(k, 0, 0.18)) * mix(0.24, 0.04, run);
      lift = off * mix(0.055, 0.1, run);
    } else {
      const k = (t - duty) / (1 - duty);
      // Leaves and meets the ground already moving with it, so the leg whips through instead of gliding.
      const carry = (reach / duty) * (1 - duty) * mix(0.34, 0.2, run);
      const k2 = k * k,
        k3 = k2 * k;
      along0 = reach * (3 * k2 - 2 * k3 - 0.5) - carry * (2 * k3 - 3 * k2 + k) - trail;
      // Heel up behind, knee through, then reach for the ground.
      const fold = Math.pow(Math.sin(Math.PI * Math.pow(k, mix(0.7, 0.72, run))), mix(1.3, 1.5, run));
      const off = 1 - ramp(k, 0, mix(0.5, 0.35, run));
      heel = -off * mix(0.55, 0.9, run) - fold * mix(0.12, 1.05, run) + ramp(k, 0.72, 1) * mix(0.24, 0.04, run);
      lift = off * mix(0.055, 0.1, run) + fold * mix(0.085, 0.36, run);
    }
    const stepping = s.step;
    // At rest: support foot ahead, firing foot back and turned out.
    const restX = d * wide,
      restZ = (d > 0 ? 0.1 : -0.11) * (1 + 0.5 * s.aim) + crouched * (d > 0 ? 0.13 : -0.06);
    A.set(
      mix(restX, d * wide * 0.85 + slip * 0.3 + hx * along0, stepping),
      ANKLE + lift * go * (0.4 + 0.6 * Math.max(stepping, 0.35)),
      mix(restZ, -0.01 + hz * along0, stepping),
    );
    const toe = mix(-d * 0.16 - (d > 0 ? 0.3 : 0) * (0.5 + 0.5 * s.aim), s.hips * 1.1 - d * 0.07, stepping);
    const roll0 = heel * stepping + (crouched && d > 0 ? -0.75 * crouched * (1 - stepping * 0.6) : 0);
    if (crouched && d > 0) A.y += 0.075 * crouched * (1 - stepping * 0.6);
    turned(footQ, roll0, toe);
    pole.set(-Math.sin(toe) * 0.75 + d * 0.1 * (1 + crouched * 1.5), 0.12, -1);

    if (s.prone > 0.001) {
      const k = ease(s.prone);
      const push = Math.sin(gait + (i ? Math.PI : 0)) * 0.13 * go;
      A.lerp(dir.set(d * (0.2 + push * 0.5), 0.1, 0.42 + 0.74 + push), k);
      footQ.slerp(turned(tmpQ, -1.45, d * -0.5), k);
      pole.lerp(dir.set(d * 0.9, -0.3, -0.25), k);
    }
    if (fall) {
      const cocked = (s.way + i) % 2 ? 0.2 : 0;
      dir.set(d * (0.13 + cocked * 0.5), -THIGH - SHIN + 0.03 + cocked, 0).applyQuaternion(pelvisQ).add(pelvisP);
      dir.y = Math.max(0.075, mix(ANKLE, dir.y, tip));
      const k = ramp(fall, 0.3, 1);
      A.lerp(dir, k);
      footQ.slerp(tmpQ.copy(pelvisQ).multiply(turned(gripQ, -0.55, -d * 0.55)), k);
      pole.lerp(dir.set(d * 0.55, 0, -1).applyQuaternion(pelvisQ), k);
      pole.y = Math.max(pole.y, -0.1 * tip);
    }

    bend(K, P, A, THIGH, SHIN, pole);
    const hip = j.hips[i]!,
      knee = j.knees[i]!,
      foot = j.feet[i]!;
    dir.subVectors(K, P).normalize();
    dir2.subVectors(A, K).normalize();
    back.copy(pole).negate();
    along(hipQ, dir, back);
    hip.position.copy(P);
    hip.quaternion.copy(hipQ);
    tmpQ.setFromAxisAngle(X, -Math.acos(clamp(dir.dot(dir2), -1, 1)));
    knee.quaternion.copy(tmpQ);
    hipQ.multiply(tmpQ).invert();
    foot.quaternion.copy(hipQ).multiply(footQ);
  }
}
