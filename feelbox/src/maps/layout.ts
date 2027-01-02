/**
 * Compact layout → kit. Write a LayoutSpec, never a pile of box() calls.
 */
import * as THREE from "three";
import { finish, makeKit, sky, T, type Kit } from "./kit";
import type { Site, SitePad, World } from "../world";
import { fieldShade, fieldY, footing, landFaces, makeField, type Field, type LandSpec } from "../land";
import { addSiteOutlinePads, groundHeight, LOOT_BOX, mergeSitePads, siteBounds, siteCentroid, sitePads } from "../world";

export type ThemeId = "winter" | "harbor" | "stone" | "dust";
export type DoorWall = "n" | "s" | "e" | "w";

export type WallOpening = { wall: DoorWall; at?: number; width?: number; floor?: number };

export type BuildingInterior = "floors" | "empty";

export type BuildingSpec = {
  x: number;
  z: number;
  w: number;
  d: number;
  /** Wall-base height. Stack another volume on a slab by setting this to the slab top. */
  y?: number;
  h?: number;
  floors?: number;
  /** Walkable decks between storeys. Omitted = floors (Yard). */
  interior?: BuildingInterior;
  /** Walkable lid. Omitted / true = roof on. False = open top (courtyard). */
  roof?: boolean;
  doors?: WallOpening[];
  windows?: WallOpening[];
  stairs?: DoorWall;
  /** Holes punched in the roof (and top deck when open). */
  holes?: XzRect[];
  mat?: "brick" | "plaster" | "wood" | "metal" | "lime";
};

export type XzRect = { x: number; z: number; w: number; d: number };

export type SlabSpec = {
  x: number;
  z: number;
  w: number;
  d: number;
  /** Walk-surface height (top of the deck). */
  y: number;
  /** World-space cuts punched out of this deck. */
  holes?: XzRect[];
  /** How far down it goes. Omitted = a thin deck; as much as `y` = solid ground. */
  h?: number;
  mat?: Surface;
};

export type Surface = "brick" | "plaster" | "wood" | "metal" | "lime" | "cobble" | "dirt" | "grass" | "asphalt";

/** Thin interior wall. Thickness is usually kit T. Height follows storeys like a building. */
export type PartitionSpec = {
  x: number;
  z: number;
  w: number;
  d: number;
  y?: number;
  h?: number;
  floors?: number;
  mat?: Surface;
};

/** Ground slope. Walk height goes from `y0` at the low end to `y0+rise` at `dir`. */
export type RampSpec = {
  x: number;
  z: number;
  w: number;
  d: number;
  y0?: number;
  rise?: number;
  mat?: Surface;
  dir: DoorWall;
};

export const HOLE_MIN = 0.12;
export const RAMP_STEP = 0.5;
export const RAMP_RISE = 2.88;
export const RAMP_RISE_MAX = 12;
export const RAMP_Y_MIN = -8;
export const RAMP_Y_MAX = 12;

export type CoverKind = "crate" | "jumpCrate" | "fullCrate" | "low" | "high" | "truck" | "logs" | "cannon" | "rock" | "boulder" | "sandbags" | "hedgehog" | "tooth" | "palm";

export type CoverSpec = {
  x: number;
  z: number;
  kind: CoverKind;
  /** Walk height the box sits on. Omitted = lot (0). */
  y?: number;
  /** Quarter turn: swaps width and depth. */
  turn?: boolean;
};

/**
 * Cover extents [w, h, d]. Player stand eye 1.64, crouch eye 1.1, stand body 1.78.
 * Jump apex is tuning.jumpH (1.05). Capsule clears a lip at py+0.08, so jump-on
 * needs height under ~0.97 and walk:true so groundHeight will land you.
 */
export const COVER_SIZE: Record<CoverKind, [number, number, number]> = {
  crate: [0.5, 1.1, 0.5], // 1 studio cell (GRID); stand-peek (eye 1.64)
  jumpCrate: [2, 0.9, 2], // jump-on + rim peek (crouch eye 1.1 still clears)
  fullCrate: [2, 1.96, 2], // just over head top (~1.92); stand eye 1.64 cannot peek
  low: [2.4, 0.9, 0.7],
  high: [0.7, 2.1, 2.6],
  truck: [5.2, 1.4, 2.1],
  logs: [5.2, 1.98, 2.2], // felled trunks, stacked over head height
  cannon: [3, 1.15, 1.3], // crouch behind it, shoot over it
  rock: [2.4, 1.2, 1.9],
  boulder: [3.6, 2.5, 2.9],
  sandbags: [2.6, 1.02, 0.8],
  hedgehog: [1.2, 1.25, 1.2],
  tooth: [1.5, 1.3, 1.5],
  palm: [0.42, 5.2, 0.42],
};

/** Cover tops are standable. High is a wall you can still land on if you get up there. */
export const COVER_WALK: Record<CoverKind, boolean> = {
  crate: true,
  jumpCrate: true,
  fullCrate: true,
  low: true,
  high: true,
  truck: true,
  logs: true,
  cannon: true,
  rock: true,
  boulder: true,
  sandbags: true,
  hedgehog: true,
  tooth: true,
  palm: false,
};

export type ClimbDir = "+x" | "-x" | "+z" | "-z";

export type ClimbKind = "stairs" | "ladder";

export type ClimbSpec = {
  x: number;
  z: number;
  dir: ClimbDir;
  height?: number;
  width?: number;
  startY?: number;
  /** Default stairs. Ladder is a steep vertical climb against a wall. */
  kind?: ClimbKind;
};

/** Named XZ region for HUD / death / bot callouts. Smallest containing area wins. */
export type AreaSpec = {
  x: number;
  z: number;
  w: number;
  d: number;
  name: string;
};

