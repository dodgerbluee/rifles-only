import type { MapId } from "../maps/kit";

/**
 * One row per map: time of day, weather, light and grade. Nothing here touches
 * collision or simulation. Colours are linear-light RGB so they can exceed 1.
 */
export type RGB = [number, number, number];
export type Weather = "snow" | "blizzard" | "rain" | "dust" | "motes" | "embers";
export type Skyline = "docks" | "harbor" | "depot" | "village" | "dunes" | "beach" | "desert" | "coast" | "forest" | "island";

export type Mood = {
  /** Azimuth and elevation of the key light, degrees. */
  sun: { az: number; el: number; color: RGB; power: number; disc: number };
  sky: { zenith: RGB; horizon: RGB; glow: RGB; cloud: RGB; cover: number; stars: number; aurora: number };
  /** Hemisphere fill. */
  fill: { sky: RGB; ground: RGB; power: number };
  env: number;
  fog: { color: RGB; density: number; height: number; shafts: number };
  weather: Weather;
  amount: number;
  /** Snow lying on anything open to the sky, 0..1. */
  snow: number;
  wet: number;
  lamp: { color: RGB; power: number; halo: number };
  window: RGB;
  /** Fraction of windows lit. */
  lit: number;
  tint: Partial<Record<string, RGB>>;
  exposure: number;
  grade: { shadows: RGB; highlights: RGB; saturation: number; contrast: number };
  skyline: Skyline;
};

const base: Mood = {
  sun: { az: 235, el: 14, color: [1, 0.46, 0.19], power: 3.4, disc: 1 },
  sky: {
    zenith: [0.014, 0.036, 0.1],
    horizon: [0.15, 0.17, 0.27],
    glow: [1.9, 0.58, 0.16],
    cloud: [0.075, 0.092, 0.16],
    cover: 0.55,
    stars: 0.35,
    aurora: 0,
  },
  fill: { sky: [0.3, 0.47, 0.95], ground: [0.14, 0.15, 0.2], power: 0.8 },
  env: 0.85,
  fog: { color: [0.085, 0.13, 0.245], density: 0.018, height: 7, shafts: 1.1 },
  weather: "snow",
  amount: 1,
  snow: 1,
  wet: 0.25,
  lamp: { color: [1, 0.55, 0.19], power: 30, halo: 1 },
  window: [1.9, 0.95, 0.34],
  lit: 0.4,
  tint: {},
  exposure: 1,
  grade: { shadows: [0.94, 1, 1.12], highlights: [1.05, 1, 0.94], saturation: 1.04, contrast: 1.06 },
  skyline: "docks",
};

const mood = (m: Partial<Mood>): Mood => ({ ...base, ...m });

