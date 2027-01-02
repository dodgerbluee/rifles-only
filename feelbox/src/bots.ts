import * as THREE from "three";
import { collideXZ, groundHeight, hasLos, inSite, spawnYaw, type Aabb, type World } from "./world";
import { clearWalk, pathLength, settle, snapWalk, stitchPath, tasteFor, underStairs, walkPath } from "./nav";
import { partOf, planFor, postsOf, shiftPost, type Part } from "./tactics";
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
import { animatePawn, buildPawn, flinchPawn, kickPawn, settlePawn, setPawnCloth, teamCloth } from "./pawn";
import { tuning } from "./tuning";
import { fullNades, spendNade, traceThrow, type NadeBag, type NadeKind } from "./smoke";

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
  site: "loft" | "well";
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
  crouch: boolean;
  /** Ground speed now, eased toward what the moment calls for. */
  speed: number;
  /** How fast the view is turning. */
  turning: number;
  mind: Mind;
};

/** What a bot has noticed and what it is in the middle of. */
type Mind = {
  /** Who it is fighting, and when it may next look for someone. */
  foe: number | null;
  lookAt: number;
  /** Where a shot or a footstep came from. */
  heard: THREE.Vector3;
  heardUntil: number;
  /** Sidestep in a fight: direction (0 stands still) and when to change it. */
  side: number;
  sideUntil: number;
  /** Somewhere to duck to while working the bolt. */
  cover: THREE.Vector3 | null;
  coverUntil: number;
  /** Where the aim wanders, in radians, and when it settles elsewhere. */
  offYaw: number;
  offPitch: number;
  offUntil: number;
  /** Which view it is watching at a post, and until when. */
  view: number;
  viewUntil: number;
  shiftAt: number;
  arrived: boolean;
  /** Won't throw again before this. */
  throwAt: number;
  /** Until its own grenade has gone off. */
  blastUntil: number;
  lostAt: number;
  /** Kneels at this post or in this fight. */
  kneel: boolean;
  goAt: number;
  /** Seconds left of brushing past people instead of giving way. */
  squeeze: number;
};

const freshMind = (): Mind => ({
  foe: null, lookAt: 0, heard: new THREE.Vector3(), heardUntil: -1, side: 0, sideUntil: 0, cover: null, coverUntil: 0, offYaw: 0, offPitch: 0,
  offUntil: 0, view: 0, viewUntil: 0, shiftAt: 0, arrived: false, throwAt: 0, blastUntil: 0, lostAt: -99, kneel: false, goAt: -1, squeeze: 0,
});

export type BotRole = "route" | "escort" | "hold" | "investigate" | "recover" | "plant" | "cut";

export type BotSkill = "easy" | "normal" | "hard";

type Skill = {
  /** Quickness of the turn onto a target. */
  turn: number;
  /** Seconds from seeing someone to being ready to shoot them. */
  see: number;
  /** Metres it can pick someone out at. */
  range: number;
  /** Aim error in radians once settled. */
  spread: number;
  fireMul: number;
  /** How near the aim must be before it fires. */
  err: number;
  /** Chance of going for the head. */
  head: number;
};

const BOT_AIM: Record<BotSkill, Skill> = {
  easy: { turn: 5, see: 0.95, range: 32, spread: 0.046, fireMul: 1.5, err: 0.09, head: 0 },
  normal: { turn: 8, see: 0.52, range: 46, spread: 0.027, fireMul: 1, err: 0.055, head: 0.12 },
  hard: { turn: 13, see: 0.26, range: 62, spread: 0.013, fireMul: 0.78, err: 0.035, head: 0.35 },
};

/** Half the width of a bot's view. Behind it, only noise gives you away. */
const FOV = 1.1;
const GUNSHOT = 48;
const FOOTSTEP = 11;
const BLAST = 8.5;

const EYE = 1.45;
const EYE_LOW = 1.02;
/** Head height other people aim at, over the bot's feet. */
export const botEye = (b: { crouch: boolean }) => (b.crouch ? 1.06 : 1.5);

const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Roughly normal, standard deviation 1. */
const bell = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.732;

export const HEAD_POP_RATE = 1;
const HP = 100;
const RADIUS = 0.32;

export function createBots(scene: THREE.Scene, world: World, match: Match): Bot[] {
  const bots: Bot[] = [];
  // Survey the sites while the map loads rather than in the first tick of the fight.
  for (const site of world.sites) postsOf(world, site.id);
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
  const part = partOf(match, slot.id, slot.team);
  const site = part.site;
  const path = pathForGoal(slot.team, sitePoint(world, site), world, part, match, spawn);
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
    lookPitch: -0.04,
    site,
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
    crouch: false,
    speed: 0,
    turning: 0,
    mind: freshMind(),
  };
}

