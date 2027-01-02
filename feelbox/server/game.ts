/**
 * Dedicated Last Wire instance. All browsers are clients. Restarting this
 * process starts a fresh match.
 */
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocket, WebSocketServer } from "ws";
import { SNAP_HZ, TICK_HZ } from "../src/netFeel";
import { createWireBuf, packSnap } from "../src/netWire";
import { createRoom } from "../src/room";
import { admitPlayer, createAccountBook, defaultAccountPath, defaultDataDir, isPlayerKey } from "./accounts.mjs";
import { loadServerConfig } from "./config";
import { allowed } from "./events.mjs";
import { PLAYER_HEADER, readPlayer } from "./identity.mjs";
import { ingestTokenPath, readIngestToken } from "./ingest.mjs";

const HOST = process.env.HOST ?? "0.0.0.0";
const PORT = Number(process.env.PORT ?? 8081);
const LOBBY_URL = process.env.LOBBY_URL ?? "";
const GAME_ID = process.env.GAME_ID ?? "default";
const cfg = loadServerConfig();
const GAME_NAME = process.env.GAME_NAME ?? cfg.name;
const HEARTBEAT_MS = 15_000;
const DEAD_MS = 45_000;
const HELLO_MS = 5_000;
const LOBBY_BEAT_MS = 2000;
const MAX_NAME = 24;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ACCOUNT_PATH = defaultAccountPath(ROOT);
const DATA_DIR = defaultDataDir(ROOT);
const VERSION = process.env.APP_VERSION || "dev";
const book = createAccountBook(ACCOUNT_PATH);

/** @typedef {{ id: number, name: string, playerKey: string, ws: import("ws").WebSocket, helloed: boolean, lastSeen: number }} Peer */

const sim = createRoom({
  id: GAME_ID,
  name: GAME_NAME,
  mapId: cfg.map,
  perTeam: cfg.perTeam,
  rotation: cfg.rotation,
  firstTo: cfg.firstTo,
  swapAfter: cfg.swapAfter,
  freezeTime: cfg.freezeTime,
  championsHold: cfg.championsHold,
  botSkill: cfg.botSkill,
  highlights: cfg.highlights,
  friendlyFire: cfg.friendlyFire,
  oneShot: cfg.oneShot,
});
/** @type {Map<number, any>} */
const peers = new Map();
let nextId = 1;
const wireBuf = createWireBuf();
let wireFull = true;

function send(ws, obj) {
  sendRaw(ws, JSON.stringify(obj));
}

function sendRaw(ws, raw) {
  if (ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(raw);
  } catch {
    /* ignore */
  }
}

function living() {
  return [...peers.values()].filter((p) => p.helloed && p.ws.readyState === WebSocket.OPEN);
}

function cleanName(value, id) {
  if (typeof value !== "string") return `Rifle ${id}`;
  const n = value.trim().slice(0, MAX_NAME);
  return !n || /^you$/i.test(n) ? `Rifle ${id}` : n;
}

function cleanKey(value) {
  return isPlayerKey(value) ? value : "";
}

function stampKeys(snap) {
  if (!snap || !Array.isArray(snap.pawns)) return snap;
  for (const pawn of snap.pawns) {
    const peer = typeof pawn.netId === "number" ? peers.get(pawn.netId) : undefined;
    if (peer?.playerKey) pawn.playerKey = peer.playerKey;
  }
  return snap;
}

function peerForSlot(slotId) {
  const snap = sim.snapshot();
  const pawn = snap.pawns.find((p) => p.id === slotId);
  if (!pawn || !(pawn.netId > 0)) return null;
  return peers.get(pawn.netId) ?? null;
}

function moderate(event) {
  const key = cleanKey(event.playerKey);
  const slotId = Number(event.slotId);
  const fromSlot = Number.isFinite(slotId) ? peerForSlot(slotId) : null;
  const targetKey = key || fromSlot?.playerKey || "";
  if (event.kind === "ban" && targetKey) {
    try {
      book.ban(targetKey);
    } catch (err) {
      console.warn(`[game] the ban lasts only until they join again: ${err instanceof Error ? err.message : err}`);
    }
  }
  let dropped = false;
  for (const p of [...peers.values()]) {
    const matchKey = targetKey && p.playerKey === targetKey;
    const matchSlot = fromSlot && p.id === fromSlot.id;
    if (matchKey || matchSlot) {
      drop(p.id, event.kind === "ban" ? "banned" : "kicked");
      dropped = true;
    }
  }
  if (!dropped && event.kind === "kick") sim.event(0, event);
}

