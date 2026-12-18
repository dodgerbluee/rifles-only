import assert from "node:assert/strict";

// A legacy browser profile should pick up Rifleman even if an earlier client
// persisted its default. A selection made after the migration must survive.
let stored = JSON.stringify({ meshStyle: "current", lookId: "101000000", name: "Scout" });
Object.defineProperty(globalThis, "localStorage", {
  value: { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } },
  configurable: true,
});
const migrated = await import("../src/prefs.ts?legacy");
assert.equal(migrated.prefs.meshStyle, "rifleman");
assert.equal(migrated.prefs.name, "Scout");
assert.equal(migrated.prefs.lookId, "101000000");
migrated.prefs.meshStyle = "cs2";
migrated.savePrefs();
const restored = await import("../src/prefs.ts?restored");
assert.equal(restored.prefs.meshStyle, "cs2");
console.log("Figure migration preserves appearance and subsequent choices.");
