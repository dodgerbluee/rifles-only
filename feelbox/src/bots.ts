import * as THREE from "three";
import { collideXZ, groundHeight, hasLos, inSite, spawnYaw, type Aabb, type World } from "./world";
import { settle, snapWalk, stitchPath, underStairs, walkPath } from "./nav";
import {
  plantingTeam,
  pickupWire,
  plantWire,
  inWirePickupReach,
  interruptPlant,
  slotById,
  watchingTeam,
  type Match,
  type Slot,
  type Team,
} from "./match";
import { teamCloth, setPawnCloth, buildPawn, stepWalkFromPos } from "./pawn";
import { tuning } from "./tuning";
import { fullNades, type NadeBag } from "./smoke";

export type Bot = {
  id: number;
  team: Team;
  root: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Mesh;
  helm: THREE.Mesh;
  rifle: THREE.Object3D;
  cloth: THREE.Mesh[];
  hits: THREE.Mesh[];
  hp: number;
  deadAt: number;
  stayUp: boolean;
  spawn: THREE.Vector3;
  path: THREE.Vector3[];
  wp: number;
  yaw: number;
  x: number;
  y: number;
  z: number;
  lastShot: number;
  lastSeen: THREE.Vector3;
  lastSeenUntil: number;
  flash: number;
  aim: boolean;
  lookPitch: number;
  homeSite: "loft" | "well";
  site: "loft" | "well";
  style: number;
  strafe: number;
  pauseUntil: number;
  lastX: number;
  lastZ: number;
  seeT: number;
  stuckT: number;
  /** The waypoint being walked to, the nearest we got, and how long since that improved. */
  nearing: { x: number; z: number; best: number; idle: number };
  /** Next time a stuck bot may look for another way round. */
  replanAt: number;
  nades: NadeBag;
  stunUntil: number;
  role: BotRole;
  anchor: THREE.Vector3;
  taskPath: THREE.Vector3[];
  taskWp: number;
  taskGoal: THREE.Vector3 | null;
  routeGoal: THREE.Vector3;
};

export type BotRole = "route" | "escort" | "hold" | "investigate" | "recover" | "plant" | "cut";

export type BotSkill = "easy" | "normal" | "hard";

const BOT_AIM: Record<BotSkill, { turn: number; see: number; spread: number; fireMul: number; err: number }> = {
  easy: { turn: 1.55, see: 1.05, spread: 0.32, fireMul: 1.45, err: 0.32 },
  normal: { turn: 3.2, see: 0.55, spread: 0.16, fireMul: 1, err: 0.2 },
  hard: { turn: 6.4, see: 0.28, spread: 0.07, fireMul: 0.72, err: 0.12 },
};

export const HEAD_POP_RATE = 1;
const HP = 100;
const RADIUS = 0.32;

export function createBots(scene: THREE.Scene, world: World, match: Match): Bot[] {
  const bots: Bot[] = [];
  for (const slot of match.slots) {
    if (slot.kind === "human") continue;
    bots.push(makeBot(scene, world, match, slot));
  }
  return bots;
}

export function spawnBot(scene: THREE.Scene, world: World, match: Match, slot: Slot): Bot {
  return makeBot(scene, world, match, slot);
}

export function despawnBot(scene: THREE.Scene, bots: Bot[], id: number): Bot | undefined {
  const i = bots.findIndex((b) => b.id === id);
  if (i < 0) return undefined;
  const b = bots[i]!;
  scene.remove(b.root);
  bots.splice(i, 1);
  return b;
}

function spawnOf(world: World, match: Match, slot: Slot) {
  const planter = plantingTeam(match);
  const list = slot.team === planter ? world.plantSpawns : world.watchSpawns;
  const mates = match.slots.filter((s) => s.team === slot.team);
  const idx = Math.max(0, mates.findIndex((s) => s.id === slot.id));
  return clearPoint(world.colliders, list[idx % list.length]!);
}

function clearPoint(colliders: Aabb[], p: THREE.Vector3, pad = 0.1) {
  const r = RADIUS + pad;
  const c = collideXZ(colliders, p.x, p.z, r, p.y + 0.08, p.y + 1.7);
  const d = Math.hypot(c.x - p.x, c.z - p.z);
  if (d > 0.7) return p.clone();
  if (d < 1e-4) return new THREE.Vector3(p.x, p.y, p.z);
  return new THREE.Vector3(c.x + ((c.x - p.x) / d) * pad, p.y, c.z + ((c.z - p.z) / d) * pad);
}

function openPoint(colliders: Aabb[], p: THREE.Vector3) {
  const c = collideXZ(colliders, p.x, p.z, RADIUS + 0.14, p.y + 0.08, p.y + 1.7);
  if (Math.hypot(c.x - p.x, c.z - p.z) > 0.08) return null;
  const y = settle(colliders, p.x, p.z, p.y);
  return underStairs(colliders, p.x, p.z, y) ? null : new THREE.Vector3(p.x, y, p.z);
}

