/**
 * Battle royale on the server. Everyone, person or bot, is the same kind of body driven by the same
 * inputs, and everything that matters (boxes, rounds, plates, the storm) is counted here.
 */
import * as THREE from "three";
import type { BotSkill } from "./bots";
import { meleeTarget, pickBodyVictim, remoteTargets, type LiveBody } from "./combat";
import { buildMap, ROYALE_MAPS, type MapId } from "./maps";
import type { ClientEvent, KillFeedItem, KillWay, Pawn, PlayerInput, ShotFx, Snapshot } from "./net";
import { COW_SECS } from "./net";
import { walkPath } from "./nav";
import { emptyInput, makeRemote, tickRemote, type Remote } from "./peers";
import { restorePawnHead } from "./bots";
import { packLook, parseLook, parseSkin } from "./pawn";
import {
  ACT_SECS, airStep, canHeal, canPlate, COUNTDOWN, dropKit, gunSlot, inReach, isGun, KNIFE_DMG, MAX_OF, MED_HP, OPEN_REACH, overIsland, PICKUP_REACH, PLANE_SPEED, PLANE_Y,
  PLATE_HP, plotPlane, rollBox, SEATS, soak, startZone, TAKE_REACH, tickZone, WORN_MAX, zoneDps, outside, type Item, type ItemKind, type Kit, type Plane, type RoyaleStage, type Zone,
} from "./royale";
import { hearShotRoyale, newBrain, stung, think, type Brain, type View } from "./royaleBots";
import type { CareerIngest, CareerRoundLine, Sim } from "./sim";
import { activeClouds, activeNades, clearNades, drainPops, dropSmoke, NADE_MAX, smokeBlocksLos, spendNade, stunDuration, STUN_R, throwSmoke, updateSmoke, type NadeKind } from "./smoke";
import { line, noteDamage, noteDeath, noteHit, noteKill, noteNadeThrow, noteRifleHit, noteShot, resetStats, roundLine, vsAgainst } from "./stats";
import { meleeReach } from "./tuning";
import { RIFLES, rifleFromWeapon } from "./weapons";
import { hasLos, rayShot, type World } from "./world";

const NAMES = ["Reed", "Osa", "Cal", "Pell", "Ivo", "Kade", "Nesh", "Wren", "Bram", "Sol", "Holt", "Nash", "Venn", "Sal", "Mira", "Quin", "Tove", "Lund", "Esker", "Birk", "Rook", "Dace", "Yarrow", "Flint"];
const HP = 100;
const FRAG_R = 6.5;
const RELOAD = 1.35;
/** How long after everyone watching is out before the next one starts. */
const PATIENCE = 9;
const HOLD_END = 3;
const HOLD_PODIUM = 10;

type Body = Remote & { brain: Brain | null; stunUntil: number; reloadAt: number; reloadSlot: number; useHeld: boolean; openBox: number };

export type RoyaleOpts = {
  mapId?: MapId;
  name?: string;
  id?: string;
  botSkill?: BotSkill;
  oneShot?: boolean;
  /** Next map once a game is over. Return the same one to stay. */
  next?: () => string;
  onRotate?: (mapId: string) => void;
  rnd?: () => number;
  /** Seconds a game goes on once no person is left in it. */
  patience?: number;
};

