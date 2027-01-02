import * as THREE from "three";
import { aabbRampY, type Aabb, hasLos, rayShot, rayWorld } from "./trace";

export type { Aabb };
export { aabbRampY, hasLos, rayShot, rayWorld };

export type SitePad = { x: number; z: number; w: number; d: number };

export type Site = {
  id: "loft" | "well";
  call: string;
  name: string;
  x: number;
  y: number;
  z: number;
  r: number;
  w?: number;
  d?: number;
  /** Union of painted rects. Omitted = one pad from x/z/w/d (or r). */
  pads?: SitePad[];
};

const SITE_CELL = 0.5;
const SITE_STROKE = 0.055;
const SITE_MARK = 2.6;

/** Painted plant pad. Missing w/d fall back to a square around r. */
export function siteExtent(s: { r?: number; w?: number; d?: number }) {
  const w = s.w ?? (s.r ?? 3) * 2;
  const d = s.d ?? (s.r ?? 3) * 2;
  return { w, d };
}

export function sitePads(s: { x: number; z: number; r?: number; w?: number; d?: number; pads?: SitePad[] }): SitePad[] {
  if (s.pads && s.pads.length) return s.pads;
  const { w, d } = siteExtent(s);
  return [{ x: s.x, z: s.z, w, d }];
}

export function inSitePad(p: SitePad, x: number, z: number) {
  return Math.abs(x - p.x) <= p.w / 2 && Math.abs(z - p.z) <= p.d / 2;
}

function cellKey(ix: number, iz: number) {
  return `${ix},${iz}`;
}

/** 0.5m cells covered by the union of pads. */
export function siteCellSet(pads: SitePad[]): Set<string> {
  const cells = new Set<string>();
  for (const p of pads) {
    const x0 = p.x - p.w / 2;
    const x1 = p.x + p.w / 2;
    const z0 = p.z - p.d / 2;
    const z1 = p.z + p.d / 2;
    const ix0 = Math.floor(x0 / SITE_CELL + 1e-6);
    const ix1 = Math.ceil(x1 / SITE_CELL - 1e-6);
    const iz0 = Math.floor(z0 / SITE_CELL + 1e-6);
    const iz1 = Math.ceil(z1 / SITE_CELL - 1e-6);
    for (let ix = ix0; ix < ix1; ix++) {
      for (let iz = iz0; iz < iz1; iz++) {
        const cx = (ix + 0.5) * SITE_CELL;
        const cz = (iz + 0.5) * SITE_CELL;
        if (Math.abs(cx - p.x) <= p.w / 2 + 1e-6 && Math.abs(cz - p.z) <= p.d / 2 + 1e-6) cells.add(cellKey(ix, iz));
      }
    }
  }
  return cells;
}

/** Greedy rects covering the same cells, so an L is two pads not a bounding square. */
export function mergeSitePads(pads: SitePad[]): SitePad[] {
  const set = siteCellSet(pads);
  const out: SitePad[] = [];
  const has = (ix: number, iz: number) => set.has(cellKey(ix, iz));
  while (set.size) {
    let ix = 0;
    let iz = 0;
    let first = true;
    for (const k of set) {
      const [cx, cz] = k.split(",").map(Number) as [number, number];
      if (first || cz < iz || (cz === iz && cx < ix)) {
        ix = cx;
        iz = cz;
        first = false;
      }
    }
    let w = 1;
    while (has(ix + w, iz)) w++;
    let d = 1;
    grow: while (true) {
      for (let dx = 0; dx < w; dx++) if (!has(ix + dx, iz + d)) break grow;
      d++;
    }
    for (let dz = 0; dz < d; dz++) {
      for (let dx = 0; dx < w; dx++) set.delete(cellKey(ix + dx, iz + dz));
    }
    out.push({
      x: (ix + w / 2) * SITE_CELL,
      z: (iz + d / 2) * SITE_CELL,
      w: w * SITE_CELL,
      d: d * SITE_CELL,
    });
  }
  return out;
}

export function siteCentroid(pads: SitePad[]) {
  let area = 0;
  let x = 0;
  let z = 0;
  for (const p of pads) {
    const a = p.w * p.d;
    area += a;
    x += p.x * a;
    z += p.z * a;
  }
  return area > 0 ? { x: x / area, z: z / area } : { x: pads[0]?.x ?? 0, z: pads[0]?.z ?? 0 };
}

export function siteBounds(pads: SitePad[]): SitePad {
  if (!pads.length) return { x: 0, z: 0, w: 0, d: 0 };
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const p of pads) {
    x0 = Math.min(x0, p.x - p.w / 2);
    x1 = Math.max(x1, p.x + p.w / 2);
    z0 = Math.min(z0, p.z - p.d / 2);
    z1 = Math.max(z1, p.z + p.d / 2);
  }
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
}

export function writeSitePads<T extends { x: number; z: number; w?: number; d?: number; pads?: SitePad[] }>(s: T, pads: SitePad[]): T {
  const merged = mergeSitePads(pads);
  const c = siteCentroid(merged);
  const b = siteBounds(merged);
  s.x = c.x;
  s.z = c.z;
  s.w = b.w;
  s.d = b.d;
  if (merged.length <= 1) delete s.pads;
  else s.pads = merged;
  return s;
}