function makeBot(scene: THREE.Scene, world: World, match: Match, slot: Slot): Bot {
  const spawn = spawnOf(world, match, slot);
  const site: "loft" | "well" = slot.id % 2 === 0 ? "loft" : "well";
  const style = slot.id % 3;
  const path = pathFor(slot.team, site, world, slot.id, match, spawn);
  const root = new THREE.Group();
  root.position.copy(spawn);
  const fig = buildPawn(root, slot.team, slot.id);
  scene.add(root);
  return {
    id: slot.id,
    team: slot.team,
    root,
    body: fig.body,
    head: fig.head,
    helm: fig.helm,
    rifle: fig.rifle,
    cloth: fig.cloth,
    hits: fig.hits,
    hp: HP,
    deadAt: 0,
    stayUp: false,
    spawn: spawn.clone(),
    path,
    wp: 0,
    yaw: spawnYaw(spawn, world),
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    lastShot: -10,
    lastSeen: spawn.clone(),
    lastSeenUntil: -1,
    flash: 0,
    aim: false,
    lookPitch: 0.04,
    homeSite: site,
    site,
    style,
    strafe: (slot.id % 2 === 0 ? 1 : -1) * (0.7 + (slot.id % 3) * 0.15),
    pauseUntil: 0,
    lastX: spawn.x,
    lastZ: spawn.z,
    seeT: 0,
    stuckT: 0,
    nearing: { x: 0, z: 0, best: Infinity, idle: 0 },
    replanAt: 0,
    nades: fullNades(),
    stunUntil: 0,
    role: "route",
    anchor: spawn.clone(),
    taskPath: [],
    taskWp: 0,
    taskGoal: null,
    routeGoal: path[path.length - 1]?.clone() ?? spawn.clone(),
  };
}

function pathFor(
  team: Team,
  site: "loft" | "well",
  world: World,
  seed = 0,
  match?: Match,
  from?: THREE.Vector3,
): THREE.Vector3[] {
  const dest = world.sites.find((s) => s.id === site)!;
  return pathForGoal(team, new THREE.Vector3(dest.x, dest.y, dest.z), world, seed, match, from);
}

function pathForGoal(
  team: Team,
  goal: THREE.Vector3,
  world: World,
  seed = 0,
  match?: Match,
  from?: THREE.Vector3,
): THREE.Vector3[] {
  const isPlant = match ? team === plantingTeam(match) : team === "ember";
  const home = from ?? (isPlant ? world.plantSpawns[0]! : world.watchSpawns[0]!);
  const routes = world.waypoints.filter((r) => r.length >= 2);
  const ranked = routes.map((r) => {
    const start = r[0]!;
    const end = r[r.length - 1]!;
    return {
      r,
      startD: Math.hypot(start.x - home.x, start.z - home.z),
      endD: Math.hypot(end.x - goal.x, end.z - goal.z),
    };
  });
  const near = ranked.filter((x) => x.startD <= 16);
  const toward = (near.length ? near : ranked).filter((x) => x.endD <= 18);
  const pool = (toward.length ? toward : near.length ? near : ranked).sort((a, b) => a.endD - b.endD || a.startD - b.startD);
  const top = pool.slice(0, Math.min(3, pool.length));
  const picked = top.length ? top[seed % top.length]!.r : null;
  const raw: THREE.Vector3[] = [home.clone()];
  if (picked) {
    for (const p of picked) {
      const prev = raw[raw.length - 1]!;
      if (Math.hypot(p.x - prev.x, p.z - prev.z) < 1.4) continue;
      const open = snapWalk(world.colliders, p, world.bounds) ?? openPoint(world.colliders, p);
      if (open) raw.push(open);
    }
  }
  const end = snapWalk(world.colliders, goal, world.bounds) ?? openPoint(world.colliders, goal) ?? goal.clone();
  const last = raw[raw.length - 1]!;
  if (Math.hypot(last.x - end.x, last.z - end.z) > 1.6) raw.push(end);
  return stitchPath(world.colliders, world.bounds, raw);
}

export function botTargets(bots: Bot[], enemyOf?: Team, skipIds: number[] = []) {
  const out: THREE.Object3D[] = [];
  for (const b of bots) {
    if (b.hp <= 0) continue;
    if (skipIds.includes(b.id)) continue;
    if (enemyOf && b.team === enemyOf) continue;
    out.push(b.body, b.head, b.helm, ...b.hits);
  }
  return out;
}

export type Fighter = {
  id: number;
  team: Team;
  x: number;
  y: number;
  z: number;
  alive: boolean;
};

const ROOM = 0.85;

