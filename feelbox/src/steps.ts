import { consumeStride, GAIT_PER_DIST } from "./pawn";
import type { Stride } from "./pawn";

/** Turns movement into footfalls. What a footfall sounds like is the caller's business. */
let gait = 0;
let lastX = 0;
let lastZ = 0;
let primed = false;

export type StepState = {
  x: number;
  z: number;
  grounded: boolean;
  moving: boolean;
  crouch?: boolean;
  ads?: boolean;
  prone?: boolean;
};

/** Call every frame with your own position. */
export function tickSteps(state: StepState, play: (side: Stride, gain: number) => void) {
  if (!primed) {
    lastX = state.x;
    lastZ = state.z;
    primed = true;
    return;
  }
  let dist = Math.hypot(state.x - lastX, state.z - lastZ);
  lastX = state.x;
  lastZ = state.z;
  if (dist > 1.2) {
    gait = 0;
    return;
  }
  dist = Math.min(dist, 0.22);
  const stepping = state.grounded && state.moving && dist > 0.003;
  if (!stepping) return;
  const prev = gait;
  gait += dist * GAIT_PER_DIST;
  const side = consumeStride(prev, gait);
  if (side) play(side, stepGain(state));
}

/** Going low or going slow is how you go quietly. */
export function stepGain(state: { crouch?: boolean; ads?: boolean; prone?: boolean }) {
  if (state.prone) return 0.22;
  if (state.crouch && state.ads) return 0.28;
  if (state.crouch) return 0.34;
  if (state.ads) return 0.5;
  return 1;
}

/** Other people's feet, read off the walk cycle so the sound lands with the boot. */
export function createPawnSteps() {
  const was = new Map<number, number>();
  return {
    tick(id: number, gaitNow: number): Stride | null {
      const prev = was.get(id);
      was.set(id, gaitNow);
      // A rebuilt or teleported pawn jumps its gait; that is not a footstep.
      if (prev == null || gaitNow - prev > 1.5) return null;
      return consumeStride(prev, gaitNow);
    },
    clear: () => was.clear(),
  };
}
