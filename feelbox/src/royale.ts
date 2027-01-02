/**
 * Battle royale rules shared by the server, the browser and the bots: what is in a box, how plates
 * work, how you fall, and when the storm moves. No renderer, no DOM.
 */
import { collideXZ, groundHeight, hasLos, type Aabb } from "./world";
import type { RifleId } from "./weapons";
import type { NadeKind } from "./smoke";

export const SEATS = 20;
/** Seconds between the first person sitting down and the plane leaving. */
export const COUNTDOWN = 8;
export const PLATE_HP = 50;
/** Plates you can wear, and how many more you can carry. */
export const WORN_MAX = 2;
export const PLATES_MAX = 4;
export const MEDS_MAX = 3;
export const AMMO_MAX = 60;
export const MED_HP = 60;
export const PLATE_SECS = 1.2;
export const MED_SECS = 2.4;
export const OPEN_SECS = 0.6;
export const OPEN_REACH = 2;
export const TAKE_REACH = 1.7;
export const PICKUP_REACH = 1.25;
/** Two hits with the knife you dropped with, where the bomb game needs one. */
export const KNIFE_DMG = 55;

type Spot = { x: number; y: number; z: number };
/** Close enough to put a hand on, on the same floor, with no wall in between. */
export const inReach = (b: Spot, q: Spot, r: number, colliders: Aabb[]) =>
  Math.hypot(q.x - b.x, q.z - b.z) < r && q.y > b.y - 1.1 && q.y < b.y + 1.5 && hasLos(b.x, b.y + 1.2, b.z, q.x, q.y + 0.75, q.z, colliders);

export type ItemKind = RifleId | "ammo" | "plate" | "med" | NadeKind;
export type Item = { id: number; kind: ItemKind; n: number; x: number; y: number; z: number };
export const GUNS: RifleId[] = ["kar", "kar2", "mosin", "karscope"];
export const isGun = (k: string): k is RifleId => (GUNS as string[]).includes(k);
export const ITEM_KINDS: ItemKind[] = ["kar", "kar2", "mosin", "karscope", "ammo", "plate", "med", "smoke", "frag", "stun", "flash"];
export const ITEM_NAME: Record<ItemKind, string> = {
  kar: "Kar98k", kar2: "Kar98k-2", mosin: "Mosin", karscope: "Scoped Kar98k", ammo: "Rounds", plate: "Armour plate", med: "Bandage", smoke: "Smoke", frag: "Grenade", stun: "Stun", flash: "Flash",
};

/** What somebody is doing with their hands. */
export const ACTS = ["", "open", "plate", "med"] as const;
export type Act = (typeof ACTS)[number];
export const ACT_SECS: Record<Act, number> = { "": 0, open: OPEN_SECS, plate: PLATE_SECS, med: MED_SECS };
/** Feet on the ground, aboard the plane, falling, or under a parachute. */
export const AIRS = ["", "plane", "fall", "chute"] as const;
export type Air = (typeof AIRS)[number];

export type Kit = {
  guns: [RifleId | null, RifleId | null];
  mags: [number, number];
  ammo: number;
  /** Hit points left in the plates being worn. */
  armour: number;
  plates: number;
  meds: number;
  act: Act;
  actT: number;
  air: Air;
  /** Where they finished. 0 while still in it. */
  place: number;
};

export function dropKit(): Kit {
  return { guns: [null, null], mags: [0, 0], ammo: 0, armour: 0, plates: 0, meds: 0, act: "", actT: 0, air: "", place: 0 };
}

export const gunSlot = (k: Kit, gun: string) => k.guns.findIndex((g) => g === gun);

/** Plates stop rifle rounds to the body, knives and blasts. They do nothing for your head, or for the storm. */
export function soak(armour: number, dmg: number, head: boolean) {
  if (head || armour <= 0) return { armour: Math.max(0, armour), hurt: dmg };
  const took = Math.min(armour, dmg);
  return { armour: armour - took, hurt: dmg - took };
}

