/**
 * Master lobby: static client, server list, and a WebSocket proxy onto the
 * dedicated game process. Never simulates the match.
 */
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocket, WebSocketServer } from "ws";
import { createAccountBook, defaultAccountPath, defaultDataDir, isPlayerKey, publicAccount } from "./accounts.mjs";
import { boardSnippet, createCareerBook, defaultCareerPath, emptyCareer, publicCareer } from "./career.mjs";
import { PLAYER_HEADER, writePlayer } from "./identity.mjs";
import { ensureIngestToken, ingestTokenPath, sameToken } from "./ingest.mjs";
import { clientAddress, createLimiter, createProxyList } from "./limits.mjs";
import { createSessions, sameSite, sessionCookie, sessionToken } from "./sessions.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOST = process.env.HOST ?? "0.0.0.0";
const PORT = Number(process.env.PORT ?? 8080);
const STATIC_ENV = process.env.GAME_STATIC;
const STATIC_DIR = STATIC_ENV === ""
  ? ""
  : path.resolve(ROOT, STATIC_ENV || "dist");
const GAME_WS = process.env.GAME_WS ?? "ws://127.0.0.1:8081/ws";
const STALE_MS = 5000;
const DATA_DIR = defaultDataDir(ROOT);
const DRAFT_PATH = path.join(DATA_DIR, "studio-draft.json");
const MAPS_DIR = path.join(DATA_DIR, "studio-maps");

function mapFileName(id) {
  const slug = String(id || "draft").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "") || "draft";
  return `${slug}.json`;
}
const ACCOUNT_PATH = defaultAccountPath(ROOT);
const accounts = createAccountBook(ACCOUNT_PATH);
const career = createCareerBook(defaultCareerPath(ROOT));
const sessions = createSessions(path.join(DATA_DIR, "sessions.json"));
const VERSION = process.env.APP_VERSION || "dev";

const QUARTER = 15 * 60_000;
const fromTrustedProxy = createProxyList(process.env.TRUSTED_PROXIES);
// Wrong passwords. Only names that exist get an account counter, so made-up ones cannot fill the table.
const wrongByAccount = createLimiter({ max: 10, windowMs: QUARTER });
const wrongByAddress = createLimiter({ max: 30, windowMs: QUARTER });
const signupsByAddress = createLimiter({ max: 20, windowMs: 4 * QUARTER });

const MIME = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".map": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

/** @type {Map<string, { id: string, name: string, map: string, mapTitle: string, phase: string, players: number, max: number, online: boolean, seen: number }>} */
const servers = new Map();

function json(res, code, body) {
  res.writeHead(code, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function readJson(req, max = 16 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let n = 0;
    req.on("data", (c) => {
      n += c.length;
      if (n > max) {
        req.destroy();
        reject(new Error("too large"));
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("bad json"));
      }
    });
    req.on("error", reject);
  });
}

let warnedProxy = false;

function visitor(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded && !warnedProxy && !fromTrustedProxy(String(req.socket.remoteAddress ?? "").replace(/^::ffff:/, ""))) {
    warnedProxy = true;
    console.warn(
      `[lobby] ${req.socket.remoteAddress} passes on visitors' addresses but is not in TRUSTED_PROXIES, so everyone behind it shares one sign-in limit. If it is your reverse proxy, set TRUSTED_PROXIES to its address.`,
    );
  }
  return clientAddress(req.socket.remoteAddress, forwarded, fromTrustedProxy);
}

function tooMany(res, waitMs) {
  res.setHeader("retry-after", String(Math.ceil(waitMs / 1000)));
  json(res, 429, { ok: false, reason: "limit" });
}

/** Only the game may report. Where a request comes from proves nothing: Docker makes the whole internet look local. */
function fromGame(req) {
  return sameToken(req.headers["x-ingest-token"], ensureIngestToken(DATA_DIR));
}

/** The signed-in account, or null. A player key is public, so it never counts as proof. */
function signedIn(req) {
  const key = sessions.find(sessionToken(req));
  return key ? accounts.get(key) : null;
}

