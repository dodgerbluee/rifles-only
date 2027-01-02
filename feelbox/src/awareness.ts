import * as THREE from "three";

/** What the screen tells you about the world: who hit you and from where, your side, the sites, and what is about to go off. */
type Spot = { x: number; y: number; z: number };

/** Degrees clockwise from straight ahead to `at`, as seen by someone facing `yaw`. */
export function bearing(from: { x: number; z: number }, yaw: number, at: { x: number; z: number }) {
  const dx = at.x - from.x;
  const dz = at.z - from.z;
  const ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
  const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return (Math.atan2(right, ahead) * 180) / Math.PI;
}

export type SeenShot = { id: number; x: number; y: number; z: number; tx: number; ty: number; tz: number; flesh: boolean; at: number };

/** Which of the last few shots went into someone standing at `p`. */
export function whoHit(shots: readonly SeenShot[], p: Spot, now: number, skip: number, window = 0.4): SeenShot | null {
  let best: SeenShot | null = null;
  let miss = 1.5;
  for (const s of shots) {
    if (s.id === skip || now - s.at > window) continue;
    // A body is a post, so height counts for less than being off to one side.
    const d = Math.hypot(s.tx - p.x, s.tz - p.z) + Math.max(0, Math.abs(s.ty - p.y - 1) - 1) + (s.flesh ? 0 : 0.5);
    if (d < miss) {
      miss = d;
      best = s;
    }
  }
  return best;
}

const HOLD = 1.9;

export function createHurtDir(root: HTMLElement) {
  const arcs = Array.from({ length: 4 }, () => {
    const el = document.createElement("i");
    root.append(el);
    return { el, from: null as Spot | null, t: 0 };
  });
  return {
    hit(from: Spot, amount: number) {
      // The same rifle again moves its own mark instead of stacking a second.
      const a = arcs.find((q) => q.from && q.t > 0 && Math.hypot(q.from.x - from.x, q.from.z - from.z) < 3) ?? arcs.reduce((p, q) => (q.t < p.t ? q : p));
      a.from = { ...from };
      a.t = HOLD;
      a.el.style.setProperty("--w", String(Math.min(1, 0.55 + amount / 110)));
      a.el.classList.remove("on");
      void a.el.offsetWidth;
      a.el.classList.add("on");
    },
    tick(dt: number, me: { x: number; z: number }, yaw: number, on: boolean) {
      for (const a of arcs) {
        if (!a.from) continue;
        a.t = on ? a.t - dt : 0;
        if (a.t <= 0) {
          a.from = null;
          a.el.style.opacity = "0";
          a.el.classList.remove("on");
          continue;
        }
        a.el.style.opacity = String(Math.min(1, a.t / 0.7));
        a.el.style.transform = `rotate(${bearing(me, yaw, a.from).toFixed(1)}deg)`;
      }
    },
  };
}

export type Mark = {
  key: string;
  kind: "mate" | "site" | "wire" | "frag";
  at: Spot;
  label?: string;
  sub?: string;
  /** Keep it at the edge of the screen when it is out of view. */
  pin?: boolean;
  dim?: boolean;
  team?: string;
};

const _p = new THREE.Vector3();

/** Where a point falls on a screen `w` by `h`. Points behind you are pushed to the edge they are nearest. */
export function place(camera: THREE.Camera, at: Spot, w: number, h: number, pad: number) {
  _p.set(at.x, at.y, at.z).applyMatrix4(camera.matrixWorldInverse);
  const behind = _p.z > -0.05;
  const sideX = _p.x;
  const sideY = _p.y;
  _p.applyMatrix4(camera.projectionMatrix);
  let x = (_p.x * 0.5 + 0.5) * w;
  let y = (-_p.y * 0.5 + 0.5) * h;
  const off = behind || x < pad || x > w - pad || y < pad || y > h - pad;
  if (off) {
    let dx = behind ? sideX : x - w / 2;
    let dy = behind ? -sideY : y - h / 2;
    if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) dy = 1;
    const k = Math.min((w / 2 - pad) / Math.max(1e-6, Math.abs(dx)), (h / 2 - pad) / Math.max(1e-6, Math.abs(dy)));
    dx *= k;
    dy *= k;
    x = w / 2 + dx;
    y = h / 2 + dy;
  }
  return { x, y, off, turn: Math.atan2(y - h / 2, x - w / 2) };
}

export function createMarks(root: HTMLElement) {
  const live = new Map<string, { el: HTMLElement; b: HTMLElement; s: HTMLElement; text: string; sub: string }>();
  const make = (m: Mark) => {
    const el = document.createElement("div");
    el.className = `mk ${m.kind}`;
    const i = document.createElement("i");
    const b = document.createElement("b");
    const s = document.createElement("span");
    el.append(i, b, s);
    root.append(el);
    const row = { el, b, s, text: "", sub: "" };
    live.set(m.key, row);
    return row;
  };
  return {
    tick(camera: THREE.Camera, marks: readonly Mark[], aiming: boolean) {
      const w = innerWidth;
      const h = innerHeight;
      const seen = new Set<string>();
      for (const m of marks) {
        const q = place(camera, m.at, w, h, h * 0.07);
        if (q.off && !m.pin) continue;
        seen.add(m.key);
        const row = live.get(m.key) ?? make(m);
        if (row.text !== (m.label ?? "")) row.b.textContent = row.text = m.label ?? "";
        if (row.sub !== (m.sub ?? "")) row.s.textContent = row.sub = m.sub ?? "";
        row.el.classList.toggle("off", q.off);
        if (m.team) row.el.dataset.team = m.team;
        // Nothing may sit on top of what you are aiming at.
        const mid = Math.hypot(q.x - w / 2, q.y - h / 2) / h;
        const clear = m.kind === "frag" ? 1 : Math.min(1, Math.max(0.12, (mid - 0.03) / 0.11));
        row.el.style.opacity = String((m.dim ? 0.42 : 0.95) * clear * (aiming && m.kind !== "frag" ? 0.35 : 1));
        row.el.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`;
        row.el.style.setProperty("--turn", `${q.turn.toFixed(2)}rad`);
      }
      for (const [k, row] of live) {
        if (seen.has(k)) continue;
        row.el.remove();
        live.delete(k);
      }
    },
  };
}

/** Kills close together. */
export const CHAIN = 5;
export function chainWord(n: number, roundKills: number, foes: number) {
  if (foes >= 4 && roundKills >= foes) return "Ace";
  return ["", "", "Double kill", "Triple kill", "Quad kill", "Five in a row"][Math.min(5, n)] ?? "";
}
