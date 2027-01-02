/**
 * Procedural modelling bench for rifles, hands, soldiers and props.
 *
 * Parts are authored in millimetres and baked into one indexed surface per
 * moving section. Every vertex carries its own roughness, metalness and
 * material kind, so walnut, blued steel, brass and wool all share a single
 * draw call. Hard corners are chamfered with face-weighted normals: they catch
 * a highlight instead of ending in a razor edge.
 */
import * as THREE from "three";

export type V3 = [number, number, number];

/** Surface kinds understood by the shader below. */
export const KIND = {
  steel: 0,
  wood: 1,
  wool: 2,
  leather: 3,
  knit: 4,
  skin: 5,
  canvas: 6,
  parkerised: 7,
  laminate: 8,
  glow: 9,
  fur: 10,
} as const;

export type Finish = {
  color: number;
  rough: number;
  metal: number;
  kind: number;
  /** Edge wear 0..1. On `glow` it is the emissive strength. */
  wear?: number;
};

export const finish = (color: number, rough: number, metal: number, kind: number, wear = 0): Finish => ({
  color,
  rough,
  metal,
  kind,
  wear,
});

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);
const _rgb = new THREE.Color();

export type Steps = [(v: number) => number, (v: number) => number, (v: number) => number];

type Tint = (p: THREE.Vector3, n: THREE.Vector3) => number;