export type SiteSpec = {
  id: Site["id"];
  call: string;
  name: string;
  x: number;
  z: number;
  y?: number;
  r?: number;
  /** Painted plantable pad. Defaults to a 6m square (r = 3). */
  w?: number;
  d?: number;
  /** Extra rects unioned with x/z/w/d. Omit for a single rectangle. */
  pads?: SitePad[];
};

export type LayoutSpec = {
  id: string;
  title: string;
  blurb: string;
  theme: ThemeId;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  wallH?: number;
  /** Outer walls that stand lower or higher than the rest. */
  wallHs?: Partial<Record<DoorWall, number>>;
  /** Ground and outer wall, where the theme's own will not do. */
  ground?: Surface;
  rim?: Surface;
  /** Close the wall above doorways instead of cutting it to the ceiling. */
  lintels?: boolean;
  /** Hanging lights, for rooms a lamp post does not fit in. */
  lights?: [number, number, number][];
  /** Rolling ground in place of the flat lot. Anything without a height of its own stands on it. */
  land?: LandSpec;
  buildings?: BuildingSpec[];
  slabs?: SlabSpec[];
  partitions?: PartitionSpec[];
  cover?: CoverSpec[];
  climbs?: ClimbSpec[];
  ramps?: RampSpec[];
  areas?: AreaSpec[];
  sites: SiteSpec[];
  plantSpawns: [number, number, number?][];
  watchSpawns: [number, number, number?][];
  routes: [number, number, number?][][];
  lamps?: [number, number][];
  trees?: [number, number][];
  /** Boxes to open, as x, z and height above the floor there. A map that has them is a battle royale map. */
  loot?: [number, number, number?][];
};

const THEMES: Record<
  ThemeId,
  { bg: number; fog: number; horizon: string; zenith: string; ground: "snow" | "asphalt" | "cobble" | "dirt"; wall: "brick" | "plaster" | "lime" }
> = {
  winter: { bg: 0xb4bcc4, fog: 0xb4bcc4, horizon: "#c8d0d6", zenith: "#5a6068", ground: "snow", wall: "brick" },
  harbor: { bg: 0x6e6a64, fog: 0x6a6560, horizon: "#7a746c", zenith: "#4a4844", ground: "asphalt", wall: "brick" },
  stone: { bg: 0x9aa094, fog: 0x8a8478, horizon: "#9aa094", zenith: "#6a6860", ground: "cobble", wall: "plaster" },
  dust: { bg: 0xc4a070, fog: 0xc4a882, horizon: "#c4a070", zenith: "#8a6238", ground: "dirt", wall: "lime" },
};

export function subtractRect(host: XzRect, hole: XzRect, min = HOLE_MIN): XzRect[] {
  const hx0 = host.x - host.w / 2;
  const hx1 = host.x + host.w / 2;
  const hz0 = host.z - host.d / 2;
  const hz1 = host.z + host.d / 2;
  const ox0 = Math.max(hx0, hole.x - hole.w / 2);
  const ox1 = Math.min(hx1, hole.x + hole.w / 2);
  const oz0 = Math.max(hz0, hole.z - hole.d / 2);
  const oz1 = Math.min(hz1, hole.z + hole.d / 2);
  if (ox1 <= ox0 || oz1 <= oz0) return [host];
  const out: XzRect[] = [];
  const push = (x0: number, x1: number, z0: number, z1: number) => {
    const w = x1 - x0;
    const d = z1 - z0;
    if (w >= min && d >= min) out.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w, d });
  };
  push(hx0, ox0, hz0, hz1);
  push(ox1, hx1, hz0, hz1);
  push(ox0, ox1, hz0, oz0);
  push(ox0, ox1, oz1, hz1);
  return out;
}

export function punchRects(host: XzRect, holes: XzRect[] | undefined, min = HOLE_MIN): XzRect[] {
  let rects: XzRect[] = [host];
  for (const hole of holes ?? []) {
    const next: XzRect[] = [];
    for (const r of rects) next.push(...subtractRect(r, hole, min));
    rects = next;
  }
  return rects;
}

export function intersectRect(a: XzRect, b: XzRect, min = HOLE_MIN): XzRect[] {
  const x0 = Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const x1 = Math.min(a.x + a.w / 2, b.x + b.w / 2);
  const z0 = Math.max(a.z - a.d / 2, b.z - b.d / 2);
  const z1 = Math.min(a.z + a.d / 2, b.z + b.d / 2);
  const w = x1 - x0;
  const d = z1 - z0;
  if (w < min || d < min) return [];
  return [{ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w, d }];
}

function spans(a: number, b: number, gaps: { c: number; w: number }[]) {
  let out: [number, number][] = [[Math.min(a, b), Math.max(a, b)]];
  for (const g of gaps) {
    const g0 = g.c - g.w / 2;
    const g1 = g.c + g.w / 2;
    const next: [number, number][] = [];
    for (const [s, e] of out) {
      if (g1 <= s || g0 >= e) {
        next.push([s, e]);
        continue;
      }
      if (g0 > s) next.push([s, g0]);
      if (g1 < e) next.push([g1, e]);
    }
    out = next;
  }
  return out.filter(([s, e]) => e - s > 0.24);
}

function wallAlongX(kit: Kit, z: number, x0: number, x1: number, y: number, h: number, mat: THREE.Material, gaps: { c: number; w: number }[]) {
  for (const [s, e] of spans(x0, x1, gaps)) {
    kit.box((s + e) / 2, y + h / 2, z, e - s, h, T, mat);
  }
}

