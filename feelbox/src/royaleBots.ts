/**
 * The people who fill the empty seats in a battle royale. Each one is a player with a brain in
 * place of a keyboard: it looks, decides, and hands back the same keys and mouse a person would,
 * so every rule that holds for you holds for them.
 */
import * as THREE from "three";
import type { BotSkill } from "./bots";
import type { PlayerInput } from "./net";
import { tasteFor, walkPath, type Taste } from "./nav";
import { emptyInput, type Remote } from "./peers";
import { canHeal, canPlate, isGun, MAX_OF, OPEN_REACH, outside, PLATE_HP, PLANE_SPEED, TAKE_REACH, WORN_MAX, type Item, type Kit, type Plane, type Zone } from "./royale";
import { traceThrow } from "./smoke";
import { RIFLES } from "./weapons";
import { aabbRampY, groundHeight, type World } from "./world";

export type Want = {
  input: PlayerInput;
  /** Pull the trigger along this line. */
  shoot?: THREE.Vector3;
  stab?: THREE.Vector3;
  toss?: { kind: "frag" | "stun"; from: THREE.Vector3; dir: THREE.Vector3; power: number };
  reload?: boolean;
  plate?: boolean;
  heal?: boolean;
};

export type View = {
  time: number;
  dt: number;
  world: World;
  bodies: Remote[];
  kits: Map<number, Kit>;
  opened: Set<number>;
  items: Item[];
  zone: Zone;
  plane: Plane | null;
  skill: BotSkill;
  /** Box each bot is walking to, so they do not all want the same one. */
  claims: Map<number, number>;
  blocked: (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => boolean;
};

const SKILL = {
  easy: { react: 1, spread: 0.06, see: 40, turn: 3.6, head: 0.02 },
  normal: { react: 0.65, spread: 0.04, see: 54, turn: 5.2, head: 0.06 },
  hard: { react: 0.36, spread: 0.02, see: 78, turn: 8, head: 0.14 },
} as const;

type Goal = { x: number; y: number; z: number; why: "box" | "item" | "zone" | "roam"; ref: number };
export type Brain = {
  seed: number;
  taste: Taste;
  yaw: number;
  pitch: number;
  drop: { x: number; z: number } | null;
  goal: Goal | null;
  path: THREE.Vector3[];
  at: number;
  thinkAt: number;
  lookAt: number;
  foe: number;
  sawAt: number;
  lostAt: number;
  last: THREE.Vector3;
  heard: { x: number; z: number; until: number };
  strafe: number;
  strafeUntil: number;
  stillX: number;
  stillZ: number;
  stillAt: number;
  unstick: number;
  skip: Map<number, number>;
  tossAt: number;
  kneel: boolean;
  /** How much of a fight this one wants, 0 to 1. */
  nerve: number;
};

/** Seconds after touching down before a bot will go for you. */
const LANDED_GRACE = 4;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const bell = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
const turnTo = (from: number, to: number, most: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-most, Math.min(most, d));
};
const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);

export function newBrain(seed: number): Brain {
  return {
    seed, taste: tasteFor(seed, 0.7), yaw: rand(-3, 3), pitch: 0, drop: null, goal: null, path: [], at: 0, thinkAt: 0, lookAt: 0,
    foe: -1, sawAt: 0, lostAt: -99, last: new THREE.Vector3(), heard: { x: 0, z: 0, until: 0 }, strafe: 0, strafeUntil: 0,
    stillX: 0, stillZ: 0, stillAt: 0, unstick: 0, skip: new Map(), tossAt: 0, kneel: false, nerve: Math.random(),
  };
}

