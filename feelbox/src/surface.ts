import type * as THREE from "three";
import type { Kind } from "./gfx/surfaces";

/**
 * What a bullet or a boot has touched. Collision boxes do not know what they are made of, but
 * the dressed map is one mesh per material, so this files those triangles on a grid and asks
 * which one lies under a point.
 */
const CELL = 2;
/** How far off the face a hit may be and still count, metres. Collision is plainer than the dressing. */
const NEAR = 0.3;

export type Solid = "stone" | "wood" | "metal" | "snow" | "sand" | "dirt" | "grass" | "brick";
const SOLID: Record<Kind, Solid> = {
  brick: "brick", plaster: "stone", asphalt: "stone", dirt: "dirt", wood: "wood", metal: "metal", sand: "sand",
  snow: "snow", grass: "grass", leaf: "grass", cobble: "stone", lime: "stone", rock: "stone",
};
export const solidOf = (k: Kind): Solid => SOLID[k];

/** Floats per triangle: three corners, then the way it faces. */
const STRIDE = 12;
/** Cells either side of the middle. The far apron goes on for hundreds of metres; nobody shoots that. */
const REACH = 200;

export class SurfaceMap {
  private grid = new Map<number, number[]>();
  private tris = new Float32Array(STRIDE * 4096);
  private kinds: Kind[] = [];

  add(kind: Kind, geo: THREE.BufferGeometry) {
    const p = geo.getAttribute("position");
    const ix = geo.index;
    const n = ix ? ix.count : p.count;
    const need = (this.kinds.length + n / 3) * STRIDE;
    if (need > this.tris.length) {
      const more = new Float32Array(Math.ceil(Math.max(need, this.tris.length * 1.5)));
      more.set(this.tris);
      this.tris = more;
    }
    const t = this.tris;
    for (let i = 0; i + 2 < n; i += 3) {
      const id = this.kinds.length;
      const o = id * STRIDE;
      for (let k = 0; k < 3; k++) {
        const v = ix ? ix.getX(i + k) : i + k;
        t[o + k * 3] = p.getX(v);
        t[o + k * 3 + 1] = p.getY(v);
        t[o + k * 3 + 2] = p.getZ(v);
      }
      const ux = t[o + 3]! - t[o]!, uy = t[o + 4]! - t[o + 1]!, uz = t[o + 5]! - t[o + 2]!;
      const wx = t[o + 6]! - t[o]!, wy = t[o + 7]! - t[o + 1]!, wz = t[o + 8]! - t[o + 2]!;
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const len = Math.hypot(nx, ny, nz);
      if (!(len > 1e-5)) continue;
      t[o + 9] = nx / len;
      t[o + 10] = ny / len;
      t[o + 11] = nz / len;
      this.kinds.push(kind);
      const x0 = cell(Math.min(t[o]!, t[o + 3]!, t[o + 6]!)), x1 = cell(Math.max(t[o]!, t[o + 3]!, t[o + 6]!));
      const z0 = cell(Math.min(t[o + 2]!, t[o + 5]!, t[o + 8]!)), z1 = cell(Math.max(t[o + 2]!, t[o + 5]!, t[o + 8]!));
      for (let x = Math.max(x0, -REACH); x <= Math.min(x1, REACH); x++) for (let z = Math.max(z0, -REACH); z <= Math.min(z1, REACH); z++) {
        const k = x * 4096 + z;
        const list = this.grid.get(k);
        if (list) list.push(id);
        else this.grid.set(k, [id]);
      }
    }
  }

  /** Material of the face nearest `p` that looks along `n`. */
  at(p: THREE.Vector3, n: THREE.Vector3): Kind | null {
    const list = this.grid.get(cell(p.x) * 4096 + cell(p.z));
    if (!list) return null;
    const t = this.tris;
    let best: Kind | null = null;
    let miss = NEAR;
    for (const id of list) {
      const o = id * STRIDE;
      const nx = t[o + 9]!, ny = t[o + 10]!, nz = t[o + 11]!;
      if (Math.abs(nx * n.x + ny * n.y + nz * n.z) < 0.6) continue;
      const off = Math.abs((p.x - t[o]!) * nx + (p.y - t[o + 1]!) * ny + (p.z - t[o + 2]!) * nz);
      if (off >= miss || !this.inside(p, o)) continue;
      miss = off;
      best = this.kinds[id]!;
    }
    return best;
  }

  private inside(p: THREE.Vector3, o: number) {
    const t = this.tris;
    for (let k = 0; k < 3; k++) {
      const a = o + k * 3, b = o + ((k + 1) % 3) * 3;
      const ex = t[b]! - t[a]!, ey = t[b + 1]! - t[a + 1]!, ez = t[b + 2]! - t[a + 2]!;
      const fx = p.x - t[a]!, fy = p.y - t[a + 1]!, fz = p.z - t[a + 2]!;
      if ((ey * fz - ez * fy) * t[o + 9]! + (ez * fx - ex * fz) * t[o + 10]! + (ex * fy - ey * fx) * t[o + 11]! < -1e-3) return false;
    }
    return true;
  }
}

const cell = (v: number) => Math.floor(v / CELL);