export function updateBots(
  bots: Bot[],
  dt: number,
  time: number,
  colliders: Aabb[],
  world: World,
  match: Match,
  fighters: Fighter[],
  frozen: boolean,
  onShoot: (from: THREE.Vector3, dir: THREE.Vector3, target: Fighter, shooterId: number) => void,
  smokeBlocks: (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
  ) => boolean,
  frozenIds: number[] = [],
  skill: BotSkill = "normal",
): { cutting: boolean } {
  const plant = plantingTeam(match);
  const watch = watchingTeam(match);
  const aim = BOT_AIM[skill] ?? BOT_AIM.normal;
  let cutting = false;

  assignTactics(bots, world, match, time);

  for (const b of bots) {
    if (b.hp <= 0) {
      if (!b.stayUp) b.root.rotation.x = Math.min(1.25, b.root.rotation.x + dt * 2.6);
      stepWalkFromPos(b.root, b.x, b.z, false);
      continue;
    }
    if (!slotById(match, b.id)?.alive) continue;

    b.flash = Math.max(0, b.flash - dt * 5);
    setPawnCloth(b.cloth, b.flash > 0 ? 0xdeece0 : teamCloth(b.team));

    if (time < b.stunUntil) {
      b.aim = false;
      b.seeT = 0;
      b.flash = Math.max(b.flash, 0.4);
      setPawnCloth(b.cloth, 0xdeece0);
      b.root.position.set(b.x, b.y, b.z);
      b.root.rotation.y = b.yaw;
      stepWalkFromPos(b.root, b.x, b.z, false);
      continue;
    }

    if (frozen || frozenIds.includes(b.id)) {
      b.root.position.set(b.x, b.y, b.z);
      stepWalkFromPos(b.root, b.x, b.z, false);
      continue;
    }

    if (match.wire.mode === "ground" && b.team === plant) {
      if (inWirePickupReach(b.x, b.y, b.z, match.wire.x, match.wire.y, match.wire.z)) {
        pickupWire(match, b.id, b.team);
      }
    }

    const enemy = nearestVisible(b, fighters, colliders, smokeBlocks);
    if (enemy) {
      b.lastSeen.set(enemy.x, enemy.y, enemy.z);
      b.lastSeenUntil = time + 3.5;
    }
    const enemyDist = enemy ? Math.hypot(enemy.x - b.x, enemy.z - b.z) : 99;
    const wirePos = wireAim(match, world, b);
    const onCutDuty = b.role === "cut";
    const onPlantDuty = b.role === "plant";
    const closeThreat = !!enemy && enemyDist < (onCutDuty || onPlantDuty ? 5.5 : 16);
    if (closeThreat) b.seeT += dt;
    else b.seeT = 0;

    b.aim = closeThreat;
    if (closeThreat && enemy) {
      const dx = enemy.x - b.x;
      const dy = enemy.y - (b.y + 1.45);
      const dz = enemy.z - b.z;
      const horiz = Math.hypot(dx, dz) || 1;
      b.lookPitch = -Math.atan2(dy, horiz);
      const want = Math.atan2(-dx, -dz);
      b.yaw = dampAngle(b.yaw, want, dt * aim.turn);
      const interval = (1.05 + (b.id % 5) * 0.18) * aim.fireMul;
      const err = angleErr(b.yaw, want);
      if (b.seeT > aim.see && err < aim.err && time - b.lastShot > interval) {
        b.lastShot = time;
        const dir = new THREE.Vector3(
          -Math.sin(b.yaw) * Math.cos(b.lookPitch),
          -Math.sin(b.lookPitch),
          -Math.cos(b.yaw) * Math.cos(b.lookPitch),
        );
        dir.x += (Math.random() - 0.5) * aim.spread;
        dir.y += (Math.random() - 0.5) * aim.spread * 0.62;
        dir.z += (Math.random() - 0.5) * aim.spread;
        dir.normalize();
        interruptPlant(match, b.id);
        onShoot(new THREE.Vector3(b.x, b.y + 1.45, b.z), dir, enemy, b.id);
      }
      if (enemyDist < 8.5 || onCutDuty || onPlantDuty) strafeMove(b, dt, colliders, time);
      else {
        const tgt = b.path[b.wp] ?? b.path[b.path.length - 1] ?? b.spawn;
        slideToward(b, tgt.x, tgt.z, dt, colliders, time);
      }
    } else if (onCutDuty && wirePos) {
      b.lookPitch = 0.12;
      const d = Math.hypot(b.x - wirePos.x, b.z - wirePos.z);
      const near = d < 1.35 && Math.abs(b.y - wirePos.y) < 1.7;
      if (near) {
        cutting = true;
        b.yaw = dampAngle(b.yaw, b.yaw + Math.sin(time * 0.8 + b.id) * 0.2, dt);
      } else {
        followRouteThenMove(b, wirePos, dt, colliders, time, world);
      }
    } else if (onPlantDuty) {
      if (inSite(world, b.site, b.x, b.z, b.y)) {
        match.wire.plantHold += dt;
        if (match.wire.plantHold >= tuning.plant) plantWire(match, b.site, b.x, b.y, b.z);
      } else {
        roam(b, dt, colliders, time, world);
      }
    } else if (b.role === "recover") {
      followRouteThenMove(b, wirePoint(match), dt, colliders, time, world);
    } else if (b.role === "escort" || b.role === "hold" || b.role === "investigate") {
      followRouteThenMove(b, b.anchor, dt, colliders, time, world);
    } else {
      b.lookPitch = 0.04;
      roam(b, dt, colliders, time, world);
    }

    makeRoom(b, bots, dt, colliders);

    const gh = groundHeight(colliders, b.x, b.z, RADIUS, b.y);
    if (b.y > gh + 0.1) b.y = Math.max(gh, b.y - 12 * dt);
    else b.y = gh;

    b.root.position.set(b.x, b.y, b.z);
    b.root.rotation.y = b.yaw;
    if (b.rifle.userData.shouldered) {
      // Raise the whole upper body so the hands stay locked to the grip.
      b.body.rotation.x += ((b.aim ? .17 : 0) - b.body.rotation.x) * .2;
    } else b.rifle.rotation.x = b.aim ? -0.12 : 0.08;
    stepWalkFromPos(b.root, b.x, b.z, true);
    const moved = Math.hypot(b.x - b.lastX, b.z - b.lastZ);
    if (b.aim || time < b.pauseUntil) b.stuckT = 0;
    else if (moved < 0.03) b.stuckT += dt;
    else b.stuckT = Math.max(0, b.stuckT - dt * 2);
    b.lastX = b.x;
    b.lastZ = b.z;
  }

  if (cutting) match.wire.cutHold += dt;
  return { cutting };
}