function wallAlongZ(kit: Kit, x: number, z0: number, z1: number, y: number, h: number, mat: THREE.Material, gaps: { c: number; w: number }[]) {
  for (const [s, e] of spans(z0, z1, gaps)) {
    kit.box(x, y + h / 2, (s + e) / 2, T, h, e - s, mat);
  }
}

export const STOREY = 2.88;
export const STOREY_MIN = 1;
export const STOREY_MAX = 10;
/** Same-Y walk decks within this are treated as one surface. */
export const WALK_Y_EPS = 0.08;
/** Walk-deck thickness. Top is `y`, mesh sits `DECK_H` below. */
export const DECK_H = 0.16;
/** Underside of a doorway's lintel. */
const DOOR_HEAD = 2.35;
const WIN_SILL = 1.05;
const WIN_HEAD = 2.35;

export type WalkDeck = SlabSpec & { /** Building index that emitted this deck; skipped as an occluder. */ owner?: number };

/** Outer AABB including the wall thickness that sits on the footprint edge. */
export function buildingShell(b: BuildingSpec): XzRect {
  return { x: b.x, z: b.z, w: b.w + T, d: b.d + T };
}

/** True when `y` is inside the shell (not the floor the volume sits on). */
export function buildingOccupiesWalkY(b: BuildingSpec, y: number, wallH = 6.2) {
  const base = buildingBase(b);
  const roof = base + buildingHeight(b, wallH);
  return y > base + WALK_Y_EPS && y <= roof + WALK_Y_EPS;
}

export function buildingFloors(b: BuildingSpec) {
  return Math.max(STOREY_MIN, Math.min(STOREY_MAX, Math.round(b.floors ?? 1)));
}

export function buildingInterior(b: BuildingSpec): BuildingInterior {
  return b.interior === "empty" ? "empty" : "floors";
}

export function buildingHasDecks(b: BuildingSpec) {
  return buildingFloors(b) > 1 && buildingInterior(b) === "floors";
}

export function buildingHasRoof(b: BuildingSpec) {
  return b.roof !== false;
}

/** Walk height to stamp on this shell: roof lid, else the top interior deck / ground. */
export function buildingPlaceY(b: BuildingSpec, wallH = 6.2) {
  const base = buildingBase(b);
  if (buildingHasRoof(b)) return base + buildingHeight(b, wallH);
  if (buildingHasDecks(b)) return base + (buildingFloors(b) - 1) * STOREY;
  return base;
}

export function partitionFloors(p: PartitionSpec) {
  if (p.floors != null) return Math.max(STOREY_MIN, Math.min(STOREY_MAX, Math.round(p.floors)));
  return Math.max(STOREY_MIN, Math.min(STOREY_MAX, Math.round((p.h ?? STOREY) / STOREY)));
}

export function partitionHeight(p: PartitionSpec) {
  return p.h ?? partitionFloors(p) * STOREY;
}

/** Walkable lid unless `roof: false`. Inset so the walls stay a parapet. */
export function buildingRoof(b: BuildingSpec, wallH = 6.2): SlabSpec | null {
  if (!buildingHasRoof(b)) return null;
  const inner = buildingInner(b);
  return { ...inner, y: buildingBase(b) + buildingHeight(b, wallH), holes: b.holes };
}

/** Interior footprint, inset so a painted floor cannot glow on the walls. */
export function buildingInner(b: BuildingSpec): XzRect {
  return { x: b.x, z: b.z, w: Math.max(HOLE_MIN, b.w - T), d: Math.max(HOLE_MIN, b.d - T) };
}

/** Roof, plus interior decks when the shell is not hollow. */
export function buildingOwnsDeckAt(b: BuildingSpec, y: number, wallH = 6.2, yEps = WALK_Y_EPS) {
  const base = buildingBase(b);
  if (buildingHasRoof(b) && Math.abs(y - (base + buildingHeight(b, wallH))) <= yEps) return true;
  if (!buildingHasDecks(b)) return false;
  const floors = buildingFloors(b);
  for (let f = 1; f < floors; f++) {
    if (Math.abs(y - (base + f * STOREY)) <= yEps) return true;
  }
  return false;
}

/**
 * Later same-Y decks lose overlapping XZ. User floors lose earlier shells so they
 * cannot glow against walls. Hollow volumes keep a painted interior deck (Harbor Police).
 * Ground-level wood still cannot run through a house that already has decks.
 */
export function resolveWalkDecks(
  decks: WalkDeck[],
  buildings: BuildingSpec[] = [],
  wallH = 6.2,
  yEps = WALK_Y_EPS,
): SlabSpec[] {
  const out: SlabSpec[] = [];
  for (const deck of decks) {
    let pieces = punchRects({ x: deck.x, z: deck.z, w: deck.w, d: deck.d }, deck.holes);
    for (const prior of out) {
      if (Math.abs(prior.y - deck.y) > yEps) continue;
      pieces = pieces.flatMap((p) => subtractRect(p, prior));
    }
    const last = deck.owner === undefined ? buildings.length : deck.owner;
    for (let i = 0; i < last; i++) {
      const b = buildings[i]!;
      if (!buildingOccupiesWalkY(b, deck.y, wallH)) continue;
      const shell = buildingShell(b);
      if (buildingInterior(b) === "empty" && !buildingOwnsDeckAt(b, deck.y, wallH, yEps)) {
        const inner = buildingInner(b);
        const next: XzRect[] = [];
        for (const p of pieces) {
          next.push(...subtractRect(p, shell));
          next.push(...intersectRect(p, inner));
        }
        pieces = next;
        continue;
      }
      pieces = pieces.flatMap((p) => subtractRect(p, shell));
    }
    for (const p of pieces) out.push({ x: p.x, z: p.z, w: p.w, d: p.d, y: deck.y, ...(deck.h ? { h: deck.h } : {}), ...(deck.mat ? { mat: deck.mat } : {}) });
  }
  return out;
}

