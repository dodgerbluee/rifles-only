/** The bones of the face. Colour is chosen apart from it. */
export type FaceId = "even" | "lean" | "broad" | "soft" | "square" | "sharp" | "weathered" | "round";
export type SkinId = "porcelain" | "fair" | "sand" | "tan" | "olive" | "brown" | "deep" | "ebony";
export type EyeId = "brown" | "hazel" | "green" | "blue" | "grey" | "dark";
export type TintId = "black" | "umber" | "chestnut" | "auburn" | "copper" | "blond" | "grey" | "white";
export type MarkId = "none" | "freckles" | "scar" | "soot" | "stripes" | "plaster";
export type BeardId = "none" | "stubble" | "goatee" | "full" | "braid" | "stache" | "mutton" | "soul" | "forked" | "walrus";
export type HairId = "buzz" | "crew" | "mop" | "fade" | "bun" | "part" | "slick" | "curls" | "braids" | "long";
export type HatId = "none" | "watch" | "ushanka" | "boonie" | "helmet";
export type ShirtId = "tee" | "henley" | "vest" | "parka" | "plate";
export type PantsId = "cargo" | "slim" | "shorts" | "wrap" | "armor";
export type ShoesId = "boot" | "sneaker" | "wrap" | "steel" | "bare";
export type AccessoryId = "none" | "glasses" | "scarf" | "earpro" | "mask" | "comms";
export type MeleeId =
  | "clip"
  | "bayonet"
  | "kukri"
  | "fairbairn"
  | "cleaver"
  | "tanto"
  | "karambit"
  | "machete"
  | "spike"
  | "folder"
  | "bat";

export type Appearance = {
  face: FaceId;
  beard: BeardId;
  hair: HairId;
  hat: HatId;
  shirt: ShirtId;
  pants: PantsId;
  shoes: ShoesId;
  accessory: AccessoryId;
  melee: MeleeId;
  skin: SkinId;
  eyes: EyeId;
  tint: TintId;
  mark: MarkId;
};

export type LookSlot = keyof Appearance;
export type LookView = "portrait" | "body" | "melee";

export type LookOption<Id extends string> = { id: Id; label: string; blurb: string; /** Shown as a colour chip instead of a picture. */ chip?: number };

export const FACES: LookOption<FaceId>[] = [
  { id: "even", label: "Even", blurb: "Balanced, straight nose" },
  { id: "lean", label: "Lean", blurb: "Long and hollow-cheeked" },
  { id: "broad", label: "Broad", blurb: "Wide nose, full lips" },
  { id: "soft", label: "Soft", blurb: "Small chin, large eyes" },
  { id: "square", label: "Square", blurb: "Heavy jaw and brow" },
  { id: "sharp", label: "Sharp", blurb: "High cheekbones, narrow chin" },
  { id: "weathered", label: "Weathered", blurb: "Lined, with a broken nose" },
  { id: "round", label: "Round", blurb: "Full cheeks, short nose" },
];

export const SKINTONES: LookOption<SkinId>[] = [
  { id: "porcelain", label: "Porcelain", blurb: "Very fair, pink", chip: 0xe9c0a6 },
  { id: "fair", label: "Fair", blurb: "Fair, warm", chip: 0xdba684 },
  { id: "sand", label: "Sand", blurb: "Light, golden", chip: 0xc9946b },
  { id: "tan", label: "Tan", blurb: "Medium, warm", chip: 0xb47a54 },
  { id: "olive", label: "Olive", blurb: "Medium, olive", chip: 0x9a6c46 },
  { id: "brown", label: "Brown", blurb: "Brown", chip: 0x7b4d32 },
  { id: "deep", label: "Deep", blurb: "Dark brown", chip: 0x5a3725 },
  { id: "ebony", label: "Ebony", blurb: "Very dark, cool", chip: 0x3f2820 },
];

export const EYES: LookOption<EyeId>[] = [
  { id: "brown", label: "Brown", blurb: "Brown", chip: 0x5f381b },
  { id: "hazel", label: "Hazel", blurb: "Hazel", chip: 0x86632c },
  { id: "green", label: "Green", blurb: "Green", chip: 0x4f7448 },
  { id: "blue", label: "Blue", blurb: "Blue", chip: 0x3f74a3 },
  { id: "grey", label: "Grey", blurb: "Grey", chip: 0x7c8a92 },
  { id: "dark", label: "Dark", blurb: "Near black", chip: 0x2a1a11 },
];