function drop(id, reason) {
  const p = peers.get(id);
  if (!p) return;
  peers.delete(id);
  try {
    p.ws.close(1000, reason);
  } catch {
    /* ignore */
  }
  if (p.helloed) {
    sim.leave(id);
    for (const o of living()) send(o.ws, { type: "peerLeave", id });
  }
}

function parseJson(raw) {
  if (typeof raw !== "string" && !Buffer.isBuffer(raw)) return null;
  try {
    const msg = JSON.parse(typeof raw === "string" ? raw.toString("utf8") : raw.toString("utf8"));
    return msg && typeof msg === "object" ? msg : null;
  } catch {
    return null;
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const health = url.pathname === "/healthz" || url.pathname === "/health";
  if (health || url.pathname === "/status") {
    const body = health ? "ok" : JSON.stringify(sim.status());
    res.writeHead(200, { "content-type": health ? "text/plain; charset=utf-8" : "application/json" });
    res.end(body);
    return;
  }
  res.writeHead(404);
  res.end("game ws");
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== "/ws") {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

/** Changes to the role count at once where both share the account file; otherwise from the next join. */
function isAdmin(peer) {
  const rec = book.get(peer.playerKey);
  return rec ? rec.admin === true : peer.admin;
}

wss.on("connection", (ws, req) => {
  const id = nextId++;
  // The lobby says who this is. What the browser says about itself is only a name and a look.
  const note = req.headers[PLAYER_HEADER];
  const player = readPlayer(note, readIngestToken(DATA_DIR));
  if (note && !player) {
    console.warn(`[game] cannot check who the lobby let in: both must use the same INGEST_TOKEN, or the same data folder (${DATA_DIR}), and agree on the time`);
  }
  const peer = { id, name: `Rifle ${id}`, playerKey: player?.playerKey ?? "", admin: player?.admin === true, ws, helloed: false, lastSeen: Date.now() };
  peers.set(id, peer);

  const helloTimer = setTimeout(() => {
    if (!peer.helloed) drop(id, "no hello");
  }, HELLO_MS);

  ws.on("message", (raw) => {
    peer.lastSeen = Date.now();
    const msg = parseJson(raw);
    if (!msg || typeof msg.type !== "string") return;
    if (msg.type === "pong") return;
    if (msg.type === "rtt") {
      const t = Number(msg.t);
      if (Number.isFinite(t)) send(ws, { type: "rtt", t });
      return;
    }

    if (msg.type === "hello") {
      if (peer.helloed) return;
      const gate = note && !player ? { ok: false, reason: "setup" } : admitPlayer(book, peer.playerKey);
      if (!gate.ok) {
        send(ws, { type: "rejected", reason: gate.reason });
        drop(id, gate.reason);
        return;
      }
      peer.helloed = true;
      clearTimeout(helloTimer);
      peer.name = cleanName(msg.name, id);
      wireFull = true;
      send(ws, { type: "welcome", id, role: "client" });
      const map = sim.mapState();
      send(ws, { type: "map", mapId: map.mapId, spec: map.spec });
      for (const o of living()) {
        if (o.id === id) continue;
        send(ws, { type: "peerJoin", id: o.id, name: o.name });
        send(o.ws, { type: "peerJoin", id, name: peer.name });
      }
      return;
    }

    if (!peer.helloed) return;

    if (msg.type === "input") {
      sim.setInput(id, msg.input ?? msg);
      return;
    }
    if (msg.type === "event") {
      const event = allowed(msg.event, { playerKey: peer.playerKey, isAdmin: () => isAdmin(peer) });
      if (!event) return;
      if (event.kind === "kick" || event.kind === "ban") {
        moderate(event);
        return;
      }
      sim.event(id, event);
      if (event.kind === "changeMap") {
        wireFull = true;
        const map = sim.mapState();
        for (const o of living()) send(o.ws, { type: "map", mapId: map.mapId, spec: map.spec });
      }
    }
  });

  ws.on("close", () => {
    clearTimeout(helloTimer);
    if (peers.has(id)) drop(id, "closed");
  });
  ws.on("error", () => {
    clearTimeout(helloTimer);
    if (peers.has(id)) drop(id, "error");
  });
});

/** Retry queue so a 401/blip does not drop a finished round forever. */
const careerOutbox: object[] = [];
let careerFlushing = false;

function enqueueCareer(body: object | null | undefined) {
  if (!body) return;
  careerOutbox.push(body);
  if (careerOutbox.length > 64) careerOutbox.splice(0, careerOutbox.length - 64);
  void flushCareer();
}

async function flushCareer() {
  if (careerFlushing || !LOBBY_URL) return;
  careerFlushing = true;
  try {
    while (careerOutbox.length) {
      const body = careerOutbox[0]!;
      const ok = await ingestCareer(body);
      if (!ok) break;
      careerOutbox.shift();
    }
  } finally {
    careerFlushing = false;
  }
}

let last = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  sim.tick(dt);
  const drain = sim.drainCareer();
  enqueueCareer(drain.round);
  enqueueCareer(drain.match);
}, 1000 / TICK_HZ).unref?.();