/** Answers for itself and returns null unless an admin is asking. */
function requireAdmin(req, res) {
  const rec = signedIn(req);
  if (rec?.admin === true) return rec;
  json(res, rec ? 403 : 401, { ok: false, reason: rec ? "admin" : "auth" });
  return null;
}

function startSession(req, res, rec) {
  endSession(req);
  res.setHeader("set-cookie", sessionCookie(req, sessions.open(rec.playerKey)));
}

/** Open matches, by session, so signing out leaves them too. */
const playing = new Map();

function endSession(req) {
  const token = sessionToken(req);
  sessions.close(token);
  for (const leave of playing.get(token) ?? []) leave();
}

function careerNames(line) {
  const names = {};
  if (!line?.vs) return names;
  for (const key of Object.keys(line.vs)) {
    if (!isPlayerKey(key)) continue;
    const rec = accounts.get(key);
    if (rec?.username) names[key] = rec.username;
    else if (rec?.name) names[key] = rec.name;
  }
  return names;
}

function authPayload(rec) {
  const pub = publicAccount(rec);
  if (!pub) return null;
  return { ok: true, ...pub };
}

function listServers() {
  const now = Date.now();
  const out = [];
  for (const s of servers.values()) {
    out.push({
      id: s.id,
      name: s.name,
      map: s.map,
      mapTitle: s.mapTitle,
      phase: s.phase,
      players: s.players,
      max: s.max,
      online: now - s.seen < STALE_MS,
    });
  }
  return out;
}