export const TINTS: LookOption<TintId>[] = [
  { id: "black", label: "Black", blurb: "Black", chip: 0x17130f },
  { id: "umber", label: "Dark brown", blurb: "Dark brown", chip: 0x2f1f15 },
  { id: "chestnut", label: "Brown", blurb: "Brown", chip: 0x523420 },
  { id: "auburn", label: "Auburn", blurb: "Auburn", chip: 0x662a17 },
  { id: "copper", label: "Copper", blurb: "Copper", chip: 0x9c4a1c },
  { id: "blond", label: "Blond", blurb: "Blond", chip: 0xb58c4e },
  { id: "grey", label: "Grey", blurb: "Grey", chip: 0x77736c },
  { id: "white", label: "White", blurb: "White", chip: 0xc9c5bb },
];

export const MARKS: LookOption<MarkId>[] = [
  { id: "none", label: "None", blurb: "Nothing" },
  { id: "freckles", label: "Freckles", blurb: "Across the nose and cheeks" },
  { id: "scar", label: "Scar", blurb: "Through the brow and cheek" },
  { id: "soot", label: "Soot", blurb: "Blackened under the eyes" },
  { id: "stripes", label: "Stripes", blurb: "Two bars in your side's colour" },
  { id: "plaster", label: "Plaster", blurb: "Taped across the nose" },
];

export const BEARDS: LookOption<BeardId>[] = [
  { id: "none", label: "None", blurb: "Clean-shaven" },
  { id: "stubble", label: "Stubble", blurb: "Short scruff" },
  { id: "goatee", label: "Goatee", blurb: "Chin patch" },
  { id: "full", label: "Full", blurb: "Thick beard" },
  { id: "braid", label: "Braid", blurb: "Chin braid" },
  { id: "stache", label: "Stache", blurb: "Wide mustache" },
  { id: "mutton", label: "Mutton", blurb: "Side chops" },
  { id: "soul", label: "Soul", blurb: "Lip patch" },
  { id: "forked", label: "Forked", blurb: "Split beard" },
  { id: "walrus", label: "Walrus", blurb: "Heavy brush" },
];

export const HAIRS: LookOption<HairId>[] = [
  { id: "buzz", label: "Buzz", blurb: "Clipped short all over" },
  { id: "crew", label: "Crew", blurb: "Short sides, brushed up" },
  { id: "mop", label: "Shaggy", blurb: "Thick, with a fringe" },
  { id: "fade", label: "Fade", blurb: "Flat top, bare sides" },
  { id: "bun", label: "Bun", blurb: "Pulled back and tied" },
  { id: "part", label: "Side part", blurb: "Combed across" },
  { id: "slick", label: "Slicked", blurb: "Combed straight back" },
  { id: "curls", label: "Curls", blurb: "Full and round" },
  { id: "braids", label: "Braids", blurb: "Rows tied at the nape" },
  { id: "long", label: "Long", blurb: "Loose to the collar" },
];

export const HATS: LookOption<HatId>[] = [
  { id: "none", label: "None", blurb: "Bare head" },
  { id: "watch", label: "Watch cap", blurb: "Ribbed wool" },
  { id: "ushanka", label: "Ushanka", blurb: "Fur, flaps down" },
  { id: "boonie", label: "Field hat", blurb: "Soft brim" },
  { id: "helmet", label: "Helmet", blurb: "Steel, with a cloth band" },
];

export const SHIRTS: LookOption<ShirtId>[] = [
  { id: "tee", label: "Field jacket", blurb: "Four pockets, belted" },
  { id: "henley", label: "Jumper", blurb: "Heavy ribbed wool" },
  { id: "vest", label: "Jerkin", blurb: "Leather over knit sleeves" },
  { id: "parka", label: "Greatcoat", blurb: "Long, with a fur collar" },
  { id: "plate", label: "Breastplate", blurb: "Trench armour" },
];

export const PANTS: LookOption<PantsId>[] = [
  { id: "cargo", label: "Field", blurb: "Loose, with thigh pockets" },
  { id: "slim", label: "Breeches", blurb: "Full thigh, tight calf" },
  { id: "shorts", label: "Knickers", blurb: "Gathered over wool socks" },
  { id: "wrap", label: "Puttees", blurb: "Wound to the knee" },
  { id: "armor", label: "Greaves", blurb: "Steel knees and shins" },
];

