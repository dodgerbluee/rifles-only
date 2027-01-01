/**
 * A player key is public: everyone in the match sees it. Only the session cookie says who
 * you are, and only an admin runs the match. Plays both against a thief and a guest.
 */
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";
import { createAccountBook, generatePlayerKey } from "../server/accounts.mjs";
import { allowed } from "../server/events.mjs";
import { PLAYER_HEADER, readPlayer, writePlayer } from "../server/identity.mjs";
import { createSessions, IDLE_MS, MAX_MS } from "../server/sessions.mjs";
import { unpackSnap } from "../src/netWire.ts";
import type { Snapshot } from "../src/net.ts";
import { game, lobby, post } from "./lib/servers.ts";

let failed = 0;
function check(name: string, ok: boolean, extra = "") {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${extra ? `  ${extra}` : ""}`);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean | Promise<boolean>, ms = 6000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await ok()) return true;
  return false;
}

const PASSWORD = "longrifle41";
type Me = { key: string; cookie: string; setCookie: string };
async function signup(at: string, username: string, headers: Record<string, string> = {}): Promise<Me> {
  const res = await post(`${at}/api/register`, { email: `${username}@example.com`, username, password: PASSWORD }, headers);
  const setCookie = res.headers.get("set-cookie") ?? "";
  return { key: (await res.json()).playerKey, cookie: setCookie.split(";")[0]!, setCookie };
}
const status = (url: string, headers: Record<string, string> = {}) => fetch(url, { headers }).then((r) => r.status);

type Msg = Record<string, any>;
function play(url: string, headers: Record<string, string>, hello: object) {
  const got: Msg[] = [];
  let snap: Snapshot | null = null;
  let code = 0;
  let http = 0;
  const ws = new WebSocket(url, { headers });
  ws.on("open", () => ws.send(JSON.stringify({ type: "hello", ...hello })));
  ws.on("message", (raw) => {
    const m = JSON.parse(String(raw));
    if (m.type !== "snap") got.push(m);
    else snap = unpackSnap(m as any, snap);
  });
  ws.on("close", (c) => (code = c));
  ws.on("unexpected-response", (_req, res) => {
    http = res.statusCode ?? 0;
    ws.terminate();
  });
  ws.on("error", () => {});
  return {
    got,
    keys: () => (snap?.pawns ?? []).map((p) => p.playerKey).filter(Boolean) as string[],
    code: () => code,
    http: () => http,
    saw: (type: string) => until(() => got.some((m) => m.type === type)),
    rejected: () => got.find((m) => m.type === "rejected")?.reason as string | undefined,
    send: (event: object) => ws.send(JSON.stringify({ type: "event", event })),
    close: () => ws.close(),
  };
}

await lobby({}, async (at, dir, _log, gamePort) => {
  const ws = `${at.replace("http", "ws")}/play/ws`;
  const owner = await signup(at, "owner");
  const reed = await signup(at, "reed");
  const thief = await signup(at, "thief");

  // --- the cookie
  check("the cookie is out of reach of scripts and other sites", /HttpOnly/.test(reed.setCookie) && /SameSite=Lax/.test(reed.setCookie) && /Max-Age=604800/.test(reed.setCookie));
  check("plain HTTP still works", !/Secure/.test(reed.setCookie));
  check("over HTTPS it is Secure", /Secure/.test((await signup(at, "secure", { "x-forwarded-proto": "https" })).setCookie));
  const file = join(dir, "sessions.json");
  check("only a hash is kept, readable by nobody else", !readFileSync(file, "utf8").includes(reed.cookie.split("=")[1]!) && (statSync(file).mode & 0o077) === 0);

  // --- accounts
  const mine = await (await fetch(`${at}/api/account`, { headers: { cookie: reed.cookie } })).json();
  check("the account is the cookie's", mine.username === "reed" && mine.admin === false);
  check("a key alone reads no account", (await status(`${at}/api/account?key=${reed.key}`)) === 401);
  check("nor a record", (await status(`${at}/api/career?key=${reed.key}`)) === 401 && (await status(`${at}/api/career/board?keys=${reed.key}`)) === 401);
  check("a key alone changes nothing", (await post(`${at}/api/account`, { playerKey: reed.key, name: "Stolen" })).status === 401);
  await post(`${at}/api/account`, { playerKey: reed.key, name: "Stolen" }, { cookie: thief.cookie });
  const book = createAccountBook(join(dir, "accounts.json"));
  check("with another's key you rename only yourself", book.get(reed.key)?.name === "reed" && book.get(thief.key)?.name === "Stolen");
  check("another website cannot post for you", (await post(`${at}/api/account`, { name: "X" }, { cookie: reed.cookie, origin: "https://evil.example.com" })).status === 403);
  check("nor one the browser marks as foreign", (await post(`${at}/api/logout`, {}, { cookie: reed.cookie, "sec-fetch-site": "same-site" })).status === 403);
  check("our own page can", (await post(`${at}/api/account`, { name: "reed" }, { cookie: reed.cookie, origin: at })).status === 200);

  // --- map studio
  const map = { id: "yard", title: "Yard", bounds: {} };
  for (const where of ["studio-maps", "studio-draft"]) {
    check(`${where}: a guest is refused`, (await post(`${at}/api/${where}`, map)).status === 401);
    check(`${where}: a player is refused`, (await post(`${at}/api/${where}`, map, { cookie: reed.cookie })).status === 403);
    check(`${where}: the admin saves`, (await post(`${at}/api/${where}`, map, { cookie: owner.cookie })).status === 200);
  }

  // --- server list
  const list = async () => (await (await fetch(`${at}/api/servers`)).json()) as Msg[];
  check("a stranger cannot list a server", (await post(`${at}/api/heartbeat`, { id: "fake", name: "Fake" })).status === 401);
  check("nor can an admin's browser", (await post(`${at}/api/heartbeat`, { id: "fake" }, { cookie: owner.cookie })).status === 401 && !(await list()).length);

  await game(at, dir, gamePort, async (gameLog) => {
    check("the real game is listed", await until(async () => (await list()).some((s) => s.online)), gameLog().slice(0, 200));

    // --- joining
    const a = play(ws, { cookie: reed.cookie, origin: at }, { name: "reed" });
    check("a signed-in player joins", await a.saw("welcome"));
    a.send({ kind: "joinTeam", team: "ember", name: "reed" });
    const t = play(ws, { cookie: thief.cookie, origin: at, [PLAYER_HEADER]: writePlayer({ playerKey: reed.key, admin: true }, "guess") }, { name: "reed", playerKey: reed.key });
    check("the thief joins as themselves", await t.saw("welcome"));
    check("and sees the other's key, as everyone does", await until(() => t.keys().includes(reed.key)));
    t.send({ kind: "joinTeam", team: "stone", name: "reed", playerKey: reed.key });
    check("claiming it still seats them under their own", await until(() => t.keys().includes(thief.key)));
    await sleep(300);
    check("and the other's key is seated once", t.keys().filter((k) => k === reed.key).length === 1, t.keys().length.toString());

    const g = play(ws, { origin: at }, { name: "ghost", playerKey: reed.key });
    check("a copied key without a cookie is turned away", (await g.saw("rejected")) && g.rejected() === "register");
    const forged = play(ws, { origin: at, [PLAYER_HEADER]: writePlayer({ playerKey: reed.key, admin: true }, "guess") }, { name: "ghost", playerKey: reed.key });
    check("so is a forged note to the lobby", (await forged.saw("rejected")) && forged.rejected() === "register");
    const evil = play(ws, { cookie: reed.cookie, origin: "https://evil.example.com" }, { name: "reed" });
    check("another website cannot open a match", await until(() => evil.http() === 403));
    for (const [what, headers] of [["nothing", {}], ["a forged note", { [PLAYER_HEADER]: writePlayer({ playerKey: reed.key, admin: true }, "guess") }]] as const) {
      const direct = play(`ws://127.0.0.1:${gamePort}/ws`, headers, { name: "ghost", playerKey: reed.key });
      check(`the game itself refuses ${what}`, await direct.saw("rejected"), direct.rejected());
    }

    // --- running the match
    const maps = (p: typeof a) => p.got.filter((m) => m.type === "map").length;
    for (const event of [{ kind: "kick", playerKey: reed.key }, { kind: "ban", playerKey: reed.key }, { kind: "changeMap", mapId: "cove" }, { kind: "restart" }, { kind: "cow", slotId: 0 }, { kind: "rules", oneShot: true }, { kind: "addBot", team: "ember" }]) t.send(event);
    (t as any).send(null);
    t.send({ kind: "nonsense" });
    await sleep(700);
    check("a player cannot kick, ban or change the map", a.code() === 0 && !book.isBanned(reed.key) && maps(a) === 1, `code=${a.code()} maps=${maps(a)}`);

    const o = play(ws, { cookie: owner.cookie, origin: at }, { name: "owner" });
    await o.saw("welcome");
    o.send({ kind: "changeMap", mapId: "cove" });
    check("the admin changes the map", await until(() => maps(a) === 2));
    o.send({ kind: "ban", playerKey: thief.key });
    check("and bans", await until(() => t.code() === 1000 && book.isBanned(thief.key)));
    const again = play(ws, { cookie: thief.cookie, origin: at }, { name: "x" });
    check("who then cannot come back", (await again.saw("rejected")) && again.rejected() === "banned");

    const run = (...args: string[]) => execFileSync(process.execPath, ["server/admin.mjs", ...args], { cwd: join(import.meta.dirname, ".."), env: { ...process.env, DATA_DIR: dir, ACCOUNTS_PATH: join(dir, "accounts.json") }, encoding: "utf8", stdio: "pipe" });
    run("remove", "owner");
    o.send({ kind: "changeMap", mapId: "wharf" });
    await sleep(500);
    check("a former admin loses it at once", maps(a) === 2 && (await post(`${at}/api/studio-maps`, map, { cookie: owner.cookie })).status === 403);
    run("add", "reed");
    check("the command names an admin", run().includes("Admins: reed") && (await post(`${at}/api/studio-maps`, map, { cookie: reed.cookie })).status === 200);

    // --- signing out
    const out = await post(`${at}/api/logout`, {}, { cookie: reed.cookie });
    check("signing out clears the cookie and leaves the match", /Max-Age=0/.test(out.headers.get("set-cookie") ?? "") && (await until(() => a.code() === 4001)));
    check("and the old cookie is worth nothing", (await status(`${at}/api/account`, { cookie: reed.cookie })) === 401);
    o.close();
  });
});

