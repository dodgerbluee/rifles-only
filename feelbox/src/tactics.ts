import * as THREE from "three";
import { hasLos, type World } from "./world";
import { pathLength, snapWalk, walkPath } from "./nav";
import { plantingTeam, type Match, type SiteId, type Team } from "./match";

/** What a side means to do this round, and each bot's part in it. */

/**
 * entry: first in, chases. lurk: off alone, slow and quiet. anchor: holds an angle and
 * lets them come. rove: moves between spots and answers calls.
 */
export type Nature = "entry" | "lurk" | "anchor" | "rove";

export type Part = {
  nature: Nature;
  site: SiteId;
  /** Which map route to favour, and the seed for the streets it likes. */
  lane: number;
  taste: number;
  /** Seconds after the off before moving, so a side does not leave in a queue. */
  wait: number;
  /** Share of running speed when nothing is going on. */
  pace: number;
  /** Which of the site's posts to hold. */
  post: number;
};

export type Plan = { round: number; plant: Team; site: SiteId; parts: Map<number, Part> };

const plans = new WeakMap<Match, Plan>();
const other = (s: SiteId): SiteId => (s === "loft" ? "well" : "loft");
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
const between = (a: number, b: number) => a + Math.random() * (b - a);

function shuffled<T>(list: readonly T[]) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [out[i], out[k]] = [out[k]!, out[i]!];
  }
  return out;
}

export function planFor(match: Match): Plan {
  const plant = plantingTeam(match);
  let plan = plans.get(match);
  if (!plan || plan.round !== match.round || plan.plant !== plant) {
    plan = { round: match.round, plant, site: pick(["loft", "well"]), parts: new Map() };
    for (const team of ["ember", "stone"] as const) {
      const ids = match.slots.filter((s) => s.team === team).map((s) => s.id);
      assign(plan, match, team, ids);
    }
    plans.set(match, plan);
  }
  return plan;
}

/** Everyone's part, including bots that joined after the round was planned. */
export function partOf(match: Match, id: number, team: Team): Part {
  const plan = planFor(match);
  let part = plan.parts.get(id);
  if (!part) {
    assign(plan, match, team, [id]);
    part = plan.parts.get(id)!;
  }
  return part;
}

function assign(plan: Plan, match: Match, team: Team, ids: number[]) {
  const attack = team === plan.plant;
  const order = shuffled(ids).sort((a, b) => Number(b === match.wire.carrierId) - Number(a === match.wire.carrierId));
  const lanes = shuffled([0, 1, 2, 3, 4, 5, 6, 7]);
  const posts = shuffled([0, 1, 2, 3, 4, 5, 6, 7]);
  // Attackers go heavy on one site with someone loose elsewhere. Defenders split 3-2.
  const loose = attack ? (order.length > 3 && Math.random() < 0.4 ? 2 : 1) : Math.floor(order.length / 2);
  const main = attack ? plan.site : pick(["loft", "well"] as const);
  const rush = attack && Math.random() < 0.25;
  order.forEach((id, i) => {
    const away = order.length > 1 && i >= order.length - loose;
    const carrier = id === match.wire.carrierId;
    const nature: Nature = attack
      ? away
        ? "lurk"
        : carrier
          ? "anchor"
          : i === 1
            ? "entry"
            : pick(["entry", "rove"] as const)
      : pick(["anchor", "anchor", "rove", i === 0 ? "entry" : "lurk"] as const);
    const quick = nature === "entry" || rush;
    plan.parts.set(id, {
      nature,
      site: away ? other(main) : main,
      lane: lanes[i % lanes.length]!,
      taste: Math.random() * 1000,
      wait: quick ? between(0, 0.35) : carrier ? between(0.9, 1.8) : between(0.1, 2),
      pace: quick ? between(0.8, 0.88) : nature === "lurk" ? between(0.5, 0.6) : between(0.64, 0.76),
      post: posts[i % posts.length]!,
    });
  });
}

/** Take up another of the site's posts that no teammate has. */
export function shiftPost(match: Match, id: number, team: Team) {
  const plan = planFor(match);
  const mine = partOf(match, id, team);
  const taken = new Set(match.slots.filter((s) => s.team === team && s.alive).map((s) => plan.parts.get(s.id)?.post));
  const free = [0, 1, 2, 3, 4, 5, 6, 7].filter((n) => !taken.has(n));
  if (free.length) mine.post = pick(free);
}