/** Outer gold edges of a union of axis-aligned pads (0.5m cells). */
export function siteOutlineEdges(pads: SitePad[]): { x: number; z: number; sx: number; sz: number }[] {
  const cells = siteCellSet(pads);
  const hAt = new Map<string, number[]>();
  const vAt = new Map<string, number[]>();
  const add = (map: Map<string, number[]>, k: string, n: number) => {
    const a = map.get(k);
    if (a) a.push(n);
    else map.set(k, [n]);
  };
  for (const k of cells) {
    const [ix, iz] = k.split(",").map(Number) as [number, number];
    if (!cells.has(cellKey(ix, iz + 1))) add(hAt, `${iz + 1}`, ix);
    if (!cells.has(cellKey(ix, iz - 1))) add(hAt, `${iz}`, ix);
    if (!cells.has(cellKey(ix + 1, iz))) add(vAt, `${ix + 1}`, iz);
    if (!cells.has(cellKey(ix - 1, iz))) add(vAt, `${ix}`, iz);
  }
  const merge = (idxs: number[]) => {
    idxs.sort((a, b) => a - b);
    const runs: [number, number][] = [];
    for (const i of idxs) {
      const last = runs[runs.length - 1];
      if (last && i === last[1]) last[1] = i + 1;
      else runs.push([i, i + 1]);
    }
    return runs;
  };
  const edges: { x: number; z: number; sx: number; sz: number }[] = [];
  for (const [k, idxs] of hAt) {
    const z = Number(k) * SITE_CELL;
    for (const [a, b] of merge(idxs)) {
      const x0 = a * SITE_CELL;
      const x1 = b * SITE_CELL;
      edges.push({ x: (x0 + x1) / 2, z, sx: x1 - x0, sz: SITE_STROKE });
    }
  }
  for (const [k, idxs] of vAt) {
    const x = Number(k) * SITE_CELL;
    for (const [a, b] of merge(idxs)) {
      const z0 = a * SITE_CELL;
      const z1 = b * SITE_CELL;
      edges.push({ x, z: (z0 + z1) / 2, sx: SITE_STROKE, sz: z1 - z0 });
    }
  }
  return edges;
}

/** Thin gold frame on the plantable pad. Not a filled slab. Follows the union of pads. */
export function addSiteOutlinePads(parent: THREE.Object3D, pads: SitePad[], y: number, opacity = 0.4) {
  if (!pads.length) return;
  const mat = new THREE.MeshBasicMaterial({
    color: 0xd4b45a,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const h = 0.02;
  const lift = y + 0.028;
  for (const e of siteOutlineEdges(pads)) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(e.sx, h, e.sz), mat);
    m.position.set(e.x, lift, e.z);
    m.renderOrder = 2;
    parent.add(m);
  }
}

export function addSiteOutline(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  opacity = 0.4,
) {
  addSiteOutlinePads(parent, [{ x, z, w, d }], y, opacity);
}

export function addSiteMarker(parent: THREE.Object3D, pos: THREE.Vector3, letter: string) {
  if (typeof document === "undefined") {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(SITE_MARK, SITE_MARK),
      new THREE.MeshBasicMaterial({ color: 0xe8d9a8, side: THREE.DoubleSide }),
    );
    mesh.position.copy(pos);
    parent.add(mesh);
    return;
  }
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.strokeStyle = "rgba(216, 180, 90, 0.78)";
  g.lineWidth = 7;
  g.beginPath();
  g.arc(128, 128, 114, 0, Math.PI * 2);
  g.stroke();
  g.font = "bold 148px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 10;
  g.strokeStyle = "rgba(16, 17, 12, 0.42)";
  g.strokeText(letter, 128, 140);
  g.fillStyle = "#efe2b4";
  g.fillText(letter, 128, 140);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
  sprite.position.copy(pos);
  sprite.scale.set(SITE_MARK, SITE_MARK, 1);
  parent.add(sprite);
}

export type World = {
  id?: string;
  title?: string;
  blurb?: string;
  root?: THREE.Group;
  colliders: Aabb[];
  shootables: THREE.Object3D[];
  playerSpawn: THREE.Vector3;
  plantSpawns: THREE.Vector3[];
  watchSpawns: THREE.Vector3[];
  botSpawns: THREE.Vector3[];
  waypoints: THREE.Vector3[][];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  sites: Site[];
  placeName?: (x: number, z: number, y?: number) => string;
  /** How far the ground goes on past the bounds. */
  margin?: number;
  /** Boxes to open, standing on the floor. Only battle royale maps have any. */
  loot?: { x: number; y: number; z: number }[];
};

/** Width, height and depth of a loot box. */
export const LOOT_BOX: [number, number, number] = [1.1, 0.62, 0.7];



/** Max height you can step onto. Stair treads are shorter than this. */
export const STEP_UP = 0.52;
/** Thin walk volumes are floors and stair treads, not walls. */
const WALK_SLAB = 0.4;