function pathForGoal(
  team: Team,
  goal: THREE.Vector3,
  world: World,
  part: Part,
  match: Match,
  from?: THREE.Vector3,
): THREE.Vector3[] {
  const isPlant = team === plantingTeam(match);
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
  // Each teammate has a lane of their own. Past the map's routes, they find their own way.
  const lane = part.lane % (pool.length + 2);
  const picked = pool[lane]?.r ?? null;
  const taste = tasteFor(part.taste);
  const raw: THREE.Vector3[] = [home.clone()];
  if (picked) {
    for (const p of picked) {
      const prev = raw[raw.length - 1]!;
      if (Math.hypot(p.x - prev.x, p.z - prev.z) < 1.4) continue;
      // Walk a side of the street, not the line painted down the middle.
      const beside = p.clone().add(new THREE.Vector3(Math.sin(part.taste + raw.length), 0, Math.cos(part.taste * 1.7 + raw.length)).multiplyScalar(1.3));
      const wide = snapWalk(world.colliders, beside, world.bounds);
      const open = wide && Math.abs(wide.y - p.y) < 0.3 && clearWalk(world.colliders, p.x, p.z, p.y, wide.x, wide.z) ? wide : snapWalk(world.colliders, p, world.bounds) ?? openPoint(world.colliders, p);
      if (open) raw.push(open);
    }
  }
  const end = snapWalk(world.colliders, goal, world.bounds) ?? openPoint(world.colliders, goal) ?? goal.clone();
  const last = raw[raw.length - 1]!;
  if (Math.hypot(last.x - end.x, last.z - end.z) > 1.6) raw.push(end);
  const own = walkPath(world.colliders, world.bounds, home, goal, taste);
  if (!picked && own) return own;
  const route = stitchPath(world.colliders, world.bounds, raw, taste);
  // A flank is worth some extra ground, not a tour of the map.
  return own && pathLength(route) > pathLength(own) * 1.5 + 6 ? own : route;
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

type Blocks = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => boolean;
type Shoot = (from: THREE.Vector3, dir: THREE.Vector3, target: Fighter, shooterId: number) => void;
type Throw = (b: Bot, kind: NadeKind, dir: THREE.Vector3, power: number) => void;

/** Everything a bot can sense or act on this tick. */
type Scene = {
  bots: Bot[];
  dt: number;
  time: number;
  colliders: Aabb[];
  world: World;
  match: Match;
  fighters: Fighter[];
  pace: Map<number, number>;
  smokeBlocks: Blocks;
  aim: Skill;
  onShoot: Shoot;
  onThrow?: Throw;
};

const walked = new WeakMap<Match, Map<number, { x: number; z: number; v: number }>>();

/** How fast everyone is going, from where they were last tick. Running is loud. */
function paces(match: Match, fighters: Fighter[], dt: number) {
  let last = walked.get(match);
  if (!last) walked.set(match, (last = new Map()));
  const out = new Map<number, number>();
  for (const f of fighters) {
    const p = last.get(f.id);
    const d = p ? Math.hypot(f.x - p.x, f.z - p.z) : 0;
    const v = p && d < 1.2 && dt > 0 ? p.v + (d / dt - p.v) * 0.2 : 0;
    last.set(f.id, { x: f.x, z: f.z, v });
    out.set(f.id, v);
  }
  return out;
}

/** A rifle going off turns heads. Farther off, they are less sure where it was. */
export function hearShot(bots: Bot[], shooterId: number, x: number, z: number, time: number, team?: Team) {
  for (const b of bots) {
    if (b.hp <= 0 || b.id === shooterId || b.team === team) continue;
    hear(b, x, z, Math.hypot(b.x - x, b.z - z), GUNSHOT, time, 5);
  }
}

function hear(b: Bot, x: number, z: number, d: number, reach: number, time: number, last: number) {
  if (d > reach) return;
  const m = b.mind;
  // A nearer noise wins over one still being listened to.
  if (m.heardUntil > time + last * 0.5 && Math.hypot(m.heard.x - b.x, m.heard.z - b.z) < d - 4) return;
  const blur = d * 0.12;
  m.heard.set(x + bell() * blur, b.y, z + bell() * blur);
  m.heardUntil = time + last;
}

export function updateBots(
  bots: Bot[],
  dt: number,
  time: number,
  colliders: Aabb[],
  world: World,
  match: Match,
  fighters: Fighter[],
  frozen: boolean,
  onShoot: Shoot,
  smokeBlocks: Blocks,
  frozenIds: number[] = [],
  skill: BotSkill = "normal",
  onThrow?: Throw,
): { cutting: boolean } {
  const plant = plantingTeam(match);
  const aim = BOT_AIM[skill] ?? BOT_AIM.normal;
  const s: Scene = { bots, dt, time, colliders, world, match, fighters, pace: paces(match, fighters, dt), smokeBlocks, aim, onShoot, onThrow };
  let cutting = false;

  assignTactics(bots, world, match, time, fighters);

  for (const b of bots) {
    if (b.hp <= 0) {
      b.aim = false;
      animatePawn(b.root, dt, { stance: "down" });
      continue;
    }
    if (!slotById(match, b.id)?.alive) continue;

    b.flash = Math.max(0, b.flash - dt * 5);
    setPawnCloth(b.cloth, b.flash > 0 ? 0xdeece0 : teamCloth(b.team));

    const stunned = time < b.stunUntil;
    if (stunned) {
      b.seeT = 0;
      b.mind.foe = null;
      b.flash = Math.max(b.flash, 0.4);
      setPawnCloth(b.cloth, 0xdeece0);
    }
    if (stunned || frozen || frozenIds.includes(b.id)) {
      b.aim = false;
      b.speed = 0;
      place(b, dt);
      continue;
    }

    if (match.wire.mode === "ground" && b.team === plant) {
      if (inWirePickupReach(b.x, b.y, b.z, match.wire.x, match.wire.y, match.wire.z)) {
        pickupWire(match, b.id, b.team);
      }
    }

    const m = b.mind;
    if (m.goAt < 0) {
      m.goAt = time + partOf(match, b.id, b.team).wait;
      b.pauseUntil = m.goAt;
    }
    const foe = notice(b, s);
    listen(b, s);
    const wasX = b.x,
      wasZ = b.z;
    b.aim = false;
    b.crouch = false;

    const wirePos = b.role === "cut" ? wirePoint(match) : null;
    const atWire = !!wirePos && Math.hypot(b.x - wirePos.x, b.z - wirePos.z) < 1.35 && Math.abs(b.y - wirePos.y) < 1.7;
    const atPad = b.role === "plant" && inSite(world, b.site, b.x, b.z, b.y);
    // With hands on the Wire, only someone close is worth stopping for.
    const busy = atWire || (atPad && match.wire.plantHold > 0.6);
    const range = foe ? Math.hypot(foe.x - b.x, foe.z - b.z) : 99;

    if (foe && !(busy && range > 9)) fight(b, foe, range, s);
    else {
      b.seeT = 0;
      if (atWire) {
        cutting = true;
        b.crouch = true;
        face(b, Math.atan2(-(wirePos!.x - b.x), -(wirePos!.z - b.z)), dt, 4);
        b.lookPitch += (-0.7 - b.lookPitch) * Math.min(1, dt * 5);
      } else if (atPad) {
        b.crouch = true;
        b.lookPitch += (-0.6 - b.lookPitch) * Math.min(1, dt * 5);
        match.wire.plantHold += dt;
        if (match.wire.plantHold >= tuning.plant) plantWire(match, b.site, b.x, b.y, b.z);
      } else if (!hunt(b, s)) work(b, s);
    }

    makeRoom(b, bots, dt, colliders);

    const gh = groundHeight(colliders, b.x, b.z, RADIUS, b.y);
    if (b.y > gh + 0.1) b.y = Math.max(gh, b.y - 12 * dt);
    else b.y = gh;
    place(b, dt);
    if (!b.rifle.userData.shouldered) b.rifle.rotation.x = b.aim ? -0.12 : 0.08;

    const moved = Math.hypot(b.x - wasX, b.z - wasZ);
    if (b.aim || time < b.pauseUntil || m.cover) b.stuckT = 0;
    else if (moved < 0.03 * Math.min(1, dt * 60) * 0.5) b.stuckT += dt;
    else b.stuckT = Math.max(0, b.stuckT - dt * 2);
    b.lastX = b.x;
    b.lastZ = b.z;
  }

  if (cutting) match.wire.cutHold += dt;
  return { cutting };
}

/** Stand the figure where the bot is and let it move. */
function place(b: Bot, dt: number) {
  b.root.position.set(b.x, b.y, b.z);
  b.root.rotation.y = b.yaw;
  animatePawn(b.root, dt, { stance: b.crouch ? "crouch" : "stand", aim: b.aim, pitch: b.lookPitch });
}

// --- Senses -----------------------------------------------------------------

function canSee(b: Bot, f: Fighter, s: Scene) {
  const eye = b.y + (b.crouch ? EYE_LOW : EYE);
  return hasLos(b.x, eye, b.z, f.x, f.y, f.z, s.colliders) && !s.smokeBlocks(b.x, eye, b.z, f.x, f.y, f.z);
}

/** Who this bot is looking at, if anyone. Looks a few times a second rather than every tick. */
function notice(b: Bot, s: Scene): Fighter | null {
  const m = b.mind;
  const now = s.fighters.find((f) => f.id === m.foe);
  if (s.time >= m.lookAt) {
    m.lookAt = s.time + rand(0.07, 0.13);
    let best: Fighter | null = null;
    let score = Infinity;
    for (const f of s.fighters) {
      if (!f.alive || f.team === b.team || f.id === b.id) continue;
      const d = Math.hypot(f.x - b.x, f.z - b.z);
      if (d > s.aim.range) continue;
      const off = angleErr(b.yaw, Math.atan2(-(f.x - b.x), -(f.z - b.z)));
      if (f.id !== m.foe && off > FOV && d > 2.2) continue;
      // Someone still and far off in the corner of your eye is easy to miss.
      const hard = d / s.aim.range + off * 0.35 - (s.pace.get(f.id) ?? 0) * 0.05;
      if (f.id !== m.foe && hard > 0.72 && Math.random() < hard * 0.8) continue;
      // Stay on one target unless another is much nearer.
      const rank = d * (f.id === m.foe ? 0.6 : 1);
      if (rank >= score || !canSee(b, f, s)) continue;
      best = f;
      score = rank;
    }
    if (best?.id !== m.foe) {
      if (!best && now?.alive) m.lostAt = s.time;
      b.seeT = 0;
      m.foe = best?.id ?? null;
      m.kneel = Math.random() < 0.35;
      m.sideUntil = 0;
    }
  }
  const foe = s.fighters.find((f) => f.id === m.foe && f.alive) ?? null;
  if (!foe) return null;
  b.lastSeen.set(foe.x, foe.y, foe.z);
  b.lastSeenUntil = s.time + 4;
  return foe;
}

/** Running feet close by. Crouch or walk slowly and they don't hear you. */
function listen(b: Bot, s: Scene) {
  if (b.mind.foe != null) return;
  for (const f of s.fighters) {
    if (!f.alive || f.team === b.team || (s.pace.get(f.id) ?? 0) < 3.9) continue;
    const d = Math.hypot(f.x - b.x, f.z - b.z);
    if (d < FOOTSTEP && Math.abs(f.y - b.y - 1.5) < 3 && Math.random() < s.dt * 5) hear(b, f.x, f.z, d, FOOTSTEP, s.time, 1.6);
  }
}

// --- Fighting ---------------------------------------------------------------

function fight(b: Bot, foe: Fighter, range: number, s: Scene) {
  const { time, dt, aim, colliders } = s;
  const m = b.mind;
  const part = partOf(s.match, b.id, b.team);
  b.seeT += dt;

  // Duck away to work the bolt, still facing them.
  if (m.cover && time < m.coverUntil) {
    face(b, Math.atan2(-(foe.x - b.x), -(foe.z - b.z)), dt, aim.turn * 0.6);
    pace(b, 0.82, dt);
    if (Math.hypot(m.cover.x - b.x, m.cover.z - b.z) > 0.3) slideToward(b, m.cover.x, m.cover.z, dt, colliders);
    return;
  }
  m.cover = null;
  b.aim = true;

  const dx = foe.x - b.x,
    dz = foe.z - b.z;
  if (time > m.offUntil) {
    // The hand settles the longer it holds on someone, and never on a runner.
    const settle = 1 + 1.5 * Math.exp(-b.seeT / 0.7);
    const chase = 1 + (s.pace.get(foe.id) ?? 0) * 0.13;
    const gait = 1 + b.speed * 0.16;
    const wild = aim.spread * settle * chase * gait * (m.kneel ? 0.85 : 1);
    m.offYaw = bell() * wild;
    m.offPitch = bell() * wild * 0.6 + (Math.random() < aim.head ? 0 : -0.34 / Math.max(3, range));
    m.offUntil = time + rand(0.35, 0.6);
  }
  const want = Math.atan2(-dx, -dz);
  face(b, want + m.offYaw, dt, aim.turn);
  const eye = b.y + (m.kneel && range > 9 ? EYE_LOW : EYE);
  const tilt = Math.atan2(foe.y - eye, range) + m.offPitch;
  b.lookPitch += (tilt - b.lookPitch) * (1 - Math.exp(-dt * aim.turn));

  // Farther off takes longer to be sure of.
  const ready = aim.see + range * 0.006;
  const interval = (1.25 + (b.id % 4) * 0.11) * aim.fireMul;
  const loaded = time - b.lastShot > interval;
  const held = b.role === "plant" || b.role === "cut";
  b.crouch = m.kneel && range > 9 && !held;

  if (b.seeT > ready && loaded && angleErr(b.yaw, want + m.offYaw) < aim.err && Math.abs(tilt - b.lookPitch) < aim.err * 1.5) {
    b.lastShot = time;
    m.offUntil = 0;
    const flat = Math.cos(b.lookPitch);
    const dir = new THREE.Vector3(-Math.sin(b.yaw) * flat, Math.sin(b.lookPitch), -Math.cos(b.yaw) * flat);
    interruptPlant(s.match, b.id);
    kickPawn(b.root);
    s.onShoot(new THREE.Vector3(b.x, eye, b.z), dir, foe, b.id);
    hearShot(s.bots, b.id, b.x, b.z, time, b.team);
    // Shoot and move. The hurt and the careful duck out of sight to reload.
    const shy = part.nature === "entry" ? 0.25 : part.nature === "rove" ? 0.5 : 0.62;
    if (range > 6 && Math.random() < shy + (b.hp < 60 ? 0.25 : 0)) {
      m.cover = nearCover(b, foe, colliders);
      m.coverUntil = time + interval * rand(0.75, 1.15);
    }
    m.sideUntil = 0;
    return;
  }

  // Plant the feet to shoot, step about while the bolt is worked.
  const steady = b.seeT > ready - 0.25 && time - b.lastShot > interval - 0.3;
  if (time > m.sideUntil) {
    m.side = steady || Math.random() < 0.2 ? 0 : Math.random() < 0.5 ? -1 : 1;
    m.sideUntil = time + rand(0.3, 0.85);
  }
  const push = part.nature === "entry" && range > 12 && !held ? 0.7 : range < 4 ? -0.8 : 0;
  const side = steady ? 0 : m.side;
  pace(b, side || (push && !steady) ? (b.crouch ? 0.3 : 0.56) : 0, dt);
  if (b.speed < 0.05) return;
  const fx = dx / range,
    fz = dz / range;
  const tx = b.x + (-fz * side + fx * push) * 3,
    tz = b.z + (fx * side + fz * push) * 3;
  if (groundHeight(colliders, b.x + (tx - b.x) * 0.3, b.z + (tz - b.z) * 0.3, RADIUS, b.y) > b.y - 0.7) slideToward(b, tx, tz, dt, colliders);
}

/** A few steps to somewhere they cannot see. */
function nearCover(b: Bot, foe: Fighter, colliders: Aabb[]) {
  let best: THREE.Vector3 | null = null;
  let least = Infinity;
  const turn = Math.random() * Math.PI;
  for (const reach of [1.6, 3, 4.4]) {
    for (let i = 0; i < 8; i++) {
      const a = turn + (i / 8) * Math.PI * 2;
      const x = b.x + Math.cos(a) * reach,
        z = b.z + Math.sin(a) * reach;
      const nearer = Math.hypot(foe.x - x, foe.z - z) - Math.hypot(foe.x - b.x, foe.z - b.z);
      const cost = reach - nearer * 0.4;
      if (cost >= least || hasLos(x, b.y + EYE, z, foe.x, foe.y, foe.z, colliders)) continue;
      if (!clearWalk(colliders, b.x, b.z, b.y, x, z) || Math.abs(groundHeight(colliders, x, z, RADIUS, b.y) - b.y) > 0.5) continue;
      best = new THREE.Vector3(x, b.y, z);
      least = cost;
    }
    if (best) break;
  }
  return best;
}

/** Just lost someone: pre-aim the corner, flush them out, or go after them. False when there is nobody to hunt. */
function hunt(b: Bot, s: Scene): boolean {
  const { time, dt, colliders } = s;
  const m = b.mind;
  const gone = time - m.lostAt;
  const blast = time < m.blastUntil;
  if (!blast && (gone > 3.2 || b.lastSeenUntil < time)) return false;
  if (b.role === "cut" || (b.role === "plant" && b.hp > 50)) return false;
  const at = b.lastSeen;
  const d = Math.hypot(at.x - b.x, at.z - b.z);
  const nature = partOf(s.match, b.id, b.team).nature;
  face(b, Math.atan2(-(at.x - b.x), -(at.z - b.z)), dt, s.aim.turn * 0.6);
  b.lookPitch += (Math.atan2(at.y - b.y - EYE, Math.max(1, d)) - b.lookPitch) * Math.min(1, dt * 5);
  b.aim = true;
  if (gone > 0.5 && time > m.throwAt) toss(b, d, s);
  if (nature === "entry" && gone > 0.35 && !blast) {
    moveTo(b, new THREE.Vector3(at.x, at.y - 1.5, at.z), dt, colliders, time, s.world, 0.6);
    return true;
  }
  // Everyone else keeps the rifle on the corner for a moment.
  b.crouch = m.kneel && d > 9 && hasLos(b.x, b.y + EYE_LOW, b.z, at.x, at.y, at.z, colliders);
  pace(b, 0, dt);
  b.stuckT = 0;
  return true;
}

/** One considered throw at where someone went, never where it would catch a friend or come back. */
function toss(b: Bot, d: number, s: Scene) {
  const m = b.mind;
  m.throwAt = s.time + rand(1.2, 3);
  if (!s.onThrow || d < 9 || d > 25 || Math.random() > 0.4) return;
  const t = aimThrow(b, b.lastSeen.x, b.lastSeen.z, d);
  const lands = traceThrow(t.from, t.dir, t.power, s.colliders);
  const off = (x: number, z: number) => Math.hypot(lands.x - x, lands.z - z);
  if (off(b.lastSeen.x, b.lastSeen.z) > BLAST * 0.55 || off(b.x, b.z) < BLAST + 1) return;
  if (s.fighters.some((f) => f.alive && f.team === b.team && off(f.x, f.z) < BLAST)) return;
  const kind: NadeKind = b.nades.frag ? "frag" : "stun";
  if (!spendNade(b.nades, kind)) return;
  m.throwAt = s.time + 14;
  // Let it go off before following it in.
  m.blastUntil = s.time + 3.4;
  s.onThrow(b, kind, t.dir, t.power);
}

/** Solve the throw the nades fly by: level speed 7.5 + 16p, and a lift that grows with p. */
function aimThrow(b: Bot, x: number, z: number, d: number) {
  const rise = 0.28;
  const g = 16.5;
  let p = 0;
  for (; p < 1; p += 0.04) {
    const v = 7.5 + p * 16;
    const up = v * Math.sin(rise) + 1.8 + p * 4.4;
    const air = (up + Math.sqrt(up * up + 2 * g * 1.5)) / g;
    if (v * Math.cos(rise) * air > d * 0.86) break;
  }
  const a = Math.atan2(x - b.x, z - b.z) + bell() * 0.04;
  return {
    from: new THREE.Vector3(b.x, b.y + 1.5, b.z),
    dir: new THREE.Vector3(Math.sin(a) * Math.cos(rise), Math.sin(rise), Math.cos(a) * Math.cos(rise)),
    power: Math.min(1, p),
  };
}

// --- Getting about ----------------------------------------------------------

/** The job in hand when nobody is shooting. */
function work(b: Bot, s: Scene) {
  const { dt, time, colliders, world, match } = s;
  const m = b.mind;
  const part = partOf(match, b.id, b.team);
  const site = world.sites.find((x) => x.id === b.site)!;
  const near = Math.hypot(site.x - b.x, site.z - b.z) < 20;
  const alert = m.heardUntil > time;

  if (b.role === "hold" || b.role === "escort") {
    const home = Math.hypot(b.anchor.x - b.x, b.anchor.z - b.z) < 0.7 && Math.abs(b.anchor.y - b.y) < 1.7;
    if (home) {
      if (!m.arrived) {
        m.arrived = true;
        m.kneel = Math.random() < (part.nature === "anchor" ? 0.55 : 0.25);
        m.shiftAt = time + (part.nature === "anchor" ? rand(18, 40) : rand(6, 15));
      }
      keepWatch(b, s);
      if (time > m.shiftAt && !alert) {
        m.arrived = false;
        shiftPost(match, b.id, b.team);
      }
      return;
    }
    m.arrived = false;
  }

  // Run where it is safe, slow down where it isn't, and don't tread on anyone's heels.
  let go = part.pace;
  if (b.role === "recover" || b.role === "cut" || match.wire.mode === "planted") go = Math.max(go, 0.84);
  else if (alert || (near && part.nature !== "entry")) go = Math.min(go, 0.55);
  for (const o of s.bots) {
    if (o === b || o.hp <= 0 || o.team !== b.team || Math.abs(o.y - b.y) > 1.5) continue;
    const ox = o.x - b.x,
      oz = o.z - b.z;
    const d = Math.hypot(ox, oz);
    const next = b.path[b.wp];
    if (d > 4 || d < 0.01 || !next) continue;
    const nx = next.x - b.x,
      nz = next.z - b.z;
    if ((ox * nx + oz * nz) / (d * (Math.hypot(nx, nz) || 1)) > 0.6 && o.speed > 0.5) go = Math.min(go, 0.42);
  }
  if (time < b.pauseUntil) go = 0;
  pace(b, go, dt);

  // Look where you're going, but glance at trouble and check the sides on the way in.
  const ahead = b.path[Math.min(b.path.length - 1, b.wp + 1)] ?? b.routeGoal;
  let look = Math.hypot(ahead.x - b.x, ahead.z - b.z) > 0.8 ? Math.atan2(-(ahead.x - b.x), -(ahead.z - b.z)) : b.yaw;
  if (alert && go < 0.8) look = Math.atan2(-(m.heard.x - b.x), -(m.heard.z - b.z));
  else look += Math.sin(time * (near ? 1.5 : 0.8) + b.id * 2.1) * (near ? 0.5 : 0.22);
  face(b, look, dt, alert ? 5 : 3.6);
  b.lookPitch += (clampTilt(Math.atan2(ahead.y - b.y, Math.max(2, Math.hypot(ahead.x - b.x, ahead.z - b.z)))) - 0.03 - b.lookPitch) * Math.min(1, dt * 3);
  b.aim = alert && near && go < 0.6;
  if (go <= 0) return;

  // Cover the last stretch to a planted Wire with smoke.
  if (b.role === "cut" && s.onThrow && b.nades.smoke > 0 && time > m.throwAt) {
    const wire = wirePoint(match);
    const d = Math.hypot(wire.x - b.x, wire.z - b.z);
    if (d > 9 && d < 20 && hasLos(b.x, b.y + EYE, b.z, wire.x, wire.y + 1, wire.z, colliders)) {
      m.throwAt = time + 20;
      if (Math.random() < 0.6 && spendNade(b.nades, "smoke")) {
        const t = aimThrow(b, wire.x, wire.z, d);
        s.onThrow?.(b, "smoke", t.dir, t.power);
      }
    }
  }

  if (b.role === "recover" || b.role === "cut") followRouteThenMove(b, wirePoint(match), dt, colliders, time, world);
  else if (b.role === "plant" || b.role === "route") roam(b, dt, colliders, time, world);
  else followRouteThenMove(b, b.anchor, dt, colliders, time, world);
}

const clampTilt = (t: number) => Math.max(-0.5, Math.min(0.5, t));

/** At a post: watch one way in, then another, and turn to any noise. */
function keepWatch(b: Bot, s: Scene) {
  const m = b.mind;
  const post = postsOf(s.world, b.site).find((p) => p.at.distanceToSquared(b.anchor) < 0.5);
  const views = post?.watch ?? [];
  if (s.time > m.viewUntil) {
    m.view = Math.floor(Math.random() * Math.max(1, views.length));
    m.viewUntil = s.time + rand(2.2, 6);
  }
  const wire = s.match.wire;
  // With the Wire down, every other look is at whoever might be on it.
  const guard = wire.mode === "planted" && m.view % 2 === 0;
  const at = m.heardUntil > s.time ? m.heard : guard ? new THREE.Vector3(wire.x, wire.y, wire.z) : views[m.view % Math.max(1, views.length)];
  const drift = Math.sin(s.time * 0.7 + b.id * 1.9) * (views.length ? 0.14 : 0.8);
  const want = at ? Math.atan2(-(at.x - b.x), -(at.z - b.z)) + drift : b.yaw + drift * s.dt;
  face(b, want, s.dt, m.heardUntil > s.time ? 5 : 2.4);
  const d = at ? Math.max(3, Math.hypot(at.x - b.x, at.z - b.z)) : 9;
  const tilt = at && at !== m.heard ? Math.atan2(at.y + 1.3 - b.y - EYE, d) : -0.03;
  b.lookPitch += (tilt - b.lookPitch) * Math.min(1, s.dt * 3);
  // Rifle up when something is close to happening. Kneel only where the view survives it.
  b.aim = m.heardUntil > s.time || b.lastSeenUntil > s.time;
  b.crouch = m.kneel && (!at || hasLos(b.x, b.y + EYE_LOW, b.z, at.x, at.y + 1.3, at.z, s.colliders));
  pace(b, 0, s.dt);
}

/** Ease toward a share of running speed. */
function pace(b: Bot, share: number, dt: number) {
  const want = share * tuning.walk;
  const step = (want > b.speed ? 15 : 24) * dt;
  b.speed += Math.max(-step, Math.min(step, want - b.speed));
}

/** Turn like a person: quick off the mark, easing on to the target, never a snap. */
function face(b: Bot, want: number, dt: number, quick: number) {
  let left = dt;
  while (left > 1e-6) {
    const h = Math.min(left, 1 / 60);
    const d = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw));
    b.turning += (d * quick * quick - 2 * quick * b.turning) * h;
    b.turning = Math.max(-9, Math.min(9, b.turning));
    b.yaw += b.turning * h;
    left -= h;
  }
}

