/**
 * How the lobby tells the game who is connecting. The note is signed with the secret the two
 * share, so the game believes it, and nothing a browser sends can stand in for it.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { isPlayerKey } from "./accounts.mjs";

export const PLAYER_HEADER = "x-rifles-player";
/** Long enough for two clocks that disagree a little. */
const FRESH_MS = 60_000;

const sign = (text, secret) => createHmac("sha256", secret).update(`rifles-player:${text}`).digest();

export function writePlayer({ playerKey, admin }, secret, now = Date.now()) {
  const text = Buffer.from(JSON.stringify({ playerKey, admin: admin === true, at: now })).toString("base64url");
  return `${text}.${sign(text, secret).toString("base64url")}`;
}

export function readPlayer(note, secret, now = Date.now()) {
  if (typeof note !== "string" || !secret) return null;
  const [text, mac, more] = note.split(".");
  if (!text || !mac || more !== undefined) return null;
  const sent = Buffer.from(mac, "base64url");
  const want = sign(text, secret);
  if (sent.length !== want.length || !timingSafeEqual(sent, want)) return null;
  try {
    const body = JSON.parse(Buffer.from(text, "base64url").toString("utf8"));
    if (!isPlayerKey(body.playerKey) || !(Math.abs(now - body.at) < FRESH_MS)) return null;
    return { playerKey: body.playerKey, admin: body.admin === true };
  } catch {
    return null;
  }
}
