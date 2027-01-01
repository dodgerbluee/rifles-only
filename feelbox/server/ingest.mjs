/**
 * The secret the game shows the lobby when it hands in career stats. INGEST_TOKEN wins.
 * Without one the lobby makes a random secret in the data folder that both mount.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Was the default in the compose files, which are public. Never a secret, so never accepted. */
const PUBLIC_DEFAULT = "rifles-ingest";
const FILE = "ingest-token";

export function ingestTokenPath(dataDir) {
  return path.join(dataDir, FILE);
}

function fromEnv() {
  const set = (process.env.INGEST_TOKEN ?? "").trim();
  return set === PUBLIC_DEFAULT ? "" : set;
}

/** The secret, or "" when there is none yet. */
export function readIngestToken(dataDir) {
  const set = fromEnv();
  if (set) return set;
  try {
    const kept = readFileSync(ingestTokenPath(dataDir), "utf8").trim();
    return /^[a-f0-9]{64}$/.test(kept) ? kept : "";
  } catch {
    return "";
  }
}

/** Lobby only: make the shared secret if there is none. Returns "" if the folder cannot be written. */
export function ensureIngestToken(dataDir) {
  const have = readIngestToken(dataDir);
  if (have) return have;
  const file = ingestTokenPath(dataDir);
  try {
    mkdirSync(dataDir, { recursive: true });
    rmSync(file, { force: true });
    writeFileSync(file, `${randomBytes(32).toString("hex")}\n`, { mode: 0o600, flag: "wx" });
  } catch {
    /* read below decides */
  }
  return readIngestToken(dataDir);
}

/** Hashing first makes the lengths equal, so the time taken says nothing about the secret. */
export function sameToken(sent, secret) {
  if (typeof sent !== "string" || !sent || !secret) return false;
  const digest = (v) => createHash("sha256").update(v).digest();
  return timingSafeEqual(digest(sent), digest(secret));
}