/** Two rifles can't stand in one pair of boots. Ease apart, never through a wall or off a ledge. */
function makeRoom(b: Bot, bots: Bot[], dt: number, colliders: Aabb[]) {
  // Jammed in a doorway with someone coming the other way: squeeze by.
  const m = b.mind;
  if (b.speed > 0.5 && (b.stuckT > 0.35 || b.nearing.idle > 0.6)) m.squeeze = 1.5;
  m.squeeze = Math.max(0, m.squeeze - dt);
  const next = b.path[b.wp];
  // Nobody gets shouldered off a flight of stairs.
  if (m.squeeze > 0 || (b.speed > 0.5 && next && Math.abs(next.y - b.y) > 0.3)) return;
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
    // Both keep right, so two people meeting head on step round each other.
    if (b.speed > 0.5) [dx, dz] = [dx * 0.7 - dz * 0.7, dz * 0.7 + dx * 0.7];
    const push = Math.min((ROOM - Math.min(d, ROOM)) * 0.5 + 0.004, 1.4 * dt);
    const c = collideXZ(colliders, b.x + (dx / d) * push, b.z + (dz / d) * push, RADIUS, b.y + 0.08, b.y + 1.7);
    if (Math.hypot(c.x - b.x, c.z - b.z) > push * 1.5) continue;
    if (groundHeight(colliders, c.x, c.z, RADIUS, b.y) < b.y - 0.6) continue;
    b.x = c.x;
    b.z = c.z;
  }
}

