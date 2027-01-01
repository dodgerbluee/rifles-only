import { paintedSky } from "./illustration";
import * as THREE from "three";
import { makeTextures, surf, type TexPack } from "./textures";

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
};

const T = 0.32;

export function buildWorld(scene: THREE.Scene): World {
  const tex = makeTextures();
  const colliders: Aabb[] = [];
  const shootables: THREE.Object3D[] = [];

  scene.background = new THREE.Color(0xb4bcc4);
  scene.fog = new THREE.Fog(0xb4bcc4, 14, 42);
  addSky(scene);

  scene.add(new THREE.HemisphereLight(0xc8d0d6, 0x5a5e62, 0.95));
  const sun = new THREE.DirectionalLight(0xe8eef2, 1.15);
  sun.position.set(-8, 42, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 120;
  sun.shadow.camera.left = -52;
  sun.shadow.camera.right = 52;
  sun.shadow.camera.top = 42;
  sun.shadow.camera.bottom = -42;
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  const iceLamp = new THREE.PointLight(0xffc27a, 18, 14, 1.5);
  iceLamp.position.set(-9, 5.1, 20.5);
  scene.add(iceLamp);
  const slipLamp = new THREE.PointLight(0x9ec4d4, 16, 12, 1.4);
  slipLamp.position.set(10, 2.6, -16);
  scene.add(slipLamp);
  const emberLamp = new THREE.PointLight(0xffd09a, 14, 12, 1.6);
  emberLamp.position.set(-38, 3.4, 10);
  scene.add(emberLamp);
  const stoneLamp = new THREE.PointLight(0xffd09a, 14, 12, 1.6);
  stoneLamp.position.set(38, 3.4, 10);
  scene.add(stoneLamp);

  const box = (
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    mat: THREE.Material,
    collide = true,
    walk = false,
    shot = true,
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (shot) shootables.push(mesh);
    if (collide) {
      colliders.push({
        min: new THREE.Vector3(x - sx / 2, y - sy / 2, z - sz / 2),
        max: new THREE.Vector3(x + sx / 2, y + sy / 2, z + sz / 2),
        walk,
        shot,
      });
    }
    return mesh;
  };

  const mat = (kind: keyof TexPack, a: number, b: number, r = 0.92, m = 0.04) =>
    surf(tex[kind], a, b, r, m);

  buildWharf(box, mat, scene, tex);

  addSiteMarker(scene, new THREE.Vector3(-9, 5.9, 20.5), "A");
  addSiteMarker(scene, new THREE.Vector3(-10, 3.15, 11.15), "A");
  addSiteMarker(scene, new THREE.Vector3(10, 3.35, -16), "B");
  addSiteMarker(scene, new THREE.Vector3(10, 3.1, -9.6), "B");

  const plantSpawns = [v(-38, 6), v(-38, 8), v(-38, 10), v(-36, 7), v(-36, 9)];
  const watchSpawns = [v(38, 2), v(38, 4), v(38, 5.5), v(36, 3), v(36, 5)];

  return {
    id: "wharf",
    title: "Wharf",
    blurb: "Winter dockyard. Plant the Wire at A or B.",
    colliders,
    shootables,
    playerSpawn: plantSpawns[2]!,
    plantSpawns,
    watchSpawns,
    botSpawns: [...plantSpawns, ...watchSpawns],
    waypoints: wharfWays(),
    bounds: { minX: -44.5, maxX: 44.5, minZ: -24.5, maxZ: 32.5 },
    sites: [
      { id: "loft", call: "A", name: "Ice", x: -9, y: 3.35, z: 20.5, r: 3.0, w: 6, d: 6 },
      { id: "well", call: "B", name: "Slip", x: 10, y: 0.12, z: -16, r: 3.2, w: 6.4, d: 6.4 },
    ],
  };
}

function v(x: number, z: number, y = 0) {
  return new THREE.Vector3(x, y, z);
}

function wharfWays() {
  return [
    [v(-34, 6), v(-28, 14), v(-24, 18), v(-14, 18, 3.35), v(-9, 20.5, 3.35)],
    [v(-34, 4), v(-20, -4), v(-8, -8), v(4, -12), v(10, -16)],
    [v(34, 4), v(14, 4), v(12, 13), v(-2, 13), v(-9, 20.5, 3.35)],
    [v(34, 4), v(24, 0), v(14, -6), v(10, -14), v(10, -16)],
    [v(-22, 4), v(-8, 6), v(2, 8), v(12, 8), v(20, 8)],
    [v(-16, 2), v(-8, -4), v(2, -8), v(12, -10)],
    [v(8, 16, 3.35), v(-2, 16, 3.35), v(-9, 20.5, 3.35)],
    [v(22, 0), v(16, -4), v(12, -8), v(10, -14)],
  ];
}

function buildWharf(box: BoxFn, mat: MatFn, scene: THREE.Scene, tex: TexPack) {
  const H = 6.4;
  const snow = mat("snow", 40, 28, 0.96, 0.02);
  const water = new THREE.MeshStandardMaterial({
    color: 0x4a5860,
    roughness: 0.28,
    metalness: 0.38,
  });
  box(0, -0.06, 4, 89.2, 0.12, 57.2, snow, true, true);
  box(0, 0.01, 4, 4.4, 0.04, 36, mat("asphalt", 3, 16), false);
  const drink = new THREE.Mesh(new THREE.BoxGeometry(92, 0.2, 14), water);
  drink.position.set(0, -0.7, -31);
  drink.receiveShadow = true;
  scene.add(drink);

  box(0, H / 2, 32.35, 90, H, 0.5, mat("brick", 28, 6));
  box(0, 1.6, -24.25, 90, 3.2, 0.5, mat("brick", 28, 3));
  box(-44.35, H / 2, 4, 0.5, H, 57.5, mat("brick", 22, 6));
  box(44.35, H / 2, 4, 0.5, H, 57.5, mat("brick", 22, 6));

  box(-36, 3.7, 27.2, 15.5, 7.4, 9.2, mat("brick", 12, 6));
  box(36, 3.7, 27.2, 15.5, 7.4, 9.2, mat("brick", 12, 6));
  box(12, 3.9, 29.6, 18, 7.8, 5.2, mat("brick", 14, 6));
  box(-12, 3.4, 29.8, 10, 6.8, 4.6, mat("brick", 8, 5));

  buildEmberDock(box, mat);
  buildStoneDock(box, mat);
  buildIce(box, mat, scene);
  buildSlip(box, mat, scene);
  buildBoatShed(box, mat);
  buildNetShed(box, mat);
  buildMidCover(box, mat);

  const piles: [number, number][] = [
    [-24, 10],
    [-22, 16.2],
    [-20, 8],
    [-16, 6],
    [-14, 9.5],
    [-8, 6.5],
    [-4, 8],
    [0, 4.5],
    [3, 7],
    [6, 2],
    [8, -4],
    [12, -8],
    [16, 2],
    [18, 6],
    [22, 4.2],
    [20, -2],
    [14, -13],
    [6, -11],
    [-4, -6],
    [-12, -4],
    [-18, 0.5],
    [2, 14],
    [-6, 16],
    [22, 10],
    [8, 10],
    [-26, 16],
    [4, -2],
    [26, 0],
    [-8, -10],
    [18, -12],
  ];
  for (const [x, z] of piles) cratePile(box, mat, x, z);

  truck(box, mat, -6, -6, true);
  truck(box, mat, 14, 4, false);
  truck(box, mat, -20, 4, true);

  barrel(scene, tex, -10, -8);
  barrel(scene, tex, -9.4, -8.2);
  barrel(scene, tex, 8, -4);
  barrel(scene, tex, 18, -6);
  barrel(scene, tex, -15, 8);
  barrel(scene, tex, 4, 12);
  barrel(scene, tex, 22, 8);
  barrel(scene, tex, -22, 12);
  barrel(scene, tex, 6, -14);
  barrel(scene, tex, -4, 2);

  lamp(scene, -28, 10);
  lamp(scene, -18, 12);
  lamp(scene, -8, 4);
  lamp(scene, 6, 10);
  lamp(scene, 18, 6);
  lamp(scene, 28, 8);
  lamp(scene, 8, -8);
  lamp(scene, -12, -6);
  lamp(scene, 22, -4);
  lamp(scene, -32, 14);
}

function buildEmberDock(box: BoxFn, mat: MatFn) {
  // Open west yard: cover north/south of a wide walk-out, no boxed spawn.
  box(-30, 3.2, 16.65, 4.4, 6.4, 4.3, mat("brick", 4, 6));
  box(-30, 3.2, -4.2, 4.4, 6.4, 8.5, mat("brick", 4, 6));
  box(-28, 3.2, -8.4, 8.2, 6.4, 0.5, mat("brick", 7, 6));
  box(-32.2, 0.55, 14.4, 1.6, 1.1, 1.4, mat("wood", 1.4, 1), true, true);
  box(-32.2, 0.5, 0.9, 1.3, 1.0, 1.1, mat("wood", 1.2, 0.9), true, true);
}

function buildStoneDock(box: BoxFn, mat: MatFn) {
  box(30, 3.2, 16.65, 4.4, 6.4, 4.3, mat("brick", 4, 6));
  box(30, 3.2, -4.2, 4.4, 6.4, 8.5, mat("brick", 4, 6));
  box(28, 3.2, -8.4, 8.2, 6.4, 0.5, mat("brick", 7, 6));
  box(32.2, 0.55, 14.4, 1.6, 1.1, 1.4, mat("wood", 1.4, 1), true, true);
  box(32.2, 0.5, 0.9, 1.3, 1.0, 1.1, mat("wood", 1.2, 0.9), true, true);
}

function buildIce(box: BoxFn, mat: MatFn, scene: THREE.Scene) {
  const h = 6.2;
  wallZ(box, mat, -18, 12, 25, h, [{ z0: 17.2, z1: 18.9, y0: 0, y1: 2.15 }]);
  wallZ(box, mat, 0, 12, 25, h, [
    { z0: 17.2, z1: 18.9, y0: 0, y1: 2.15 },
    { z0: 17.4, z1: 19.2, y0: 3.5, y1: 5.15 },
  ]);
  wallX(box, mat, 12, -18, 0, h, [
    { x0: -14.2, x1: -12.4, y0: 0, y1: 2.15 },
    { x0: -7.2, x1: -5.4, y0: 0, y1: 2.15 },
    { x0: -15.6, x1: -13.4, y0: 3.5, y1: 5.15 },
    { x0: -8.6, x1: -6.4, y0: 3.5, y1: 5.15 },
  ]);
  wallX(box, mat, 25, -18, 0, h, []);
  box(-9, 3.28, 21.3, 17.6, 0.16, 7.4, mat("wood", 14, 8, 0.8, 0.02), true, true);
  box(-14.7, 3.28, 16.55, 6.4, 0.16, 2.1, mat("wood", 5, 2, 0.8, 0.02), true, true);
  box(-4.9, 3.28, 16.55, 9.6, 0.16, 2.1, mat("wood", 8, 2, 0.8, 0.02), true, true);
  box(-9, 6.22, 18.5, 18.2, 0.14, 13.4, mat("metal", 14, 10, 0.62, 0.22), false);
  box(-14.4, 4.15, 19.2, 0.1, 1.6, 6.4, mat("metal", 0.4, 5, 0.45, 0.5), false);
  box(-3.6, 4.15, 19.2, 0.1, 1.6, 6.4, mat("metal", 0.4, 5, 0.45, 0.5), false);
  box(-9, 4.85, 20.5, 11.2, 0.08, 0.1, mat("metal", 8, 0.3, 0.45, 0.5), false);
  addSiteOutline(scene, -9, 3.35, 20.5, 6, 6);
  box(-12.2, 3.85, 22.4, 1.2, 1.0, 1.1, mat("wood", 1, 0.9), true, true);
  box(-5.6, 3.85, 18.2, 1.3, 1.0, 1.05, mat("wood", 1, 0.9), true, true);
  stairs(box, mat, -10.6, 13.15, "+z", 8, 0.42, 0.52, 1.7, 0);
}

function buildSlip(box: BoxFn, mat: MatFn, scene: THREE.Scene) {
  box(10, 4.15, -16, 16.4, 2.6, 9.2, mat("metal", 12, 8, 0.5, 0.4));
  box(2.4, 1.5, -16, 0.35, 3.0, 8.6, mat("wood", 0.5, 3));
  box(17.6, 1.5, -16, 0.35, 3.0, 8.6, mat("wood", 0.5, 3));
  box(10, 1.5, -20.4, 15.4, 3.0, 0.35, mat("wood", 12, 3));
  box(4, 0.45, -14.2, 1.5, 0.9, 1.3, mat("wood", 1.2, 0.8), true, true);
  box(16, 0.45, -14.4, 1.5, 0.9, 1.3, mat("wood", 1.2, 0.8), true, true);
  box(4.2, 0.45, -17.8, 1.4, 0.9, 1.2, mat("wood", 1.2, 0.8), true, true);
  box(15.8, 0.45, -17.6, 1.4, 0.9, 1.2, mat("wood", 1.2, 0.8), true, true);
  addSiteOutline(scene, 10, 0.12, -16, 6.4, 6.4);
  box(10, 0.02, -12, 8, 0.05, 4.5, mat("wood", 6, 4), true, true);
}

function buildBoatShed(box: BoxFn, mat: MatFn) {
  const h = 6.1;
  wallZ(box, mat, 16, 6.5, 18, h, [{ z0: 10.2, z1: 12.0, y0: 0, y1: 2.15 }]);
  wallZ(box, mat, 27.4, 6.5, 18, h, [{ z0: 10.2, z1: 12.0, y0: 0, y1: 2.15 }]);
  wallX(box, mat, 6.5, 16, 27.4, h, [{ x0: 20.2, x1: 22.0, y0: 0, y1: 2.15 }]);
  wallX(box, mat, 18, 16, 27.4, h, []);
  box(21.7, 3.28, 14.8, 11.0, 0.16, 6.4, mat("wood", 10, 6, 0.8, 0.02), true, true);
  box(23.25, 3.28, 9.6, 7.9, 0.16, 4.0, mat("wood", 6, 3, 0.8, 0.02), true, true);
  box(21.7, 6.15, 12.25, 11.6, 0.14, 11.7, mat("metal", 10, 8, 0.6, 0.25), false);
  stairs(box, mat, 18.4, 7.4, "+z", 8, 0.42, 0.52, 1.6, 0);
  box(24.2, 3.85, 14.2, 1.25, 1.0, 1.1, mat("wood", 1, 0.9), true, true);
}

function buildNetShed(box: BoxFn, mat: MatFn) {
  const h = 3.25;
  wallZ(box, mat, -26, -9, 1, h, [{ z0: -5.0, z1: -3.3, y0: 0, y1: 2.1 }], "wood");
  wallZ(box, mat, -16, -9, 1, h, [{ z0: -5.0, z1: -3.3, y0: 0, y1: 2.1 }], "wood");
  wallX(box, mat, -9, -26, -16, h, [{ x0: -22.0, x1: -20.2, y0: 0, y1: 2.1 }], "wood");
  wallX(box, mat, 1, -26, -16, h, [], "wood");
  box(-21, 3.32, -4, 10.4, 0.16, 10.4, mat("wood", 8, 8, 0.8, 0.02), true, true);
  box(-19, 0.5, -4, 1.4, 1.0, 1.2, mat("wood", 1.2, 0.9), true, true);
}

function buildMidCover(box: BoxFn, mat: MatFn) {
  box(6, 1.65, 10.4, 8.2, 3.3, 1.15, mat("brick", 7, 3));
  box(2.2, 1.65, 7.6, 1.15, 3.3, 6.6, mat("brick", 5, 3));
  box(-22, 1.7, 8.4, 4.2, 3.4, 3.6, mat("brick", 4, 3));
}

function cratePile(box: BoxFn, mat: MatFn, x: number, z: number) {
  box(x, 0.5, z, 1.15, 1.0, 1.05, mat("wood", 1.1, 0.9), true, true);
  box(x + 1.12, 0.48, z + 0.18, 1.05, 0.96, 0.95, mat("wood", 1, 0.85), true, true);
  box(x + 0.45, 1.42, z + 0.08, 0.95, 0.82, 0.9, mat("wood", 0.9, 0.7), true, true);
}

function truck(box: BoxFn, mat: MatFn, x: number, z: number, alongX: boolean) {
  const metal = mat("metal", 5, 2, 0.5, 0.42);
  if (alongX) {
    box(x, 0.9, z, 5.5, 1.8, 2.15, metal);
    box(x - 1.7, 1.9, z, 2.05, 1.05, 2.05, metal);
  } else {
    box(x, 0.9, z, 2.15, 1.8, 5.5, metal);
    box(x, 1.9, z + 1.7, 2.05, 1.05, 2.05, metal);
  }
}

function stairs(
  box: BoxFn,
  mat: MatFn,
  x: number,
  z: number,
  dir: "+x" | "-x" | "+z" | "-z",
  steps: number,
  rise: number,
  run: number,
  width: number,
  startY: number,
) {
  const ax = dir === "+x" ? 1 : dir === "-x" ? -1 : 0;
  const az = dir === "+z" ? 1 : dir === "-z" ? -1 : 0;
  for (let i = 0; i < steps; i++) {
    const y = startY + i * rise + rise / 2;
    const cx = x + ax * (i * run + run / 2);
    const cz = z + az * (i * run + run / 2);
    const sx = ax !== 0 ? run : width;
    const sz = az !== 0 ? run : width;
    box(cx, y, cz, sx, rise, sz, mat("wood", 1.2, 0.5), true, true);
  }
}

function barrel(scene: THREE.Scene, tex: TexPack, x: number, z: number) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.3, 0.92, 12),
    surf(tex.metal, 1, 1.2, 0.45, 0.35),
  );
  mesh.position.set(x, 0.46, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function lamp(scene: THREE.Scene, x: number, z: number) {
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.07, 3.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x2c2e2a, roughness: 0.6, metalness: 0.4 }),
  );
  pole.position.set(x, 1.7, z);
  pole.castShadow = true;
  scene.add(pole);
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 0.12, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x3a3c36, roughness: 0.5, metalness: 0.5 }),
  );
  head.position.set(x, 3.35, z);
  scene.add(head);
  const light = new THREE.PointLight(0xffd19a, 7, 9, 1.8);
  light.position.set(x, 3.2, z);
  scene.add(light);
}

