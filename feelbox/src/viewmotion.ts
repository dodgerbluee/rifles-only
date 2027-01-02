/**
 * The weight of what you carry. Everything here moves the rig the weapons hang from, or the
 * height of your eyes. It never turns the camera, so the crosshair and the shot stay honest.
 */
export type MotionIn = {
  yaw: number;
  pitch: number;
  /** Ground covered this frame, metres, in your own frame: right, ahead. */
  right: number;
  ahead: number;
  grounded: boolean;
  vy: number;
  ads: boolean;
  /** Height of the eyes the stance asks for. */
  eye: number;
  /** Height of the feet. */
  feet: number;
  /** 0 still, 1 as designed. */
  amount: number;
};

export type MotionOut = {
  x: number;
  y: number;
  z: number;
  pitch: number;
  yaw: number;
  roll: number;
  /** Eased eye height above the feet, steps and landings included. */
  eye: number;
  /** Lean of the whole view into a strafe, radians. */
  tilt: number;
};

/** A damped spring. Stepped finely, so a slow frame never throws it. */
class Spring {
  x = 0;
  v = 0;
  constructor(private stiff: number, private damp: number) {}
  step(to: number, dt: number) {
    const n = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += ((to - this.x) * this.stiff - this.v * this.damp) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  rest() {
    this.x = this.v = 0;
  }
}

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const ease = (t: number) => t * t * (3 - 2 * t);
/** Same pace as the footsteps, so each dip lands on a step. */
const GAIT = 2.2;
/** Seconds to bring a weapon up. */
export const DRAW = 0.34;

export function createViewMotion() {
  const lagYaw = new Spring(170, 19);
  const lagPitch = new Spring(170, 19);
  const slide = new Spring(120, 18);
  const push = new Spring(120, 18);
  const drop = new Spring(190, 17);
  const kickP = new Spring(210, 15);
  const kickR = new Spring(180, 13);
  const kickZ = new Spring(260, 20);
  let was: { yaw: number; pitch: number; feet: number } | null = null;
  let gait = 0;
  let go = 0;
  let clock = 0;
  let draw = 0;
  let eye = 0;
  let stairs = 0;
  let fell = 0;
  let air = false;
  const out: MotionOut = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, eye: 0, tilt: 0 };

  return {
    out,
    /** A weapon was swapped in: start it low. */
    raise() {
      draw = 1;
    },
    /** The shot. `k` is 1 for an iron rifle. */
    kick(k: number, side: number) {
      kickP.v += 2.6 * k;
      kickR.v += side * 1.7 * k;
      kickZ.v += 0.75 * k;
    },
    /** Forget the last place, so a spawn is not a lurch. */
    reset() {
      was = null;
      for (const s of [lagYaw, lagPitch, slide, push, drop, kickP, kickR, kickZ]) s.rest();
      go = stairs = fell = 0;
      air = false;
      draw = 1;
    },
    tick(dt: number, a: MotionIn): MotionOut {
      if (!(dt > 0)) return out;
      if (!was) {
        was = { yaw: a.yaw, pitch: a.pitch, feet: a.feet };
        eye = a.eye;
      }
      clock += dt;
      const turn = Math.atan2(Math.sin(a.yaw - was.yaw), Math.cos(a.yaw - was.yaw)) / dt;
      const nod = (a.pitch - was.pitch) / dt;
      const rise = a.feet - was.feet;
      was.yaw = a.yaw;
      was.pitch = a.pitch;
      was.feet = a.feet;

      // Eyes. Stances take a moment, and stairs are a slope.
      eye += (a.eye - eye) * (1 - Math.exp(-dt * 15));
      if (a.grounded && !air && Math.abs(rise) > 0.02 && Math.abs(rise) < 0.56) stairs = clamp(stairs - rise, -0.6, 0.6);
      stairs *= Math.exp(-dt * 13);

      // Landing: knees give with the fall.
      if (!a.grounded) {
        air = true;
        fell = Math.max(fell, -a.vy);
      } else if (air) {
        air = false;
        if (fell > 1.5) drop.v -= Math.min(2.6, fell * 0.3);
        fell = 0;
      }
      const sink = drop.step(0, dt);

      const pace = Math.hypot(a.right, a.ahead) / dt;
      if (a.grounded && pace < 14) gait += Math.hypot(a.right, a.ahead) * GAIT;
      go += ((a.grounded ? clamp(pace / 5.85, 0, 1.25) : 0) - go) * (1 - Math.exp(-dt * 10));
      draw = Math.max(0, draw - dt / DRAW);

      const m = clamp(a.amount, 0, 1.5);
      // Down the sights the front post must stay on the shot, so nearly everything is let go.
      const hip = a.ads ? 0.1 : 1;
      const ly = lagYaw.step(clamp(-turn * 0.011, -0.1, 0.1), dt);
      const lp = lagPitch.step(clamp(-nod * 0.01, -0.075, 0.075), dt);
      const sx = slide.step(clamp(-a.right / dt / 5.85, -1.2, 1.2), dt);
      const sz = push.step(clamp(a.ahead / dt / 5.85, -1.2, 1.2), dt);
      const kp = kickP.step(0, dt);
      const kr = kickR.step(0, dt);
      const kz = kickZ.step(0, dt);

      const swing = Math.sin(gait) * go;
      const dip = Math.abs(Math.cos(gait)) * go;
      const breathe = Math.sin(clock * 1.5);
      const drift = Math.sin(clock * 0.63 + 1);
      const calm = 1 - Math.min(1, go);
      const low = ease(draw);

      out.x = m * hip * (swing * 0.0105 + ly * 0.1 + sx * 0.011 + drift * 0.0012 * calm);
      out.y = m * hip * (-dip * 0.0115 - lp * 0.09 + breathe * 0.0019 * calm + sink * 0.28 + clamp(-a.vy * 0.0035, -0.014, 0.022) * (a.grounded ? 0 : 1)) - low * 0.2;
      out.z = m * hip * (sz * 0.009) + kz * (a.ads ? 0.12 : 1) * 0.55;
      out.pitch = m * hip * (lp + dip * 0.01 + breathe * 0.0035 * calm + sink * 0.5) - low * 0.62 + kp * (a.ads ? 0 : 0.5);
      out.yaw = m * hip * (ly + swing * 0.011 + drift * 0.003 * calm);
      out.roll = m * hip * (ly * 0.55 + sx * 0.05 + swing * 0.014) + low * 0.22 + kr * (a.ads ? 0 : 0.45);
      out.eye = eye + stairs + sink * 0.42 * Math.min(1, m + 0.25) - m * dip * (a.ads ? 0.006 : 0.016);
      out.tilt = m * sx * 0.008;
      return out;
    },
  };
}