export const MOODS: Record<MapId, Mood> = {
  // Last light on the ice. The poster shot.
  wharf: mood({}),
  // Storm coming in off the water, wet concrete, sodium against teal.
  harbor: mood({
    sun: { az: 60, el: 32, color: [0.5, 0.68, 0.86], power: 1.9, disc: 0 },
    sky: { zenith: [0.028, 0.055, 0.075], horizon: [0.15, 0.22, 0.25], glow: [0.2, 0.32, 0.36], cloud: [0.075, 0.105, 0.12], cover: 0.92, stars: 0, aurora: 0 },
    fill: { sky: [0.42, 0.66, 0.78], ground: [0.24, 0.3, 0.31], power: 2.5 },
    fog: { color: [0.12, 0.185, 0.21], density: 0.019, height: 11, shafts: 0.6 },
    weather: "rain",
    snow: 0,
    wet: 1,
    lamp: { color: [1, 0.5, 0.15], power: 42, halo: 1.35 },
    lit: 0.45,
    exposure: 1.25,
    tint: { lime: [0.56, 0.63, 0.72], dirt: [0.4, 0.44, 0.47], plaster: [0.55, 0.62, 0.64] },
    grade: { shadows: [0.92, 1.03, 1.07], highlights: [1.06, 1, 0.92], saturation: 1.02, contrast: 1.08 },
    skyline: "harbor",
  }),
  // First grey light through ground fog.
  cove: mood({
    sun: { az: 118, el: 19, color: [1, 0.84, 0.62], power: 2.3, disc: 0.5 },
    sky: { zenith: [0.16, 0.22, 0.28], horizon: [0.52, 0.53, 0.48], glow: [1.15, 0.86, 0.5], cloud: [0.42, 0.45, 0.46], cover: 0.75, stars: 0, aurora: 0 },
    fill: { sky: [0.68, 0.8, 0.88], ground: [0.27, 0.26, 0.22], power: 1.2 },
    fog: { color: [0.42, 0.46, 0.44], density: 0.015, height: 5, shafts: 1.4 },
    weather: "motes",
    amount: 0.6,
    snow: 0,
    wet: 0.6,
    lamp: { color: [1, 0.66, 0.32], power: 22, halo: 0.7 },
    lit: 0.25,
    grade: { shadows: [0.97, 1.02, 1.03], highlights: [1.05, 1.01, 0.93], saturation: 0.95, contrast: 1.07 },
    skyline: "depot",
  }),
  // Sunrise mist after a night of rain, church bells and wet cobbles.
  parish: mood({
    sun: { az: 74, el: 17, color: [1, 0.72, 0.42], power: 4, disc: 1 },
    sky: { zenith: [0.13, 0.23, 0.42], horizon: [0.68, 0.52, 0.42], glow: [2, 0.98, 0.42], cloud: [0.62, 0.48, 0.46], cover: 0.52, stars: 0, aurora: 0 },
    fill: { sky: [0.62, 0.72, 0.98], ground: [0.3, 0.26, 0.22], power: 1.15 },
    fog: { color: [0.44, 0.42, 0.42], density: 0.0125, height: 5, shafts: 1.6 },
    weather: "motes",
    snow: 0,
    wet: 0.75,
    lamp: { color: [1, 0.6, 0.25], power: 18, halo: 0.7 },
    lit: 0.35,
    tint: { plaster: [1.02, 0.93, 0.8], lime: [0.72, 0.7, 0.68] },
    grade: { shadows: [0.95, 0.99, 1.08], highlights: [1.06, 1.01, 0.93], saturation: 1.06, contrast: 1.05 },
    skyline: "village",
  }),
  // Late sun raking over the dunes. Clear air, so a long shot can be taken.
  cut: mood({
    sun: { az: 292, el: 27, color: [1, 0.74, 0.45], power: 5.2, disc: 1.2 },
    sky: { zenith: [0.1, 0.25, 0.55], horizon: [0.9, 0.68, 0.46], glow: [2.1, 1.15, 0.5], cloud: [0.95, 0.72, 0.54], cover: 0.25, stars: 0, aurora: 0 },
    fill: { sky: [0.58, 0.72, 1], ground: [0.52, 0.37, 0.22], power: 1.2 },
    fog: { color: [0.66, 0.49, 0.34], density: 0.0038, height: 10, shafts: 0.9 },
    weather: "dust",
    amount: 0.7,
    snow: 0,
    wet: 0,
    lamp: { color: [1, 0.6, 0.26], power: 14, halo: 0.5 },
    lit: 0.05,
    tint: { sand: [1.12, 0.96, 0.78], lime: [1.06, 0.92, 0.76], rock: [1, 0.86, 0.74], dirt: [1.25, 1, 0.74] },
    grade: { shadows: [0.92, 0.96, 1.12], highlights: [1.07, 1.01, 0.92], saturation: 1.07, contrast: 1.07 },
    skyline: "dunes",
  }),
  // Low cloud and drizzle over the landing beach.
  dday: mood({
    sun: { az: 118, el: 34, color: [0.86, 0.9, 0.95], power: 2.1, disc: 0 },
    sky: { zenith: [0.2, 0.25, 0.3], horizon: [0.5, 0.55, 0.58], glow: [0.72, 0.72, 0.68], cloud: [0.4, 0.44, 0.48], cover: 0.9, stars: 0, aurora: 0 },
    fill: { sky: [0.66, 0.76, 0.86], ground: [0.34, 0.33, 0.29], power: 1.7 },
    fog: { color: [0.44, 0.5, 0.54], density: 0.0066, height: 10, shafts: 0.4 },
    weather: "rain",
    amount: 0.35,
    snow: 0,
    wet: 0.5,
    lamp: { color: [1, 0.68, 0.36], power: 18, halo: 0.6 },
    lit: 0.1,
    tint: { metal: [1, 0.8, 0.6], sand: [0.84, 0.86, 0.84], plaster: [0.72, 0.78, 0.8], grass: [1.1, 1.12, 0.95], dirt: [0.8, 0.8, 0.78] },
    grade: { shadows: [0.95, 1, 1.05], highlights: [1.02, 1.01, 0.97], saturation: 0.84, contrast: 1.09 },
    skyline: "beach",
  }),
  // Golden hour in the old town.
  dust2: mood({
    sun: { az: 215, el: 28, color: [1, 0.76, 0.46], power: 5.4, disc: 1.2 },
    sky: { zenith: [0.13, 0.29, 0.6], horizon: [0.88, 0.7, 0.5], glow: [2, 1.25, 0.6], cloud: [0.95, 0.76, 0.58], cover: 0.28, stars: 0, aurora: 0 },
    fill: { sky: [0.62, 0.76, 1], ground: [0.5, 0.36, 0.22], power: 1.25 },
    fog: { color: [0.62, 0.48, 0.34], density: 0.0072, height: 9, shafts: 1.1 },
    weather: "dust",
    amount: 0.8,
    snow: 0,
    wet: 0,
    lamp: { color: [1, 0.6, 0.26], power: 12, halo: 0.5 },
    lit: 0.12,
    tint: { lime: [1.08, 0.94, 0.76], dirt: [1.02, 0.88, 0.7] },
    grade: { shadows: [0.93, 0.97, 1.12], highlights: [1.06, 1.01, 0.92], saturation: 1.07, contrast: 1.06 },
    skyline: "desert",
  }),
  // Noon over the water: white stone, hard shade, a sea breeze.
  bastion: mood({
    sun: { az: 205, el: 50, color: [1, 0.93, 0.8], power: 5, disc: 1 },
    sky: { zenith: [0.055, 0.19, 0.56], horizon: [0.5, 0.7, 0.88], glow: [1.25, 1.15, 0.95], cloud: [1, 1, 1], cover: 0.36, stars: 0, aurora: 0 },
    fill: { sky: [0.55, 0.76, 1.05], ground: [0.52, 0.47, 0.38], power: 1.25 },
    fog: { color: [0.5, 0.66, 0.8], density: 0.0042, height: 9, shafts: 0.5 },
    weather: "motes",
    amount: 0.35,
    snow: 0,
    wet: 0,
    lamp: { color: [1, 0.62, 0.28], power: 20, halo: 0.6 },
    lit: 0,
    tint: { lime: [1.14, 1.2, 1.27], cobble: [1.5, 1.4, 1.22], wood: [1.08, 1, 0.92] },
    grade: { shadows: [0.95, 0.99, 1.09], highlights: [1.03, 1.01, 0.97], saturation: 1.1, contrast: 1.06 },
    skyline: "coast",
  }),
  // Early sun through wet pines. Sawdust, resin and mist.
  sawmill: mood({
    sun: { az: 128, el: 27, color: [1, 0.83, 0.56], power: 4.2, disc: 0.8 },
    sky: { zenith: [0.17, 0.3, 0.4], horizon: [0.56, 0.64, 0.58], glow: [1.5, 1.15, 0.66], cloud: [0.66, 0.7, 0.68], cover: 0.6, stars: 0, aurora: 0 },
    fill: { sky: [0.6, 0.78, 0.8], ground: [0.27, 0.26, 0.17], power: 1.2 },
    fog: { color: [0.37, 0.46, 0.41], density: 0.0105, height: 7, shafts: 1.7 },
    weather: "motes",
    amount: 0.9,
    snow: 0,
    wet: 0.45,
    lamp: { color: [1, 0.64, 0.3], power: 22, halo: 0.7 },
    lit: 0.25,
    tint: { wood: [1.12, 0.98, 0.84], dirt: [0.9, 0.8, 0.62], grass: [1.15, 1.2, 1] },
    grade: { shadows: [0.94, 1.02, 1.03], highlights: [1.06, 1.01, 0.91], saturation: 1.07, contrast: 1.07 },
    skyline: "forest",
  }),
  // Clear evening in the north sea: long light, green turf, a storm somewhere behind you.
  skerry: mood({
    sun: { az: 236, el: 33, color: [1, 0.86, 0.64], power: 4.6, disc: 1 },
    sky: { zenith: [0.08, 0.22, 0.48], horizon: [0.6, 0.68, 0.74], glow: [1.5, 1.15, 0.78], cloud: [0.86, 0.84, 0.84], cover: 0.5, stars: 0, aurora: 0 },
    fill: { sky: [0.58, 0.74, 0.96], ground: [0.36, 0.34, 0.24], power: 1.25 },
    fog: { color: [0.5, 0.58, 0.64], density: 0.0036, height: 12, shafts: 0.6 },
    weather: "motes",
    amount: 0.3,
    snow: 0,
    wet: 0.15,
    lamp: { color: [1, 0.64, 0.3], power: 18, halo: 0.6 },
    lit: 0.15,
    tint: { rock: [0.62, 0.68, 0.72], grass: [1.1, 1.14, 0.9], sand: [0.96, 0.92, 0.84], plaster: [1.06, 1.02, 0.94], lime: [0.86, 0.87, 0.86], metal: [0.9, 0.72, 0.6], wood: [1.05, 0.96, 0.86] },
    grade: { shadows: [0.95, 1, 1.07], highlights: [1.04, 1.01, 0.95], saturation: 1.06, contrast: 1.06 },
    skyline: "island",
  }),
};

export function moodFor(id: string | undefined, theme?: string): Mood {
  if (id && id in MOODS) return MOODS[id as MapId];
  // Studio maps borrow the mood of the theme they were drawn with.
  if (theme === "winter") return MOODS.wharf;
  if (theme === "harbor") return MOODS.harbor;
  if (theme === "stone") return MOODS.parish;
  return MOODS.dust2;
}

export function sunDirection(m: Mood): RGB {
  const a = (m.sun.az * Math.PI) / 180;
  const e = (m.sun.el * Math.PI) / 180;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}
