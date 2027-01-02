/** Escape closes the match menu and it stays closed, whatever the browser does with the mouse. */
import { createAimLock } from "../src/aim-lock.ts";

let failed = 0;
function check(name: string, ok: boolean) {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}`);
}

function rig(answer: () => boolean) {
  const r = { t: 0, asks: 0, menu: false, hint: false, queue: [] as (() => void)[] };
  const aim = createAimLock({
    request: () => {
      r.asks += 1;
      return answer() ? Promise.resolve() : Promise.reject(new Error("refused"));
    },
    blocked: () => r.menu,
    needClick: (on) => (r.hint = on),
    now: () => r.t,
    later: (fn) => void r.queue.push(fn),
  });
  return { r, aim };
}
const settle = () => new Promise((done) => setTimeout(done, 0));

{
  const { r, aim } = rig(() => true);
  aim.escapeDown();
  aim.take();
  check("does not ask while Escape is down", r.asks === 0 && r.hint);
  aim.escapeUp();
  check("asks once Escape is up", r.asks === 1);
  aim.changed(true);
  check("the click hint goes once the mouse is taken", !r.hint);
  r.t = 2000;
  check("Escape later on is the player asking for the menu", aim.changed(false));
}
{
  const { r, aim } = rig(() => false);
  aim.take();
  for (let i = 0; i < 20; i++) {
    await settle();
    r.queue.splice(0).forEach((f) => f());
  }
  check("a refusal is retried, but not for ever", r.asks === 6);
  check("then the player is told to click", r.hint);
}
{
  const { r, aim } = rig(() => true);
  aim.take();
  aim.changed(true);
  r.t = 100;
  check("the browser snatching the mouse back does not open the menu", !aim.changed(false) && r.hint);
}
{
  const { r, aim } = rig(() => false);
  aim.take();
  await settle();
  r.menu = true;
  aim.drop();
  r.queue.splice(0).forEach((f) => f());
  check("opening a menu stops the asking", r.asks === 1 && !r.hint);
}

{
  const { r, aim } = rig(() => true);
  aim.escapeDown();
  aim.escapeUp();
  check("Escape on its own never takes the mouse", r.asks === 0);
}

if (failed) process.exit(1);