/** Where to come down: beside a box, never on a roof over it. */
function chooseDrop(b: Brain, v: View) {
  const boxes = v.world.loot ?? [];
  const open = (x: number, z: number) => groundHeight(v.world.colliders, x, z, 0.5, 80);
  const land = v.world.colliders.find((c) => c.land);
  for (let i = 0; i < 40; i++) {
    const n = Math.floor(Math.random() * boxes.length);
    const box = boxes[n];
    if (!box) break;
    // Two to a box at the most, and only the bold share.
    const taken = [...v.claims.values()].filter((c) => c === n).length;
    if (taken > (b.nerve > 0.9 ? 1 : 0)) continue;
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(2.5, 9);
      const x = box.x + Math.cos(a) * r;
      const z = box.z + Math.sin(a) * r;
      const y = open(x, z);
      const low = land ? groundHeight([land], x, z, 0.1, 80) : 0;
      if (y - low > 0.4) continue;
      b.drop = { x, z };
      v.claims.set(b.seed, n);
      return;
    }
  }
  b.drop = { x: rand(-40, 40), z: rand(-35, 35) };
}

/** The ground out of doors: never a roof, which nobody could walk to. */
function floorAt(w: World, x: number, z: number) {
  const land = w.colliders.find((c) => c.land);
  return land ? aabbRampY(land, x, z) : 0;
}

const seg = (ax: number, az: number, bx: number, bz: number) => Math.hypot(bx - ax, bz - az);

/** Keys that carry you along (dx, dz) while you face `yaw`. */
function steer(keys: string[], yaw: number, dx: number, dz: number) {
  const l = Math.hypot(dx, dz);
  if (l < 1e-4) return;
  const f = (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / l;
  const s = (Math.cos(yaw) * dx - Math.sin(yaw) * dz) / l;
  if (f > 0.38) keys.push("KeyW");
  else if (f < -0.38) keys.push("KeyS");
  if (s > 0.38) keys.push("KeyD");
  else if (s < -0.38) keys.push("KeyA");
}

function look(b: Brain, me: Remote, v: View) {
  const s = SKILL[v.skill];
  const eye = me.y + (me.crouch ? 1.05 : 1.6);
  let best = -1;
  let bestD = Infinity;
  for (const o of v.bodies) {
    if (o === me || !o.alive) continue;
    const air = v.kits.get(o.slotId)?.air;
    // Nobody is picked off on their way down, or before they have found their feet.
    if (air || v.time - Number(o.root.userData.landedAt ?? -99) < LANDED_GRACE) continue;
    const d = Math.hypot(o.x - me.x, o.z - me.z);
    if (d > s.see) continue;
    const off = Math.abs(Math.atan2(Math.sin(yawTo(o.x - me.x, o.z - me.z) - b.yaw), Math.cos(yawTo(o.x - me.x, o.z - me.z) - b.yaw)));
    const known = o.slotId === b.foe;
    // Half-equipped, most would sooner finish the box than start a long fight.
    if (!known && d > 26 && b.goal?.why === "box" && b.nerve < 0.7 && v.time > b.lostAt + 5) continue;
    if (off > (known ? 1.7 : 1.05) && d > 5) continue;
    // Lying or crouching far off, you are hard to pick out.
    if (!known && d > s.see * (o.prone ? 0.3 : o.crouch ? 0.6 : 1)) continue;
    const ty = o.y + (o.prone ? 0.3 : o.crouch ? 0.9 : 1.4);
    if (v.blocked(me.x, eye, me.z, o.x, ty, o.z)) continue;
    const score = d * (known ? 0.7 : 1);
    if (score < bestD) {
      bestD = score;
      best = o.slotId;
    }
  }
  if (best !== b.foe) {
    if (best >= 0) b.sawAt = v.time;
    b.kneel = Math.random() < 0.4;
  }
  if (best < 0 && b.foe >= 0) b.lostAt = v.time;
  b.foe = best;
}

/** What there is to want, and how far off. */
function choose(b: Brain, me: Remote, k: Kit, v: View): Goal {
  const { zone: z } = v;
  const armed = (k.guns[0] && k.mags[0] + k.ammo > 0) || (k.guns[1] && k.mags[1] + k.ammo > 0);
  const safe = z.next;
  const run = Math.max(0, Math.hypot(me.x - safe.x, me.z - safe.z) - safe.r) / 5.2;
  const left = z.t + (z.closing ? 0 : 12);
  if (outside(z, me.x, me.z) || (run > 0 && run + 7 + b.nerve * 6 > left)) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * safe.r * 0.7;
    const x = safe.x + Math.cos(a) * r;
    const zz = safe.z + Math.sin(a) * r;
    return { x, y: floorAt(v.world, x, zz), z: zz, why: "zone", ref: -1 };
  }
  let best: Goal | null = null;
  let cost = armed ? 46 : 140;
  const weigh = (g: Goal, c: number) => {
    if ((b.skip.get(g.ref) ?? 0) > v.time || c >= cost) return;
    if (outside(z.closing ? z.next : z, g.x, g.z)) return;
    cost = c;
    best = g;
  };
  for (const i of v.items) {
    const d = Math.hypot(i.x - me.x, i.z - me.z) + Math.abs(i.y - me.y) * 3;
    if (d > 26) continue;
    const gun = isGun(i.kind);
    if (gun ? k.guns[0] && k.guns[1] : i.kind === "ammo" || i.kind === "plate" || i.kind === "med" ? have(k, i.kind) >= MAX_OF[i.kind] : true) continue;
    weigh({ x: i.x, y: i.y, z: i.z, why: "item", ref: 10_000 + i.id }, d * (gun && !armed ? 0.3 : 0.7));
  }
  const rich = armed && k.armour >= PLATE_HP && k.plates > 0 && k.ammo >= 15;
  (v.world.loot ?? []).forEach((q, n) => {
    if (v.opened.has(n)) return;
    const d = Math.hypot(q.x - me.x, q.z - me.z) + Math.abs(q.y - me.y) * 3;
    const other = [...v.claims].some(([who, box]) => who !== b.seed && box === n);
    weigh({ x: q.x, y: q.y, z: q.z, why: "box", ref: n }, d * (rich ? 1.9 : 1) + (other ? 22 : 0));
  });
  if (best) return best;
  // Nothing to pick up. Go where the noise is, or where everyone will have to be.
  const loud = b.heard.until > v.time && b.nerve > 0.35;
  const a = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random()) * Math.max(3, z.next.r * 0.85);
  const x = loud ? b.heard.x : z.next.x + Math.cos(a) * r;
  const zz = loud ? b.heard.z : z.next.z + Math.sin(a) * r;
  return { x, y: floorAt(v.world, x, zz), z: zz, why: "roam", ref: -1 };
}
const have = (k: Kit, kind: "ammo" | "plate" | "med") => (kind === "ammo" ? k.ammo : kind === "plate" ? k.plates : k.meds);