/** Two rifles can't stand in one pair of boots. Ease apart, never through a wall or off a ledge. */
function makeRoom(b: Bot, bots: Bot[], dt: number, colliders: Aabb[]) {
  for (const o of bots) {
    if (o === b || o.hp <= 0 || Math.abs(o.y - b.y) > 1.2) continue;
    let dx = b.x - o.x;
    let dz = b.z - o.z;
    let d = Math.hypot(dx, dz);
    if (d >= ROOM) continue;
    if (d < 0.02) {
      dx = Math.cos(b.id * 2.4);
      dz = Math.sin(b.id * 2.4);
      d = 1;
    }
    const push = Math.min((ROOM - Math.min(d, ROOM)) * 0.5 + 0.004, 1.4 * dt);
    const c = collideXZ(colliders, b.x + (dx / d) * push, b.z + (dz / d) * push, RADIUS, b.y + 0.08, b.y + 1.7);
    if (Math.hypot(c.x - b.x, c.z - b.z) > push * 1.5) continue;
    if (groundHeight(colliders, c.x, c.z, RADIUS, b.y) < b.y - 0.6) continue;
    b.x = c.x;
    b.z = c.z;
  }
}

function assignTactics(bots: Bot[], world: World, match: Match, time: number) {
  const living = bots.filter((b) => b.hp > 0 && slotById(match, b.id)?.alive);
  const plant = plantingTeam(match);
  const watch = watchingTeam(match);
  // Whoever already has the job keeps it unless someone is far closer; otherwise two bots
  // swap it back and forth, because a route round the houses first leads away from the Wire.
  const onIt = living.find((b) => b.role === "recover" || b.role === "cut")?.id;
  const toWire = (b: Bot) => distanceToWire(b, match) * (b.id === onIt ? 0.4 : 1) - (b.id === onIt ? 2 : 0);
  for (const b of living) {
    b.role = "route";
    b.site = b.homeSite;
    b.anchor.copy(approachAnchor(world, b.team, b.homeSite, b.id));
  }

  const setHomeSupport = (team: Team) => {
    const teamBots = living.filter((b) => b.team === team).sort((a, b) => a.id - b.id);
    const index = { loft: 0, well: 0 };
    teamBots.forEach((b) => {
      b.role = "hold";
      b.anchor.copy(approachAnchor(world, team, b.homeSite, index[b.homeSite]++));
    });
  };

  if (match.wire.mode === "planted") {
    setHomeSupport(plant);
    setHomeSupport(watch);
    const cutters = living
      .filter((b) => b.team === watch)
      .sort((a, b) => toWire(a) - toWire(b) || a.id - b.id);
    cutters.forEach((b, i) => {
      b.role = i === 0 ? "cut" : "hold";
      if (i === 0) b.anchor.copy(wirePoint(match));
    });
    syncTacticalRoutes(living, world, match);
    return;
  }

  if (match.wire.mode === "ground") {
    const recoverers = living
      .filter((b) => b.team === plant)
      .sort((a, b) => toWire(a) - toWire(b) || a.id - b.id);
    const index = { loft: 0, well: 0 };
    recoverers.forEach((b, i) => {
      b.role = i === 0 ? "recover" : b.homeSite === recoverers[0]?.homeSite ? "escort" : "hold";
      b.anchor.copy(i === 0 ? wirePoint(match) : approachAnchor(world, b.team, b.homeSite, index[b.homeSite]++));
    });
    setHomeSupport(watch);
    assignResponder(living, plant, time);
    assignResponder(living, watch, time);
    syncTacticalRoutes(living, world, match);
    return;
  }

  const carrier = living.find((b) => b.id === match.wire.carrierId);
  if (carrier) {
    carrier.site = plannedSite(match);
    carrier.role = "plant";
    carrier.anchor.copy(sitePoint(world, carrier.site));
    const index = { loft: 0, well: 0 };
    const planters = living.filter((b) => b.team === plant && b.id !== carrier.id).sort((a, b) => a.id - b.id);
    planters.forEach((b) => {
      b.role = b.homeSite === carrier.site ? "escort" : "hold";
      const target = b.role === "escort" ? carrier.site : b.homeSite;
      b.anchor.copy(approachAnchor(world, b.team, target, index[target]++));
    });
    setHomeSupport(watch);
    assignResponder(living, plant, time);
    assignResponder(living, watch, time);
  }
  syncTacticalRoutes(living, world, match);
}