export class Forge {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private srf: number[] = [];
  private idx: number[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private flip = false;
  private normalM = new THREE.Matrix3();

  /** `quality` scales round sections: 1 in the hand, about .5 on a soldier. */
  constructor(private quality = 1) {}

  get triangles() {
    return this.idx.length / 3;
  }

  private get top() {
    return this.stack[this.stack.length - 1]!;
  }

  /** Author the parts made in `fn` in a moved, turned (radians, XYZ) or mirrored frame. */
  at(p: V3, r: V3 | THREE.Quaternion, fn: () => void, scale: V3 = [1, 1, 1]) {
    const q = r instanceof THREE.Quaternion ? r : _q.setFromEuler(_e.set(r[0], r[1], r[2]));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), q, new THREE.Vector3(...scale));
    m.premultiply(this.top);
    this.stack.push(m);
    const was = this.flip;
    this.flip = m.determinant() < 0;
    this.normalM.getNormalMatrix(m);
    fn();
    this.stack.pop();
    this.flip = was;
    this.normalM.getNormalMatrix(this.top);
    return this;
  }

  /** Run once as is and once mirrored across X. */
  both(fn: (side: 1 | -1) => void) {
    fn(1);
    this.at([0, 0, 0], [0, 0, 0], () => fn(-1), [-1, 1, 1]);
    return this;
  }

  private vert(f: Finish, x: number, y: number, z: number, nx: number, ny: number, nz: number, wear = f.wear ?? 0, k = 1) {
    _p.set(x, y, z).applyMatrix4(this.top);
    _n.set(nx, ny, nz).applyMatrix3(this.normalM).normalize();
    _rgb.setHex(f.color);
    this.pos.push(_p.x * 0.001, _p.y * 0.001, _p.z * 0.001);
    this.nor.push(_n.x, _n.y, _n.z);
    this.col.push(_rgb.r * k, _rgb.g * k, _rgb.b * k);
    this.srf.push(
      Math.round(THREE.MathUtils.clamp(f.rough, 0, 1) * 255),
      Math.round(THREE.MathUtils.clamp(f.metal, 0, 1) * 255),
      f.kind * 16,
      Math.round(THREE.MathUtils.clamp(wear, 0, 1) * 255),
    );
    return this.pos.length / 3 - 1;
  }

  private tri(a: number, b: number, c: number) {
    if (this.flip) this.idx.push(a, c, b);
    else this.idx.push(a, b, c);
  }

  private quad(a: number, b: number, c: number, d: number) {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  /** Chamfered box, centred. */
  box(f: Finish, at: V3, size: V3, chamfer = 0.6, rot: V3 = [0, 0, 0]) {
    return this.at(at, rot, () => {
      const h = [size[0] / 2, size[1] / 2, size[2] / 2] as V3;
      const c = Math.min(chamfer, h[0] * 0.6, h[1] * 0.6, h[2] * 0.6);
      const wear = Math.max(f.wear ?? 0, f.kind === KIND.glow ? 0 : 0.7);
      // corner[axis][sx][sy][sz]
      const make = (axis: number, sx: number, sy: number, sz: number, w: number) => {
        const s = [sx, sy, sz];
        const p = [0, 1, 2].map((i) => s[i]! * (h[i]! - (i === axis ? 0 : c)));
        const n = [0, 0, 0];
        n[axis] = s[axis]!;
        return this.vert(f, p[0]!, p[1]!, p[2]!, n[0]!, n[1]!, n[2]!, w);
      };
      const S = [-1, 1];
      for (let ax = 0; ax < 3; ax++) {
        const u = (ax + 1) % 3,
          v = (ax + 2) % 3;
        for (const s of S) {
          const at4 = (a: number, b: number, w: number) => {
            const q = [0, 0, 0];
            q[ax] = s;
            q[u] = a;
            q[v] = b;
            return make(ax, q[0]!, q[1]!, q[2]!, w);
          };
          const w0 = f.wear ?? 0;
          const i = [at4(-1, -1, w0), at4(1, -1, w0), at4(1, 1, w0), at4(-1, 1, w0)];
          if (s > 0) this.quad(i[0]!, i[1]!, i[2]!, i[3]!);
          else this.quad(i[0]!, i[3]!, i[2]!, i[1]!);
        }
        // chamfer strips running along `ax`, between faces u and v
        for (const su of S)
          for (const sv of S) {
            const at2 = (face: number, along: number) => {
              const q = [0, 0, 0];
              q[ax] = along;
              q[u] = su;
              q[v] = sv;
              return make(face, q[0]!, q[1]!, q[2]!, wear);
            };
            const a = at2(u, -1),
              b = at2(v, -1),
              cc = at2(v, 1),
              d = at2(u, 1);
            if (su * sv > 0) this.quad(a, b, cc, d);
            else this.quad(a, d, cc, b);
          }
      }
      for (const x of S)
        for (const y of S)
          for (const z of S) {
            const a = make(0, x, y, z, wear),
              b = make(1, x, y, z, wear),
              d = make(2, x, y, z, wear);
            if (x * y * z > 0) this.tri(a, b, d);
            else this.tri(a, d, b);
          }
    });
  }

  /**
   * Solid of revolution. `profile` is [distance along dir, radius]. Corners
   * sharper than ~30 degrees get a worn chamfer of `bevel` mm.
   */
  turn(
    f: Finish,
    at: V3,
    dir: V3,
    profile: [number, number][],
    segs = 24,
    bevel = 0.45,
    opts: { arc?: [number, number]; flute?: (a: number, t: number) => number } = {},
  ) {
    segs = Math.max(6, Math.round(segs * this.quality));
    const q = new THREE.Quaternion().setFromUnitVectors(UP, _a.set(...dir).normalize());
    return this.at(at, q, () => {
      type P = { t: number; r: number; nt: number; nr: number; w: number };
      const strip: P[][] = [];
      const segN = (a: [number, number], b: [number, number]) => {
        const dt = b[0] - a[0],
          dr = b[1] - a[1],
          l = Math.hypot(dt, dr) || 1;
        return { nt: -dr / l, nr: dt / l, l };
      };
      const pts = profile.filter((p, i) => !i || Math.hypot(p[0] - profile[i - 1]![0], p[1] - profile[i - 1]![1]) > 1e-4);
      const N = pts.length;
      const segsN = pts.slice(1).map((p, i) => segN(pts[i]!, p));
      const base = f.wear ?? 0;
      let prevEnd: P | null = null;
      for (let i = 0; i < N - 1; i++) {
        const s = segsN[i]!;
        const prev = segsN[i - 1],
          next = segsN[i + 1];
        const sharpA = prev && prev.nt * s.nt + prev.nr * s.nr < 0.86;
        const sharpB = next && next.nt * s.nt + next.nr * s.nr < 0.86;
        const ca = sharpA ? Math.min(bevel, s.l * 0.4, prev.l * 0.4) : 0;
        const cb = sharpB ? Math.min(bevel, s.l * 0.4, next.l * 0.4) : 0;
        const lerp = (k: number): [number, number] => [
          pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * k,
          pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * k,
        ];
        const A = lerp(ca / s.l),
          B = lerp(1 - cb / s.l);
        const smooth = (o: typeof s | undefined, sharp: boolean | undefined) => {
          if (!o || sharp) return { nt: s.nt, nr: s.nr };
          const l = Math.hypot(o.nt + s.nt, o.nr + s.nr) || 1;
          return { nt: (o.nt + s.nt) / l, nr: (o.nr + s.nr) / l };
        };
        const na = smooth(prev, sharpA),
          nb = smooth(next, sharpB);
        const pa: P = { t: A[0], r: A[1], ...na, w: base };
        const pb: P = { t: B[0], r: B[1], ...nb, w: base };
        if (sharpA && prevEnd) {
          const w = f.kind === KIND.glow ? base : 0.75;
          strip.push([
            { ...prevEnd, w },
            { ...pa, w },
          ]);
        }
        strip.push([pa, pb]);
        prevEnd = pb;
      }
      const [a0, a1] = opts.arc ?? [0, Math.PI * 2];
      for (const [p, o] of strip as [P, P][]) {
        const ring = [p, o].map((v) => {
          const out: number[] = [];
          for (let i = 0; i <= segs; i++) {
            const a = a0 + ((a1 - a0) * i) / segs;
            const s = Math.sin(a),
              c = Math.cos(a);
            const r = v.r * (opts.flute?.(a, v.t) ?? 1);
            out.push(this.vert(f, r * s, v.t, r * c, v.nr * s, v.nt, v.nr * c, v.w));
          }
          return out;
        });
        for (let i = 0; i < segs; i++) this.quad(ring[0]![i]!, ring[0]![i + 1]!, ring[1]![i + 1]!, ring[1]![i]!);
      }
    });
  }

  /** Closed cylinder from a to b with softened rims. */
  rod(f: Finish, a: V3, b: V3, r: number, segs = 20, bevel = 0.4, r2 = r) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as V3;
    const l = Math.hypot(...d);
    return this.turn(f, a, d, [[0, 0], [0, r], [l, r2], [l, 0]], segs, bevel);
  }

  ball(f: Finish, at: V3, r: number | V3, segs = 20, rot: V3 = [0, 0, 0]) {
    const R = typeof r === "number" ? ([r, r, r] as V3) : r;
    const prof: [number, number][] = [];
    const n = Math.max(6, Math.round(segs * 0.6));
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / n;
      prof.push([Math.sin(a), Math.max(0, Math.cos(a))]);
    }
    return this.at(at, rot, () => this.turn(f, [0, 0, 0], [0, 1, 0], prof, segs, 0), R);
  }

  torus(f: Finish, at: V3, axis: V3, R: number, r: number, segs = 32, tube = 10) {
    const prof: [number, number][] = [];
    for (let i = 0; i <= tube; i++) {
      const a = (-2 * Math.PI * i) / tube;
      prof.push([Math.sin(a) * r, R + Math.cos(a) * r]);
    }
    return this.turn(f, at, axis, prof.reverse(), segs, 0);
  }

  /** Slotted screw head seated on a surface. */
  screw(f: Finish, slot: Finish, at: V3, dir: V3, r: number, turn = 0.4) {
    this.turn(f, at, dir, [[-0.4, r], [0.35, r], [0.6, r * 0.82], [0.7, 0]], 16, 0.2);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, _a.set(...dir).normalize());
    return this.at(at, q, () => this.box(slot, [0, 0.62, 0], [r * 1.7, 0.3, r * 0.3], 0.05, [0, turn, 0]));
  }

  /**
   * Extruded outline in the local XY plane, centred on Z, with a worn bevel.
   * `outline` runs counter clockwise; holes run either way.
   */
  prism(f: Finish, outline: [number, number][], depth: number, bevel = 0.5, holes: [number, number][][] = []) {
    const area = (p: [number, number][]) => p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length]![1] - p[(i + 1) % p.length]![0] * a[1], 0);
    const ccw = (p: [number, number][], want: number) => (area(p) * want > 0 ? p : [...p].reverse());
    const loops = [ccw(outline, 1), ...holes.map((h) => ccw(h, -1))];
    const h = depth / 2,
      bz = Math.min(bevel, depth * 0.4);
    const base = f.wear ?? 0,
      w = f.kind === KIND.glow ? base : 0.7;
    const inset = loops.map((loop) =>
      loop.map((p, i) => {
        const a = loop[(i + loop.length - 1) % loop.length]!,
          b = loop[(i + 1) % loop.length]!;
        const n1 = [p[1] - a[1], -(p[0] - a[0])],
          n2 = [b[1] - p[1], -(b[0] - p[0])];
        const l1 = Math.hypot(n1[0]!, n1[1]!) || 1,
          l2 = Math.hypot(n2[0]!, n2[1]!) || 1;
        const nx = n1[0]! / l1 + n2[0]! / l2,
          ny = n1[1]! / l1 + n2[1]! / l2;
        const l = Math.hypot(nx, ny) || 1;
        const k = Math.min(1.8, 2 / l);
        return [p[0] - (nx / l) * bevel * k, p[1] - (ny / l) * bevel * k] as [number, number];
      }),
    );
    const flat = inset.flat();
    const faces = THREE.ShapeUtils.triangulateShape(
      inset[0]!.map((p) => new THREE.Vector2(...p)),
      inset.slice(1).map((l) => l.map((p) => new THREE.Vector2(...p))),
    );
    for (const s of [1, -1]) {
      const ids = flat.map((p) => this.vert(f, p[0], p[1], s * h, 0, 0, s, base));
      for (const t of faces) s > 0 ? this.tri(ids[t[0]!]!, ids[t[1]!]!, ids[t[2]!]!) : this.tri(ids[t[0]!]!, ids[t[2]!]!, ids[t[1]!]!);
    }
    loops.forEach((loop, li) => {
      const L = loop.length;
      const edgeN = loop.map((p, i) => {
        const b = loop[(i + 1) % L]!;
        const x = b[1] - p[1],
          y = -(b[0] - p[0]),
          l = Math.hypot(x, y) || 1;
        return [x / l, y / l] as [number, number];
      });
      for (let i = 0; i < L; i++) {
        const j = (i + 1) % L;
        const n = edgeN[i]!;
        const soft = (o: [number, number]) => {
          if (o[0] * n[0] + o[1] * n[1] < 0.8) return n;
          const l = Math.hypot(o[0] + n[0], o[1] + n[1]) || 1;
          return [(o[0] + n[0]) / l, (o[1] + n[1]) / l] as [number, number];
        };
        const na = soft(edgeN[(i + L - 1) % L]!),
          nb = soft(edgeN[j]!);
        const p = loop[i]!,
          q = loop[j]!;
        const z = h - bz;
        this.quad(
          this.vert(f, p[0], p[1], -z, na[0], na[1], 0, base),
          this.vert(f, q[0], q[1], -z, nb[0], nb[1], 0, base),
          this.vert(f, q[0], q[1], z, nb[0], nb[1], 0, base),
          this.vert(f, p[0], p[1], z, na[0], na[1], 0, base),
        );
        const pi = inset[li]![i]!,
          qi = inset[li]![j]!;
        for (const s of [1, -1]) {
          const a = this.vert(f, p[0], p[1], s * z, na[0], na[1], 0, w),
            b = this.vert(f, q[0], q[1], s * z, nb[0], nb[1], 0, w),
            c = this.vert(f, qi[0], qi[1], s * h, 0, 0, s, w),
            d = this.vert(f, pi[0], pi[1], s * h, 0, 0, s, w);
          if (s > 0) this.quad(a, b, c, d);
          else this.quad(a, d, c, b);
        }
      }
    });
    return this;
  }

  /** Extruded plan outline (x, z) lying flat at height y. */
  prismY(f: Finish, outline: [number, number][], y: number, depth: number, bevel = 0.5) {
    return this.at([0, y, 0], [Math.PI / 2, 0, 0], () => this.prism(f, outline, depth, bevel));
  }

  /** Grid surface from explicit rows, with smooth normals. Rows wrap when `loop`. */
  grid(
    f: Finish | ((row: number, i: number, p: THREE.Vector3) => Finish),
    rows: THREE.Vector3[][],
    opts: { loop?: boolean; capA?: boolean; capB?: boolean; shade?: Tint } = {},
  ) {
    const loop = opts.loop ?? true;
    const R = rows.length,
      C = rows[0]!.length;
    const normals = rows.map((r) => r.map(() => new THREE.Vector3()));
    const wrap = (i: number) => (i + C) % C;
    const last = loop ? C : C - 1;
    for (let r = 0; r < R - 1; r++)
      for (let i = 0; i < last; i++) {
        const a = rows[r]![i]!,
          b = rows[r]![wrap(i + 1)]!,
          c = rows[r + 1]![wrap(i + 1)]!,
          d = rows[r + 1]![i]!;
        _a.subVectors(c, a);
        _b.subVectors(d, b);
        _c.crossVectors(_a, _b);
        normals[r]![i]!.add(_c);
        normals[r]![wrap(i + 1)]!.add(_c);
        normals[r + 1]![wrap(i + 1)]!.add(_c);
        normals[r + 1]![i]!.add(_c);
      }
    const ids = rows.map((row, r) =>
      row.map((p, i) => {
        const n = normals[r]![i]!.normalize();
        const fin = typeof f === "function" ? f(r, i, p) : f;
        return this.vert(fin, p.x, p.y, p.z, n.x, n.y, n.z, fin.wear ?? 0, opts.shade?.(p, n) ?? 1);
      }),
    );
    for (let r = 0; r < R - 1; r++)
      for (let i = 0; i < last; i++) this.quad(ids[r]![i]!, ids[r]![wrap(i + 1)]!, ids[r + 1]![wrap(i + 1)]!, ids[r + 1]![i]!);
    const cap = (r: number, s: number) => {
      const row = rows[r]!;
      const mid = row.reduce((m, p) => m.add(p), new THREE.Vector3()).multiplyScalar(1 / C);
      _c.set(0, 0, 0);
      for (let i = 0; i < C; i++) _c.add(_a.subVectors(row[i]!, mid).cross(_b.subVectors(row[wrap(i + 1)]!, mid)));
      const n = _c.normalize().multiplyScalar(s).clone();
      const fin = typeof f === "function" ? f(r, 0, mid) : f;
      const k = opts.shade?.(mid, n) ?? 1;
      const o = this.vert(fin, mid.x, mid.y, mid.z, n.x, n.y, n.z, fin.wear ?? 0, k);
      const rim = row.map((p) => this.vert(fin, p.x, p.y, p.z, n.x, n.y, n.z, fin.wear ?? 0, k));
      for (let i = 0; i < C; i++) s > 0 ? this.tri(o, rim[i]!, rim[wrap(i + 1)]!) : this.tri(o, rim[wrap(i + 1)]!, rim[i]!);
    };
    if (opts.capA) cap(0, -1);
    if (opts.capB) cap(R - 1, 1);
    return this;
  }

  /**
   * Upright body section: [height, half width, half depth, z] rings, smoothed
   * and resampled to `rows`. Angle 0 faces -Z and grows toward +X. `sculpt`
   * may push the point about for folds and returns a shade.
   */
  tubeY(
    f: Finish | ((a: number, y: number) => Finish),
    rings: [number, number, number, number?][],
    segs: number,
    rows: number,
    sculpt?: (p: THREE.Vector3, a: number) => number | void,
    caps: [boolean, boolean] = [true, true],
  ) {
    const curve = [0, 1, 2, 3].map((k) => rings.map((r) => r[k] ?? 0));
    const n = rings.length - 1;
    const at = (k: number, u: number) => {
      const i = Math.min(n - 1, Math.floor(u)),
        t = u - i,
        c = curve[k]!;
      const p1 = c[i]!,
        p2 = c[i + 1]!,
        d1 = (p2 - c[Math.max(0, i - 1)]!) / 2,
        d2 = (c[Math.min(n, i + 2)]! - p1) / 2;
      // Hermite with clamped slopes, so tight steps do not overshoot.
      const lim = 3 * Math.abs(p2 - p1);
      const m1 = THREE.MathUtils.clamp(d1, -lim, lim),
        m2 = THREE.MathUtils.clamp(d2, -lim, lim);
      const t2 = t * t,
        t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p2 + (t3 - t2) * m2;
    };
    const shades: number[][] = [];
    const grid: THREE.Vector3[][] = [];
    const k = Math.sqrt(this.quality);
    segs = Math.max(8, Math.round(segs * k));
    const rowsN = Math.max(n, Math.round(rows * k));
    for (let r = 0; r <= rowsN; r++) {
      const u = (r / rowsN) * n;
      const y = at(0, u),
        w = at(1, u),
        d = at(2, u),
        z = at(3, u);
      const row: THREE.Vector3[] = [],
        sh: number[] = [];
      for (let i = 0; i < segs; i++) {
        const a = (-2 * Math.PI * i) / segs;
        const p = new THREE.Vector3(w * Math.sin(a), y, z - d * Math.cos(a));
        sh.push(sculpt?.(p, a) ?? 1);
        row.push(p);
      }
      grid.push(row);
      shades.push(sh);
    }
    if (rings[0]![0] > rings[n]![0]) (grid.reverse(), shades.reverse());
    let v = 0;
    const flat = shades.flat();
    return this.grid(
      typeof f === "function" ? (r, i, p) => f((-2 * Math.PI * i) / segs, p.y) : f,
      grid,
      { capA: caps[0], capB: caps[1], shade: () => flat[v++] ?? 1 },
    );
  }

  /** Round or flat section swept along a smoothed path. `r` may vary with 0..1. */
  sweep(
    f: Finish,
    path: V3[],
    r: number | ((t: number) => number | [number, number]),
    segs = 12,
    steps = path.length * 6,
    opts: { smooth?: boolean; up?: V3; square?: number; loop?: boolean; shade?: Tint } = {},
  ) {
    segs = Math.max(6, Math.round(segs * this.quality));
    steps = Math.max(path.length, Math.round(steps * this.quality));
    const pts = path.map((p) => new THREE.Vector3(...p));
    const curve = opts.smooth === false ? null : new THREE.CatmullRomCurve3(pts, opts.loop ?? false, "centripetal");
    const at = (t: number) => {
      if (curve) return curve.getPointAt(Math.min(1, Math.max(0, t)));
      const k = t * (pts.length - 1),
        i = Math.min(pts.length - 2, Math.floor(k));
      return pts[i]!.clone().lerp(pts[i + 1]!, k - i);
    };
    const n = opts.smooth === false ? pts.length - 1 : steps;
    const rows: THREE.Vector3[][] = [];
    const side = new THREE.Vector3(...(opts.up ?? [0.13, 1, 0.21]));
    const tan = new THREE.Vector3();
    const nor = new THREE.Vector3();
    const cap = 3;
    const ring = (c: THREE.Vector3, t: number, k: number, push: number) => {
      const R = typeof r === "function" ? r(t) : r;
      const [u, v] = typeof R === "number" ? [R, R] : R;
      const row: THREE.Vector3[] = [];
      for (let i = 0; i < segs; i++) {
        const a = (Math.PI * 2 * i) / segs;
        let x = Math.sin(a),
          y = Math.cos(a);
        if (opts.square) {
          const e = 1 / Math.pow(Math.abs(x) ** opts.square + Math.abs(y) ** opts.square, 1 / opts.square);
          x *= e;
          y *= e;
        }
        row.push(
          c
            .clone()
            .addScaledVector(tan, push)
            .addScaledVector(side, x * u * k)
            .addScaledVector(nor, y * v * k),
        );
      }
      rows.push(row);
    };
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const c = at(t);
      tan.copy(at(Math.min(1, t + 0.5 / n))).sub(at(Math.max(0, t - 0.5 / n))).normalize();
      nor.crossVectors(tan, side).normalize();
      side.crossVectors(nor, tan).normalize();
      const R = typeof r === "function" ? r(t) : r;
      const rr = typeof R === "number" ? R : Math.min(...R);
      if (!i && !opts.loop) for (let k = cap; k > 0; k--) ring(c, t, Math.cos((k / cap) * 1.5), -rr * Math.sin((k / cap) * 1.5) * 0.6);
      ring(c, t, 1, 0);
      if (i === n && !opts.loop) for (let k = 1; k <= cap; k++) ring(c, t, Math.cos((k / cap) * 1.5), rr * Math.sin((k / cap) * 1.5) * 0.6);
    }
    // side x nor winds the ring clockwise about the tangent
    return this.grid(f, rows.map((row) => [...row].reverse()), { capA: !opts.loop, capB: !opts.loop, shade: opts.shade });
  }

  /**
   * Polygonise a signed distance field (surface nets) for organic shapes:
   * gloves, sleeves, faces. `paint` picks the finish and shade per vertex. A `cell` given as
   * three functions sets the spacing along each axis, to spend detail where it shows.
   */
  field(
    dist: (x: number, y: number, z: number) => number,
    lo: V3,
    hi: V3,
    cell: number | Steps,
    paint: (x: number, y: number, z: number, n: THREE.Vector3) => [Finish, number],
  ) {
    const [ax, ay, az] = [0, 1, 2].map((i) => {
      const step = typeof cell === "number" ? () => cell : cell[i]!;
      const out = [lo[i]!];
      while (out[out.length - 1]! < hi[i]!) out.push(out[out.length - 1]! + step(out[out.length - 1]!));
      return out;
    }) as [number[], number[], number[]];
    const nx = ax.length,
      ny = ay.length,
      nz = az.length;
    const val = new Float32Array(nx * ny * nz);
    const B = 4;
    const span = (a: number[], i: number) => {
      const from = a[i]!,
        to = a[Math.min(a.length - 1, i + B - 1)]!;
      return [(from + to) / 2, (to - from) / 2] as const;
    };
    for (let k = 0; k < nz; k += B)
      for (let j = 0; j < ny; j += B)
        for (let i = 0; i < nx; i += B) {
          const [cx, hx] = span(ax, i),
            [cy, hy] = span(ay, j),
            [cz, hz] = span(az, k);
          const d = dist(cx, cy, cz);
          const far = Math.abs(d) > Math.sqrt(hx * hx + hy * hy + hz * hz) * 1.7 + 1;
          for (let c = k; c < Math.min(nz, k + B); c++)
            for (let b = j; b < Math.min(ny, j + B); b++)
              for (let a = i; a < Math.min(nx, i + B); a++)
                val[a + nx * (b + ny * c)] = far ? d : dist(ax[a]!, ay[b]!, az[c]!);
        }
    const map = new Int32Array(nx * ny * nz).fill(-1);
    const n = new THREE.Vector3();
    const corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
    const edges = [
      [0, 1], [2, 3], [4, 5], [6, 7],
      [0, 2], [1, 3], [4, 6], [5, 7],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    for (let k = 0; k < nz - 1; k++)
      for (let j = 0; j < ny - 1; j++)
        for (let i = 0; i < nx - 1; i++) {
          const o = i + nx * (j + ny * k);
          let mask = 0;
          for (let c = 0; c < 8; c++) if (val[o + corner[c]!]! < 0) mask |= 1 << c;
          if (mask === 0 || mask === 255) continue;
          let x = 0,
            y = 0,
            z = 0,
            hits = 0;
          for (const [a, b] of edges as [number, number][]) {
            const va = val[o + corner[a]!]!,
              vb = val[o + corner[b]!]!;
            if (va < 0 === vb < 0) continue;
            const t = va / (va - vb);
            x += (a & 1) + ((b & 1) - (a & 1)) * t;
            y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
            z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
            hits++;
          }
          const sx = ax[i + 1]! - ax[i]!;
          const px = ax[i]! + (x / hits) * sx,
            py = ay[j]! + (y / hits) * (ay[j + 1]! - ay[j]!),
            pz = az[k]! + (z / hits) * (az[k + 1]! - az[k]!);
          const E = Math.min(sx, ay[j + 1]! - ay[j]!, az[k + 1]! - az[k]!) * 0.4;
          n.set(
            dist(px + E, py, pz) - dist(px - E, py, pz),
            dist(px, py + E, pz) - dist(px, py - E, pz),
            dist(px, py, pz + E) - dist(px, py, pz - E),
          ).normalize();
          const [f, shade] = paint(px, py, pz, n);
          map[o] = this.vert(f, px, py, pz, n.x, n.y, n.z, f.wear ?? 0, shade);
        }
    const face = (o: number, u: number, v: number, inside: boolean) => {
      const a = map[o - u - v]!,
        b = map[o - v]!,
        c = map[o]!,
        d = map[o - u]!;
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (inside) this.quad(a, b, c, d);
      else this.quad(a, d, c, b);
    };
    const X = 1,
      Y = nx,
      Z = nx * ny;
    for (let k = 1; k < nz - 1; k++)
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const o = i + nx * (j + ny * k);
          const inside = val[o]! < 0;
          if (inside !== val[o + X]! < 0) face(o, Y, Z, inside);
          if (inside !== val[o + Y]! < 0) face(o, Z, X, inside);
          if (inside !== val[o + Z]! < 0) face(o, X, Y, inside);
        }
    return this;
  }

  /** Move finished vertices (millimetres) , keeping their normals. */
  warp(fn: (v: THREE.Vector3) => void) {
    for (let i = 0; i < this.pos.length; i += 3) {
      _p.set(this.pos[i]! * 1000, this.pos[i + 1]! * 1000, this.pos[i + 2]! * 1000);
      fn(_p);
      this.pos[i] = _p.x * 0.001;
      this.pos[i + 1] = _p.y * 0.001;
      this.pos[i + 2] = _p.z * 0.001;
    }
    return this;
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("surf", new THREE.Uint8BufferAttribute(this.srf, 4, true));
    g.setIndex(this.idx);
    return g;
  }

  mesh(material: THREE.Material, name = "") {
    const m = new THREE.Mesh(this.geometry(), material);
    m.name = name;
    return m;
  }
}

