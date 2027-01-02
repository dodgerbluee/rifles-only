import type { Team } from "../../match";
import { KIND, finish, forgeMaterial, type Finish } from "../../forge";

/** Cloth and trim for one side. Ember is rust over charcoal, Stone is slate over ice. */
export type Palette = {
  coat: Finish;
  coatDark: Finish;
  trouser: Finish;
  knit: Finish;
  /** Scarf, armband and helmet band. */
  dye: Finish;
  /** Retroreflective strip. */
  glow: Finish;
  canvas: Finish;
  helmet: Finish;
};

export const PALETTES: Record<Team, Palette> = {
  ember: {
    coat: finish(0x7d4c36, 0.94, 0, KIND.wool),
    coatDark: finish(0x4c3024, 0.95, 0, KIND.wool),
    trouser: finish(0x5c5043, 0.94, 0, KIND.wool),
    knit: finish(0x5a4a3c, 0.96, 0, KIND.knit),
    dye: finish(0xd2401c, 0.9, 0, KIND.wool),
    glow: finish(0xff5a14, 0.5, 0, KIND.glow, 0.3),
    canvas: finish(0x6a5a40, 0.94, 0, KIND.canvas, 0.2),
    helmet: finish(0x4a3f34, 0.6, 0.35, KIND.parkerised, 0.12),
  },
  stone: {
    coat: finish(0x66737d, 0.94, 0, KIND.wool),
    coatDark: finish(0x363d44, 0.95, 0, KIND.wool),
    trouser: finish(0x5f6266, 0.94, 0, KIND.wool),
    knit: finish(0x7f8c98, 0.96, 0, KIND.knit),
    dye: finish(0x9fd0ee, 0.9, 0, KIND.wool),
    glow: finish(0x3cb4ff, 0.5, 0, KIND.glow, 0.3),
    canvas: finish(0x66716f, 0.94, 0, KIND.canvas, 0.2),
    helmet: finish(0x596772, 0.6, 0.35, KIND.parkerised, 0.12),
  },
};

export const leather = finish(0x3f2618, 0.52, 0, KIND.leather, 0.3);
export const leatherDark = finish(0x211710, 0.5, 0, KIND.leather, 0.25);
export const brass = finish(0xb98d48, 0.36, 1, KIND.steel, 0.2);
export const iron = finish(0x4a4c4e, 0.46, 1, KIND.parkerised, 0.3);
export const rubber = finish(0x171412, 0.85, 0, KIND.leather);
export const fleece = finish(0xa89a80, 0.97, 0, KIND.fur);
export const felt = finish(0x6c675e, 0.97, 0, KIND.wool);
export const black = finish(0x0d0c0b, 0.7, 0, KIND.leather);

/** Cloth for one pawn: tinted when hit, and snow settles on its shoulders. */
export const soldierMaterial = (indoors = false) => forgeMaterial({ snow: indoors ? 0 : 0.3, glow: 7 });

let head: ReturnType<typeof forgeMaterial> | undefined;
/** Faces stay clear of snow; it reads as paint. */
export const headMaterial = () => (head ??= forgeMaterial({ glow: 7 }));
