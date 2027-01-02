/**
 * Taking the mouse for aiming. Browsers give it up on Escape and then refuse it for about a second,
 * or until a click. So Escape must be let go before asking, and a refusal is not the player leaving.
 */
const RETRY_MS = 300;
const TRIES = 6;
/** Losing the mouse this soon after getting it is the browser taking it back. */
const SNATCH_MS = 350;

export type AimLockDeps = {
  request: () => Promise<unknown> | void;
  /** A menu is open, so the mouse stays free. */
  blocked: () => boolean;
  /** Tell the player to click, or stop telling them. */
  needClick: (on: boolean) => void;
  now?: () => number;
  later?: (fn: () => void, ms: number) => void;
};

export function createAimLock(deps: AimLockDeps) {
  const now = deps.now ?? (() => performance.now());
  const later = deps.later ?? ((fn, ms) => void setTimeout(fn, ms));
  let held = false;
  let waiting = false;
  let wanted = false;
  let gotAt = -1e9;
  let run = 0;

  function ask(id: number, left: number) {
    if (id !== run || held || waiting || deps.blocked()) return;
    const refused = () => {
      if (id !== run || held || deps.blocked()) return;
      deps.needClick(true);
      if (left > 1) later(() => ask(id, left - 1), RETRY_MS);
    };
    try {
      const r = deps.request();
      if (r) r.catch(refused);
    } catch {
      refused();
    }
  }

  return {
    /** Ask for the mouse. */
    take() {
      if (deps.blocked()) return;
      run += 1;
      wanted = waiting;
      if (waiting) deps.needClick(true);
      else ask(run, TRIES);
    },
    /** Escape went down: ask for nothing until it comes up. */
    escapeDown() {
      waiting = true;
    },
    escapeUp() {
      if (!waiting) return;
      waiting = false;
      if (!wanted) return;
      wanted = false;
      ask(run, TRIES);
    },
    /** A menu opened, or the match ended. */
    drop() {
      run += 1;
      wanted = false;
      deps.needClick(false);
    },
    /** Call on every pointer lock change. True when the player let go on purpose. */
    changed(locked: boolean) {
      const was = held;
      held = locked;
      if (locked) {
        gotAt = now();
        deps.needClick(false);
        return false;
      }
      if (!was) return false;
      if (now() - gotAt < SNATCH_MS && !deps.blocked()) {
        deps.needClick(true);
        return false;
      }
      return true;
    },
  };
}