/** Round the corners of an outline. */
export function rounded(pts: [number, number][], r: number | number[], n = 5): [number, number][] {
  const out: [number, number][] = [];
  const L = pts.length;
  pts.forEach((p, i) => {
    const rr = typeof r === "number" ? r : (r[i] ?? 0);
    const a = pts[(i + L - 1) % L]!,
      b = pts[(i + 1) % L]!;
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]),
      lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const d = Math.min(rr, la * 0.48, lb * 0.48);
    if (d < 1e-3) return void out.push(p);
    const s = [p[0] + ((a[0] - p[0]) / la) * d, p[1] + ((a[1] - p[1]) / la) * d];
    const e = [p[0] + ((b[0] - p[0]) / lb) * d, p[1] + ((b[1] - p[1]) / lb) * d];
    for (let k = 0; k <= n; k++) {
      const t = k / n,
        u = 1 - t;
      out.push([u * u * s[0]! + 2 * u * t * p[0] + t * t * e[0]!, u * u * s[1]! + 2 * u * t * p[1] + t * t * e[1]!]);
    }
  });
  return out;
}

export function circle(x: number, y: number, r: number, n = 24): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const a = (Math.PI * 2 * i) / n;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });
}

export const smoothstep = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Polynomial smooth minimum. */
export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/** Distance to a capsule whose radius runs from ra to rb. */
export function cone(x: number, y: number, z: number, a: V3, b: V3, ra: number, rb: number) {
  const bx = b[0] - a[0],
    by = b[1] - a[1],
    bz = b[2] - a[2];
  const px = x - a[0],
    py = y - a[1],
    pz = z - a[2];
  const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1)));
  const qx = px - bx * t,
    qy = py - by * t,
    qz = pz - bz * t;
  return Math.sqrt(qx * qx + qy * qy + qz * qz) - (ra + (rb - ra) * t);
}

