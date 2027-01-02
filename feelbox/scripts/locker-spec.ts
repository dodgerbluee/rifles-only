/**
 * Player appearance slots round-trip through buildPawn.
 */
import * as THREE from "three";
import {
  ACCESSORIES,
  BEARDS,
  DEFAULT_LOOK,
  LOOK_GROUPS,
  LOOK_SLOTS,
  randomLook,
  MELEES,
  applyLookChoice,
  isPackedLook,
  lookBodyCam,
  lookDetailCam,
  lookFor,
  lookView,
  packLook,
  parseLook,
  unpackLook,
  resolveLook,
} from "../src/look.ts";
import { buildPawn, parseSkin, SKINS, skinFor, MESH_STYLES, meshStyle } from "../src/pawn.ts";
import { meleeReach, tuning } from "../src/tuning.ts";

let failed = 0;
function check(name: string, ok: boolean, extra = "") {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${extra ? `  ${extra}` : ""}`);
}

check("thirteen locker slots", LOOK_SLOTS.length === 13);
check("accessory slot exists", LOOK_SLOTS.some((s) => s.key === "accessory"));
check("melee slot exists", LOOK_SLOTS.some((s) => s.key === "melee"));
check("no empty pages", LOOK_GROUPS.every((g) => g.keys.length > 0));
check("groups cover every slot", [...new Set(LOOK_GROUPS.flatMap((g) => g.keys))].sort().join() === LOOK_SLOTS.map((s) => s.key).sort().join());
check("one camera to a page", LOOK_GROUPS.every((g) => new Set(g.keys.map(lookView)).size === 1));
check("detail cam zooms shirt above feet", lookDetailCam("shirt").aimY > lookDetailCam("shoes").aimY);
check("body cam is a full figure", lookBodyCam().dist > lookDetailCam("face").dist);
check("ten beards including none", BEARDS.length === 10 && BEARDS[0]!.id === "none");
check("six accessories including none", ACCESSORIES.length === 6 && ACCESSORIES[0]!.id === "none");
check("eleven melees including bat", MELEES.length === 11 && MELEES[10]!.id === "bat" && MELEES[0]!.id === "clip");
check("shared melee reach", meleeReach() === tuning.melee);

for (const slot of LOOK_SLOTS) {
  const ids = new Set(slot.options.map((o) => o.id));
  check(`${slot.label} ids unique`, ids.size === slot.options.length);
  check(`${slot.label} has options`, slot.options.length >= 5);
}

check("head slots use portrait cam", lookView("face") === "portrait" && lookView("accessory") === "portrait");
check("kit slots use body cam", lookView("shirt") === "body" && lookView("shoes") === "body");
check("melee slot uses melee cam", lookView("melee") === "melee");

check("parseSkin keeps rifle", parseSkin("rifle") === "rifle");
check("parseSkin drops junk", parseSkin("hat") === undefined);
check("bot id 0 is rifle", skinFor(0) === "rifle");
check("bot id 1 is field", skinFor(1) === "field");

for (const k of SKINS) {
  const root = new THREE.Group();
  const parts = buildPawn(root, "ember", 0, k.id);
  check(`${k.id} has a body`, !!parts.body);
  check(`${k.id} stamps a v4 look`, typeof root.userData.lookId === "string" && root.userData.lookId.length === 13);
}

const unit = new THREE.Group();
buildPawn(unit, "stone", 99, "unit");
check("legacy unit kit still dresses", !!unit.userData.look);

const packed = packLook(DEFAULT_LOOK);
check("default packs to 13 chars", packed === "0010000003020", packed);
check("unpack round-trips default", packLook(unpackLook(packed)!) === packed);
check("parseLook reads packed ids", packLook(parseLook(packed)!) === packed);
// Characters saved before colours were separate keep the face they had.
for (const old of ["1010000", "10100000", "101000000"]) {
  const l = unpackLook(old)!;
  check(`v${old.length - 6} pack still opens`, isPackedLook(old) && l.skin === "tan" && l.hair === "crew" && l.tint === "chestnut" && l.melee === "clip" && l.accessory === "none" && l.mark === "none");
}
check("old square jaw stays square", unpackLook("401000000")?.face === "square");
check("old dark skin stays dark", unpackLook("301000000")?.skin === "deep");
check("old bat pack still opens", unpackLook("10100000a")?.melee === "bat");
check("isPackedLook drops junk", !isPackedLook("look") && !isPackedLook("9999999") && !isPackedLook("zzzzzzzzzzzzz") && !isPackedLook(""));
check("parseLook reads objects", parseLook({ face: "sharp", hat: "ushanka" })?.face === "sharp");
check("old object keeps its skin", parseLook({ face: "umber" })?.skin === "deep");
check("object look fills the rest", parseLook({ face: "soft" })?.accessory === "none" && parseLook({ face: "soft" })?.melee === "clip");
for (let i = 0; i < 200; i++) {
  const l = randomLook("bat");
  if (packLook(unpackLook(packLook(l))!) !== packLook(l) || l.melee !== "bat") check("random look round-trips", false, packLook(l));
}

check("any hair goes with any hat", applyLookChoice({ ...DEFAULT_LOOK, hat: "helmet" }, "hair", "mop").hat === "helmet" && applyLookChoice({ ...DEFAULT_LOOK, hair: "mop" }, "hat", "boonie").hair === "mop");
check("a choice that does not exist changes nothing", packLook(applyLookChoice(DEFAULT_LOOK, "hair", "wig")) === packed);

for (const slot of LOOK_SLOTS) {
  for (const opt of slot.options) {
    const look = applyLookChoice(DEFAULT_LOOK, slot.key, opt.id);
    const root = new THREE.Group();
    const parts = buildPawn(root, "ember", 0, look);
    check(`${slot.key}:${opt.id} builds`, !!parts.body && !!parts.head && !!parts.helm);
    check(`${slot.key}:${opt.id} stamps look`, packLook(root.userData.look) === packLook(look));
    check(`${slot.key}:${opt.id} has hit meshes`, parts.hits.length > 0 || parts.head != null);
  }
}

const mix = resolveLook("2144032");
const mixed = new THREE.Group();
buildPawn(mixed, "stone", 3, mix);
check("legacy mixed look dresses", mixed.userData.lookId === packLook(mix));
check("legacy mixed look becomes v4", mixed.userData.lookId.length === 13);

const newBeard = packLook({ ...DEFAULT_LOOK, beard: "walrus" });
check("new beard uses digit 9", newBeard[1] === "9");
check("new beard round-trips", unpackLook(newBeard)?.beard === "walrus");

const glasses = packLook({ ...DEFAULT_LOOK, accessory: "glasses" });
check("accessory sits before melee", glasses[7] === "1");
check("accessory round-trips", unpackLook(glasses)?.accessory === "glasses");

const bat = packLook({ ...DEFAULT_LOOK, melee: "bat" });
check("bat pack uses a", bat[8] === "a");
check("bat round-trips", unpackLook(bat)?.melee === "bat");
check("melee choice does not change reach", meleeReach() === tuning.melee);

const a = lookFor(4);
const b = lookFor(4);
check("bot looks are stable", packLook(a) === packLook(b));
check("bot looks differ by id", packLook(lookFor(0)) !== packLook(lookFor(1)));
check("ten bots, ten faces", new Set(Array.from({ length: 10 }, (_, i) => packLook(lookFor(i)))).size === 10);

check("three figure styles", MESH_STYLES.length === 3);
check("figure ids unique", new Set(MESH_STYLES.map((s) => s.id)).size === 3);
check(
  "rifleman default with previous styles available",
  MESH_STYLES.map((s) => s.id).join() === "rifleman,cs2,current",
);
const prevMesh = meshStyle.current;
for (const style of MESH_STYLES) {
  meshStyle.current = style.id;
  const root = new THREE.Group();
  const parts = buildPawn(root, "ember", 0, DEFAULT_LOOK);
  check(`${style.id} figure builds`, !!parts.body && !!parts.head && !!parts.helm);
  check(`${style.id} figure has hits`, parts.hits.length > 0 || parts.head != null);
}
meshStyle.current = prevMesh;

if (failed) {
  console.error(`\n${failed} case(s) failed`);
  process.exit(1);
}
console.log("\nlocker kits round-trip");