function resolveStatic(root, pathname) {
  let rel = decodeURIComponent(pathname.split("?")[0] || "/");
  if (rel === "/") rel = "/index.html";
  const full = path.normalize(path.join(root, rel));
  const rootN = path.normalize(root + path.sep);
  if (full !== path.normalize(root) && !full.startsWith(rootN)) return null;
  if (existsSync(full) && statSync(full).isDirectory()) {
    return path.join(full, "index.html");
  }
  if (existsSync(full) && statSync(full).isFile()) return full;
  if (!path.extname(rel)) return path.join(root, "index.html");
  return full;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (url.pathname === "/healthz" || url.pathname === "/health") {
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    res.end("ok");
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD" && !sameSite(req)) {
    json(res, 403, { ok: false, reason: "origin" });
    return;
  }

  if (url.pathname === "/api/version" && req.method === "GET") {
    json(res, 200, { version: VERSION });
    return;
  }

  if (url.pathname === "/api/servers" && req.method === "GET") {
    json(res, 200, listServers());
    return;
  }

  if (url.pathname === "/api/studio-maps" && req.method === "GET") {
    if (!existsSync(MAPS_DIR)) {
      json(res, 200, []);
      return;
    }
    try {
      const files = readdirSync(MAPS_DIR).filter((f) => f.endsWith(".json"));
      const list = [];
      for (const f of files) {
        try {
          const spec = JSON.parse(readFileSync(path.join(MAPS_DIR, f), "utf8"));
          if (spec?.id && spec.bounds) list.push({ id: spec.id, title: spec.title || spec.id });
        } catch {
          /* skip */
        }
      }
      json(res, 200, list);
    } catch {
      json(res, 200, []);
    }
    return;
  }

  if (url.pathname.startsWith("/api/studio-maps/") && req.method === "GET") {
    const id = decodeURIComponent(url.pathname.slice("/api/studio-maps/".length));
    const file = path.join(MAPS_DIR, mapFileName(id));
    if (!existsSync(file)) {
      json(res, 404, { ok: false });
      return;
    }
    try {
      json(res, 200, JSON.parse(readFileSync(file, "utf8")));
    } catch {
      json(res, 400, { ok: false });
    }
    return;
  }

  if (url.pathname === "/api/studio-maps" && req.method === "POST") {
    if (!requireAdmin(req, res)) return;
    const chunks = [];
    let n = 0;
    req.on("data", (c) => {
      n += c.length;
      if (n > 256 * 1024) req.destroy();
      else chunks.push(c);
    });
    req.on("end", () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!body || typeof body.id !== "string" || !body.bounds) {
          json(res, 400, { ok: false });
          return;
        }
        mkdirSync(MAPS_DIR, { recursive: true });
        const file = path.join(MAPS_DIR, mapFileName(body.id));
        writeFileSync(file, `${JSON.stringify(body, null, 2)}\n`);
        writeFileSync(DRAFT_PATH, `${JSON.stringify(body, null, 2)}\n`);
        json(res, 200, { ok: true, id: body.id });
      } catch {
        json(res, 400, { ok: false });
      }
    });
    return;
  }

  if (url.pathname === "/api/studio-draft" && req.method === "GET") {
    if (!existsSync(DRAFT_PATH)) {
      json(res, 404, { ok: false });
      return;
    }
    try {
      json(res, 200, JSON.parse(readFileSync(DRAFT_PATH, "utf8")));
    } catch {
      json(res, 400, { ok: false });
    }
    return;
  }

  if (url.pathname === "/api/studio-draft" && req.method === "POST") {
    if (!requireAdmin(req, res)) return;
    const chunks = [];
    let n = 0;
    req.on("data", (c) => {
      n += c.length;
      if (n > 256 * 1024) req.destroy();
      else chunks.push(c);
    });
    req.on("end", () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!body || typeof body.id !== "string" || !body.bounds) {
          json(res, 400, { ok: false });
          return;
        }
        writeFileSync(DRAFT_PATH, `${JSON.stringify(body, null, 2)}\n`);
        json(res, 200, { ok: true, path: "studio-draft.json" });
      } catch {
        json(res, 400, { ok: false });
      }
    });
    return;
  }

  if (url.pathname === "/api/register" && req.method === "POST") {
    const from = visitor(req);
    void readJson(req)
      .then(async (body) => {
        const wait = signupsByAddress.wait(from);
        if (wait) {
          tooMany(res, wait);
          return;
        }
        signupsByAddress.add(from);
        const result = await accounts.signup({
          email: body?.email,
          username: body?.username,
          password: body?.password,
          name: body?.name,
          look: typeof body?.look === "string" ? body.look : "",
        });
        if (!result.ok) {
          const clash = result.reason === "username" || result.reason === "email";
          const code = clash ? 409 : result.reason === "busy" ? 503 : 400;
          // A typo costs nothing. A clash counts, or this would list who has an account.
          if (!clash) signupsByAddress.refund(from);
          json(res, code, { ok: false, reason: result.reason });
          return;
        }
        const payload = authPayload(result.rec);
        if (!payload) {
          json(res, 500, { ok: false });
          return;
        }
        startSession(req, res, result.rec);
        json(res, 200, payload);
      })
      .catch(() => json(res, 400, { ok: false }));
    return;
  }

  if (url.pathname === "/api/login" && req.method === "POST") {
    const from = visitor(req);
    void readJson(req)
      .then(async (body) => {
        const user = body?.user ?? body?.username ?? body?.email;
        const account = accounts.find(user)?.playerKey;
        const wait = Math.max(wrongByAddress.wait(from), account ? wrongByAccount.wait(account) : 0);
        if (wait) {
          tooMany(res, wait);
          return;
        }
        // Counted before the check, so a burst sent at once cannot slip past the limit.
        wrongByAddress.add(from);
        if (account) wrongByAccount.add(account);
        const result = await accounts.login({ user, password: body?.password });
        if (result.ok || result.reason === "busy") {
          wrongByAddress.refund(from);
          if (account) wrongByAccount.refund(account);
        }
        if (result.reason === "busy") {
          json(res, 503, { ok: false, reason: "busy" });
          return;
        }
        if (!result.ok) {
          json(res, 401, { ok: false, reason: "auth" });
          return;
        }
        if (account) wrongByAccount.clear(account);
        const payload = authPayload(result.rec);
        if (!payload) {
          json(res, 401, { ok: false, reason: "auth" });
          return;
        }
        startSession(req, res, result.rec);
        json(res, 200, payload);
      })
      .catch(() => json(res, 400, { ok: false }));
    return;
  }

  if (url.pathname === "/api/logout" && req.method === "POST") {
    endSession(req);
    res.setHeader("set-cookie", sessionCookie(req, ""));
    json(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/account" && req.method === "GET") {
    const payload = authPayload(signedIn(req));
    json(res, payload ? 200 : 401, payload ?? { ok: false, reason: "auth" });
    return;
  }

  if (url.pathname === "/api/account" && req.method === "POST") {
    const me = signedIn(req);
    if (!me) {
      json(res, 401, { ok: false, reason: "auth" });
      return;
    }
    void readJson(req)
      .then((body) => {
        const rec = accounts.register({
          playerKey: me.playerKey,
          name: body?.name,
          look: typeof body?.look === "string" ? body.look : "",
        });
        if (!rec) {
          json(res, 400, { ok: false });
          return;
        }
        json(res, 200, { ok: true, name: rec.name, look: rec.look });
      })
      .catch(() => json(res, 400, { ok: false }));
    return;
  }

  if (url.pathname === "/api/career/ingest" && req.method === "POST") {
    void readJson(req)
      .then((body) => {
        if (!fromGame(req)) {
          json(res, 401, { ok: false, reason: "auth" });
          return;
        }
        const result = career.ingest(body);
        if (!result.ok) {
          json(res, 400, { ok: false, reason: result.reason });
          return;
        }
        json(res, 200, { ok: true, duplicate: !!result.duplicate });
      })
      .catch(() => json(res, 400, { ok: false }));
    return;
  }

  if (url.pathname === "/api/career" && req.method === "GET") {
    const key = signedIn(req)?.playerKey;
    if (!key) {
      json(res, 401, { ok: false, reason: "auth" });
      return;
    }
    const rec = career.get(key) ?? emptyCareer(key);
    json(res, 200, { ok: true, ...publicCareer(rec, careerNames(rec)) });
    return;
  }

  if (url.pathname === "/api/career/board" && req.method === "GET") {
    if (!signedIn(req)) {
      json(res, 401, { ok: false, reason: "auth" });
      return;
    }
    const keys = (url.searchParams.get("keys") ?? "")
      .split(",")
      .map((k) => k.trim())
      .filter(isPlayerKey)
      .slice(0, 16);
    const rows = career.board(keys);
    const out = {};
    for (const key of keys) {
      const snip = boardSnippet(rows[key]);
      if (snip) out[key] = snip;
    }
    json(res, 200, { ok: true, board: out });
    return;
  }

  if (url.pathname === "/api/heartbeat" && req.method === "POST") {
    if (!fromGame(req)) {
      json(res, 401, { ok: false, reason: "auth" });
      return;
    }
    void readJson(req)
      .then((body) => {
        const id = typeof body.id === "string" && body.id ? body.id : "default";
        servers.set(id, {
          id,
          name: typeof body.name === "string" ? body.name : "Last Wire",
          map: typeof body.map === "string" ? body.map : "wharf",
          mapTitle: typeof body.mapTitle === "string" ? body.mapTitle : "Wharf",
          phase: typeof body.phase === "string" ? body.phase : "live",
          players: Number(body.players) || 0,
          max: Number(body.max) || 10,
          online: true,
          seen: Date.now(),
        });
        json(res, 200, { ok: true });
      })
      .catch(() => json(res, 400, { ok: false }));
    return;
  }

  if (!STATIC_DIR || !existsSync(STATIC_DIR)) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("lobby — no static");
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    res.end();
    return;
  }
  const file = resolveStatic(STATIC_DIR, url.pathname);
  if (!file) {
    res.writeHead(403);
    res.end();
    return;
  }
  if (!existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404);
    res.end();
    return;
  }
  const ext = path.extname(file);
  res.writeHead(200, { "content-type": MIME[ext] ?? "application/octet-stream" });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  createReadStream(file).pipe(res);
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
const SNAP_SOFT = 24 * 1024;