function addSky(scene: THREE.Scene) {
  const g = new THREE.SphereGeometry(110, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    fog: false,
    uniforms: {
      uH: { value: new THREE.Color(0xffdbb4) },
      uZ: { value: new THREE.Color(0x427ac3) },
    },
    vertexShader: `
      varying vec3 vP;
      void main() {
        vP = position;
        // Keep the sky at the far plane even with the shorter play camera.
        gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww;
      }
    `,
    fragmentShader: paintedSky,
  });
  scene.add(new THREE.Mesh(g, mat));
}

type HoleZ = { z0: number; z1: number; y0: number; y1: number };
type HoleX = { x0: number; x1: number; y0: number; y1: number };
type BoxFn = (
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  mat: THREE.Material,
  collide?: boolean,
  walk?: boolean,
  shot?: boolean,
) => THREE.Mesh;
type MatFn = (kind: keyof TexPack, a: number, b: number, r?: number, m?: number) => THREE.Material;

function wallZ(
  box: BoxFn,
  mat: MatFn,
  x: number,
  z0: number,
  z1: number,
  h: number,
  holes: HoleZ[],
  kind: keyof TexPack = "brick",
) {
  const solids = subtract1d(z0, z1, holes.map((h) => [h.z0, h.z1] as [number, number]));
  for (const [a, b] of solids) {
    const z = (a + b) / 2;
    const sz = b - a;
    if (sz < 0.05) continue;
    box(x, h / 2, z, T, h, sz, mat(kind, sz, h));
  }
  for (const hole of holes) {
    if (hole.y0 > 0.05) {
      const sy = hole.y0;
      box(x, sy / 2, (hole.z0 + hole.z1) / 2, T, sy, hole.z1 - hole.z0, mat("brick", hole.z1 - hole.z0, sy));
    }
    if (hole.y1 < h - 0.05) {
      const sy = h - hole.y1;
      box(x, hole.y1 + sy / 2, (hole.z0 + hole.z1) / 2, T, sy, hole.z1 - hole.z0, mat(kind, hole.z1 - hole.z0, sy));
    }
  }
}