export function buildingHeight(b: BuildingSpec, wallH = 6.2) {
  const floors = buildingFloors(b);
  if (floors === 1) return b.h ?? wallH - 0.4;
  return floors * STOREY;
}

export function buildingBase(b: BuildingSpec) {
  return b.y ?? 0;
}

export function rampLow(r: RampSpec) {
  return r.y0 ?? 0;
}

export function rampRise(r: RampSpec) {
  const n = r.rise ?? RAMP_RISE;
  return Math.max(RAMP_STEP, Math.min(RAMP_RISE_MAX, n));
}

export function rampHigh(r: RampSpec) {
  return rampLow(r) + rampRise(r);
}

export function rampHeightAt(r: RampSpec, x: number, z: number) {
  if (Math.abs(x - r.x) > r.w / 2 + 1e-6 || Math.abs(z - r.z) > r.d / 2 + 1e-6) return null;
  const yLo = rampLow(r);
  const yHi = rampHigh(r);
  let t: number;
  if (r.dir === "n" || r.dir === "s") {
    t = r.d <= 1e-6 ? 0 : (z - (r.z - r.d / 2)) / r.d;
    if (r.dir === "s") t = 1 - t;
  } else {
    t = r.w <= 1e-6 ? 0 : (x - (r.x - r.w / 2)) / r.w;
    if (r.dir === "w") t = 1 - t;
  }
  return yLo + Math.max(0, Math.min(1, t)) * (yHi - yLo);
}

export function asLayoutSpec(raw: unknown): LayoutSpec | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as LayoutSpec;
  if (typeof s.id !== "string" || !s.bounds) return null;
  const b = s.bounds;
  if (![b.minX, b.maxX, b.minZ, b.maxZ].every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  if (!Array.isArray(s.sites) || !Array.isArray(s.plantSpawns) || !Array.isArray(s.watchSpawns)) return null;
  return s;
}

function alongOf(b: BuildingSpec, wall: DoorWall) {
  return wall === "n" || wall === "s" ? b.w : b.d;
}

function midOf(b: BuildingSpec, wall: DoorWall) {
  return wall === "n" || wall === "s" ? b.x : b.z;
}

function openingGaps(b: BuildingSpec, listed: WallOpening[] | undefined, wall: DoorWall, floor: number, fallbackW: number) {
  const along = alongOf(b, wall);
  const hits = (listed ?? []).filter((d) => d.wall === wall && (d.floor ?? 0) === floor);
  if (!hits.length) return [] as { c: number; w: number }[];
  const mid = midOf(b, wall);
  return hits.map((d) => ({
    c: mid + (d.at ?? 0),
    w: Math.min(along - 0.8, d.width ?? fallbackW),
  }));
}

function doorGaps(b: BuildingSpec, wall: DoorWall, floor: number) {
  return openingGaps(b, b.doors, wall, floor, 2.4);
}

function windowGaps(b: BuildingSpec, wall: DoorWall, floor: number) {
  return openingGaps(b, b.windows, wall, floor, 1.8);
}

export function facingCenter(b: BuildingSpec, cx: number, cz: number): DoorWall {
  const dx = cx - b.x;
  const dz = cz - b.z;
  if (Math.abs(dx) > Math.abs(dz)) return dx > 0 ? "e" : "w";
  return dz > 0 ? "n" : "s";
}

function wallBands(
  along: (y: number, h: number, gaps: { c: number; w: number }[]) => void,
  y0: number,
  h: number,
  doors: { c: number; w: number }[],
  windows: { c: number; w: number }[],
) {
  if (!windows.length) {
    along(y0, h, doors);
    return;
  }
  const sill = Math.min(WIN_SILL, h * 0.45);
  const head = Math.min(WIN_HEAD, Math.max(sill + 0.4, h * 0.82));
  if (sill > 0.2) along(y0, sill, doors);
  const midH = head - sill;
  if (midH > 0.2) along(y0 + sill, midH, [...doors, ...windows]);
  const topH = h - head;
  if (topH > 0.2) along(y0 + head, topH, doors);
}

/** Skip wall runs that sit on or cut through an earlier building so those faces cannot flash. */
export function priorWallGaps(b: BuildingSpec, wall: DoorWall, priors: BuildingSpec[], y0: number, h: number, wallH = 6.2) {
  const alongX = wall === "n" || wall === "s";
  const face = alongX ? (wall === "n" ? b.z + b.d / 2 : b.z - b.d / 2) : wall === "e" ? b.x + b.w / 2 : b.x - b.w / 2;
  const gaps: { c: number; w: number }[] = [];
  for (const p of priors) {
    const pb = buildingBase(p);
    const pr = pb + buildingHeight(p, wallH);
    if (y0 + h <= pb + 0.02 || y0 >= pr - 0.02) continue;
    const p0 = alongX ? p.z - p.d / 2 : p.x - p.w / 2;
    const p1 = alongX ? p.z + p.d / 2 : p.x + p.w / 2;
    const inside = face > p0 + T * 0.25 && face < p1 - T * 0.25;
    const onFace = Math.abs(face - p0) <= T * 0.6 || Math.abs(face - p1) <= T * 0.6;
    if (!inside && !onFace) continue;
    const a0 = alongX ? Math.max(b.x - b.w / 2, p.x - p.w / 2) : Math.max(b.z - b.d / 2, p.z - p.d / 2);
    const a1 = alongX ? Math.min(b.x + b.w / 2, p.x + p.w / 2) : Math.min(b.z + b.d / 2, p.z + p.d / 2);
    if (a1 - a0 > 0.12) gaps.push({ c: (a0 + a1) / 2, w: a1 - a0 });
  }
  return gaps;
}

