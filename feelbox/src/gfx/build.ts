import * as THREE from "three";
import type { Kind } from "./surfaces";

export type Bucket = Kind | "ground" | "paint" | "wire" | "glow";

export const hash = (...n: number[]) => {
  let h = 2166136261;
  for (const v of n) h = Math.imul(h ^ Math.round(v * 100), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 1540483477);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

type Buf = { p: number[]; n: number[]; c: number[]; i: number[] };
const unit = new THREE.BoxGeometry();
const cache = new Map<string, THREE.BufferGeometry>();
const c = new THREE.Color();
const v = new THREE.Vector3();
const nm = new THREE.Matrix3();

/** Gathers purely visual geometry into one mesh per material. */
export class Build {
  private buf = new Map<Bucket, Buf>();

  put(b: Bucket, g: THREE.BufferGeometry, m: THREE.Matrix4, color: number | readonly number[] = 0xffffff) {
    let t = this.buf.get(b);
    if (!t) this.buf.set(b, (t = { p: [], n: [], c: [], i: [] }));
    const base = t.p.length / 3;
    const { position, normal } = g.attributes;
    nm.getNormalMatrix(m);
    if (typeof color === "number") c.set(color);
    else c.setRGB(color[0]!, color[1]!, color[2]!);
    for (let i = 0; i < position!.count; i++) {
      v.fromBufferAttribute(position as THREE.BufferAttribute, i).applyMatrix4(m);
      t.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normal as THREE.BufferAttribute, i).applyMatrix3(nm).normalize();
      t.n.push(v.x, v.y, v.z);
      t.c.push(c.r, c.g, c.b);
    }
    if (g.index) for (const i of g.index.array) t.i.push(base + i);
    else for (let i = 0; i < position!.count; i++) t.i.push(base + i);
  }

  box(b: Bucket, x: number, y: number, z: number, w: number, h: number, d: number, color?: number | readonly number[], ry = 0, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, "YXZ"));
    m.scale(new THREE.Vector3(w, h, d)).setPosition(x, y, z);
    this.put(b, unit, m, color);
  }

  cyl(b: Bucket, a: readonly number[], e: readonly number[], r: number, color?: number | readonly number[], r2 = r, seg = 10) {
    const A = new THREE.Vector3(a[0], a[1], a[2]);
    const d = new THREE.Vector3(e[0], e[1], e[2]).sub(A);
    const len = d.length();
    if (len < 1e-4) return;
    const key = `c${seg}:${(r2 / r).toFixed(3)}`;
    let g = cache.get(key);
    if (!g) cache.set(key, (g = new THREE.CylinderGeometry(r2 / r, 1, 1, seg)));
    const m = new THREE.Matrix4().compose(
      A.addScaledVector(d, 0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
      new THREE.Vector3(r, len, r),
    );
    this.put(b, g, m, color);
  }

  ball(b: Bucket, x: number, y: number, z: number, rx: number, ry: number, rz: number, color?: number | readonly number[]) {
    let g = cache.get("ball");
    if (!g) cache.set("ball", (g = new THREE.SphereGeometry(1, 12, 8)));
    this.put(b, g, new THREE.Matrix4().makeScale(rx, ry, rz).setPosition(x, y, z), color);
  }

  /** Extruded triangle roof. Ridge along x when `alongX`. */
  gable(b: Bucket, x: number, y: number, z: number, w: number, d: number, rise: number, alongX: boolean, color?: number) {
    const L = (alongX ? w : d) / 2;
    const S = (alongX ? d : w) / 2;
    const s = new THREE.Shape([new THREE.Vector2(-S, 0), new THREE.Vector2(S, 0), new THREE.Vector2(0, rise)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: L * 2, bevelEnabled: false });
    g.translate(0, 0, -L);
    const m = new THREE.Matrix4();
    if (alongX) m.makeRotationY(Math.PI / 2);
    m.setPosition(x, y, z);
    this.put(b, g, m, color);
    g.dispose();
  }

  /** Conifer: drooping star-shaped skirts, so the outline breaks into branches. */
  fir(x: number, y: number, z: number, r: number, h: number) {
    const seed = hash(x, z);
    const tiers = 8;
    for (let t = 0; t < tiers; t++) {
      const key = `fir${t}`;
      let g = cache.get(key);
      if (!g) {
        const p: number[] = [];
        const n = 13;
        const rim = (i: number): [number, number, number] => {
          const k = ((i % (n * 2)) + n * 2) % (n * 2);
          const a = (k / (n * 2)) * Math.PI * 2;
          const out = k % 2 ? 0.52 : 0.86 + 0.3 * hash(k, t);
          return [Math.cos(a) * out, k % 2 ? 0.2 : -0.12 * hash(t, k), Math.sin(a) * out];
        };
        for (let i = 0; i < n * 2; i++) p.push(0, 1, 0, ...rim(i + 1), ...rim(i), 0, 0.35, 0, ...rim(i), ...rim(i + 1));
        g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
        g.computeVertexNormals();
        cache.set(key, g);
      }
      const k = t / tiers;
      const m = new THREE.Matrix4().makeRotationY(seed * 6 + t * 2.1);
      m.scale(new THREE.Vector3(r * (1.06 - k * 0.92), h * 0.27, r * (1.06 - k * 0.92))).setPosition(x, y + h * k * 0.83, z);
      this.put("leaf", g, m);
    }
  }

  /** Hanging cable. */
  cable(a: THREE.Vector3, e: THREE.Vector3, sag: number, r = 0.012, color = 0x0b0c0e) {
    let last = a;
    for (let i = 1; i <= 12; i++) {
      const k = i / 12;
      const p = a.clone().lerp(e, k);
      p.y -= sag * 4 * k * (1 - k);
      this.cyl("wire", last.toArray(), p.toArray(), r, color, r, 4);
      last = p;
    }
  }

  meshes(material: (b: Bucket) => THREE.Material) {
    const out: THREE.Mesh[] = [];
    for (const [b, t] of this.buf) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(t.p, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(t.n, 3));
      if (b === "paint" || b === "wire" || b === "glow") g.setAttribute("color", new THREE.Float32BufferAttribute(t.c, 3));
      g.setIndex(t.i);
      const m = new THREE.Mesh(g, material(b));
      m.name = `world-${b}`;
      // Wires are thinner than a shadow texel; their shadow breaks into blobs.
      m.castShadow = b !== "glow" && b !== "ground" && b !== "wire";
      m.receiveShadow = b !== "glow";
      m.raycast = () => {};
      out.push(m);
    }
    return out;
  }
}