function wallX(
  box: BoxFn,
  mat: MatFn,
  z: number,
  x0: number,
  x1: number,
  h: number,
  holes: HoleX[],
  kind: keyof TexPack = "brick",
) {
  const solids = subtract1d(x0, x1, holes.map((h) => [h.x0, h.x1] as [number, number]));
  for (const [a, b] of solids) {
    const x = (a + b) / 2;
    const sx = b - a;
    if (sx < 0.05) continue;
    box(x, h / 2, z, sx, h, T, mat(kind, sx, h));
  }
  for (const hole of holes) {
    if (hole.y0 > 0.05) {
      const sy = hole.y0;
      box((hole.x0 + hole.x1) / 2, sy / 2, z, hole.x1 - hole.x0, sy, T, mat("brick", hole.x1 - hole.x0, sy));
    }
    if (hole.y1 < h - 0.05) {
      const sy = h - hole.y1;
      box((hole.x0 + hole.x1) / 2, hole.y1 + sy / 2, z, hole.x1 - hole.x0, sy, T, mat(kind, hole.x1 - hole.x0, sy));
    }
  }
}

function subtract1d(a: number, b: number, holes: [number, number][]) {
  let spans: [number, number][] = [[Math.min(a, b), Math.max(a, b)]];
  const hs = holes
    .map(([s, e]) => [Math.min(s, e), Math.max(s, e)] as [number, number])
    .sort((p, q) => p[0] - q[0]);
  for (const [hs0, hs1] of hs) {
    const next: [number, number][] = [];
    for (const [s, e] of spans) {
      if (hs1 <= s || hs0 >= e) {
        next.push([s, e]);
        continue;
      }
      if (hs0 > s) next.push([s, hs0]);
      if (hs1 < e) next.push([hs1, e]);
    }
    spans = next;
  }
  return spans;
}

/** Max height you can step onto. Stair treads are shorter than this. */
export const STEP_UP = 0.52;
/** Thin walk volumes are floors and stair treads, not walls. */
const WALK_SLAB = 0.4;

function blocksXZ(b: Aabb, x: number, z: number, y0: number, y1: number) {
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
    const top = b.ramp ? aabbRampY(b, x, z) : b.max.y;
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