function droppableSnap(data) {
  const head =
    typeof data === "string"
      ? data.slice(0, 40)
      : Buffer.isBuffer(data)
        ? data.toString("utf8", 0, 40)
        : "";
  return head.includes('"type":"snap"') && head.includes('"u":1');
}

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== "/play/ws" && url.pathname !== "/ws") {
    socket.destroy();
    return;
  }
  if (!sameSite(req)) {
    console.warn(`[lobby] refused a match opened from ${JSON.stringify(String(req.headers.origin ?? "").slice(0, 200))}: it is not this site. A reverse proxy must pass on the Host header`);
    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

function turnAway(client, reason) {
  client.on("error", () => {});
  client.send(JSON.stringify({ type: "rejected", reason }));
  client.close(4001, reason);
}

const STILL_IN_MS = 60_000;

wss.on("connection", (client, req) => {
  const token = sessionToken(req);
  const me = signedIn(req);
  if (!me) {
    turnAway(client, "register");
    return;
  }
  const secret = ensureIngestToken(DATA_DIR);
  if (!secret) {
    turnAway(client, "setup");
    return;
  }
  // Only this header goes to the game. Nothing the browser sent is passed on, least of all one of this name.
  const up = new WebSocket(GAME_WS, { headers: { [PLAYER_HEADER]: writePlayer(me, secret) } });
  const leave = () => {
    if (client.readyState === WebSocket.OPEN) turnAway(client, "register");
  };
  const mine = playing.get(token) ?? new Set();
  playing.set(token, mine.add(leave));
  // Playing counts as use, and a session that runs out ends the game too.
  const watch = setInterval(() => {
    if (!sessions.find(token)) leave();
  }, STILL_IN_MS);
  client.on("close", () => {
    clearInterval(watch);
    mine.delete(leave);
    if (!mine.size) playing.delete(token);
  });
  const pending = [];
  let open = false;

  const flush = () => {
    open = true;
    for (const d of pending) {
      if (up.readyState === WebSocket.OPEN) up.send(d);
    }
    pending.length = 0;
  };

  up.on("open", flush);
  up.on("message", (data, isBinary) => {
    if (client.readyState !== WebSocket.OPEN) return;
    if (droppableSnap(data) && client.bufferedAmount > SNAP_SOFT) return;
    client.send(data, { binary: isBinary });
  });
  up.on("close", (code, reason) => {
    try {
      client.close(code, reason.toString());
    } catch {
      /* ignore */
    }
  });
  up.on("error", () => {
    try {
      client.close(1011, "game down");
    } catch {
      /* ignore */
    }
  });

  client.on("message", (data, isBinary) => {
    if (!open) {
      pending.push(data);
      return;
    }
    if (up.readyState === WebSocket.OPEN) up.send(data, { binary: isBinary });
  });
  client.on("close", () => {
    try {
      up.close();
    } catch {
      /* ignore */
    }
  });
  client.on("error", () => {
    try {
      up.close();
    } catch {
      /* ignore */
    }
  });
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref?.();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

server.listen(PORT, HOST, () => {
  const mode = STATIC_DIR && existsSync(STATIC_DIR) ? `static ${STATIC_DIR}` : "api only";
  console.log(`Rifles Only ${VERSION} lobby ${mode} on http://${HOST}:${PORT}  (proxy ${GAME_WS})  accounts ${ACCOUNT_PATH}`);
  const secret = ensureIngestToken(DATA_DIR);
  if (!secret) {
    console.warn(`[lobby] nobody can join: ${ingestTokenPath(DATA_DIR)} cannot be written and INGEST_TOKEN is not set`);
  }
  if (accounts.hasAccounts() && !accounts.admins().length) {
    console.warn("[lobby] no admin yet, so nobody can kick, ban or change the map. Name one: node server/admin.mjs add <username>");
  }
});