function assignTactics(bots: Bot[], world: World, match: Match, time: number, fighters: Fighter[]) {
  const living = bots.filter((b) => b.hp > 0 && slotById(match, b.id)?.alive);
  const plant = plantingTeam(match);
  const watch = watchingTeam(match);
  const plan = planFor(match);
  const wire = match.wire;
  // Whoever already has the job keeps it unless someone is far closer; otherwise two bots
  // swap it back and forth, because a route round the houses first leads away from the Wire.
  const onIt = living.find((b) => b.role === "recover" || b.role === "cut")?.id;
  const nearest = (team: Team) => {
    const score = (b: Bot) => distanceToWire(b, match) * (b.id === onIt ? 0.4 : 1) - (b.id === onIt ? 2 : 0);
    return living.filter((b) => b.team === team).sort((a, b) => score(a) - score(b) || a.id - b.id)[0];
  };
  const post = (b: Bot, site: Bot["site"], role: BotRole) => {
    const list = postsOf(world, site);
    b.role = role;
    b.site = site;
    b.anchor.copy(list[partOf(match, b.id, b.team).post % list.length]!.at);
  };

  const carrier = wire.mode === "carried" ? living.find((b) => b.id === wire.carrierId) : undefined;
  // A player with the Wire picks the site by walking to it. The side falls in around them.
  let target = plan.site;
  const leader = carrier ? undefined : fighters.find((f) => f.id === wire.carrierId && f.alive);
  if (wire.mode === "carried" && leader) {
    const far = (id: "loft" | "well") => sitePoint(world, id).distanceTo(new THREE.Vector3(leader.x, leader.y, leader.z));
    const near = far("loft") < far("well") ? "loft" : "well";
    if (far(near) < 26 && far(near) < far(plan.site) - 8) target = plan.site = near;
  }
  if (wire.mode === "planted" && wire.site) target = wire.site;

  for (const b of living) {
    const part = partOf(match, b.id, b.team);
    if (b.team === plant) {
      // Lurkers stay out on their own until the Wire is down.
      const loose = part.nature === "lurk" && wire.mode !== "planted";
      const site = loose ? (target === "loft" ? "well" : "loft") : target;
      post(b, site, site === target && wire.mode === "carried" ? "escort" : "hold");
    } else post(b, wire.mode === "planted" ? target : part.site, "hold");
  }

  if (wire.mode === "planted") {
    const cutter = nearest(watch);
    if (cutter) {
      cutter.role = "cut";
      cutter.anchor.copy(wirePoint(match));
    }
  } else {
    if (carrier) {
      carrier.role = "plant";
      carrier.site = target;
      carrier.anchor.copy(sitePoint(world, target));
    } else if (wire.mode === "ground") {
      const fetch = nearest(plant);
      if (fetch) {
        fetch.role = "recover";
        fetch.anchor.copy(wirePoint(match));
      }
    }
    assignResponder(living, plant, time);
    assignResponder(living, watch, time);
  }
  syncTacticalRoutes(living, world, match, time);
}