function buildStorey(
  kit: Kit,
  b: BuildingSpec,
  h: number,
  mat: THREE.Material,
  y0: number,
  floor: number,
  stairWall?: DoorWall,
  priors: BuildingSpec[] = [],
  lintels = false,
) {
  const x0 = b.x - b.w / 2;
  const x1 = b.x + b.w / 2;
  const z0 = b.z - b.d / 2;
  const z1 = b.z + b.d / 2;
  const walls: DoorWall[] = ["n", "s", "e", "w"];
  for (const wall of walls) {
    const doors = [...doorGaps(b, wall, floor), ...priorWallGaps(b, wall, priors, y0, h)];
    if (floor > 0 && wall === stairWall) {
      const mid = midOf(b, wall);
      if (!doors.some((g) => Math.abs(g.c - mid) < 1.2)) doors.push({ c: mid, w: 2.4 });
    }
    const windows = windowGaps(b, wall, floor);
    const along =
      wall === "n" || wall === "s"
        ? (y: number, hh: number, gaps: { c: number; w: number }[]) =>
            wallAlongX(kit, wall === "n" ? z1 : z0, x0, x1, y, hh, mat, gaps)
        : (y: number, hh: number, gaps: { c: number; w: number }[]) =>
            wallAlongZ(kit, wall === "e" ? x1 : x0, z0, z1, y, hh, mat, gaps);
    wallBands(along, y0, h, doors, windows);
    if (!lintels || h - DOOR_HEAD < 0.15) continue;
    for (const g of doorGaps(b, wall, floor)) {
      const [y, hh, a, e] = [y0 + DOOR_HEAD, h - DOOR_HEAD, g.c - g.w / 2, g.c + g.w / 2];
      if (wall === "n" || wall === "s") wallAlongX(kit, wall === "n" ? z1 : z0, a, e, y, hh, mat, priorWallGaps(b, wall, priors, y0, h));
      else wallAlongZ(kit, wall === "e" ? x1 : x0, a, e, y, hh, mat, priorWallGaps(b, wall, priors, y0, h));
    }
  }
}

function coverMat(kit: Kit, kind: CoverKind, h: number) {
  if (kind === "low") return kit.mat("brick", 2, 0.6);
  if (kind === "high") return kit.mat("brick", 0.6, 2);
  if (kind === "rock" || kind === "boulder") return kit.mat("lime", 2, 1);
  if (kind === "sandbags") return kit.mat("sand", 2, 1);
  if (kind === "tooth") return kit.mat("plaster", 1, 1);
  if (kind === "truck" || kind === "cannon" || kind === "hedgehog") return kit.mat("metal", 4, 1.4);
  return kit.mat("wood", 1, h > 1.6 ? 2 : 1);
}

function coverAt(kit: Kit, c: CoverSpec) {
  const y0 = c.y ?? 0;
  const [sx, sy, sz] = COVER_SIZE[c.kind];
  const [w, d] = c.turn ? [sz, sx] : [sx, sz];
  if (c.kind === "truck") {
    kit.box(c.x, y0 + 0.7, c.z, 5.2, 1.4, 2.1, kit.mat("metal", 4, 1.4));
    kit.box(c.x - 1.6, y0 + 0.42, c.z, 0.7, 0.84, 0.7, kit.mat("metal", 0.6, 0.6));
    kit.box(c.x + 1.6, y0 + 0.42, c.z, 0.7, 0.84, 0.7, kit.mat("metal", 0.6, 0.6));
    return;
  }
  kit.box(c.x, y0 + sy / 2, c.z, w, sy, d, coverMat(kit, c.kind, sy), true, COVER_WALK[c.kind]);
}