/** One teammate may investigate a witnessed position; everyone else keeps their job. */
function assignResponder(bots: Bot[], team: Team, time: number) {
  const sighting = bots
    .filter((b) => b.team === team && b.lastSeenUntil > time)
    .sort((a, b) => b.lastSeenUntil - a.lastSeenUntil)[0];
  if (!sighting) return;
  const responder = bots
    .filter((b) => b.team === team && b.role === "hold")
    .sort((a, b) => Math.hypot(a.x - sighting.lastSeen.x, a.z - sighting.lastSeen.z) - Math.hypot(b.x - sighting.lastSeen.x, b.z - sighting.lastSeen.z) || a.id - b.id)[0];
  if (!responder) return;
  responder.role = "investigate";
  responder.anchor.copy(sighting.lastSeen);
}

/** Alternate the committed plant site so the opening is not identical every round. */
function plannedSite(match: Match): "loft" | "well" {
  return (match.round + (match.swapped ? 1 : 0)) % 2 === 0 ? "well" : "loft";
}

function syncTacticalRoutes(bots: Bot[], world: World, match: Match) {
  for (const b of bots) {
    const goal = b.role === "plant" || b.role === "route" ? sitePoint(world, b.site) : b.anchor;
    if (b.routeGoal.distanceToSquared(goal) < 0.8 * 0.8) continue;
    b.routeGoal.copy(goal);
    const here = new THREE.Vector3(b.x, b.y, b.z);
    // The Wire will not wait: go straight there instead of round by a team route.
    const direct = b.role === "cut" || b.role === "recover" ? walkPath(world.colliders, world.bounds, here, goal) : null;
    b.path = direct ?? pathForGoal(b.team, goal, world, b.id + match.round * 3, match, here);
    b.wp = Math.min(1, b.path.length - 1);
    b.pauseUntil = 0;
    b.stuckT = 0;
  }
}

function distanceToWire(b: Bot, match: Match) {
  return Math.hypot(b.x - match.wire.x, b.z - match.wire.z) + Math.abs(b.y - match.wire.y) * 2;
}

function wirePoint(match: Match) {
  return new THREE.Vector3(match.wire.x, match.wire.y, match.wire.z);
}

function sitePoint(world: World, site: "loft" | "well") {
  const s = world.sites.find((candidate) => candidate.id === site)!;
  return new THREE.Vector3(s.x, s.y, s.z);
}

function siteAnchor(world: World, site: "loft" | "well", index: number) {
  const s = world.sites.find((candidate) => candidate.id === site)!;
  const radius = Math.max(1.2, Math.min(3.2, s.r * 0.72));
  const a = index * 2.399963229728653;
  const candidate = new THREE.Vector3(s.x + Math.cos(a) * radius, s.y, s.z + Math.sin(a) * radius);
  return openPoint(world.colliders, candidate) ?? sitePoint(world, site);
}

/**
 * Routes carry the only map-wide tactical metadata we have. Holding at their
 * last external point keeps bots on separate approaches instead of in a pad.
 */
function approachAnchor(world: World, team: Team, site: "loft" | "well", index: number) {
  const goal = sitePoint(world, site);
  const spawns = team === "ember" ? world.plantSpawns : world.watchSpawns;
  const candidates: THREE.Vector3[] = [];
  for (const route of world.waypoints) {
    if (route.length < 2) continue;
    const start = route[0]!;
    const spawnD = Math.min(...spawns.map((spawn) => Math.hypot(start.x - spawn.x, start.z - spawn.z)));
    const end = route[route.length - 1]!;
    if (spawnD > 18 || Math.hypot(end.x - goal.x, end.z - goal.z) > 18) continue;
    for (let i = route.length - 1; i >= 0; i--) {
      const point = route[i]!;
      if (Math.hypot(point.x - goal.x, point.z - goal.z) > Math.max(2.2, world.sites.find((s) => s.id === site)!.r + 0.8)) {
        candidates.push(point);
        break;
      }
    }
  }
  candidates.sort((a, b) => Math.hypot(a.x - goal.x, a.z - goal.z) - Math.hypot(b.x - goal.x, b.z - goal.z));
  const point = candidates[index % candidates.length];
  return point ? openPoint(world.colliders, point) ?? snapWalk(world.colliders, point, world.bounds) ?? siteAnchor(world, site, index) : siteAnchor(world, site, index);
}

function wireAim(match: Match, world: World, b: Bot) {
  if (match.wire.mode === "planted") {
    return new THREE.Vector3(match.wire.x, match.wire.y, match.wire.z);
  }
  const s = world.sites.find((s) => s.id === b.site);
  return s ? new THREE.Vector3(s.x, s.y, s.z) : null;
}