/** One teammate may investigate a witnessed position; everyone else keeps their job. */
function assignResponder(bots: Bot[], team: Team, time: number) {
  const sighting = bots
    .filter((b) => b.team === team && b.lastSeenUntil > time)
    .sort((a, b) => b.lastSeenUntil - a.lastSeenUntil)[0];
  if (!sighting) return;
  const gap = (b: Bot) => Math.hypot(b.x - sighting.lastSeen.x, b.z - sighting.lastSeen.z);
  const responder = bots.filter((b) => b.team === team && b.role === "hold").sort((a, b) => gap(a) - gap(b) || a.id - b.id)[0];
  if (!responder) return;
  responder.role = "investigate";
  responder.anchor.copy(sighting.lastSeen);
  // Sightings are at head height; the walk there is on the floor.
  responder.anchor.y -= 1.5;
}

function syncTacticalRoutes(bots: Bot[], world: World, match: Match, time: number) {
  // A new job for the whole side at once is a lot of route-finding. Take turns over a few ticks.
  let turns = 2;
  // The first frame can put the clock just below zero, so wrap rather than trust the remainder.
  const n = bots.length;
  const first = ((Math.floor(time * 60) % n) + n) % n;
  for (let i = 0; i < n; i++) {
    const b = bots[(first + i) % n]!;
    const goal = b.role === "plant" || b.role === "route" ? sitePoint(world, b.site) : b.anchor;
    // Chasing someone who keeps moving does not need a new route for every step.
    const slack = b.role === "investigate" ? 3 : 0.8;
    if (b.routeGoal.distanceToSquared(goal) < slack * slack) continue;
    // The Wire will not wait.
    const urgent = b.role === "cut" || b.role === "recover";
    if (!urgent && turns-- <= 0) continue;
    b.routeGoal.copy(goal);
    const here = new THREE.Vector3(b.x, b.y, b.z);
    const part = partOf(match, b.id, b.team);
    const shortHop = here.distanceTo(goal) < 24;
    // A nearby post needs no grand tour.
    const direct = urgent || b.role === "investigate" || shortHop ? walkPath(world.colliders, world.bounds, here, goal, urgent ? undefined : tasteFor(part.taste)) : null;
    b.path = direct ?? pathForGoal(b.team, goal, world, part, match, here);
    b.wp = Math.min(1, b.path.length - 1);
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

function seek(b: Bot, target: THREE.Vector3, dt: number, colliders: Aabb[]) {
  const len = Math.hypot(target.x - b.x, target.z - b.z);
  // Right over the edge of a drop, keep going until the ground gives way.
  if (len < 0.05 && target.y > b.y - 0.6) return;
  if (b.stuckT > 0.4) {
    const around = unstickToward(b, target, colliders);
    if (around && Math.hypot(around.x - b.x, around.z - b.z) < 2.2) {
      b.stuckT = 0;
      target = around;
    }
  }
  slideToward(b, target.x, target.z, dt, colliders, target.y);
}

/** At a waypoint, and on its floor rather than under it. */
function reached(b: Bot, p: THREE.Vector3, next?: THREE.Vector3, colliders?: Aabb[]) {
  const dy = Math.abs(p.y - b.y);
  // Turning early is fine on the flat; at the foot of stairs it misses the first tread,
  // and short of the top it walks off the side.
  const d = Math.hypot(p.x - b.x, p.z - b.z);
  if (d > (dy > 0.3 ? 0.16 : 0.6) || dy > 1.2 || p.y - b.y > 0.5) return false;
  // Nor cut a corner with the wall still in the way.
  return d < 0.16 || !next || !colliders || clearWalk(colliders, b.x, b.z, b.y, next.x, next.z);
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
function moveTo(b: Bot, goal: THREE.Vector3, dt: number, colliders: Aabb[], time: number, world: World, go?: number) {
  if (go != null) pace(b, go, dt);
  if (!b.taskGoal || b.taskGoal.distanceToSquared(goal) > 1.2 * 1.2) {
    b.taskGoal = goal.clone();
    b.taskPath = walkPath(colliders, world.bounds, new THREE.Vector3(b.x, b.y, b.z), goal) ?? [goal.clone()];
    b.taskWp = b.taskPath.length > 1 ? 1 : 0;
  }
  while (b.taskWp < b.taskPath.length - 1) {
    const waypoint = b.taskPath[b.taskWp]!;
    if (!reached(b, waypoint, b.taskPath[b.taskWp + 1], colliders)) break;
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
  seek(b, target, dt, colliders);
}

function followRouteThenMove(b: Bot, goal: THREE.Vector3, dt: number, colliders: Aabb[], time: number, world: World) {
  const end = b.path[b.path.length - 1] ?? goal;
  // Passing under a post upstairs is not being there: the way up is still ahead.
  if (Math.hypot(end.x - b.x, end.z - b.z) > 0.9 || Math.abs(end.y - b.y) > 1.2) {
    roam(b, dt, colliders, time, world);
    return;
  }
  moveTo(b, goal, dt, colliders, time, world);
}

function roam(b: Bot, dt: number, colliders: Aabb[], time: number, world: World) {
  if (time < b.pauseUntil) {
    b.stuckT = 0;
    return;
  }
  const last = b.path[b.path.length - 1];
  // Straight on to the next point: stopping for a frame at each one shows as a stutter.
  while (b.wp < b.path.length - 1 && reached(b, b.path[b.wp]!, b.path[b.wp + 1], colliders)) b.wp += 1;
  const target = b.path[b.wp] ?? last ?? b.spawn;
  const len = Math.hypot(target.x - b.x, target.z - b.z);
  if (b.wp >= b.path.length - 1 && reached(b, target)) return;
  if ((b.stuckT > 0.65 || stalled(b, target, dt) || wrongFloor(b, target)) && time > b.replanAt) {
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
      seek(b, b.path[b.wp]!, dt, colliders);
      return;
    }
    const home = walkPath(colliders, world.bounds, new THREE.Vector3(b.x, b.y, b.z), goal);
    if (home && home.length >= 2) {
      b.path = home;
      b.wp = Math.min(1, b.path.length - 1);
      b.stuckT = 0;
      seek(b, b.path[b.wp]!, dt, colliders);
      return;
    }
    if (b.wp < b.path.length - 1) {
      b.wp += 1;
      b.stuckT = 0.2;
    }
  }
  seek(b, target, dt, colliders);
}

function slideToward(b: Bot, tx: number, tz: number, dt: number, colliders: Aabb[], ty = b.y) {
  const near = colliders.filter((k) => k.min.x < b.x + 1.5 && k.max.x > b.x - 1.5 && k.min.z < b.z + 1.5 && k.max.z > b.z - 1.5);
  const dx = tx - b.x;
  const dz = tz - b.z;
  const dist = Math.hypot(dx, dz) || 1;
  const stepLen = Math.min(b.speed * dt, Math.max(0.02, Math.hypot(tx - b.x, tz - b.z)));
  if (stepLen < 1e-5) return;
  const base = Math.atan2(dz, dx);
  const spreads = [0, 0.32, -0.32, 0.7, -0.7, 1.15, -1.15, 1.65, -1.65, Math.PI / 2, -Math.PI / 2];
  let bestX = b.x;
  let bestZ = b.z;
  let bestY = b.y;
  let bestScore = -1e9;
  for (const a of spreads) {
    const ang = base + a;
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
    const part = partOf(match, b.id, b.team);
    b.site = part.site;
    b.path = pathForGoal(b.team, sitePoint(world, b.site), world, part, match, spawn);
    b.root.position.copy(spawn);
    b.root.rotation.x = 0;
    b.root.userData.gait = 0;
    b.yaw = spawnYaw(spawn, world);
    b.root.rotation.y = b.yaw;
    settlePawn(b.root);
    animatePawn(b.root, 0, { stance: "stand" });
    b.crouch = false;
    b.aim = false;
    b.speed = 0;
    b.turning = 0;
    b.mind = freshMind();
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
  flinchPawn(b.root);
  if (b.hp <= 0) {
    b.deadAt = time;
    setPawnCloth(b.cloth, 0x2a3224);
    return true;
  }
  return false;
}

function angleErr(cur: number, want: number) {
  let d = want - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}