export const SHOES: LookOption<ShoesId>[] = [
  { id: "boot", label: "Field boots", blurb: "Tall brown leather" },
  { id: "sneaker", label: "Gaiters", blurb: "Canvas over ankle boots" },
  { id: "wrap", label: "Wraps", blurb: "Cloth-bound boots" },
  { id: "steel", label: "Steel toes", blurb: "Black, capped" },
  { id: "bare", label: "Felt boots", blurb: "Pressed wool" },
];

export const ACCESSORIES: LookOption<AccessoryId>[] = [
  { id: "none", label: "None", blurb: "Nothing" },
  { id: "glasses", label: "Glasses", blurb: "Round wire frames" },
  { id: "scarf", label: "Scarf", blurb: "Big wrap, loose tails" },
  { id: "earpro", label: "Ear muffs", blurb: "Fleece on a band" },
  { id: "mask", label: "Balaclava", blurb: "Eyes only" },
  { id: "comms", label: "Headset", blurb: "Field telephone" },
];

export const MELEES: LookOption<MeleeId>[] = [
  { id: "clip", label: "Clip", blurb: "Clip Utility — brass guard, wrapped wood" },
  { id: "bayonet", label: "Bayonet", blurb: "Kar Bayonet — spear point, muzzle ring" },
  { id: "kukri", label: "Kukri", blurb: "Forward belly, cho notch, brass cap" },
  { id: "fairbairn", label: "Fairbairn", blurb: "Slim dagger, S-guard, ball pommel" },
  { id: "cleaver", label: "Cleaver", blurb: "Wide chopper, spine hole, short haft" },
  { id: "tanto", label: "Tanto", blurb: "Angular tip, tsuba, ito wrap" },
  { id: "karambit", label: "Karambit", blurb: "Small claw, spur, finger ring" },
  { id: "machete", label: "Machete", blurb: "Long wide blade, riveted wood" },
  { id: "spike", label: "Spike", blurb: "Trench spike, knuckle bow" },
  { id: "folder", label: "Folder", blurb: "Pocket folder, pivot, nail nick" },
  { id: "bat", label: "Bat", blurb: "Baseball bat — wood barrel, wrap, knob" },
];

export const LOOK_SLOTS: { key: LookSlot; label: string; view: LookView; options: LookOption<string>[] }[] = [
  { key: "face", label: "Face", view: "portrait", options: FACES },
  { key: "skin", label: "Skin", view: "portrait", options: SKINTONES },
  { key: "eyes", label: "Eyes", view: "portrait", options: EYES },
  { key: "mark", label: "Marks", view: "portrait", options: MARKS },
  { key: "hair", label: "Hair", view: "portrait", options: HAIRS },
  { key: "tint", label: "Hair colour", view: "portrait", options: TINTS },
  { key: "beard", label: "Beard", view: "portrait", options: BEARDS },
  { key: "hat", label: "Headgear", view: "portrait", options: HATS },
  { key: "accessory", label: "Extras", view: "portrait", options: ACCESSORIES },
  { key: "shirt", label: "Coat", view: "body", options: SHIRTS },
  { key: "pants", label: "Trousers", view: "body", options: PANTS },
  { key: "shoes", label: "Boots", view: "body", options: SHOES },
  { key: "melee", label: "Melee", view: "melee", options: MELEES },
];

/** Pages of the character editor. A colour can sit on more than one. */
export const LOOK_GROUPS: { title: string; keys: LookSlot[] }[] = [
  { title: "Face", keys: ["face", "skin", "eyes", "mark"] },
  { title: "Hair", keys: ["hair", "tint"] },
  { title: "Beard", keys: ["beard", "tint"] },
  { title: "Headgear", keys: ["hat"] },
  { title: "Extras", keys: ["accessory"] },
  { title: "Coat", keys: ["shirt"] },
  { title: "Trousers", keys: ["pants"] },
  { title: "Boots", keys: ["shoes"] },
  { title: "Melee", keys: ["melee"] },
];

