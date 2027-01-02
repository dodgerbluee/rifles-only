import { DEFAULT_LOOK, parseLook, packLook, skinFromLook, type Appearance } from "./look";
import { DEFAULT_LOADOUT, parseLoadout, type Loadout } from "./loadout";
import { parseMeshId, type MeshId } from "./pawns/ids";
import {
  FACTORY_CROSSHAIRS,
  parseCrosshairBank,
  type Crosshair,
} from "./crosshair";

const KEY = "rifles-only-prefs";
// Older clients wrote the previous default on every save, even without a figure selection.
const FIGURE_VERSION = 1;
const KEY_RE = /^rk_[a-f0-9]{32}$/;

export type Prefs = {
  name: string;
  playerKey: string;
  sens: number;
  volume: number;
  /** Vertical field of view from the hip, degrees. */
  fov: number;
  /** Mouse scale down the sights, on top of each rifle's own. */
  aimSens: number;
  /** How much the rifle and the view move with you, 0..1. */
  motion: number;
  /** Names and sites drawn over the world. */
  markers: boolean;
  team?: "ember" | "stone";
  skin: "rifle" | "field" | "unit" | "frame";
  look: Appearance;
  /** Opaque packed look string. Do not parse slots here. */
  lookId: string;
  /** Saved character model selection. */
  meshStyle: MeshId;
  loadout: Loadout;
  quality: "low" | "medium" | "high";
  crosshairSlot: number;
  crosshairs: Crosshair[];
};

/** The system asks for less movement. */
function calm() {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const factoryBank = parseCrosshairBank(FACTORY_CROSSHAIRS, 0);

const firstKit: Appearance = { ...DEFAULT_LOOK, hat: "helmet", hair: "buzz", shirt: "henley", beard: "stubble" };

const defaults: Prefs = {
  name: "",
  playerKey: "",
  sens: 1,
  volume: 0.7,
  fov: 90,
  aimSens: 1,
  motion: calm() ? 0.25 : 1,
  markers: true,
  skin: "rifle",
  look: { ...firstKit },
  lookId: packLook(firstKit),
  meshStyle: "rifleman",
  loadout: { ...DEFAULT_LOADOUT },
  quality: "high",
  crosshairSlot: factoryBank.crosshairSlot,
  crosshairs: factoryBank.crosshairs,
};

export const prefs: Prefs = load();

const saveHooks: Array<() => void> = [];

export function onPrefsSaved(fn: () => void) {
  saveHooks.push(fn);
}

function load(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...defaults, look: { ...firstKit }, crosshairs: parseCrosshairBank(FACTORY_CROSSHAIRS, 0).crosshairs };
    const p = JSON.parse(raw) as Partial<Prefs> & { figureVersion?: number };
    const lookId = typeof p.lookId === "string" ? p.lookId.trim().slice(0, 64) : "";
    const look = parseLook(lookId || p.look) ?? parseLook(p.look) ?? parseLook(p.skin) ?? { ...DEFAULT_LOOK };
    const bank = parseCrosshairBank(p.crosshairs, p.crosshairSlot);
    return {
      name: typeof p.name === "string" && p.name.trim() && !/^you$/i.test(p.name.trim()) ? p.name.trim().slice(0, 18) : "",
      playerKey: typeof p.playerKey === "string" && KEY_RE.test(p.playerKey) ? p.playerKey : "",
      sens: clamp(Number(p.sens) || 1, 0.15, 4),
      volume: clamp(finite(p.volume, 0.7), 0, 1),
      fov: clamp(finite(p.fov, 90), 65, 100),
      aimSens: clamp(finite(p.aimSens, 1), 0.3, 2),
      motion: clamp(finite(p.motion, defaults.motion), 0, 1),
      markers: p.markers !== false,
      team: p.team === "stone" || p.team === "ember" ? p.team : undefined,
      look,
      lookId: lookId || packLook(look),
      meshStyle: p.figureVersion === FIGURE_VERSION ? parseMeshId(p.meshStyle) ?? defaults.meshStyle : defaults.meshStyle,
      skin: skinFromLook(look),
      loadout: parseLoadout(p.loadout),
      quality: p.quality === "low" || p.quality === "medium" ? p.quality : "high",
      crosshairSlot: bank.crosshairSlot,
      crosshairs: bank.crosshairs,
    };
  } catch {
    return {
      ...defaults,
      look: { ...firstKit },
      lookId: packLook(firstKit),
      meshStyle: "rifleman",
      loadout: { ...DEFAULT_LOADOUT },
      crosshairs: parseCrosshairBank(FACTORY_CROSSHAIRS, 0).crosshairs,
    };
  }
}

export function savePrefs() {
  prefs.name = prefs.name.trim().slice(0, 18);
  if (/^you$/i.test(prefs.name)) prefs.name = "";
  prefs.sens = clamp(prefs.sens, 0.15, 4);
  prefs.volume = clamp(prefs.volume, 0, 1);
  prefs.skin = skinFromLook(prefs.look);
  prefs.lookId = packLook(prefs.look);
  if (prefs.playerKey && !KEY_RE.test(prefs.playerKey)) prefs.playerKey = "";
  localStorage.setItem(KEY, JSON.stringify({ ...prefs, figureVersion: FIGURE_VERSION }));
  for (const fn of saveHooks) fn();
}

/** `Number(undefined)` is NaN, which would silence and then crash the audio graph. */
function finite(v: unknown, fallback: number) {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}