// --- Posts ------------------------------------------------------------------

export type Post = { at: THREE.Vector3; /** Places trouble comes from that can be seen from here. */ watch: THREE.Vector3[] };

const POSTS = 8;
const posts = new WeakMap<World, Map<SiteId, Post[]>>();

/** Eight spread-out places to hold a site from: outside the pad, in reach of it, each with its own view. */
export function postsOf(world: World, id: SiteId): Post[] {
  let bySite = posts.get(world);
  if (!bySite) posts.set(world, (bySite = new Map()));
  let list = bySite.get(id);
  if (!list) bySite.set(id, (list = findPosts(world, id)));
  return list;
}

function findPosts(world: World, id: SiteId): Post[] {
  const site = world.sites.find((s) => s.id === id)!;
  const centre = new THREE.Vector3(site.x, site.y, site.z);
  const floor = snapWalk(world.colliders, centre, world.bounds) ?? centre;
  const clear = Math.max(2.2, site.r + 0.8);
  const found: { at: THREE.Vector3; sees: boolean }[] = [];
  const consider = (p: THREE.Vector3) => {
    const at = snapWalk(world.colliders, p, world.bounds);
    if (!at || Math.hypot(at.x - centre.x, at.z - centre.z) < clear) return;
    if (Math.abs(at.y - centre.y) > 4 || found.some((f) => f.at.distanceTo(at) < 1.6)) return;
    found.push({ at, sees: hasLos(at.x, at.y + 1.5, at.z, centre.x, centre.y + 0.9, centre.z, world.colliders) });
  };
  for (const route of world.waypoints)
    for (const p of route) if (Math.hypot(p.x - centre.x, p.z - centre.z) < clear + 12) consider(p);
  for (const ring of [2, 5, 8.5, 12])
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + ring;
      consider(new THREE.Vector3(centre.x + Math.cos(a) * (clear + ring), centre.y, centre.z + Math.sin(a) * (clear + ring)));
    }
  // Farthest first, favouring a view of the pad, and only what a short walk reaches.
  const out: Post[] = [];
  const pool = [...found];
  while (out.length < POSTS && pool.length) {
    let best = 0,
      score = -1;
    pool.forEach((c, i) => {
      const gap = Math.min(7, ...out.map((o) => o.at.distanceTo(c.at)));
      const s = gap + (c.sees ? 3 : 0);
      if (s > score) [best, score] = [i, s];
    });
    const [c] = pool.splice(best, 1);
    const way = walkPath(world.colliders, world.bounds, c!.at, floor);
    const back = way && walkPath(world.colliders, world.bounds, floor, c!.at);
    if (!way || !back || Math.max(pathLength(way), pathLength(back)) > c!.at.distanceTo(floor) * 2 + 9) continue;
    out.push({ at: c!.at, watch: views(world, c!.at) });
  }
  if (!out.length) out.push({ at: floor, watch: views(world, floor) });
  return out;
}

/** Look down the routes people walk: far enough to matter, in different directions. */
function views(world: World, at: THREE.Vector3) {
  const seen: { p: THREE.Vector3; d: number; a: number }[] = [];
  for (const route of world.waypoints)
    for (let i = 1; i < route.length; i++)
      for (const t of [0, 0.5]) {
        const p = route[i - 1]!.clone().lerp(route[i]!, t);
        const d = Math.hypot(p.x - at.x, p.z - at.z);
        if (d < 5 || d > 42) continue;
        if (hasLos(at.x, at.y + 1.5, at.z, p.x, p.y + 1.3, p.z, world.colliders)) seen.push({ p, d, a: Math.atan2(p.x - at.x, p.z - at.z) });
      }
  seen.sort((a, b) => b.d - a.d);
  const out: typeof seen = [];
  for (const s of seen) {
    if (out.length === 3) break;
    if (out.every((o) => Math.abs(Math.atan2(Math.sin(o.a - s.a), Math.cos(o.a - s.a))) > 0.6)) out.push(s);
  }
  return out.map((o) => o.p);
}