export const canPlate = (k: Kit) => k.plates > 0 && k.armour <= (WORN_MAX - 1) * PLATE_HP;
export const canHeal = (k: Kit, hp: number) => k.meds > 0 && hp < 100;

type Rnd = () => number;
const pick = <T>(list: readonly (readonly [T, number])[], rnd: Rnd): T => {
  let r = rnd() * list.reduce((a, [, w]) => a + w, 0);
  for (const [v, w] of list) if ((r -= w) <= 0) return v;
  return list[list.length - 1]![0];
};

/** Four in five boxes have a rifle. Every box has something for staying alive. */
export function rollBox(rnd: Rnd): { kind: ItemKind; n: number }[] {
  const out: { kind: ItemKind; n: number }[] = [];
  if (rnd() < 0.8) out.push({ kind: pick([["kar", 32], ["kar2", 22], ["mosin", 28], ["karscope", 18]] as const, rnd), n: 5 });
  out.push({ kind: "ammo", n: 5 + Math.floor(rnd() * 3) * 5 });
  out.push(rnd() < 0.68 ? { kind: "plate", n: rnd() < 0.35 ? 2 : 1 } : { kind: "med", n: 1 });
  if (rnd() < 0.5) out.push({ kind: pick([["frag", 34], ["smoke", 28], ["stun", 18], ["flash", 16], ["med", 30]] as const, rnd), n: 1 });
  return out;
}

export const MAX_OF: Record<"ammo" | "plate" | "med", number> = { ammo: AMMO_MAX, plate: PLATES_MAX, med: MEDS_MAX };

// ——— Falling ———

const R = 0.32;
export const PLANE_Y = 118;
export const PLANE_SPEED = 25;
export const CHUTE_AT = 24;
const FALL = 27;
const FLOAT = 6.6;

export type Faller = { x: number; y: number; z: number; vy: number; air: Air };
/** One frame of falling or floating. Server and browser run the same sums, so landings agree. */
export function airStep(a: Faller, yaw: number, keys: Iterable<string>, dt: number, colliders: Aabb[], bounds: { minX: number; maxX: number; minZ: number; maxZ: number }) {
  const held = new Set(keys);
  let wx = 0;
  let wz = 0;
  const add = (on: boolean, x: number, z: number) => {
    if (!on) return;
    wx += x;
    wz += z;
  };
  add(held.has("KeyW"), -Math.sin(yaw), -Math.cos(yaw));
  add(held.has("KeyS"), Math.sin(yaw), Math.cos(yaw));
  add(held.has("KeyD"), Math.cos(yaw), -Math.sin(yaw));
  add(held.has("KeyA"), -Math.cos(yaw), Math.sin(yaw));
  const len = Math.hypot(wx, wz);
  const under = groundHeight(colliders, a.x, a.z, R, a.y);
  if (a.air === "fall" && a.y - under < CHUTE_AT) a.air = "chute";
  const speed = a.air === "chute" ? 8.5 : 14;
  if (len > 0) {
    const nx = a.x + (wx / len) * speed * dt;
    const nz = a.z + (wz / len) * speed * dt;
    const n = collideXZ(colliders, nx, nz, R, a.y + 0.08, a.y + 1.78);
    a.x = n.x;
    a.z = n.z;
  }
  a.x = Math.max(bounds.minX + 1, Math.min(bounds.maxX - 1, a.x));
  a.z = Math.max(bounds.minZ + 1, Math.min(bounds.maxZ - 1, a.z));
  const want = a.air === "chute" ? -FLOAT : -FALL;
  a.vy += Math.max(-24 * dt, Math.min(46 * dt, want - a.vy));
  a.y += a.vy * dt;
  const g = groundHeight(colliders, a.x, a.z, R, a.y - a.vy * dt);
  if (a.y <= g) {
    a.y = g;
    a.vy = 0;
    a.air = "";
  }
}