// --- Surface shader -------------------------------------------------------

const SIZE = 48;
let noiseTex: THREE.Data3DTexture | null = null;

/** Tiling 3D noise. R: soft fbm. G: fine grit. B: mid-scale mottling. */
function noise3() {
  if (noiseTex) return noiseTex;
  let seed = 8712;
  const rnd = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    return (seed >>> 8) / 0xffffff;
  };
  const lattice = (n: number) => {
    const v = Float32Array.from({ length: n * n * n }, rnd);
    const at = (x: number, y: number, z: number) => v[(x % n) + n * ((y % n) + n * (z % n))]!;
    return (x: number, y: number, z: number) => {
      const X = x * n,
        Y = y * n,
        Z = z * n;
      const i = Math.floor(X),
        j = Math.floor(Y),
        k = Math.floor(Z);
      const s = (t: number) => t * t * (3 - 2 * t);
      const u = s(X - i),
        w = s(Y - j),
        q = s(Z - k);
      const l = (a: number, b: number, t: number) => a + (b - a) * t;
      return l(
        l(l(at(i, j, k), at(i + 1, j, k), u), l(at(i, j + 1, k), at(i + 1, j + 1, k), u), w),
        l(l(at(i, j, k + 1), at(i + 1, j, k + 1), u), l(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), w),
        q,
      );
    };
  };
  const [a, b, c, d, e] = [4, 8, 16, 12, 24].map(lattice) as ReturnType<typeof lattice>[];
  const data = new Uint8Array(SIZE ** 3 * 4);
  let o = 0;
  for (let z = 0; z < SIZE; z++)
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const u = x / SIZE,
          v = y / SIZE,
          w = z / SIZE;
        data[o++] = 255 * (0.56 * a!(u, v, w) + 0.29 * b!(u, v, w) + 0.15 * c!(u, v, w));
        data[o++] = 255 * rnd();
        data[o++] = 255 * (0.6 * d!(u, v, w) + 0.4 * e!(u, v, w));
        data[o++] = 255;
      }
  const t = new THREE.Data3DTexture(data, SIZE, SIZE, SIZE);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  noiseTex = t;
  return t;
}

