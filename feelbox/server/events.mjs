/** What each player may ask of the match. Anything not listed is refused. */
const PLAYER = new Set(["joinTeam", "spectate", "throwSmoke", "plant", "cut", "dropWire", "pickupWire", "takeover", "shot", "melee", "skipRecap", "reload", "plate", "heal"]);
const ADMIN = new Set(["changeMap", "restart", "addBot", "removeBot", "kick", "ban", "cow", "rules"]);

/** The request as the match may act on it, or null. Who asks comes from the lobby, never from the request. */
export function allowed(event, { playerKey, isAdmin }) {
  const kind = event && typeof event === "object" ? event.kind : undefined;
  if (!PLAYER.has(kind) && !(ADMIN.has(kind) && isAdmin())) return null;
  return kind === "joinTeam" ? { ...event, playerKey } : event;
}