export type Plane = { x: number; z: number; dx: number; dz: number };
/** In one side, over somewhere near the middle, and out the other. */
export function plotPlane(bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, rnd: Rnd): Plane {
  const a = rnd() * Math.PI * 2;
  const [dx, dz] = [Math.sin(a), Math.cos(a)];
  const off = (rnd() - 0.5) * Math.min(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) * 0.4;
  const back = Math.max(bounds.maxX, bounds.maxZ) + 30;
  return { x: dz * off - dx * back, z: -dx * off - dz * back, dx, dz };
}
export const overIsland = (p: Plane, b: { minX: number; maxX: number; minZ: number; maxZ: number }, pad = 0) => p.x > b.minX - pad && p.x < b.maxX + pad && p.z > b.minZ - pad && p.z < b.maxZ + pad;

// ——— The storm ———

export type Circle = { x: number; z: number; r: number };
export type Zone = Circle & { next: Circle; stage: number; t: number; closing: boolean };
/** How long it waits, how long it takes to close, how small it gets, and what standing in it costs a second. */
export const STAGES = [
  { wait: 55, close: 30, r: 60, dps: 2 },
  { wait: 38, close: 26, r: 34, dps: 4 },
  { wait: 26, close: 20, r: 17, dps: 7 },
  { wait: 18, close: 16, r: 7, dps: 11 },
  { wait: 10, close: 14, r: 0, dps: 18 },
] as const;

/** Somewhere wholly inside the last circle, and never so far out that it is mostly sea. */
function inside(c: Circle, r: number, rnd: Rnd): Circle {
  const a = rnd() * Math.PI * 2;
  const d = Math.sqrt(rnd()) * Math.max(0, c.r - r);
  return { x: Math.max(-52, Math.min(52, c.x + Math.cos(a) * d)), z: Math.max(-42, Math.min(42, c.z + Math.sin(a) * d)), r };
}

export function startZone(bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, rnd: Rnd): Zone {
  const c = { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2, r: Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2 + 6 };
  return { ...c, next: inside(c, STAGES[0].r, rnd), stage: 0, t: STAGES[0].wait, closing: false };
}

export function tickZone(z: Zone, dt: number, rnd: Rnd) {
  const s = STAGES[z.stage];
  if (!s) return;
  if (z.closing) {
    // Straight-line close: the edge always moves at one speed, and you can outrun it.
    const k = Math.min(1, dt / Math.max(1e-6, z.t));
    z.x += (z.next.x - z.x) * k;
    z.z += (z.next.z - z.z) * k;
    z.r += (z.next.r - z.r) * k;
  }
  z.t -= dt;
  if (z.t > 0) return;
  if (!z.closing) {
    z.closing = true;
    z.t = s.close;
    return;
  }
  Object.assign(z, z.next, { closing: false, stage: z.stage + 1 });
  const after = STAGES[z.stage];
  z.t = after?.wait ?? 0;
  z.next = after ? inside(z, after.r, rnd) : { x: z.x, z: z.z, r: 0 };
}
export const zoneDps = (z: Pick<Zone, "stage">) => STAGES[Math.min(z.stage, STAGES.length - 1)]!.dps;
export const outside = (c: Circle, x: number, z: number) => Math.hypot(x - c.x, z - c.z) > c.r;

// ——— What a browser is told ———

export type RoyaleStage = "wait" | "plane" | "live" | "over";
export const ROYALE_STAGES: RoyaleStage[] = ["wait", "plane", "live", "over"];
export type RoyaleSnap = {
  stage: RoyaleStage;
  /** People and bots still standing. */
  left: number;
  seats: number;
  winner: number;
  zone: Zone;
  plane: Plane | null;
  /** Which boxes have been opened, by their place in the map's list. */
  opened: number[];
  items: Item[];
  kits: Record<number, Kit>;
};