function blocksXZ(b: Aabb, x: number, z: number, y0: number, y1: number) {
  // Ground lifts you; it never pushes you sideways. Maps keep it gentle enough to walk.
  if (b.land) return false;
  if (y1 < b.min.y || y0 > b.max.y) return false;
  if (b.ramp) {
    const ySurf = aabbRampY(b, x, z);
    if (y1 <= ySurf - 0.02) return true;
    if (y0 < ySurf - 0.45 && y1 > ySurf) return true;
    return false;
  }
  if (b.walk && y0 >= b.max.y - 0.06) return false;
  if (b.walk && b.max.y - b.min.y <= WALK_SLAB) return false;
  return true;
}

export function collideXZ(colliders: Aabb[], x: number, z: number, radius: number, y0: number, y1: number) {
  let cx = x;
  let cz = z;
  for (let pass = 0; pass < 4; pass++) {
    for (const b of colliders) {
      if (!blocksXZ(b, cx, cz, y0, y1)) continue;
      const closestX = Math.max(b.min.x, Math.min(cx, b.max.x));
      const closestZ = Math.max(b.min.z, Math.min(cz, b.max.z));
      let dx = cx - closestX;
      let dz = cz - closestZ;
      if (dx === 0 && dz === 0) {
        const left = cx - b.min.x + radius;
        const right = b.max.x - cx + radius;
        const down = cz - b.min.z + radius;
        const up = b.max.z - cz + radius;
        const m = Math.min(left, right, down, up);
        if (m === left) cx = b.min.x - radius;
        else if (m === right) cx = b.max.x + radius;
        else if (m === down) cz = b.min.z - radius;
        else cz = b.max.z + radius;
        continue;
      }
      const dist = Math.hypot(dx, dz);
      if (dist < radius && dist > 0) {
        const n = radius / dist;
        cx = closestX + dx * n;
        cz = closestZ + dz * n;
      }
    }
  }
  return { x: cx, z: cz };
}

export function groundHeight(colliders: Aabb[], x: number, z: number, radius: number, fromY: number) {
  let on = -Infinity;
  let below = -Infinity;
  for (const b of colliders) {
    if (!b.walk) continue;
    if (x + radius < b.min.x || x - radius > b.max.x || z + radius < b.min.z || z - radius > b.max.z)
      continue;
    const top = aabbRampY(b, x, z);
    // Nobody is ever under the ground.
    if (b.land && top > fromY) {
      on = Math.max(on, top);
      continue;
    }
    if (top <= fromY + STEP_UP && top > fromY - 0.28) on = Math.max(on, top);
    else if (top < fromY - 0.28) below = Math.max(below, top);
  }
  if (on > -Infinity) return on;
  if (below > -Infinity) return below;
  return 0;
}

/** Stairs rise about twice as fast as they run, so feet have to find the next tread this often. */
const STRIDE = 0.12;

/**
 * Walk one frame's distance. A slow frame covers several treads at once; taken in one go the
 * feet fall behind the flight and drop through it, so on the ground a long move is cut up.
 * `y` is higher than it was only if the move climbed.
 */
export function walkMove(
  colliders: Aabb[],
  from: { x: number; y: number; z: number },
  dx: number,
  dz: number,
  radius: number,
  height: number,
  onGround: boolean,
) {
  let { x, y, z } = from;
  const hops = onGround ? Math.max(1, Math.ceil(Math.hypot(dx, dz) / STRIDE)) : 1;
  for (let i = 0; i < hops; i++) {
    if (i > 0) y = Math.max(y, groundHeight(colliders, x, z, radius, y));
    const n = collideXZ(colliders, x + dx / hops, z + dz / hops, radius, y + 0.08, y + height);
    x = n.x;
    z = n.z;
  }
  return { x, y, z };
}

export function inSite(world: World, id: Site["id"], x: number, z: number, y: number) {
  const s = world.sites.find((site) => site.id === id);
  if (!s) return false;
  if (Math.abs(y - s.y) >= 1.8) return false;
  return sitePads(s).some((pad) => inSitePad(pad, x, z));
}

/** Face the map middle from a spawn so planters/watchers look inward. */
export function spawnYaw(spawn: THREE.Vector3, world: World) {
  const cx = (world.bounds.minX + world.bounds.maxX) * 0.5;
  const cz = (world.bounds.minZ + world.bounds.maxZ) * 0.5;
  const mid = Math.atan2(-(cx - spawn.x), -(cz - spawn.z));
  // Toward the middle, but down the street rather than into the wall beside it.
  const eye = new THREE.Vector3(spawn.x, spawn.y + 1.6, spawn.z);
  let best = mid;
  let most = -1e9;
  for (let i = -7; i <= 7; i++) {
    const yaw = mid + i * 0.2;
    let open = 0;
    for (const side of [-0.12, 0, 0.12]) {
      const a = yaw + side;
      open += Math.min(24, rayShot(eye, new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)), 24, world.colliders)?.dist ?? 24) / 3;
    }
    const score = open - Math.abs(i) * 1.1;
    if (score > most) {
      most = score;
      best = yaw;
    }
  }
  return best;
}