function unstickToward(b: Bot, target: THREE.Vector3, colliders: Aabb[]) {
  const dist = Math.hypot(target.x - b.x, target.z - b.z) || 1;
  let best: THREE.Vector3 | null = null;
  let bestScore = -1e9;
  for (const reach of [1.8, 2.6]) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const c = collideXZ(
        colliders,
        b.x + Math.cos(a) * reach,
        b.z + Math.sin(a) * reach,
        RADIUS,
        b.y + 0.08,
        b.y + 1.7,
      );
      const moved = Math.hypot(c.x - b.x, c.z - b.z);
      if (moved < reach * 0.45) continue;
      const dx = target.x - c.x;
      const dz = target.z - c.z;
      const len = Math.hypot(dx, dz) || 1;
      const step = collideXZ(
        colliders,
        c.x + (dx / len) * 0.45,
        c.z + (dz / len) * 0.45,
        RADIUS,
        b.y + 0.08,
        b.y + 1.7,
      );
      if (Math.hypot(step.x - c.x, step.z - c.z) < 0.14) continue;
      const remain = Math.hypot(target.x - c.x, target.z - c.z);
      const score = (dist - remain) * 2 + moved;
      if (score > bestScore) {
        bestScore = score;
        best = new THREE.Vector3(c.x, b.y, c.z);
      }
    }
  }
  return best;
}

function seek(b: Bot, target: THREE.Vector3, dt: number, colliders: Aabb[], time: number) {
  const dx = target.x - b.x;
  const dz = target.z - b.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.12) return;
  if (b.stuckT > 0.4) {
    const around = unstickToward(b, target, colliders);
    if (around && Math.hypot(around.x - b.x, around.z - b.z) < 2.2) {
      b.stuckT = 0;
      target = around;
    }
  }
  const want = Math.atan2(-(target.x - b.x), -(target.z - b.z));
  b.yaw = dampAngle(b.yaw, want, dt * 5);
  slideToward(b, target.x, target.z, dt, colliders, time, target.y);
}

/** At a waypoint, and on its floor rather than under it. */
function reached(b: Bot, p: THREE.Vector3) {
  const dy = Math.abs(p.y - b.y);
  // Turning early is fine on the flat; at the foot of stairs it misses the first tread.
  return Math.hypot(p.x - b.x, p.z - b.z) < (dy > 0.3 ? 0.22 : 0.6) && dy < 1.2;
}

/** Slipped off the stairs: standing below or above the waypoint. */
function wrongFloor(b: Bot, p: THREE.Vector3) {
  return Math.hypot(p.x - b.x, p.z - b.z) < 0.6 && Math.abs(p.y - b.y) >= 1.2;
}

/** Shuffling on the spot against a wall or ledge: moving, but no nearer the waypoint. */
function stalled(b: Bot, p: THREE.Vector3, dt: number) {
  const left = Math.hypot(p.x - b.x, p.z - b.z);
  const n = b.nearing;
  if (n.x !== p.x || n.z !== p.z || left < n.best - 0.05) {
    if (n.x !== p.x || n.z !== p.z || left < n.best) n.best = left;
    n.x = p.x;
    n.z = p.z;
    n.idle = 0;
    return false;
  }
  n.idle += dt;
  return n.idle > 1.5;
}

/** Follow a cached path for changing tactical goals; never make objective work rely on local steering alone. */
function moveTo(b: Bot, goal: THREE.Vector3, dt: number, colliders: Aabb[], time: number, world: World) {
  if (!b.taskGoal || b.taskGoal.distanceToSquared(goal) > 1.2 * 1.2) {
    b.taskGoal = goal.clone();
    b.taskPath = walkPath(colliders, world.bounds, new THREE.Vector3(b.x, b.y, b.z), goal) ?? [goal.clone()];
    b.taskWp = b.taskPath.length > 1 ? 1 : 0;
  }
  while (b.taskWp < b.taskPath.length - 1) {
    const waypoint = b.taskPath[b.taskWp]!;
    if (!reached(b, waypoint)) break;
    b.taskWp += 1;
  }
  const target = b.taskPath[b.taskWp] ?? goal;
  if (Math.hypot(target.x - b.x, target.z - b.z) < 0.45 && Math.abs(target.y - b.y) < 1.7) return;
  const lost = stalled(b, target, dt) || wrongFloor(b, target);
  if ((b.stuckT > 0.65 || lost) && time > b.replanAt) {
    b.replanAt = time + 0.8;
    b.nearing.idle = 0;
    b.taskGoal = null;
    b.taskPath = [];
    b.taskWp = 0;
  }
  seek(b, target, dt, colliders, time);
}

function followRouteThenMove(b: Bot, goal: THREE.Vector3, dt: number, colliders: Aabb[], time: number, world: World) {
  const end = b.path[b.path.length - 1] ?? goal;
  if (Math.hypot(end.x - b.x, end.z - b.z) > 0.9) {
    roam(b, dt, colliders, time, world);
    return;
  }
  moveTo(b, goal, dt, colliders, time, world);
}