/** Detail-cam aim for the part being edited (full-body PIP is separate). */
export function lookDetailCam(slot: LookSlot): { dist: number; aimY: number; fov: number } {
  const view = lookView(slot);
  if (view === "melee") return { dist: 1.9, aimY: 1.08, fov: 34 };
  if (view === "portrait") return { dist: 1.2, aimY: 1.535, fov: 26 };
  if (slot === "shirt") return { dist: 2.35, aimY: 1.22, fov: 36 };
  if (slot === "pants") return { dist: 2.55, aimY: 0.72, fov: 38 };
  if (slot === "shoes") return { dist: 2.15, aimY: 0.22, fov: 36 };
  return { dist: 3.55, aimY: 0.92, fov: 42 };
}

export function lookBodyCam(): { dist: number; aimY: number; fov: number } {
  return { dist: 3.55, aimY: 0.92, fov: 42 };
}

const CATS: { [K in LookSlot]: LookOption<Appearance[K]>[] } = {
  face: FACES,
  beard: BEARDS,
  hair: HAIRS,
  hat: HATS,
  shirt: SHIRTS,
  pants: PANTS,
  shoes: SHOES,
  accessory: ACCESSORIES,
  melee: MELEES,
  skin: SKINTONES,
  eyes: EYES,
  tint: TINTS,
  mark: MARKS,
};

/**
 * Packed look string: one base-36 digit per slot, in this order.
 *
 * v4 (13 characters) is what packLook writes. Older ones are still read:
 * v1 is the first seven digits, v2 adds the accessory, v3 adds the melee. In those the first
 * digit was a skin tone, or a square jaw, and hair colour came with the cut.
 */
const ORDER: LookSlot[] = ["face", "beard", "hair", "hat", "shirt", "pants", "shoes", "accessory", "melee", "skin", "eyes", "tint", "mark"];
const PACK_OLD = /^[0-4][0-9][0-4]{5}(?:[0-5][0-9aA]?)?$/;
const OLD_FACE: { face: FaceId; skin: SkinId; eyes: EyeId }[] = [
  { face: "lean", skin: "fair", eyes: "blue" },
  { face: "even", skin: "tan", eyes: "brown" },
  { face: "sharp", skin: "olive", eyes: "brown" },
  { face: "broad", skin: "deep", eyes: "dark" },
  { face: "square", skin: "tan", eyes: "blue" },
];
const OLD_TINT: TintId[] = ["umber", "chestnut", "blond", "black", "auburn"];

export const DEFAULT_LOOK: Appearance = {
  face: "even",
  beard: "none",
  hair: "crew",
  hat: "none",
  shirt: "tee",
  pants: "cargo",
  shoes: "boot",
  accessory: "none",
  melee: "clip",
  skin: "tan",
  eyes: "brown",
  tint: "chestnut",
  mark: "none",
};

type LegacySkin = "rifle" | "field" | "unit" | "frame";

const SKIN_LOOK: Record<LegacySkin, Appearance> = {
  rifle: { ...DEFAULT_LOOK, hat: "helmet" },
  field: { ...DEFAULT_LOOK, face: "sharp", skin: "olive", beard: "stubble", hat: "boonie", shirt: "henley" },
  unit: { ...DEFAULT_LOOK, face: "square", hair: "buzz", hat: "helmet", shirt: "plate", pants: "armor", shoes: "steel" },
  frame: { ...DEFAULT_LOOK, face: "square", hair: "buzz", shirt: "plate", pants: "armor", shoes: "steel" },
};

function inCat<K extends LookSlot>(slot: K, id: string | undefined): Appearance[K] | undefined {
  return CATS[slot].some((o) => o.id === id) ? (id as Appearance[K]) : undefined;
}

export function lookView(slot: LookSlot): LookView {
  return LOOK_SLOTS.find((s) => s.key === slot)?.view ?? "portrait";
}

export function applyLookChoice(look: Appearance, slot: LookSlot, id: string): Appearance {
  const valid = inCat(slot, id);
  return valid ? { ...look, [slot]: valid } : { ...look };
}

export function mapSkinToLook(skin?: LegacySkin): Appearance | undefined {
  if (!skin) return undefined;
  return { ...SKIN_LOOK[skin] };
}

export function skinFromLook(look: Appearance): LegacySkin {
  if (look.shirt === "plate" && look.pants === "armor") return look.hat === "none" ? "frame" : "unit";
  if (look.hat === "boonie" || look.shirt === "henley") return "field";
  return "rifle";
}