{
  // Notes cannot be kept for later.
  const key = generatePlayerKey();
  const note = writePlayer({ playerKey: key, admin: false }, "s", 1000);
  check("a fresh note is believed", readPlayer(note, "s", 2000)?.playerKey === key);
  check("an old one is not", readPlayer(note, "s", 62_000) === null);
  check("nor one without a secret", readPlayer(writePlayer({ playerKey: key, admin: true }, "x", 1000), "", 1000) === null);
  check("nor one that was altered", readPlayer(`${Buffer.from(JSON.stringify({ playerKey: key, admin: true, at: 1000 })).toString("base64url")}.${note.split(".")[1]}`, "s", 1000) === null);
  const may = (event: unknown, admin: boolean) => allowed(event, { playerKey: key, isAdmin: () => admin }) !== null;
  check("only known requests count", !may(null, true) && !may({ kind: "x" }, true) && !may({ kind: "ban" }, false) && may({ kind: "ban" }, true) && may({ kind: "shot" }, false));
  check("a seat is credited to whoever takes it", allowed({ kind: "joinTeam", playerKey: generatePlayerKey() }, { playerKey: key, isAdmin: () => false })?.playerKey === key);
}

const dir = mkdtempSync(join(tmpdir(), "rifles-sessions-"));
try {
  let t = 1_000_000_000;
  const file = join(dir, "sessions.json");
  const now = () => t;
  const key = generatePlayerKey();
  const s = createSessions(file, { now });
  const idle = s.open(key);
  t += IDLE_MS - 1;
  check("a session lasts twelve idle hours", s.find(idle) === key);
  check("and survives a restart", createSessions(file, { now }).find(idle) === key);
  t += IDLE_MS;
  check("then it ends", s.find(idle) === "");
  const busy = s.open(key);
  for (const end = t + MAX_MS - 1000; t < end; t = Math.min(end, t + IDLE_MS / 2)) s.find(busy);
  check("in use it lasts up to seven days", s.find(busy) === key);
  t += 1000;
  check("and no longer", s.find(busy) === "");

  const accounts = join(dir, "accounts.json");
  const book = createAccountBook(accounts);
  await book.signup({ email: "a@example.com", username: "first", password: PASSWORD });
  await book.signup({ email: "b@example.com", username: "second", password: PASSWORD });
  check("the first account runs the server, the second does not", book.admins().join() === "first");
  const old = JSON.parse(readFileSync(accounts, "utf8"));
  for (const rec of Object.values(old.accounts) as Msg[]) delete rec.admin;
  writeFileSync(accounts, JSON.stringify(old));
  await book.signup({ email: "c@example.com", username: "third", password: PASSWORD });
  check("an older server promotes nobody by itself", book.admins().length === 0);
  writeFileSync(accounts, '{"accounts": {');
  const late = await book.signup({ email: "d@example.com", username: "fourth", password: PASSWORD }).then((r: Msg) => r.ok, () => false);
  check("a damaged account file is not replaced by a new admin", late === false && readFileSync(accounts, "utf8") === '{"accounts": {');
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (failed) {
  console.error(`\n${failed} case(s) failed`);
  process.exit(1);
}
console.log("\na player key opens nothing");