function roam(b: Bot, dt: number, colliders: Aabb[], time: number, world: World) {
  if (time < b.pauseUntil) {
    b.stuckT = 0;
    b.yaw += Math.sin(time * 0.9 + b.id) * dt * 0.8;
    return;
  }
  const last = b.path[b.path.length - 1];
  let target = b.path[b.wp] ?? last ?? b.spawn;
  const dx = target.x - b.x;
  const dz = target.z - b.z;
  const len = Math.hypot(dx, dz);
  if (reached(b, target)) {
    if (b.wp < b.path.length - 1) b.wp += 1;
    else if (b.style === 2) {
      b.pauseUntil = time + 0.8 + (b.id % 4) * 0.35;
      b.wp = Math.max(0, b.path.length - 2);
    } else {
      const orbit = 1.4 + (b.id % 3) * 0.5;
      const a = time * (0.35 + (b.id % 3) * 0.08) + b.id;
      target = new THREE.Vector3(
        (last?.x ?? b.x) + Math.cos(a) * orbit,
        last?.y ?? b.y,
        (last?.z ?? b.z) + Math.sin(a) * orbit,
      );
      seek(b, target, dt, colliders, time);
      return;
    }
  } else if ((b.stuckT > 0.65 || stalled(b, target, dt) || wrongFloor(b, target)) && time > b.replanAt) {
    b.replanAt = time + 0.8;
    b.nearing.idle = 0;
    const here = snapWalk(colliders, new THREE.Vector3(b.x, b.y, b.z), world.bounds);
    if (here && Math.hypot(here.x - b.x, here.z - b.z) > 0.08) {
      b.x = here.x;
      b.y = here.y;
      b.z = here.z;
    }
    const goal = last ?? target;
    const via = walkPath(colliders, world.bounds, new THREE.Vector3(b.x, b.y, b.z), target);
    const viaLen = via ? via.reduce((s, p, i) => (i ? s + Math.hypot(p.x - via[i - 1]!.x, p.z - via[i - 1]!.z) : 0), 0) : 0;
    if (via && via.length >= 3 && viaLen < len * 3 + 8) {
      b.path = [...via, ...b.path.slice(b.wp + 1)];
      b.wp = 1;
      b.stuckT = 0;
      seek(b, b.path[b.wp]!, dt, colliders, time);
      return;
    }
    const home = walkPath(colliders, world.bounds, new THREE.Vector3(b.x, b.y, b.z), goal);
    if (home && home.length >= 2) {
      b.path = home;
      b.wp = Math.min(1, b.path.length - 1);
      b.stuckT = 0;
      seek(b, b.path[b.wp]!, dt, colliders, time);
      return;
    }
    if (b.wp < b.path.length - 1) {
      b.wp += 1;
      b.stuckT = 0.2;
    }
  }
  seek(b, target, dt, colliders, time);
}

function strafeMove(b: Bot, dt: number, colliders: Aabb[], time: number) {
  const side = Math.sin(time * (1.2 + (b.id % 3) * 0.2) + b.id) * b.strafe;
  const fx = -Math.sin(b.yaw);
  const fz = -Math.cos(b.yaw);
  slideToward(b, b.x - fz * side * 4, b.z + fx * side * 4, dt, colliders, time);
}

function slideToward(b: Bot, tx: number, tz: number, dt: number, colliders: Aabb[], time: number, ty = b.y) {
  const near = colliders.filter((k) => k.min.x < b.x + 1.5 && k.max.x > b.x - 1.5 && k.min.z < b.z + 1.5 && k.max.z > b.z - 1.5);
  const dx = tx - b.x;
  const dz = tz - b.z;
  const dist = Math.hypot(dx, dz) || 1;
  const stepLen = tuning.walk * 0.52 * dt;
  const base = Math.atan2(dz, dx);
  const sway = Math.sin(time * 1.1 + b.id) * 0.16;
  const spreads = [0, 0.32, -0.32, 0.7, -0.7, 1.15, -1.15, 1.65, -1.65, Math.PI / 2, -Math.PI / 2];
  let bestX = b.x;
  let bestZ = b.z;
  let bestY = b.y;
  let bestScore = -1e9;
  for (const a of spreads) {
    const ang = base + a + sway * (a === 0 ? 1 : 0.2);
    const nx = b.x + Math.cos(ang) * stepLen;
    const nz = b.z + Math.sin(ang) * stepLen;
    let c = collideXZ(near, nx, nz, RADIUS, b.y + 0.08, b.y + 1.7);
    let y = b.y;
    if (Math.hypot(c.x - nx, c.z - nz) > stepLen * 0.4) {
      // Feet against a tread: step up onto it.
      const up = groundHeight(near, c.x, c.z, RADIUS + 0.01, b.y);
      if (up > b.y + 0.02) {
        const over = collideXZ(near, nx, nz, RADIUS, up + 0.08, up + 1.7);
        if (Math.hypot(over.x - nx, over.z - nz) < stepLen * 0.4) {
          c = over;
          y = up;
        }
      }
    }
    const moved = Math.hypot(c.x - b.x, c.z - b.z);
    if (moved < stepLen * 0.12) continue;
    const remain = Math.hypot(tx - c.x, tz - c.z);
    let score = (dist - remain) * 6 + moved * 0.4 - Math.abs(a) * 0.14;
    // Keep to the stairs unless the way on really is down.
    if (ty > b.y - 0.6 && groundHeight(near, c.x, c.z, RADIUS, y) < b.y - 1) score -= 2;
    if (score > bestScore) {
      bestScore = score;
      bestX = c.x;
      bestZ = c.z;
      bestY = y;
    }
  }
  if (bestScore < -1e8) return;
  b.y = bestY;
  b.x = bestX;
  b.z = bestZ;
}