const HEAD = /* glsl */ `
uniform mediump sampler3D forgeNoise;
uniform float forgeSnow;
varying vec3 vForge;
varying vec3 vForgeN;
varying vec4 vSurf;
float forgeH, forgeRough, forgeMetal, forgeGlow;
vec3 fn3(vec3 p) { return texture(forgeNoise, p).rgb; }
// Two axes along the surface, picked from the dominant normal.
vec2 forgeWeave(vec3 p) {
  vec3 a = abs(vForgeN);
  return a.y > max(a.x, a.z) ? p.xz : a.x > a.z ? p.zy : p.xy;
}
`;

// `p` is in millimetres on the part. Heights are in millimetres too.
const PAINT = /* glsl */ `
#include <color_fragment>
{
  vec3 p = vForge;
  int kind = int(vSurf.z * 15.94 + .5);
  float px = length(fwidth(p));
  float fine = 1. - smoothstep(.12, .7, px);
  float mid = 1. - smoothstep(.8, 4., px);
  forgeRough = vSurf.x; forgeMetal = vSurf.y; forgeH = 0.; forgeGlow = 0.;
  vec3 c = diffuseColor.rgb;
  float wear = vSurf.w;
  if (kind == 0 || kind == 7) {
    vec3 soft = fn3(p * .011), grit = fn3(p * .13);
    vec3 streak = fn3(vec3(p.x * .09, p.y * .09, p.z * .007));
    float rub = smoothstep(.5, .8, soft.r * .55 + grit.b * .32 + wear * .3);
    float worn = clamp(wear * (.1 + .9 * smoothstep(.44, .66, soft.b * .62 + grit.b * .38)) + rub * .1, 0., 1.);
    if (kind == 7) {
      forgeH = (grit.g - .5) * .05 * fine;
      forgeRough += (grit.b - .5) * .16;
      worn *= .6;
    } else {
      forgeRough += (soft.r - .5) * .16 + (streak.b - .5) * .14 * mid;
      forgeH = (streak.g - .5) * .006 * fine;
    }
    c *= .86 + .28 * soft.b;
    vec3 bare = mix(vec3(.46,.455,.44), c * 1.5, step(.5, max(c.r, c.g)));
    c = mix(c, bare, worn * .62 * forgeMetal);
    forgeRough = mix(forgeRough, .4, worn * .6);
    // Oil and frost bloom gather away from the handled edges.
    float grime = smoothstep(.52, .74, fn3(p * .021 + 3.1).r) * (1. - wear);
    c *= 1. - .22 * grime; forgeRough += .1 * grime;
  } else if (kind == 1 || kind == 8) {
    // Growth rings around an off-axis heart, warped along the grain. Spacing
    // wanders so the figure never reads as printed stripes.
    vec3 warp = fn3(vec3(p.x * .0061, p.y * .0061, p.z * .0013));
    vec3 drift = fn3(vec3(p.x * .013 + .4, p.y * .013, p.z * .0021));
    vec3 figure = fn3(vec3(p.x * .004, p.y * .004 + p.z * .002, p.z * .012));
    float r = length(vec2(p.x * 1.25 + 26., p.y * .8 + 88. + p.z * .05)) + warp.r * 74. + drift.b * 9.;
    float ring = r * .19 + 2.6 * fn3(vec3(r * .009, .37, .61)).b;
    float saw = fract(ring);
    float late = smoothstep(.1, .9, saw) * (1. - smoothstep(.9, 1., saw));
    float depth = .35 + .65 * fn3(vec3(floor(ring) * .173, .21, .5)).g;
    float pore = fn3(vec3(p.x * .23, p.y * .23, p.z * .0085)).g;
    float fibre = fn3(vec3(p.x * .085, p.y * .085, p.z * .004)).b;
    float fibre2 = fn3(vec3(p.x * .19, p.y * .19, p.z * .006)).b;
    float open = smoothstep(.66, .92, pore) * fine;
    c *= mix(1.16, .5, late * depth * (.35 + .65 * mid));
    c *= .52 + .56 * fibre + .4 * (fibre2 - .2) * mid;
    c *= .7 + .62 * smoothstep(.28, .72, figure.r);
    if (kind == 8) {
      float ply = p.x * .42;
      float band = step(.5, fract(ply)) ;
      float seam = 1. - smoothstep(.0, .1, abs(fract(ply * 2.) - .5) * 2. - .82);
      c *= mix(.72, 1.2, band) * mix(.72, 1., seam * mid + 1. - mid);
    }
    c = mix(c, c * vec3(.3,.23,.2), open * .8);
    forgeH = -open * .05 + (fibre - .5) * .02 * fine;
    float handled = smoothstep(.45, .7, fn3(p * .0062 + 1.7).r);
    forgeRough += .1 * open - .1 * handled + .1 * (late - .5);
    // Dents and rubbed corners show paler wood.
    c = mix(c, c * 1.4 + vec3(.02,.012,.006), wear * smoothstep(.42, .66, fn3(p * .03).b) * .6);
  } else if (kind == 2 || kind == 6 || kind == 4) {
    vec2 w = forgeWeave(p);
    vec3 soft = fn3(p * .0052), grit = fn3(p * .083);
    if (kind == 2) {
      float twill = sin((w.x + w.y) * 2.1) * sin((w.x - w.y) * .7);
      float fuzz = grit.g * .6 + grit.b * .4;
      c *= .62 + .56 * fuzz * mid + .28 * (1. - mid) + .1 * twill * fine;
      forgeH = (fuzz * .22 + twill * .035) * fine;
      c = mix(c, vec3(dot(c, vec3(.333))) * 1.25 + .012, smoothstep(.72, .95, grit.g) * .3 * mid);
    } else if (kind == 6) {
      float thread = sin(w.x * 4.4) * sin(w.y * 4.4);
      c *= .86 + .2 * thread * fine + .2 * (grit.b - .5) * mid;
      forgeH = thread * .06 * fine;
    } else {
      vec2 k = w * vec2(.9, .8);
      float row = abs(fract(k.y + abs(fract(k.x) - .5) * .9) - .5) * 2.;
      float rib = abs(fract(k.x) - .5) * 2.;
      float knit = (1. - pow(rib, 3.)) * (.45 + .55 * row);
      float show = 1. - smoothstep(.25, 1.1, px);
      c *= mix(.82, .42 + .76 * knit, show);
      c *= .9 + .24 * (grit.g - .5) * mid;
      forgeH = knit * .5 * show;
    }
    c *= .74 + .52 * soft.r;
    // Damp and mud darken patches of the cloth; nap lifts at grazing angles.
    float damp = smoothstep(.52, .72, fn3(p * .0031 + 7.3).r);
    c *= 1. - .26 * damp; forgeRough -= .1 * damp;
    c = mix(c, c * 1.35 + .008, wear * smoothstep(.4, .7, grit.b));
    float graze = pow(1. - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.), 3.);
    c *= 1. + graze * .55;
  } else if (kind == 3) {
    vec3 soft = fn3(p * .008), grain = fn3(p * .085), grit = fn3(p * .19);
    float cells = abs(grain.b - .5) * 2.;
    float crease = 1. - smoothstep(.0, .2, cells);
    c *= .72 + .5 * soft.r;
    c *= 1. - .14 * crease * mid;
    float scuff = smoothstep(.5, .78, soft.b * .55 + grit.b * .25 + wear * .42);
    c = mix(c, c * 1.55 + vec3(.012,.008,.005), scuff * .5);
    forgeRough += .16 * scuff - .1 * soft.r + .06 * crease;
    forgeH = (cells * .13 + grit.g * .02) * fine;
  } else if (kind == 5) {
    vec3 soft = fn3(p * .01), grit = fn3(p * .16);
    c *= .9 + .2 * soft.r;
    c.r *= 1. + .12 * (soft.b - .5);
    forgeRough += .12 * (grit.b - .5);
    forgeH = grit.g * .03 * fine;
  } else if (kind == 10) {
    vec3 tuft = fn3(p * vec3(.05, .021, .05)), grit = fn3(p * vec3(.21,.05,.21));
    float strand = grit.g * .5 + tuft.b * .5;
    c *= .4 + 1.15 * strand;
    forgeH = strand * 1.4 * mid;
  } else if (kind == 9) {
    forgeGlow = wear;
  }
  forgeRough = clamp(forgeRough, .06, 1.);
  diffuseColor.rgb = c;
}
`;