function addRamp(kit: Kit, r: RampSpec, mat: THREE.Material) {
  const yLo = rampLow(r);
  const yHi = rampHigh(r);
  const hw = r.w / 2;
  const hd = r.d / 2;
  const yb = Math.min(yLo, yHi) - 0.08;
  const top = { sw: yLo, se: yLo, nw: yLo, ne: yLo };
  if (r.dir === "n") {
    top.nw = top.ne = yHi;
  } else if (r.dir === "s") {
    top.sw = top.se = yHi;
  } else if (r.dir === "e") {
    top.se = top.ne = yHi;
  } else {
    top.sw = top.nw = yHi;
  }
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array([
    -hw, yb, -hd, hw, yb, -hd, hw, yb, hd, -hw, yb, hd,
    -hw, top.sw, -hd, hw, top.se, -hd, hw, top.ne, hd, -hw, top.nw, hd,
  ]);
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex([
    4, 6, 5, 4, 7, 6,
    0, 1, 2, 0, 2, 3,
    0, 5, 1, 0, 4, 5,
    3, 6, 7, 3, 2, 6,
    0, 7, 4, 0, 3, 7,
    1, 6, 2, 1, 5, 6,
  ]);
  // Hard edges: shared corners would blend the slope into its sides.
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  const mesh = new THREE.Mesh(flat, mat);
  mesh.position.set(r.x, 0, r.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  kit.root.add(mesh);
  kit.shootables.push(mesh);
  const axis = r.dir === "e" || r.dir === "w" ? "x" : "z";
  kit.colliders.push({
    min: new THREE.Vector3(r.x - hw, yb, r.z - hd),
    max: new THREE.Vector3(r.x + hw, Math.max(yLo, yHi) + 0.02, r.z + hd),
    walk: true,
    shot: true,
    ramp: {
      axis,
      y0: axis === "x" ? (r.dir === "w" ? yHi : yLo) : r.dir === "s" ? yHi : yLo,
      y1: axis === "x" ? (r.dir === "w" ? yLo : yHi) : r.dir === "s" ? yLo : yHi,
    },
  });
}

export function layoutPlaceName(spec: LayoutSpec, x: number, z: number, _y = 0): string {
  let best: { name: string; area: number } | null = null;
  for (const a of spec.areas ?? []) {
    const name = a.name?.trim();
    if (!name) continue;
    if (Math.abs(x - a.x) > a.w / 2 || Math.abs(z - a.z) > a.d / 2) continue;
    const area = a.w * a.d;
    if (!best || area < best.area) best = { name, area };
  }
  if (best) return best.name;
  let siteName = spec.title;
  let d = Infinity;
  for (const s of spec.sites) {
    const n = Math.hypot(x - s.x, z - s.z);
    if (n < d) {
      d = n;
      siteName = n < 8 ? s.name : spec.title;
    }
  }
  return siteName;
}

/** Stand everything that has no height of its own on the ground. */
function standOn(spec: LayoutSpec, f: Field): LayoutSpec {
  const put = <T extends { x: number; z: number; y?: number }>(list: T[] | undefined, size: (o: T) => [number, number]) =>
    list?.map((o) => (o.y === undefined ? { ...o, y: footing(f, o.x, o.z, ...size(o)) } : o));
  const at = ([x, z, y]: [number, number, number?]): [number, number, number] => [x, z, y ?? fieldY(f, x, z)];
  return {
    ...spec,
    buildings: put(spec.buildings, (b) => [b.w, b.d]),
    partitions: put(spec.partitions, (p) => [p.w, p.d]),
    cover: put(spec.cover, (c) => {
      const [w, , d] = COVER_SIZE[c.kind];
      return c.turn ? [d, w] : [w, d];
    }),
    climbs: spec.climbs?.map((c) => (c.startY === undefined ? { ...c, startY: fieldY(f, c.x, c.z) } : c)),
    sites: put(spec.sites, () => [1, 1])!,
    plantSpawns: spec.plantSpawns.map(at),
    watchSpawns: spec.watchSpawns.map(at),
    routes: spec.routes.map((r) => r.map(at)),
  };
}

function addLand(kit: Kit, land: LandSpec, f: Field) {
  const top = f.h.reduce((a, y) => Math.max(a, y), 0);
  for (const [name, pos] of landFaces(land, f)) {
    const nor = new Float32Array(pos.length);
    for (let i = 0; i < pos.length; i += 3) nor.set(fieldShade(f, pos[i]!, pos[i + 2]!), i);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    const mesh = new THREE.Mesh(g, kit.mat(name as LandSpec["mat"], 20, 20));
    mesh.receiveShadow = true;
    kit.root.add(mesh);
    kit.shootables.push(mesh);
  }
  kit.colliders.push({
    min: new THREE.Vector3(f.x0, -2, f.z0),
    max: new THREE.Vector3(f.x0 + f.nx * f.cell, top + 0.01, f.z0 + f.nz * f.cell),
    walk: true,
    shot: true,
    land: f,
  });
}

export function compileLayout(scene: THREE.Scene, written: LayoutSpec, opts?: { clay?: boolean }): World {
  const field = written.land ? makeField(written.land, written.bounds) : null;
  const spec = field ? standOn(written, field) : written;
  const kit = makeKit(scene);
  const clay = !!opts?.clay;
  const theme = THEMES[spec.theme];
  const H = spec.wallH ?? 6.2;
  const { minX, maxX, minZ, maxZ } = spec.bounds;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const gw = maxX - minX;
  const gd = maxZ - minZ;

  if (clay) {
    const clayOf: Record<string, THREE.Material> = {
      plaster: new THREE.MeshLambertMaterial({ color: 0xc0bbb2 }),
      brick: new THREE.MeshLambertMaterial({ color: 0xa8a298 }),
      asphalt: new THREE.MeshLambertMaterial({ color: 0x8a8680 }),
      dirt: new THREE.MeshLambertMaterial({ color: 0x8e8a82 }),
      wood: new THREE.MeshLambertMaterial({ color: 0x9c968c }),
      metal: new THREE.MeshLambertMaterial({ color: 0x7a7874 }),
      sand: new THREE.MeshLambertMaterial({ color: 0xb0aaa0 }),
      snow: new THREE.MeshLambertMaterial({ color: 0xc8c4bc }),
      grass: new THREE.MeshLambertMaterial({ color: 0x8a867c }),
      leaf: new THREE.MeshLambertMaterial({ color: 0x8a867c }),
      cobble: new THREE.MeshLambertMaterial({ color: 0x929088 }),
      lime: new THREE.MeshLambertMaterial({ color: 0xb8b2a8 }),
    };
    kit.mat = (kind) => clayOf[kind] ?? clayOf.brick!;
    kit.gold.color.setHex(0xc8c0b0);
    kit.gold.emissive.setHex(0x222018);
    scene.background = new THREE.Color(0x5c5a56);
    scene.fog = new THREE.Fog(0x5c5a56, 70, 220);
  } else {
    scene.background = new THREE.Color(theme.bg);
    scene.fog = new THREE.Fog(theme.fog, 16, Math.max(42, Math.hypot(gw, gd) * 0.85));
    sky(scene, theme.horizon, theme.zenith, Math.max(110, Math.hypot(gw, gd) * 0.9 + 40));
  }
  scene.add(new THREE.HemisphereLight(clay ? 0xc4c0b8 : 0xc8c0b4, 0x3a3834, clay ? 0.95 : 0.9));
  const sun = new THREE.DirectionalLight(clay ? 0xddd8d0 : 0xe8e0d4, clay ? 0.85 : 0.7);
  sun.position.set(8, 48, -12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  const span = Math.max(52, Math.max(gw, gd) * 0.55 + 8);
  sun.shadow.camera.far = Math.max(120, Math.hypot(gw, gd) + 80);
  sun.shadow.camera.left = -span;
  sun.shadow.camera.right = span;
  sun.shadow.camera.top = span * 0.8;
  sun.shadow.camera.bottom = -span * 0.8;
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  const lot: XzRect = { x: cx, z: cz, w: gw + 6, d: gd + 6 };
  const rim = field ? null : kit.mat(spec.rim ?? theme.wall, 20, 6);
  const rimH = (w: DoorWall) => spec.wallHs?.[w] ?? H;
  if (rim) {
    wallAlongX(kit, maxZ, minX, maxX, 0, rimH("n"), rim, []);
    wallAlongX(kit, minZ, minX, maxX, 0, rimH("s"), rim, []);
    wallAlongZ(kit, maxX, minZ, maxZ, 0, rimH("e"), rim, []);
    wallAlongZ(kit, minX, minZ, maxZ, 0, rimH("w"), rim, []);
  }

  // A wall low enough to see over still has to keep people in.
  for (const [side, x, z, w, d] of [["n", cx, maxZ, gw, T], ["s", cx, minZ, gw, T], ["e", maxX, cz, T, gd], ["w", minX, cz, T, gd]] as const) {
    const h = field ? 0 : rimH(side);
    if (h >= 5.5) continue;
    kit.colliders.push({ min: new THREE.Vector3(x - w / 2, h, z - d / 2), max: new THREE.Vector3(x + w / 2, h + (field ? 30 : 8), z + d / 2), walk: false, shot: false });
  }

  const buildings = spec.buildings ?? [];
  const walkDecks: WalkDeck[] = [];
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i]!;
    const priors = buildings.slice(0, i);
    const mat = kit.mat(b.mat ?? theme.wall, b.w / 2, H / 2);
    const floors = buildingFloors(b);
    const y0 = buildingBase(b);
    const stairWall = floors > 1 ? b.stairs : undefined;
    if (floors === 1) {
      buildStorey(kit, b, (b.h ?? H - 0.4) - 0.08, mat, y0, 0, undefined, priors, spec.lintels);
    } else {
      for (let f = 0; f < floors; f++) {
        const fy = y0 + f * STOREY;
        buildStorey(kit, b, STOREY - 0.08, mat, fy, f, stairWall, priors, spec.lintels);
        if (f < floors - 1 && buildingHasDecks(b)) {
          walkDecks.push({
            x: b.x,
            z: b.z,
            w: Math.max(HOLE_MIN, b.w - T),
            d: Math.max(HOLE_MIN, b.d - T),
            y: fy + STOREY,
            owner: i,
          });
        }
      }
      if (stairWall) {
        const side = stairWall;
        const out = 1.1 + (side === "n" || side === "s" ? b.d / 2 : b.w / 2);
        const dir = side === "n" ? "-z" : side === "s" ? "+z" : side === "e" ? "-x" : "+x";
        const along = side === "n" || side === "s" ? "x" : "z";
        for (let flight = 0; flight < floors - 1; flight++) {
          const shift = (flight - (floors - 2) / 2) * 2.6;
          const sx = along === "x" ? b.x + shift : b.x + (side === "e" ? out : -out);
          const sz = along === "z" ? b.z + shift : b.z + (side === "n" ? out : -out);
          kit.climb(sx, sz, dir, 2.8, 2.2, y0 + flight * 2.8);
        }
      }
    }
    const roof = buildingRoof(b, H);
    if (roof) walkDecks.push({ ...roof, owner: i });
  }

  for (const s of spec.slabs ?? []) walkDecks.push(s);
  const resolved = resolveWalkDecks(walkDecks, buildings, H);
  const groundHoles = [
    ...resolved.filter((s) => s.y <= DECK_H + WALK_Y_EPS),
    ...(spec.ramps ?? []).filter((r) => rampLow(r) < 0.2).map((r) => ({ x: r.x, z: r.z, w: r.w, d: r.d })),
  ];
  if (field) addLand(kit, spec.land!, field);
  else for (const p of punchRects(lot, groundHoles)) {
    const gmat = kit.mat(spec.ground ?? theme.ground, p.w / 2, p.d / 2);
    gmat.polygonOffset = true;
    gmat.polygonOffsetFactor = 1;
    gmat.polygonOffsetUnits = 1;
    kit.box(p.x, -0.06, p.z, p.w, 0.12, p.d, gmat, true, true);
  }
  for (const r of spec.ramps ?? []) addRamp(kit, r, kit.mat(r.mat ?? spec.ground ?? theme.ground, r.w / 2, r.d / 2));
  for (const p of resolved) {
    const h = p.h ?? DECK_H;
    kit.box(p.x, p.y - h / 2, p.z, p.w, h, p.d, kit.mat(p.mat ?? "wood", p.w / 2, p.d / 2), true, true);
  }

  for (const p of spec.partitions ?? []) {
    const h = partitionHeight(p);
    const y0 = p.y ?? 0;
    kit.box(p.x, y0 + h / 2, p.z, p.w, h, p.d, kit.mat(p.mat ?? theme.wall, Math.max(p.w, p.d) / 2, h / 2));
  }

  for (const c of spec.cover ?? []) coverAt(kit, c);
  for (const c of spec.climbs ?? []) {
    if (c.kind === "ladder") {
      kit.ladder(c.x, c.z, c.dir, c.height ?? STOREY, c.width ?? 1.1, c.startY ?? 0);
    } else {
      kit.climb(c.x, c.z, c.dir, c.height ?? 2.8, c.width ?? 2.2, c.startY ?? 0);
    }
  }

  for (const s of spec.sites) {
    const pads = mergeSitePads(sitePads(s));
    const y = s.y ?? 0;
    const c = siteCentroid(pads);
    addSiteOutlinePads(kit.root, pads, y, clay ? 0.58 : 0.4);
    kit.siteMarker(kit.v(c.x, c.z, y + 1.85), s.call);
  }
  if (clay) {
    const plantMat = new THREE.MeshLambertMaterial({ color: 0xb88a78 });
    const watchMat = new THREE.MeshLambertMaterial({ color: 0x8a9098 });
    const lampMat = new THREE.MeshLambertMaterial({ color: 0x7a7874 });
    const treeMat = new THREE.MeshLambertMaterial({ color: 0x8a867c });
    for (const [x, z, y] of spec.plantSpawns) kit.box(x, (y ?? 0) + 0.12, z, 1.2, 0.24, 1.2, plantMat, false, true, false);
    for (const [x, z, y] of spec.watchSpawns) kit.box(x, (y ?? 0) + 0.12, z, 1.2, 0.24, 1.2, watchMat, false, true, false);
    for (const [x, z] of spec.lamps ?? []) kit.box(x, 1.6, z, 0.2, 3.2, 0.2, lampMat, false);
    for (const [x, z] of spec.trees ?? []) kit.box(x, 2, z, 1.8, 4, 1.8, treeMat, false);
  } else {
    for (const [x, z] of spec.lamps ?? spec.sites.map((s) => [s.x, s.z] as [number, number])) kit.lamp(x, z, undefined, field ? fieldY(field, x, z) : 0);
    for (const [x, z] of spec.trees ?? []) kit.tree(x, z, undefined, field ? fieldY(field, x, z) : 0);
    for (const [x, z, y] of spec.lights ?? []) {
      const light = new THREE.PointLight(0xffd09a, 10, 11, 1.6);
      light.position.set(x, y, z);
      kit.root.add(light);
    }
  }

  const plantSpawns = spec.plantSpawns.map(([x, z, y]) => kit.v(x, z, y));
  const watchSpawns = spec.watchSpawns.map(([x, z, y]) => kit.v(x, z, y));
  const waypoints = spec.routes.map((r) => r.map(([x, z, y]) => kit.v(x, z, y)));

  const world = finish(kit, {
    id: spec.id,
    title: spec.title,
    blurb: spec.blurb,
    plantSpawns,
    watchSpawns,
    waypoints,
    bounds: spec.bounds,
    sites: spec.sites.map((s) => {
      const pads = mergeSitePads(sitePads(s));
      const c = siteCentroid(pads);
      const b = siteBounds(pads);
      return {
        id: s.id,
        call: s.call,
        name: s.name,
        x: c.x,
        y: s.y ?? 0,
        z: c.z,
        r: s.r ?? Math.max(b.w, b.d) / 2,
        w: b.w,
        d: b.d,
        pads: pads.length > 1 ? pads : undefined,
      };
    }),
    placeName: (x, z, y) => layoutPlaceName(spec, x, z, y),
  });
  if (spec.land) world.margin = spec.land.margin;
  if (spec.loot) {
    // Searched for from just above the floor it was written for, so one indoors is not put on the roof.
    world.loot = spec.loot.map(([x, z, up]) => {
      const low = field ? fieldY(field, x, z) : 0;
      return { x, y: groundHeight(world.colliders, x, z, 0.2, low + (up ?? 0) + 0.3), z };
    });
    for (const q of world.loot) {
      const [w, h, d] = LOOT_BOX;
      world.colliders.push({ min: new THREE.Vector3(q.x - w / 2, q.y, q.z - d / 2), max: new THREE.Vector3(q.x + w / 2, q.y + h, q.z + d / 2), walk: true, shot: true, loot: true });
    }
  }
  return world;
}