setInterval(() => {
  void flushCareer();
}, 2000).unref?.();

setInterval(() => {
  const snap = stampKeys(sim.snapshot());
  const packed = packSnap(snap, wireBuf, wireFull);
  wireFull = false;
  const raw = JSON.stringify(packed);
  for (const p of living()) sendRaw(p.ws, raw);
}, 1000 / SNAP_HZ).unref?.();

setInterval(() => {
  const now = Date.now();
  for (const p of [...peers.values()]) {
    if (now - p.lastSeen > DEAD_MS) {
      drop(p.id, "timeout");
      continue;
    }
    send(p.ws, { type: "ping", t: now });
  }
}, HEARTBEAT_MS).unref?.();

const NO_TOKEN = `waiting for the lobby's ${ingestTokenPath(DATA_DIR)}: both must mount the same data folder, or set the same INGEST_TOKEN`;
const WRONG_TOKEN = "the lobby does not accept this game: INGEST_TOKEN or the data folder differs between the two";

/** These calls repeat every two seconds, so say a thing once, not every time. */
let lastTrouble = "";
function trouble(message: string) {
  if (message !== lastTrouble) console.warn(`[game] ${message}`);
  lastTrouble = message;
}

async function ingestCareer(body: object) {
  if (!LOBBY_URL) return false;
  const token = readIngestToken(DATA_DIR);
  if (!token) {
    trouble(NO_TOKEN);
    return false;
  }
  try {
    const res = await fetch(new URL("/api/career/ingest", LOBBY_URL), {
      method: "POST",
      headers: { "content-type": "application/json", "x-ingest-token": token },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      trouble(res.status === 401 ? WRONG_TOKEN : `ingest ${res.status}`);
      return false;
    }
    lastTrouble = "";
    return true;
  } catch (err) {
    trouble(`ingest failed: ${err instanceof Error ? err.message : err}`);
    return false;
  }
}

async function beatLobby() {
  if (!LOBBY_URL) return;
  const token = readIngestToken(DATA_DIR);
  if (!token) {
    trouble(NO_TOKEN);
    return;
  }
  try {
    const res = await fetch(new URL("/api/heartbeat", LOBBY_URL), {
      method: "POST",
      headers: { "content-type": "application/json", "x-ingest-token": token },
      body: JSON.stringify(sim.status()),
    });
    if (res.status === 401) trouble(WRONG_TOKEN);
  } catch {
    /* lobby may be restarting */
  }
}

if (LOBBY_URL) {
  setInterval(() => {
    void beatLobby();
  }, LOBBY_BEAT_MS).unref?.();
  void beatLobby();
}

function shutdown() {
  for (const p of peers.values()) {
    try {
      p.ws.close();
    } catch {
      /* ignore */
    }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref?.();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

server.listen(PORT, HOST, () => {
  console.log(`Rifles Only ${VERSION} game ${GAME_NAME} on http://${HOST}:${PORT}  (/ws)  accounts ${ACCOUNT_PATH}`);
});