function route(b: Brain, me: Remote, v: View, g: Goal) {
  b.goal = g;
  b.at = 1;
  if (g.why === "box") v.claims.set(b.seed, g.ref);
  else v.claims.delete(b.seed);
  const from = new THREE.Vector3(me.x, me.y, me.z);
  const to = new THREE.Vector3(g.x, g.y, g.z);
  // Off a roof too high to path from, just walk at it and drop.
  b.path = walkPath(v.world.colliders, v.world.bounds, from, to, b.taste) ?? [from, to];
}

export function think(b: Brain, me: Remote, k: Kit, v: View): Want {
  const input = emptyInput();
  const out: Want = { input };
  const s = SKILL[v.skill];
  const keys: string[] = [];
  const done = () => {
    input.keys = keys;
    input.yaw = b.yaw;
    input.pitch = b.pitch;
    return out;
  };
  input.weapon = k.guns[0] ?? k.guns[1] ?? "knife";

  if (k.air) {
    if (!b.drop) chooseDrop(b, v);
    const d = b.drop!;
    const dx = d.x - me.x;
    const dz = d.z - me.z;
    if (k.air === "plane") {
      const p = v.plane;
      if (p) {
        b.yaw = turnTo(b.yaw, yawTo(dx, dz), v.dt * 3);
        const along = dx * p.dx + dz * p.dz;
        // Out a little before it is abeam: you fly forward while you fall.
        input.jump = along < PLANE_SPEED * (0.4 + b.nerve * 0.5);
      }
      return done();
    }
    b.yaw = turnTo(b.yaw, yawTo(dx, dz), v.dt * 5);
    b.pitch = -0.5;
    if (Math.hypot(dx, dz) > 0.8) steer(keys, b.yaw, dx, dz);
    b.stillAt = v.time;
    return done();
  }

  if (v.time >= b.lookAt) {
    b.lookAt = v.time + rand(0.1, 0.17);
    look(b, me, v);
  }
  const foe = b.foe >= 0 ? v.bodies.find((o) => o.slotId === b.foe && o.alive) : undefined;
  if (foe) b.last.set(foe.x, foe.y + 1.3, foe.z);
  const slot = k.guns[0] && k.mags[0] > 0 ? 0 : k.guns[1] && k.mags[1] > 0 ? 1 : -1;
  const dry = slot < 0;
  const canLoad = k.ammo > 0 && (k.guns[0] || k.guns[1]);
  if (slot === 0 || slot === 1) input.weapon = k.guns[slot]!;
  const d = foe ? seg(me.x, me.z, foe.x, foe.z) : Infinity;

  // ——— Somebody is there ———
  if (foe && (!dry || canLoad || d < (b.goal?.why === "box" ? 2.5 : 5) + b.nerve * 4)) {
    const knife = dry && !canLoad;
    if (k.act && d < 12) k.act = "";
    const eye = me.y + (me.crouch ? 1.1 : 1.64);
    const ty = foe.y + (foe.prone ? 0.3 : foe.crouch ? 0.8 : 1.2);
    b.yaw = turnTo(b.yaw, yawTo(foe.x - me.x, foe.z - me.z), v.dt * s.turn);
    b.pitch += (Math.atan2(ty - eye, d) - b.pitch) * Math.min(1, v.dt * 9);
    if (knife) {
      input.weapon = "knife";
      steer(keys, b.yaw, foe.x - me.x, foe.z - me.z);
      if (d < 1.8) out.stab = new THREE.Vector3(foe.x - me.x, foe.y + 1 - eye, foe.z - me.z).normalize();
      return done();
    }
    if (dry) out.reload = true;
    const gun = k.guns[slot === 1 ? 1 : 0] ?? k.guns[0] ?? k.guns[1]!;
    const ready = v.time - b.sawAt > s.react * (0.75 + (b.seed % 7) * 0.08) + d * 0.006;
    const cycle = RIFLES[gun].cycle + (v.skill === "easy" ? 0.55 : v.skill === "normal" ? 0.28 : 0.08);
    const working = v.time - me.lastFire < cycle - 0.25;
    input.ads = d > 9 && !dry && !working;
    // Step about while the bolt is worked; plant the feet to shoot.
    if (v.time > b.strafeUntil) {
      b.strafe = Math.random() < 0.5 ? -1 : 1;
      b.strafeUntil = v.time + rand(0.35, 1.1);
    }
    if (working || dry || !ready) {
      const [fx, fz] = [(foe.x - me.x) / d, (foe.z - me.z) / d];
      const back = dry || me.hp < 45 ? -0.7 : d > 42 ? 0.6 : 0;
      steer(keys, b.yaw, -fz * b.strafe + fx * back, fx * b.strafe + fz * back);
    } else input.crouch = b.kneel && d > 14;
    b.stillAt = v.time;
    const off = Math.abs(Math.atan2(Math.sin(yawTo(foe.x - me.x, foe.z - me.z) - b.yaw), Math.cos(yawTo(foe.x - me.x, foe.z - me.z) - b.yaw)));
    if (ready && !dry && !working && off < 0.14 && v.time - me.lastFire > cycle) {
      const pace = Math.hypot(foe.x - (foe.root.userData.wasX ?? foe.x), foe.z - (foe.root.userData.wasZ ?? foe.z)) / Math.max(v.dt, 1e-3);
      const miss = s.spread * (1 + Math.min(1, pace / 6) * 0.8) * (input.ads ? 1 : 1.5);
      const up = Math.random() < s.head ? 1.6 : 1.15;
      const aim = new THREE.Vector3(foe.x - me.x, foe.y + (foe.prone ? 0.25 : foe.crouch ? up * 0.68 : up) - eye, foe.z - me.z).normalize();
      aim.x += bell() * miss;
      aim.y += bell() * miss * 0.8;
      aim.z += bell() * miss;
      out.shoot = aim.normalize();
    }
    return done();
  }

  // ——— Lost them a moment ago ———
  const gone = v.time - b.lostAt;
  if (gone < 2.6 && !dry) {
    const gd = seg(me.x, me.z, b.last.x, b.last.z);
    b.yaw = turnTo(b.yaw, yawTo(b.last.x - me.x, b.last.z - me.z), v.dt * s.turn * 0.7);
    b.pitch += (Math.atan2(b.last.y - me.y - 1.6, Math.max(1, gd)) - b.pitch) * Math.min(1, v.dt * 5);
    input.ads = true;
    const bag = me.nades;
    if (gone > 0.5 && v.time > b.tossAt && gd > 9 && gd < 24 && (bag.frag || bag.stun)) {
      b.tossAt = v.time + 5;
      const t = lob(me, b.last.x, b.last.z, gd);
      const lands = traceThrow(t.from, t.dir, t.power, v.world.colliders);
      if (seg(lands.x, lands.z, b.last.x, b.last.z) < 4 && seg(lands.x, lands.z, me.x, me.z) > 7.5) out.toss = { kind: bag.frag ? "frag" : "stun", ...t };
    }
    if (me.hp >= 50 && b.nerve > 0.5) steer(keys, b.yaw, b.last.x - me.x, b.last.z - me.z);
    return done();
  }

  // ——— Quiet: look after yourself ———
  const inStorm = outside(v.zone, me.x, me.z);
  const at = [k.guns[0] && k.mags[0] < RIFLES[k.guns[0]].mag, k.guns[1] && k.mags[1] < RIFLES[k.guns[1]].mag];
  if (k.ammo > 0 && (at[0] || at[1]) && !k.act) {
    input.weapon = at[0] ? k.guns[0]! : k.guns[1]!;
    out.reload = true;
  }
  if (!k.act && !inStorm) {
    if (canPlate(k) && k.armour < WORN_MAX * PLATE_HP) out.plate = true;
    else if (canHeal(k, me.hp) && me.hp <= 70) out.heal = true;
  }
  if (k.act === "med" && !inStorm) return done();

  // ——— On to the next thing ———
  const g = b.goal;
  const void_ = !g || (g.why === "box" && v.opened.has(g.ref)) || (g.why === "item" && !v.items.some((i) => i.id + 10_000 === g.ref)) || b.at >= b.path.length + 1;
  if (void_ || v.time > b.thinkAt) {
    const want = choose(b, me, k, v);
    const same = g && !void_ && (want.ref === g.ref && want.why === g.why);
    b.thinkAt = v.time + rand(1.4, 2.6);
    // A walk to nowhere in particular is finished before another is started.
    if (!same && (void_ || want.why === "box" || want.why === "item" || (want.why === "zone" && g?.why !== "zone"))) route(b, me, v, want);
  }
  const goal = b.goal!;
  const gd = Math.hypot(goal.x - me.x, goal.z - me.z);
  const level = Math.abs(goal.y - me.y) < 1.3;
  if (goal.why === "box" && gd < OPEN_REACH - 0.3 && level) {
    b.yaw = turnTo(b.yaw, yawTo(goal.x - me.x, goal.z - me.z), v.dt * 7);
    b.pitch += (-0.6 - b.pitch) * Math.min(1, v.dt * 6);
    input.use = true;
    b.stillAt = v.time;
    return done();
  }
  if (goal.why === "item" && gd < TAKE_REACH - 0.4 && level) {
    // Rifles are taken by hand; the rest only has to be walked over.
    input.use = Math.floor(v.time * 5) % 2 === 0;
    b.skip.set(goal.ref, v.time + 6);
  }
  // Close enough to count, and on the same floor: a stair passes under the room it leaves.
  const reached = (p: THREE.Vector3) => seg(me.x, me.z, p.x, p.z) < 0.34 && Math.abs(p.y - me.y) < 0.8;
  while (b.at < b.path.length && reached(b.path[b.at]!)) b.at++;
  const to = b.path[b.at] ?? (gd > 0.6 ? new THREE.Vector3(goal.x, goal.y, goal.z) : undefined);
  if (!to || b.at > b.path.length) {
    b.at = b.path.length + 1;
    return done();
  }
  if (b.at >= b.path.length && (goal.why === "zone" || goal.why === "roam")) b.at = b.path.length + 1;
  const far = b.path[Math.min(b.path.length - 1, b.at + 1)] ?? to;
  // Look where you are going, a little further than your feet, with a glance to the side now and then.
  const glance = Math.sin(v.time * 0.7 + b.seed) > 0.86 ? Math.sin(v.time * 1.9 + b.seed * 3) * 0.9 : 0;
  b.yaw = turnTo(b.yaw, yawTo((to.x + far.x) / 2 - me.x, (to.z + far.z) / 2 - me.z) + glance, v.dt * 4.4);
  b.pitch += (Math.sin(v.time * 0.5 + b.seed) * 0.05 - b.pitch) * Math.min(1, v.dt * 3);
  if (v.time < b.unstick) {
    steer(keys, b.yaw, -(to.z - me.z) * b.strafe, (to.x - me.x) * b.strafe);
    input.jump = true;
  } else steer(keys, b.yaw, to.x - me.x, to.z - me.z);
  if (Math.hypot(me.x - b.stillX, me.z - b.stillZ) > 0.5) {
    b.stillX = me.x;
    b.stillZ = me.z;
    b.stillAt = v.time;
  } else if (v.time - b.stillAt > 1.3) {
    b.stillAt = v.time;
    b.strafe = Math.random() < 0.5 ? -1 : 1;
    b.unstick = v.time + 0.45;
    if (goal.ref >= 0 && Math.random() < 0.5) b.skip.set(goal.ref, v.time + 12);
    route(b, me, v, choose(b, me, k, v));
  }
  return done();
}

