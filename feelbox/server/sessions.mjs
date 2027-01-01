/**
 * Who is signed in. The browser holds a random token in a cookie that scripts cannot read;
 * this keeps only its hash, so the file is no use to anyone who reads it.
 */
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { writeFileWhole } from "./files.mjs";

const HOUR = 3_600_000;
export const IDLE_MS = 12 * HOUR;
export const MAX_MS = 7 * 24 * HOUR;
/** Use is written down this often, so a restart costs at most this much of the idle time. */
const SAVE_MS = 5 * 60_000;
const PER_PLAYER = 10;
const COOKIE = "rifles_session";

const digest = (token) => createHash("sha256").update(token).digest("hex");

export function createSessions(filePath, { now = Date.now } = {}) {
  const rows = new Map();
  try {
    for (const [id, row] of Object.entries(JSON.parse(readFileSync(filePath, "utf8")))) {
      if (row && typeof row.playerKey === "string" && Number.isFinite(row.created) && Number.isFinite(row.seen)) {
        rows.set(id, { playerKey: row.playerKey, created: row.created, seen: row.seen, saved: row.seen });
      }
    }
  } catch {
    /* none yet */
  }

  const over = (row) => now() - row.seen >= IDLE_MS || now() - row.created >= MAX_MS;

  function save() {
    for (const [id, row] of rows) if (over(row)) rows.delete(id);
    const out = {};
    for (const [id, row] of rows) {
      row.saved = row.seen;
      out[id] = { playerKey: row.playerKey, created: row.created, seen: row.seen };
    }
    try {
      writeFileWhole(filePath, `${JSON.stringify(out)}\n`);
    } catch (err) {
      console.warn(`[lobby] sign-ins will not survive a restart: ${err instanceof Error ? err.message : err}`);
    }
  }

  return {
    open(playerKey) {
      const token = randomBytes(32).toString("hex");
      rows.set(digest(token), { playerKey, created: now(), seen: now(), saved: now() });
      const own = [...rows].filter(([, row]) => row.playerKey === playerKey);
      for (const [id] of own.slice(0, Math.max(0, own.length - PER_PLAYER))) rows.delete(id);
      save();
      return token;
    },
    /** The player this token belongs to, or "". Counts as use. */
    find(token) {
      const id = token && digest(token);
      const row = id ? rows.get(id) : undefined;
      if (!row) return "";
      if (over(row)) {
        rows.delete(id);
        save();
        return "";
      }
      row.seen = now();
      if (row.seen - row.saved >= SAVE_MS) save();
      return row.playerKey;
    },
    close(token) {
      if (token && rows.delete(digest(token))) save();
    },
  };
}

export function sessionToken(req) {
  for (const part of String(req.headers.cookie ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === COOKIE) {
      const value = part.slice(at + 1).trim();
      return /^[a-f0-9]{64}$/.test(value) ? value : "";
    }
  }
  return "";
}

/** An empty token clears the cookie. A false claim of HTTPS only hurts whoever makes it. */
export function sessionCookie(req, token) {
  const https = req.socket.encrypted || /^https\b/i.test(String(req.headers["x-forwarded-proto"] ?? ""));
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? MAX_MS / 1000 : 0}${https ? "; Secure" : ""}`;
}

/**
 * False when another website makes the browser send this. Browsers fill in these headers
 * themselves; a request without any does not come from a web page.
 */
export function sameSite(req) {
  const site = req.headers["sec-fetch-site"];
  if (site === "same-origin" || site === "none") return true;
  const origin = req.headers.origin;
  if (!origin) return !site;
  let from;
  try {
    from = new URL(origin);
  } catch {
    return false;
  }
  const hosts = [req.headers.host, ...String(req.headers["x-forwarded-host"] ?? "").split(",")];
  // A proxy may leave out the port it listens on.
  return hosts.some((h) => {
    const host = String(h ?? "").trim().toLowerCase();
    return host !== "" && (host === from.host || host === from.hostname);
  });
}