export function resetBots(bots: Bot[], world: World, match: Match) {
  for (const b of bots) {
    const slot = slotById(match, b.id);
    if (!slot) continue;
    const spawn = spawnOf(world, match, slot);
    b.hp = HP;
    b.deadAt = 0;
    b.x = spawn.x;
    b.y = spawn.y;
    b.z = spawn.z;
    b.spawn.copy(spawn);
    b.wp = 0;
    b.path = pathFor(b.team, b.site, world, b.id + match.round * 3, match, spawn);
    b.root.position.copy(spawn);
    b.root.rotation.x = 0;
    b.root.userData.gait = 0;
    b.root.userData.walkX = spawn.x;
    b.root.userData.walkZ = spawn.z;
    stepWalkFromPos(b.root, spawn.x, spawn.z, false);
    b.yaw = spawnYaw(spawn, world);
    b.stayUp = false;
    restorePawnHead(b.root);
    b.pauseUntil = 0;
    b.lastX = spawn.x;
    b.lastZ = spawn.z;
    b.seeT = 0;
    b.stuckT = 0;
    b.nearing = { x: 0, z: 0, best: Infinity, idle: 0 };
    b.replanAt = 0;
    b.stunUntil = 0;
    b.role = "route";
    b.anchor.copy(spawn);
    b.taskPath = [];
    b.taskWp = 0;
    b.taskGoal = null;
    b.routeGoal.copy(b.path[b.path.length - 1] ?? spawn);
    b.lastSeen.copy(spawn);
    b.lastSeenUntil = -1;
    setPawnCloth(b.cloth, teamCloth(b.team));
    b.nades = fullNades();
  }
}

export function refillBotPawn(b: Bot) {
  const fig = buildPawn(b.root, b.team, b.id);
  b.body = fig.body;
  b.head = fig.head;
  b.helm = fig.helm;
  b.rifle = fig.rifle;
  b.cloth = fig.cloth;
  b.hits = fig.hits;
}

export function restorePawnHead(root: THREE.Object3D) {
  root.userData.headPopped = false;
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.userData?.part === "head") o.visible = true;
  });
}

export function restoreHead(b: Bot) {
  restorePawnHead(b.root);
}

export function popPawnHead(root: THREE.Object3D, scene: THREE.Scene) {
  if (root.userData.headPopped) return false;
  root.userData.headPopped = true;
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.userData?.part === "head") o.visible = false;
  });
  const origin = new THREE.Vector3();
  const head = root.userData.head as THREE.Object3D | undefined;
  if (head) head.getWorldPosition(origin);
  else {
    origin.copy(root.position);
    origin.y += 1.68;
  }
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Mesh(
      new THREE.SphereGeometry(0.04 + Math.random() * 0.05, 6, 5),
      new THREE.MeshBasicMaterial({ color: i < 3 ? 0x2a1810 : 0x8a1a12 }),
    );
    s.position.copy(origin);
    scene.add(s);
    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * 5.5,
      2.2 + Math.random() * 3.4,
      (Math.random() - 0.5) * 5.5,
    );
    goreBits.push({ mesh: s, vel, life: 0.55 + Math.random() * 0.35 });
  }
  return true;
}

export function popHead(b: Bot, scene: THREE.Scene) {
  b.stayUp = true;
  popPawnHead(b.root, scene);
}

const goreBits: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = [];

export function updateGore(scene: THREE.Scene, dt: number) {
  for (let i = goreBits.length - 1; i >= 0; i--) {
    const g = goreBits[i]!;
    g.life -= dt;
    g.vel.y -= 18 * dt;
    g.mesh.position.addScaledVector(g.vel, dt);
    g.mesh.scale.setScalar(Math.max(0.02, g.life * 1.6));
    if (g.life <= 0) {
      scene.remove(g.mesh);
      g.mesh.geometry.dispose();
      goreBits.splice(i, 1);
    }
  }
}

export function hurtBot(b: Bot, dmg: number, time: number) {
  if (b.hp <= 0) return false;
  b.hp = Math.max(0, b.hp - dmg);
  b.flash = 1;
  if (b.hp <= 0) {
    b.deadAt = time;
    setPawnCloth(b.cloth, 0x2a3224);
    return true;
  }
  return false;
}

function nearestVisible(
  b: Bot,
  fighters: Fighter[],
  colliders: Aabb[],
  smokeBlocks: (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => boolean,
): Fighter | null {
  let best: Fighter | null = null;
  let bestD = 16;
  for (const f of fighters) {
    if (!f.alive || f.team === b.team || f.id === b.id) continue;
    const d = Math.hypot(f.x - b.x, f.z - b.z);
    if (d > bestD) continue;
    if (!hasLos(b.x, b.y + 1.5, b.z, f.x, f.y, f.z, colliders)) continue;
    if (smokeBlocks(b.x, b.y + 1.5, b.z, f.x, f.y, f.z)) continue;
    bestD = d;
    best = f;
  }
  return best;
}

function angleErr(cur: number, want: number) {
  let d = want - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function dampAngle(cur: number, want: number, k: number) {
  let d = want - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + d * Math.min(1, k);
}