export function hearShotRoyale(b: Brain, me: Remote, x: number, z: number, time: number) {
  const d = Math.hypot(x - me.x, z - me.z);
  if (d > 75 || (b.heard.until > time && Math.hypot(b.heard.x - me.x, b.heard.z - me.z) < d)) return;
  b.heard = { x: x + bell() * d * 0.15, z: z + bell() * d * 0.15, until: time + 9 };
}

/** Shot at from somewhere unseen: turn round and look for it. */
export function stung(b: Brain, from: { x: number; y: number; z: number }, time: number) {
  if (b.foe >= 0) return;
  b.last.set(from.x + bell() * 2, from.y + 1.3, from.z + bell() * 2);
  b.lostAt = time;
  b.lookAt = 0;
}

/** Solve the throw grenades fly by, as the other bots do. */
function lob(me: Remote, x: number, z: number, d: number) {
  const rise = 0.28;
  const g = 16.5;
  let p = 0;
  for (; p < 1; p += 0.04) {
    const v = 7.5 + p * 16;
    const up = v * Math.sin(rise) + 1.8 + p * 4.4;
    const air = (up + Math.sqrt(up * up + 2 * g * 1.5)) / g;
    if (v * Math.cos(rise) * air > d * 0.86) break;
  }
  const a = Math.atan2(x - me.x, z - me.z) + bell() * 0.05;
  return {
    from: new THREE.Vector3(me.x, me.y + 1.5, me.z),
    dir: new THREE.Vector3(Math.sin(a) * Math.cos(rise), Math.sin(rise), Math.cos(a) * Math.cos(rise)),
    power: Math.min(1, p),
  };
}