/** Tight yard used to prove the compiler, not a rotation map. */
export const YARD_SPEC: LayoutSpec = {
  id: "yard",
  title: "Yard",
  blurb: "Open lot. Ember plants from the west road.",
  theme: "dust",
  bounds: { minX: -36, maxX: 36, minZ: -22, maxZ: 24 },
  buildings: [
    { x: -14, z: 10, w: 12, d: 10, floors: 2, doors: [{ wall: "s" }, { wall: "e" }], stairs: "s" },
    { x: 14, z: -8, w: 12, d: 10, floors: 1, doors: [{ wall: "n" }, { wall: "w" }] },
  ],
  cover: [
    { x: 0, z: 2, kind: "crate" },
    { x: 2, z: 4, kind: "jumpCrate" },
    { x: -2, z: 4, kind: "fullCrate" },
    { x: -4, z: -2, kind: "low" },
    { x: 5, z: 6, kind: "high" },
    { x: 0, z: -10, kind: "truck" },
  ],
  sites: [
    { id: "loft", call: "A", name: "Shed", x: -14, z: 8, w: 6, d: 6 },
    { id: "well", call: "B", name: "Lot", x: 14, z: -6, w: 6, d: 6 },
  ],
  plantSpawns: [
    [-30, 0],
    [-30, 4],
    [-32, 2],
    [-30, -4],
    [-32, 6],
  ],
  watchSpawns: [
    [30, 0],
    [30, 4],
    [32, 2],
    [30, -4],
    [32, 6],
  ],
  routes: [
    [[-30, 2], [-20, 2], [-14, 8]],
    [[-30, 2], [-8, -8], [14, -6]],
    [[30, 2], [20, 2], [14, -6]],
    [[30, 2], [8, 10], [-14, 8]],
    [[-14, 8], [0, 2], [14, -6]],
  ],
  lamps: [
    [-14, 8],
    [14, -6],
    [0, 2],
  ],
};