export function createRoyaleSim(opts: RoyaleOpts = {}): Sim & { mode: "royale" } {
  const rnd = opts.rnd ?? Math.random;
  const scene = new THREE.Scene();
  const mapId = (opts.mapId ?? ROYALE_MAPS[0]!.id) as MapId;
  const world: World = buildMap(scene, mapId);
  const boxes = world.loot ?? [];
  const title = world.title ?? mapId;
  const bodies: Body[] = [];
  const kits = new Map<number, Kit>();
  const peerKeys = new Map<number, string>();
  const raycaster = new THREE.Raycaster();
  let time = 0;
  let round = 1;
  let stage: RoyaleStage = "wait";
  /** Counts down to the plane, or up through the end. */
  let clock = COUNTDOWN;
  let zone: Zone = startZone(world.bounds, rnd);
  let plane: Plane | null = null;
  let flown = 0;
  let items: Item[] = [];
  let nextItem = 1;
  const opened = new Set<number>();
  const claims = new Map<number, number>();
  let winner = -1;
  let endText = "";
  let bored = 0;
  let stormTick = 0;
  let botSkill: BotSkill = opts.botSkill ?? "normal";
  let oneShot = !!opts.oneShot;
  let feed: KillFeedItem[] = [];
  const shots: ShotFx[] = [];
  const heads: number[] = [];
  const cows: { id: number; until: number }[] = [];
  let matchId = newId();
  let pendingRound: CareerIngest | null = null;
  let pendingMatch: CareerIngest | null = null;

  const people = () => bodies.filter((b) => !b.brain);
  const alive = () => bodies.filter((b) => b.alive);
  const kitOf = (b: Remote) => kits.get(b.slotId)!;
  const byPeer = (peerId: number) => bodies.find((b) => b.peerId === peerId && !b.brain);
  const waiting = () => stage === "wait";

  // Learn the ground once, so the first bot to cross it does not hold up the match.
  {
    const from = new THREE.Vector3(boxes[0]?.x ?? 0, boxes[0]?.y ?? 0, boxes[0]?.z ?? 0);
    for (const q of boxes) walkPath(world.colliders, world.bounds, from, new THREE.Vector3(q.x, q.y, q.z));
  }

  function freeSlot() {
    for (let i = 1; ; i++) if (!bodies.some((b) => b.slotId === i)) return i;
  }
  function seat(peerId: number, name: string, kit?: Parameters<typeof makeRemote>[6]): Body {
    const id = freeSlot();
    const at = world.plantSpawns[id % world.plantSpawns.length]!.clone();
    const r = makeRemote(scene, peerId, id, id % 2 ? "stone" : "ember", name, at, kit);
    const b: Body = Object.assign(r, { brain: peerId < 0 ? newBrain(id) : null, stunUntil: 0, reloadAt: 0, reloadSlot: 0, useHeld: false, openBox: -1 });
    b.weapon = "knife";
    b.nades = { smoke: 0, frag: 0, stun: 0, flash: 0 };
    bodies.push(b);
    kits.set(id, dropKit());
    return b;
  }
  function unseat(b: Body) {
    scene.remove(b.root);
    bodies.splice(bodies.indexOf(b), 1);
    kits.delete(b.slotId);
    claims.delete(b.slotId);
  }
  /** Bots make up the numbers, and give up their seats to people. */
  function fill() {
    while (bodies.length > SEATS) {
      // One that is already out, if there is one, so nobody vanishes in the middle of a fight.
      const b = bodies.find((o) => o.brain && !o.alive) ?? bodies.find((o) => o.brain);
      if (!b) break;
      unseat(b);
    }
    while (bodies.length < SEATS) {
      const used = new Set(bodies.map((b) => b.name));
      seat(-freeSlot(), NAMES.find((n) => !used.has(n)) ?? "Rifle");
    }
  }

  function spill(kind: ItemKind, n: number, x: number, y: number, z: number) {
    if (items.length > 260) items.shift();
    items.push({ id: nextItem++, kind, n, x, y, z });
  }
  /** Set things down around a point without putting them through a wall. */
  function scatter(list: { kind: ItemKind; n: number }[], x: number, y: number, z: number, from: number, r = 1.15) {
    list.forEach((it, i) => {
      for (let k = 0; k < 9; k++) {
        const a = from + (i - (list.length - 1) / 2) * 0.62 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.7;
        const ix = x + Math.sin(a) * r;
        const iz = z + Math.cos(a) * r;
        if (k < 8 && !hasLos(x, y + 0.75, z, ix, y + 0.4, iz, world.colliders)) continue;
        const end = k < 8 ? [ix, iz] : [x, z];
        const hit = rayShot(new THREE.Vector3(end[0], y + 0.9, end[1]), new THREE.Vector3(0, -1, 0), 8, world.colliders);
        spill(it.kind, it.n, end[0]!, hit ? y + 0.9 - hit.dist : y, end[1]!);
        return;
      }
    });
  }

  function begin() {
    fill();
    resetStats();
    clearNades(scene);
    feed = [];
    heads.length = 0;
    shots.length = 0;
    cows.length = 0;
    items = [];
    opened.clear();
    claims.clear();
    winner = -1;
    endText = "";
    bored = 0;
    zone = startZone(world.bounds, rnd);
    plane = plotPlane(world.bounds, rnd);
    flown = 0;
    matchId = newId();
    for (const b of bodies) {
      kits.set(b.slotId, { ...dropKit(), air: "plane" });
      Object.assign(b, { hp: HP, alive: true, vy: 0, lastFire: -10, lastMelee: -10, lastThrow: -10, stunUntil: 0, reloadAt: 0, openBox: -1, weapon: "knife", nades: { smoke: 0, frag: 0, stun: 0, flash: 0 } });
      if (b.brain) b.brain = newBrain(b.slotId);
      b.root.visible = true;
      b.root.rotation.set(0, b.yaw, 0);
      restorePawnHead(b.root);
    }
    stage = "plane";
  }

  function rest() {
    round += 1;
    stage = "wait";
    clock = COUNTDOWN * 0.6;
    plane = null;
    endText = "";
    items = [];
    opened.clear();
    clearNades(scene);
    for (const b of bodies) {
      const at = world.plantSpawns[b.slotId % world.plantSpawns.length]!;
      Object.assign(b, { hp: HP, alive: true, x: at.x, y: at.y, z: at.z, vy: 0 });
      kits.set(b.slotId, dropKit());
      b.root.position.copy(at);
      b.root.rotation.set(0, b.yaw, 0);
      restorePawnHead(b.root);
    }
  }

  function finish() {
    const left = alive();
    // Called early because nobody is left to watch: the best of the rest take it.
    left.sort((a, b) => line(b.slotId).kills - line(a.slotId).kills || b.hp - a.hp);
    left.forEach((b, i) => (kitOf(b).place = i + 1));
    winner = left[0]?.slotId ?? bodies.find((b) => kitOf(b).place === 1)?.slotId ?? -1;
    const who = bodies.find((b) => b.slotId === winner);
    endText = !who ? "Nobody made it" : left.length > 1 ? `${who.name} was out in front` : `${who.name} is the last one standing`;
    stage = "over";
    clock = 0;
    const seats = people().flatMap((b) => {
      const key = peerKeys.get(b.peerId);
      return key ? [{ b, key }] : [];
    });
    if (!seats.length) return;
    const base = { gameId: opts.id ?? "default", matchId, round: 1, mapId };
    pendingRound = { ...base, kind: "round", lines: seats.map(({ b, key }) => career(b, key)) };
    pendingMatch = { ...base, kind: "match", lines: seats.map(({ b, key }) => ({ playerKey: key, matchWon: b.slotId === winner })) };
  }

  function career(b: Body, playerKey: string): CareerRoundLine {
    const l = roundLine(b.slotId);
    const vs = new Map<string, { key: string; kills: number; deaths: number; damage: number }>();
    for (const v of vsAgainst(b.slotId)) {
      const o = bodies.find((q) => q.slotId === v.victim);
      const key = (o && !o.brain && peerKeys.get(o.peerId)) || "bot";
      const row = vs.get(key) ?? { key, kills: 0, deaths: 0, damage: 0 };
      row.kills += v.kills;
      row.deaths += v.deaths;
      row.damage += v.damage;
      vs.set(key, row);
    }
    const { kills, assists, deaths, shots: fired, hits, headHits, headKills, rifleKills, damage, nadeDamage, nadesFrag, nadesSmoke, nadesStun, nadesFlash, nadeKills, knifeKills, firstBloods, aces } = l;
    return { playerKey, won: b.slotId === winner, kills, assists, deaths, shots: fired, hits, headHits, headKills, rifleKills, damage, nadeDamage, nadesFrag, nadesSmoke, nadesStun, nadesFlash, nadeKills, plants: 0, cuts: 0, knifeKills, firstBloods, aces, vs: [...vs.values()] };
  }

  const cowed = (id: number) => cows.some((c) => c.id === id && time < c.until);

  function down(b: Body, killer: number, way: KillWay, head: boolean) {
    const k = kitOf(b);
    // Still counted among the living here, so this is their own place.
    k.place = alive().length;
    b.alive = false;
    b.root.rotation.x = 1.25;
    k.act = "";
    k.air = "";
    claims.delete(b.slotId);
    const by = bodies.find((o) => o.slotId === killer);
    if (by && by !== b) noteKill(killer, b.slotId, time, { head, way });
    else noteDeath(b.slotId);
    feed.push({
      t: time, killerId: by?.slotId ?? -1, killerName: by?.name ?? (way === "cow" ? "Cow" : "The storm"), killerTeam: by?.team, victimId: b.slotId, victimName: b.name, victimTeam: b.team, way, head,
      rifle: by && isGun(by.weapon) && (way === "aimed" || way === "noscope") ? by.weapon : undefined,
    });
    if (feed.length > 40) feed.shift();
    // Everything they had, where they fell. One plate's worth of what was on them survives.
    const bag: { kind: ItemKind; n: number }[] = [];
    k.guns.forEach((g, i) => g && bag.push({ kind: g, n: k.mags[i]! }));
    if (k.ammo) bag.push({ kind: "ammo", n: k.ammo });
    const plates = k.plates + (k.armour >= PLATE_HP ? 1 : 0);
    if (plates) bag.push({ kind: "plate", n: plates });
    if (k.meds) bag.push({ kind: "med", n: k.meds });
    for (const n of ["smoke", "frag", "stun", "flash"] as const) if (b.nades[n]) bag.push({ kind: n, n: b.nades[n] });
    scatter(bag, b.x, b.y, b.z, b.yaw, 0.95);
    const { place } = k;
    kits.set(b.slotId, { ...dropKit(), place });
    b.nades = { smoke: 0, frag: 0, stun: 0, flash: 0 };
  }

  function hurt(b: Body, dmg: number, killer: number, way: KillWay, head = false) {
    if (!b.alive || stage === "over") return false;
    const k = kitOf(b);
    if (oneShot && way !== "storm") dmg = 400;
    const s = way === "storm" || way === "cow" ? { armour: k.armour, hurt: dmg } : soak(k.armour, dmg, head);
    const by = bodies.find((o) => o.slotId === killer);
    if (by && by !== b) {
      noteHit(killer, b.slotId, time);
      noteDamage(killer, b.slotId, k.armour - s.armour + Math.min(b.hp, s.hurt), way === "nade");
      if (b.brain) stung(b.brain, by, time);
    }
    k.armour = s.armour;
    b.hp = Math.max(0, b.hp - s.hurt);
    if (b.hp > 0) return false;
    if (head) heads.push(b.slotId);
    down(b, killer, way, head);
    return true;
  }

  const live = (): LiveBody[] => bodies.map((b) => ({ id: b.slotId, team: b.team, x: b.x, y: b.y, z: b.z, alive: b.alive }));
  const eyeOf = (b: Body) => b.y + (b.prone ? 0.42 : b.crouch ? 1.1 : 1.64);

  function shoot(b: Body, origin: THREE.Vector3, dir: THREE.Vector3) {
    const k = kitOf(b);
    const slot = gunSlot(k, b.weapon);
    if (slot < 0 || k.air || k.mags[slot]! <= 0 || b.reloadAt > time + 0.15) return;
    if (time - b.lastFire < RIFLES[rifleFromWeapon(b.weapon)].cycle - 0.03) return;
    b.lastFire = time;
    b.reloadAt = 0;
    k.mags[slot]! -= 1;
    k.act = "";
    noteShot(b.slotId);
    for (const o of bodies) if (o.brain && o !== b && o.alive) hearShotRoyale(o.brain, o, b.x, b.z, time);
    const wall = rayShot(origin, dir, 160, world.colliders);
    for (const o of bodies) o.root.updateMatrixWorld(true);
    raycaster.set(origin, dir);
    const mesh = raycaster.intersectObjects(remoteTargets(bodies, undefined, [b.slotId]), false)[0];
    const way: KillWay = b.ads ? "aimed" : "noscope";
    let flesh = false;
    const at = mesh && (!wall || mesh.distance <= wall.dist + 0.02) ? bodies.find((o) => o.slotId === mesh.object.userData.botId) : undefined;
    if (at?.alive) {
      const head = mesh!.object.userData.part === "head";
      noteRifleHit(b.slotId, head);
      hurt(at, head ? 100 : 50, b.slotId, way, head);
      flesh = true;
    } else {
      const near = pickBodyVictim(origin, dir, live(), wall?.dist ?? Infinity, undefined, true, [b.slotId], bodies.filter((o) => o.crouch).map((o) => o.slotId));
      const o = near && bodies.find((q) => q.slotId === near.body.id);
      if (o) {
        noteRifleHit(b.slotId, false);
        hurt(o, 50, b.slotId, way);
        flesh = true;
      }
    }
    if (shots.length > 30) shots.shift();
    const d = wall?.dist ?? 90;
    shots.push({ id: b.slotId, x: origin.x, y: origin.y, z: origin.z, tx: origin.x + dir.x * d, ty: origin.y + dir.y * d, tz: origin.z + dir.z * d, flesh });
  }

  function stab(b: Body, origin: THREE.Vector3, dir: THREE.Vector3) {
    if (time - b.lastMelee < 0.48 || kitOf(b).air) return;
    b.lastMelee = time;
    kitOf(b).act = "";
    const hit = meleeTarget(origin, dir, live(), meleeReach(), undefined, true, [b.slotId]);
    const o = hit && bodies.find((q) => q.slotId === hit.id);
    if (!o) return;
    // Nobody is stabbed through a wall.
    if (!hasLos(origin.x, origin.y, origin.z, o.x, o.y + 1, o.z, world.colliders)) return;
    hurt(o, KNIFE_DMG, b.slotId, "knife");
  }

  function startReload(b: Body) {
    const k = kitOf(b);
    const slot = gunSlot(k, b.weapon);
    if (slot < 0 || b.reloadAt > time || k.ammo <= 0 || k.mags[slot]! >= RIFLES[k.guns[slot]!].mag) return;
    b.reloadAt = time + RELOAD;
    b.reloadSlot = slot;
    k.act = "";
  }

  function startAct(b: Body, act: "plate" | "med") {
    const k = kitOf(b);
    if (k.act || k.air || b.reloadAt > time) return;
    if (act === "plate" ? !canPlate(k) : !canHeal(k, b.hp)) return;
    k.act = act;
    k.actT = 0;
  }

  /** Put it in the bag. Returns how much of it would not fit. */
  function stow(b: Body, k: Kit, it: Item): number {
    if (isGun(it.kind)) {
      if (gunSlot(k, it.kind) >= 0) {
        // Same rifle again: strip the rounds out of it.
        const room = Math.min(it.n, MAX_OF.ammo - k.ammo);
        k.ammo += room;
        return room > 0 || it.n === 0 ? 0 : 1;
      }
      const slot = k.guns.findIndex((g) => !g);
      if (slot < 0) return 1;
      k.guns[slot] = it.kind;
      k.mags[slot] = it.n;
      return 0;
    }
    if (it.kind === "ammo" || it.kind === "plate" || it.kind === "med") {
      const key = it.kind === "ammo" ? "ammo" : it.kind === "plate" ? "plates" : "meds";
      const take = Math.min(it.n, MAX_OF[it.kind] - k[key]);
      k[key] += take;
      return it.n - take;
    }
    const kind = it.kind as NadeKind;
    const take = Math.min(it.n, NADE_MAX[kind] - b.nades[kind]);
    b.nades[kind] += take;
    return it.n - take;
  }

  const near = (b: Body, q: { x: number; y: number; z: number }, r: number) => inReach(b, q, r, world.colliders);

  function hands(b: Body, dt: number) {
    const k = kitOf(b);
    const use = !!b.input.use && time > b.stunUntil;
    const press = use && !b.useHeld;
    b.useHeld = use;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]!;
      if (!near(b, it, PICKUP_REACH)) continue;
      // A rifle lying there is only swept up by someone with a hand free for it.
      if (isGun(it.kind) && (k.guns[0] && k.guns[1])) continue;
      const left = stow(b, k, it);
      if (left <= 0) items.splice(i, 1);
      else it.n = isGun(it.kind) ? it.n : left;
    }
    if (b.reloadAt && time >= b.reloadAt) {
      const g = k.guns[b.reloadSlot];
      if (g) {
        const take = Math.min(RIFLES[g].mag - k.mags[b.reloadSlot]!, k.ammo);
        k.mags[b.reloadSlot]! += take;
        k.ammo -= take;
      }
      b.reloadAt = 0;
    }
    if (press) {
      // Swap a rifle for the nearest one on the ground.
      const it = items.filter((q) => isGun(q.kind) && near(b, q, TAKE_REACH)).sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z))[0];
      const box = boxes.findIndex((q, n) => !opened.has(n) && near(b, q, OPEN_REACH));
      if (it && box < 0 && isGun(it.kind) && gunSlot(k, it.kind) < 0) {
        const held = gunSlot(k, b.weapon);
        const slot = held >= 0 ? held : 0;
        const old = k.guns[slot];
        const mag = k.mags[slot]!;
        k.guns[slot] = it.kind;
        k.mags[slot] = it.n;
        b.reloadAt = 0;
        items.splice(items.indexOf(it), 1);
        if (old) spill(old, mag, it.x, it.y, it.z);
      }
    }
    if (use && (!k.act || k.act === "open")) {
      const box = boxes.findIndex((q, n) => !opened.has(n) && near(b, q, OPEN_REACH));
      if (box >= 0) {
        if (k.act !== "open" || b.openBox !== box) {
          k.act = "open";
          k.actT = 0;
          b.openBox = box;
        }
      } else if (k.act === "open") k.act = "";
    } else if (k.act === "open") k.act = "";
    if (!k.act) return;
    if (time < b.stunUntil) return;
    k.actT += dt;
    if (k.actT < ACT_SECS[k.act]) return;
    if (k.act === "open") {
      const q = boxes[b.openBox]!;
      opened.add(b.openBox);
      // Out the front, towards whoever opened it.
      scatter(rollBox(rnd), q.x, q.y, q.z, Math.atan2(b.x - q.x, b.z - q.z));
    } else if (k.act === "plate") {
      if (canPlate(k)) {
        k.plates -= 1;
        k.armour = Math.min(WORN_MAX * PLATE_HP, k.armour + PLATE_HP);
      }
    } else if (canHeal(k, b.hp)) {
      k.meds -= 1;
      b.hp = Math.min(HP, b.hp + MED_HP);
    }
    k.act = "";
    k.actT = 0;
  }

  function pop(p: { kind: NadeKind; x: number; y: number; z: number; throwerId?: number }) {
    for (const b of bodies) {
      if (!b.alive || kitOf(b).air === "plane") continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z);
      const seen = hasLos(p.x, p.y + 0.3, p.z, b.x, b.y + 1.2, b.z, world.colliders);
      if (p.kind === "frag" && d < FRAG_R) hurt(b, Math.round((20 + 90 * (1 - d / FRAG_R)) * (seen ? 1 : 0.4)), p.throwerId ?? -1, "nade");
      // People blind and slow themselves in their own browser; bots have to be told.
      else if (b.brain && seen && (p.kind === "stun" || p.kind === "flash") && d < STUN_R) b.stunUntil = Math.max(b.stunUntil, time + stunDuration(d));
    }
  }

  function throwIt(b: Body, kind: NadeKind, origin: THREE.Vector3, dir: THREE.Vector3, power: number) {
    if (time - b.lastThrow < 0.45 || kitOf(b).air || !spendNade(b.nades, kind)) return;
    b.lastThrow = time;
    kitOf(b).act = "";
    noteNadeThrow(b.slotId, kind);
    if (power <= 0) dropSmoke(scene, origin, kind, b.slotId);
    else throwSmoke(scene, origin, dir, power, kind, b.slotId);
  }

  function runBots(dt: number) {
    const v: View = {
      time, dt, world, bodies, kits, opened, items, zone, plane, skill: botSkill, claims,
      blocked: (ax, ay, az, bx, by, bz) => smokeBlocksLos(ax, ay, az, bx, by, bz) || !hasLos(ax, ay, az, bx, by, bz, world.colliders),
    };
    for (const b of bodies) {
      if (!b.brain || !b.alive) continue;
      const k = kitOf(b);
      if (time < b.stunUntil || cowed(b.slotId)) {
        b.input = { ...emptyInput(), yaw: b.yaw, pitch: b.pitch, weapon: b.weapon };
        continue;
      }
      const w = think(b.brain, b, k, v);
      b.input = w.input;
      b.weapon = w.input.weapon;
      b.ads = w.input.ads;
      const eye = new THREE.Vector3(b.x, eyeOf(b), b.z);
      if (w.shoot) shoot(b, eye, w.shoot);
      if (w.stab) stab(b, eye, w.stab);
      if (w.toss) throwIt(b, w.toss.kind, w.toss.from, w.toss.dir, w.toss.power);
      if (w.reload) startReload(b);
      if (w.plate) startAct(b, "plate");
      if (w.heal) startAct(b, "med");
    }
    for (const b of bodies) {
      b.root.userData.wasX = b.x;
      b.root.userData.wasZ = b.z;
    }
  }

  function move(b: Body, dt: number) {
    const k = kitOf(b);
    if (!b.alive) return tickRemote(b, dt, time, world, false);
    const inp = b.input;
    // You hold what you have. Anything else in your hands is a knife.
    const ok = inp.weapon === "knife" || gunSlot(k, inp.weapon) >= 0 || ((NADE_MAX as Record<string, number>)[inp.weapon] !== undefined && (b.nades as Record<string, number>)[inp.weapon]! >= 0);
    const weapon = ok ? inp.weapon : "knife";
    // Put the rifle away and the reload goes with it.
    if (b.reloadAt && gunSlot(k, weapon) !== b.reloadSlot) b.reloadAt = 0;
    if (k.air === "plane") {
      if (!plane) k.air = "fall";
      else {
        Object.assign(b, { x: plane.x, y: PLANE_Y, z: plane.z, vy: 0, yaw: inp.yaw, pitch: inp.pitch, weapon: "knife", ads: false });
        if (inp.jump && !b.jumpHeld && overIsland(plane, world.bounds, 12)) k.air = "fall";
        // Nobody steps out on the key they were already holding.
        b.jumpHeld = !!inp.jump && !b.brain;
        b.root.position.set(b.x, b.y, b.z);
        return;
      }
    }
    if (k.air) {
      Object.assign(b, { yaw: inp.yaw, pitch: inp.pitch, weapon: "knife", ads: false, crouch: false, prone: false, ping: inp.ping ?? b.ping });
      const a = { x: b.x, y: b.y, z: b.z, vy: b.vy, air: k.air };
      airStep(a, inp.yaw, inp.keys, dt, world.colliders, world.bounds);
      Object.assign(b, { x: a.x, y: a.y, z: a.z, vy: a.vy });
      k.air = a.air;
      if (!a.air) b.root.userData.landedAt = time;
      b.jumpHeld = !!inp.jump;
      b.root.position.set(b.x, b.y, b.z);
      b.root.rotation.y = b.yaw;
      return;
    }
    b.input = { ...inp, weapon, ads: inp.ads && isGun(weapon) };
    tickRemote(b, dt, time, world, false, k.act === "open");
    b.input = inp;
  }

  function storm(dt: number) {
    tickZone(zone, dt, rnd);
    stormTick += dt;
    if (stormTick < 1) return;
    stormTick -= 1;
    for (const b of bodies) if (b.alive && !kitOf(b).air && outside(zone, b.x, b.z)) hurt(b, zoneDps(zone), -1, "storm");
  }

  const api: Sim & { mode: "royale" } = {
    mode: "royale",
    tick(dt) {
      dt = Math.min(0.05, dt);
      time += dt;
      const crowd = people().length;
      if (!crowd) {
        // Nobody here: no point flying the plane.
        if (stage !== "wait") rest();
        clock = COUNTDOWN;
        for (const b of [...bodies]) unseat(b);
        return;
      }
      fill();
      if (stage === "wait") {
        clock -= dt;
        for (const b of bodies) {
          b.yaw = b.input.yaw;
          b.ping = b.input.ping ?? b.ping;
        }
        if (clock <= 0) begin();
        return;
      }
      if (stage === "over") {
        clock += dt;
        for (const b of bodies) if (!b.brain || !b.alive) move(b, dt);
        updateSmoke(scene, dt, world.colliders, () => {});
        if (clock < HOLD_END + HOLD_PODIUM) return;
        const next = opts.next?.() ?? mapId;
        if (next !== mapId && opts.onRotate) opts.onRotate(next);
        else rest();
        return;
      }
      if (plane) {
        plane.x += plane.dx * PLANE_SPEED * dt;
        plane.z += plane.dz * PLANE_SPEED * dt;
        const over = overIsland(plane, world.bounds, 4);
        if (over) flown += dt;
        else if (flown > 0) {
          // End of the run: everyone still aboard is shown the door.
          for (const b of bodies) if (kitOf(b).air === "plane") kitOf(b).air = "fall";
          stage = "live";
        }
        if (flown > 0 && !overIsland(plane, world.bounds, 190)) plane = null;
      }
      runBots(dt);
      for (const b of bodies) {
        move(b, dt);
        if (b.alive && !kitOf(b).air && !cowed(b.slotId)) hands(b, dt);
      }
      if (stage === "live") storm(dt);
      for (let i = cows.length - 1; i >= 0; i--) {
        if (time < cows[i]!.until) continue;
        const c = bodies.find((b) => b.slotId === cows[i]!.id);
        cows.splice(i, 1);
        if (!c) continue;
        for (const o of [...bodies]) if (o.alive && Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z) < FRAG_R) hurt(o, 400, -1, "cow");
      }
      updateSmoke(scene, dt, world.colliders, pop);
      const left = alive();
      bored = left.some((b) => !b.brain) ? 0 : bored + dt;
      if (left.length <= 1 || bored > (opts.patience ?? PATIENCE)) finish();
    },

    join(peerId, name, _team, skin, look, playerKey) {
      if (playerKey) peerKeys.set(peerId, playerKey);
      const was = byPeer(peerId);
      if (was) return;
      const b = seat(peerId, name, parseLook(look) ?? parseSkin(skin));
      if (waiting()) return fill();
      const k = kitOf(b);
      const drop = bodies.find((o) => o.brain && o.alive);
      if (stage === "plane" && plane && !flown) k.air = "plane";
      else {
        // The plane has gone. Watch this one out; the next is never far off.
        b.alive = false;
        b.hp = 0;
        k.place = SEATS + 1;
        return;
      }
      if (drop && bodies.length > SEATS) unseat(drop);
    },

    leave(peerId) {
      const b = byPeer(peerId);
      peerKeys.delete(peerId);
      if (!b) return;
      if (b.alive && (stage === "plane" || stage === "live")) down(b, -1, "storm", false);
      unseat(b);
    },

    setInput(peerId, input: PlayerInput) {
      const b = byPeer(peerId);
      if (b) b.input = input;
    },

    event(peerId, e: ClientEvent & { playerKey?: string }) {
      if (e.kind === "joinTeam") return api.join(peerId, e.name, e.team, parseSkin(e.skin), e.look, e.playerKey);
      if (e.kind === "spectate") return api.leave(peerId);
      if (e.kind === "restart") return rest();
      if (e.kind === "kick") {
        const b = bodies.find((o) => o.slotId === e.slotId);
        if (b && !b.brain) api.leave(b.peerId);
        else if (b?.alive) hurt(b, 400, -1, "storm");
        return;
      }
      if (e.kind === "cow") {
        const b = bodies.find((o) => o.slotId === e.slotId);
        if (b?.alive && !cowed(b.slotId) && stage !== "wait") cows.push({ id: b.slotId, until: time + COW_SECS });
        return;
      }
      if (e.kind === "rules") {
        if (e.oneShot != null) oneShot = e.oneShot;
        if (e.botSkill) botSkill = e.botSkill;
        return;
      }
      const b = byPeer(peerId);
      if (!b?.alive || cowed(b.slotId) || (stage !== "plane" && stage !== "live")) return;
      if (e.kind === "reload") return startReload(b);
      if (e.kind === "plate") return startAct(b, "plate");
      if (e.kind === "heal") return startAct(b, "med");
      if (e.kind !== "shot" && e.kind !== "melee" && e.kind !== "throwSmoke") return;
      const dir = new THREE.Vector3(e.dx, e.dy, e.dz);
      const origin = new THREE.Vector3(e.ox, e.oy, e.oz);
      const eye = new THREE.Vector3(b.x, eyeOf(b), b.z);
      if (!(dir.lengthSq() > 1e-6)) return;
      dir.normalize();
      if (!Number.isFinite(origin.x + origin.y + origin.z) || origin.distanceTo(eye) > 3) origin.copy(eye);
      if (e.kind === "shot") shoot(b, origin, dir);
      else if (e.kind === "melee") stab(b, origin, dir);
      else throwIt(b, e.nade ?? "smoke", origin, dir, e.power ?? 0.55);
    },

    snapshot(): Snapshot {
      const over = stage === "over";
      const phase = stage === "wait" ? "freeze" : over ? (clock < HOLD_END ? "ending" : "matchover") : "live";
      const pawns = bodies.map((b): Pawn => ({
        id: b.slotId, netId: b.brain ? 0 : b.peerId, name: b.name, team: b.team, x: b.x, y: b.y, z: b.z, yaw: b.yaw, pitch: b.pitch, hp: b.hp, alive: b.alive,
        weapon: b.weapon, ads: b.ads, crouch: b.crouch, prone: b.prone, stun: b.stunUntil > time, cow: cowed(b.slotId), nades: { ...b.nades },
        kills: line(b.slotId).kills, assists: line(b.slotId).assists, deaths: line(b.slotId).deaths, ping: b.brain ? undefined : b.ping,
        skin: b.skin, look: packLook(b.look), playerKey: b.brain ? undefined : peerKeys.get(b.peerId), throw: b.throw, throwDrop: b.throwDrop,
      }));
      const clockNow = stage === "wait" ? (people().length ? clock : 0) : over ? Math.max(0, HOLD_END + HOLD_PODIUM - clock) : zone.t;
      return {
        phase, round, emberScore: 0, stoneScore: 0, swapped: false, clock: Math.max(0, clockNow), time, wireTime: 0,
        wire: { mode: "carried", carrierId: null, site: null, x: 0, y: -50, z: 0, plantHold: 0, cutHold: 0 },
        pawns, feed: feed.slice(-12), events: [], clouds: activeClouds(), nades: activeNades(), pops: drainPops(), headPops: heads.splice(0), shots: shots.splice(0),
        endText, lastWinner: null, mapId, nextMap: opts.next?.() ?? mapId, mapCustom: false, endT: over ? Math.max(0, HOLD_END + HOLD_PODIUM - clock) : 0,
        royale: {
          stage, left: alive().length, seats: bodies.length, winner, zone: { ...zone, next: { ...zone.next } }, plane: plane && { ...plane }, opened: [...opened], items: items.map((i) => ({ ...i })),
          kits: Object.fromEntries([...kits].map(([id, k]) => [id, { ...k, guns: [...k.guns], mags: [...k.mags] } as Kit])),
        },
      };
    },

    status: () => ({ id: opts.id ?? "default", name: opts.name ?? "Last Wire", map: mapId, mapTitle: `${title} · Battle royale`, phase: stage, players: people().length, max: SEATS, online: true as const }),
    mapState: () => ({ mapId }),
    drainCareer() {
      const out = { round: pendingRound, match: pendingMatch };
      pendingRound = null;
      pendingMatch = null;
      return out;
    },
    matchId: () => matchId,
    armWire: () => false,
    slay(id) {
      const b = bodies.find((o) => o.slotId === id);
      return !!b && hurt(b, 400, -1, "cow");
    },
  };
  return api;
}

function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