/** A look for a bot: steady for an id, and unlike its neighbours'. */
export function lookFor(id?: number): Appearance {
  const n = Math.abs(id ?? 0);
  let seed = (n + 1) * 2654435761;
  const pick = <T,>(list: readonly T[]) => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 374761393;
    return list[(seed >>> 8) % list.length]!;
  };
  const skin = SKINTONES[(n * 3 + 1) % SKINTONES.length]!.id;
  const dark = ["brown", "deep", "ebony"].includes(skin);
  return {
    face: FACES[(n * 5) % FACES.length]!.id,
    beard: pick(["none", "none", "none", "stubble", "stubble", "goatee", "full", "stache", "mutton"] as const),
    hair: pick(dark ? (["buzz", "fade", "curls", "braids"] as const) : (["buzz", "crew", "mop", "part", "slick", "bun", "long"] as const)),
    // Most of a squad wears its helmet.
    hat: (["helmet", "watch", "helmet", "none", "ushanka", "helmet", "boonie"] as const)[n % 7]!,
    shirt: SHIRTS[(n + 2) % SHIRTS.length]!.id,
    pants: PANTS[(n + 3) % PANTS.length]!.id,
    shoes: SHOES[(n + 4) % SHOES.length]!.id,
    accessory: pick(["none", "none", "none", "glasses", "scarf", "mask", "comms"] as const),
    melee: MELEES[n % MELEES.length]!.id,
    skin,
    eyes: pick(dark ? (["brown", "dark"] as const) : (["brown", "hazel", "green", "blue", "grey"] as const)),
    tint: pick(dark ? (["black", "umber"] as const) : (["black", "umber", "chestnut", "auburn", "copper", "blond", "grey"] as const)),
    mark: pick(["none", "none", "none", "freckles", "scar", "soot"] as const),
  };
}

/** Anything goes, for the button that asks for it. */
export function randomLook(keep: MeleeId): Appearance {
  const any = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
  const look = { ...DEFAULT_LOOK };
  for (const k of ORDER) (look as Record<LookSlot, string>)[k] = any(CATS[k] as LookOption<string>[]).id;
  if (Math.random() < 0.5) look.hat = "none";
  if (Math.random() < 0.5) look.accessory = "none";
  if (Math.random() < 0.45) look.beard = "none";
  if (Math.random() < 0.6) look.mark = "none";
  look.melee = keep;
  return look;
}

export function packLook(look: Appearance): string {
  return ORDER.map((k) => Math.max(0, CATS[k].findIndex((o) => o.id === look[k])).toString(36)).join("");
}

const isV4 = (raw: string) => raw.length === ORDER.length && ORDER.every((k, i) => parseInt(raw[i]!, 36) < CATS[k].length);

export function isPackedLook(raw: unknown): raw is string {
  return typeof raw === "string" && (isV4(raw) || PACK_OLD.test(raw));
}

export function unpackLook(raw: unknown): Appearance | undefined {
  if (!isPackedLook(raw)) return undefined;
  const look = { ...DEFAULT_LOOK };
  const old = !isV4(raw);
  for (let i = old ? 1 : 0; i < raw.length; i++) {
    const k = ORDER[i]!;
    const opt = CATS[k][parseInt(raw[i]!, 36)];
    if (opt) (look as Record<LookSlot, string>)[k] = opt.id;
  }
  if (old) Object.assign(look, OLD_FACE[Number(raw[0])], { tint: OLD_TINT[Number(raw[2])] });
  return look;
}

export function parseLook(raw: unknown): Appearance | undefined {
  const packed = unpackLook(raw);
  if (packed) return packed;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const o = raw as Partial<Record<LookSlot, string>>;
    const look = { ...DEFAULT_LOOK };
    // Saved before colour and shape were separate.
    const was = ["pale", "tan", "olive", "umber", "square"].indexOf(o.face ?? "");
    if (!o.skin && was >= 0) Object.assign(look, OLD_FACE[was]);
    for (const k of ORDER) {
      const id = inCat(k, o[k]);
      if (id) (look as Record<LookSlot, string>)[k] = id;
    }
    return look;
  }
  return mapSkinToLook(raw === "rifle" || raw === "field" || raw === "unit" || raw === "frame" ? raw : undefined);
}

export function resolveLook(kit?: LegacySkin | Appearance | string, botId?: number): Appearance {
  return parseLook(kit) ?? lookFor(botId);
}

export function looksEqual(a?: Appearance, b?: Appearance) {
  if (!a || !b) return false;
  return packLook(a) === packLook(b);
}
