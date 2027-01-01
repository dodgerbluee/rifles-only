/**
 * The lobby from the outside: stats need the game's secret, sign-in and sign-up have limits,
 * and a forged X-Forwarded-For does not get round them.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAccountBook, generatePlayerKey } from "../server/accounts.mjs";
import { readIngestToken, sameToken } from "../server/ingest.mjs";
import { clientAddress, createGate, createLimiter, createProxyList } from "../server/limits.mjs";

let failed = 0;
function check(name: string, ok: boolean, extra = "") {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${extra ? `  ${extra}` : ""}`);
}

const freePort = () =>
  new Promise<number>((done) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => done(port));
    });
  });

const dirs: string[] = [];
async function lobby(env: Record<string, string>, run: (at: string, dir: string, log: () => string) => Promise<void>, prepare?: (dir: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), "rifles-lobby-"));
  dirs.push(dir);
  await prepare?.(dir);
  const port = await freePort();
  const clean = { ...process.env };
  for (const k of ["INGEST_TOKEN", "TRUSTED_PROXIES", "ACCOUNTS_PATH", "CAREER_PATH", "ROLE"]) delete clean[k];
  const child = spawn(process.execPath, ["server/start.mjs"], {
    cwd: join(import.meta.dirname, ".."),
    env: { ...clean, HOST: "127.0.0.1", PORT: String(port), DATA_DIR: dir, GAME_STATIC: "", APP_VERSION: "9.8.7", ...env },
  });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (out += d));
  const gone = new Promise((done) => child.on("exit", done));
  try {
    for (let i = 0; i < 100 && !out.includes(" on http://"); i++) await new Promise((r) => setTimeout(r, 50));
    await run(`http://127.0.0.1:${port}`, dir, () => out);
  } finally {
    child.kill();
    await gone;
  }
}

const post = (url: string, body: object, headers: Record<string, string> = {}) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

const player = generatePlayerKey();
const round = (id: string) => ({
  gameId: "default",
  matchId: "m",
  round: id,
  kind: "round",
  lines: [{ playerKey: player, kills: 3, won: true }],
});
const ingest = (at: string, id: string, headers: Record<string, string>, extra = {}) =>
  post(`${at}/api/career/ingest`, { ...round(id), ...extra }, headers).then((r) => r.status);

const PASSWORD = "longrifle41";
const withReed = async (dir: string) => {
  const made = await createAccountBook(join(dir, "accounts.json")).signup({ email: "reed@example.com", username: "reed", password: PASSWORD });
  if (!made.ok) throw new Error("no account");
};
const login = (at: string, user: string, password: string, headers = {}) => post(`${at}/api/login`, { user, password }, headers);

try {
  // No token, or the old public default that existing compose files still send.
  for (const env of [{}, { INGEST_TOKEN: "" }, { INGEST_TOKEN: "rifles-ingest" }] as Record<string, string>[]) {
    const name = `INGEST_TOKEN=${env.INGEST_TOKEN ?? "unset"}`;
    await lobby(env, async (at, dir) => {
      check(`${name}: the old public token is refused`, (await ingest(at, "1", { "x-ingest-token": "rifles-ingest" }, { token: "rifles-ingest" })) === 401);
      check("a stranger cannot list a server", (await post(`${at}/api/heartbeat`, { id: "fake" })).status === 401);
      check(`${name}: no token from a local address is refused`, (await ingest(at, "1", {})) === 401);
      const file = join(dir, "ingest-token");
      check(`${name}: the lobby makes a secret only it can read`, existsSync(file) && (statSync(file).mode & 0o077) === 0);
      const secret = readIngestToken(dir);
      check(`${name}: the game's secret is accepted`, (await ingest(at, "1", { "x-ingest-token": secret })) === 200);
      check(`${name}: one letter off is refused`, (await ingest(at, "2", { "x-ingest-token": `${secret.slice(0, -1)}${secret.endsWith("0") ? "1" : "0"}` })) === 401);
    });
  }
  await lobby({ INGEST_TOKEN: "a-private-one" }, async (at, dir) => {
    check("a token the owner set is accepted", (await ingest(at, "1", { "x-ingest-token": "a-private-one" })) === 200);
    check("and then no secret file is made", !existsSync(join(dir, "ingest-token")));
  });
  check("an empty secret matches nothing", !sameToken("", "") && !sameToken("x", ""));

  await lobby(
    {},
    async (at, _dir, log) => {
      for (const p of ["/healthz", "/health"]) check(`${p} answers`, (await fetch(at + p)).status === 200);
      check("the release number is served", (await (await fetch(`${at}/api/version`)).json()).version === "9.8.7");

      // All at once: each must be counted before its password is checked.
      const burst = await Promise.all(Array.from({ length: 16 }, () => login(at, "reed", "wrong-password").then((r) => r.status)));
      check("a burst gets ten guesses at one account", burst.filter((s) => s === 401).length === 10 && burst.filter((s) => s === 429).length === 6, burst.join());
      const shut = await login(at, "reed", PASSWORD, { "x-forwarded-for": "203.0.113.9" });
      check("the account stays shut, whatever address is claimed", shut.status === 429 && Number(shut.headers.get("retry-after")) > 0);
      check("the log says why a proxy's visitors share a limit", log().includes("TRUSTED_PROXIES"));

      const junk: number[] = [];
      for (let i = 0; i < 25; i++) junk.push((await login(at, `nobody${i}`, "wrong-password", { "x-forwarded-for": `198.51.100.${i}` })).status);
      check("made-up names run into the address limit", junk.slice(0, 20).every((s) => s === 401) && junk.slice(20).every((s) => s === 429), junk.join());
    },
    withReed,
  );

  await lobby(
    { TRUSTED_PROXIES: "127.0.0.1" },
    async (at) => {
      for (let i = 0; i < 31; i++) await login(at, `nobody${i}`, "wrong-password", { "x-forwarded-for": "198.51.100.7" });
      check("behind a trusted proxy the pest is shut out", (await login(at, "reed", PASSWORD, { "x-forwarded-for": "198.51.100.7" })).status === 429);
      check("and cannot hide behind a made-up first hop", (await login(at, "reed", PASSWORD, { "x-forwarded-for": "203.0.113.1, 198.51.100.7" })).status === 429);
      check("while others sign in", (await login(at, "reed", PASSWORD, { "x-forwarded-for": "203.0.113.9" })).status === 200);

      const signup = (i: number, from: string) =>
        post(`${at}/api/register`, { email: `p${i}@example.com`, username: `player${i}`, password: PASSWORD }, { "x-forwarded-for": from }).then((r) => r.status);
      const made: number[] = [];
      for (let i = 0; i < 21; i++) made.push(await signup(i, "198.51.100.8"));
      check("one address makes twenty accounts an hour", made.slice(0, 20).every((s) => s === 200) && made[20] === 429, made.join());
      check("another address still can", (await signup(50, "203.0.113.10")) === 200);
    },
    withReed,
  );
} finally {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
}

{
  let t = 0;
  const limit = createLimiter({ max: 2, windowMs: 100, maxKeys: 3, now: () => t });
  limit.add("a");
  limit.add("a");
  check("the limit holds until the window ends", limit.wait("a") === 100);
  for (const k of ["b", "c", "d", "e"]) limit.add(k);
  check("junk neither grows the table nor shuts newcomers out", limit.size === 3 && limit.wait("new") === 0);
  limit.add("e");
  t = 100;
  check("and then it opens again", limit.wait("e") === 0);
}
{
  const trusted = createProxyList("10.0.0.0/8, fd00::/8, nonsense, 1.2.3.4/99", () => {});
  check("a stranger's header is ignored", clientAddress("203.0.113.5", "1.1.1.1", trusted) === "203.0.113.5");
  check("the hop before our proxies counts", clientAddress("::ffff:10.0.0.2", "1.1.1.1, 203.0.113.5, 10.0.0.9", trusted) === "203.0.113.5");
  check("a bad header falls back to the proxy", clientAddress("10.0.0.2", "junk", trusted) === "10.0.0.2");
  check("one IPv6 home is one visitor", clientAddress("2001:db8:1:2:aaaa::1", "", trusted) === clientAddress("2001:db8:1:2::9", "", trusted));
  check("the next home is another", clientAddress("2001:db8:1:3::9", "", trusted) !== clientAddress("2001:db8:1:2::9", "", trusted));
}
{
  const gate = createGate({ running: 2, waiting: 3 });
  let now = 0;
  let most = 0;
  const job = async () => {
    most = Math.max(most, ++now);
    await new Promise((r) => setTimeout(r, 5));
    now -= 1;
    return true;
  };
  const done = await Promise.all(Array.from({ length: 9 }, () => gate(job)));
  check("two hashes run at once, three wait, the rest are turned away", most === 2 && done.filter(Boolean).length === 5, `most=${most}`);
  check("the gate opens again afterwards", (await gate(job)) === true);
}

if (failed) {
  console.error(`\n${failed} case(s) failed`);
  process.exit(1);
}
console.log("\nthe lobby keeps strangers out");