const BUMP = /* glsl */ `
#include <normal_fragment_maps>
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec2 dh = vec2(dFdx(forgeH), dFdy(forgeH)) * .001;
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 g = sign(det) * (dh.x * r1 + dh.y * r2);
  normal = normalize(max(abs(det), 1e-12) * normal - g);
  if (forgeSnow > 0.) {
    vec3 wn = inverseTransformDirection(normal, viewMatrix);
    float lie = fn3(vForge * .0065).r * .7 + fn3(vForge * .031).b * .3;
    float snow = smoothstep(.62, .9, wn.y * .72 + lie * .62) * forgeSnow;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.68,.76), snow);
    forgeRough = mix(forgeRough, .82, snow); forgeMetal *= 1. - snow; forgeGlow *= 1. - snow * .5;
  }
  roughnessFactor = forgeRough;
  metalnessFactor = forgeMetal;
}
`;

/**
 * One physically based material for every forged part. `snow` settles on
 * upward faces. `glow` scales the emissive strips (HDR, so they bloom).
 */
export function forgeMaterial(opts: { snow?: number; glow?: number } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.userData.rifleFinish = true;
  const snow = opts.snow ?? 0,
    glow = opts.glow ?? 6;
  m.customProgramCacheKey = () => "forge";
  m.onBeforeCompile = (s) => {
    s.uniforms.forgeNoise = { value: noise3() };
    s.uniforms.forgeSnow = { value: snow };
    s.uniforms.forgeGlowK = { value: glow };
    s.vertexShader =
      "attribute vec4 surf; varying vec4 vSurf; varying vec3 vForge; varying vec3 vForgeN;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vSurf = surf; vForge = position * 1000.; vForgeN = normal;",
      );
    s.fragmentShader =
      HEAD +
      "uniform float forgeGlowK;\n" +
      s.fragmentShader
        .replace("#include <color_fragment>", PAINT)
        .replace("#include <normal_fragment_maps>", BUMP)
        .replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * forgeGlow * forgeGlowK * dot(diffuse, vec3(.3333));",
        );
  };
  return m;
}
