/**
 * Synthesised battlefield audio: layered rifle reports with distance, delay and
 * an outdoor tail, plus a weather bed. No samples to download or license.
 */
import type { Solid } from "./surface";

type Ear = { x: number; y: number; z: number; yaw: number };
export type Place = "open" | "rain" | "night" | "stone";

let ctx: AudioContext | null = null;
let master: GainNode;
let wet: GainNode;
/** Everything passes through here, so a close blast can take your hearing. */
let ears: BiquadFilterNode;
let out2: AudioNode;
let bed: { gain: GainNode; stop: () => void } | null = null;
let volume = 0.7;
let noise: AudioBuffer;
const ear: Ear = { x: 0, y: 0, z: 0, yaw: 0 };

const OPEN_EARS = 20000;

function boot(c: AudioContext) {
  if (ctx === c) return;
  ctx = c;
  const squash = c.createDynamicsCompressor();
  squash.threshold.value = -16;
  squash.ratio.value = 5;
  squash.attack.value = 0.002;
  squash.release.value = 0.22;
  master = c.createGain();
  master.gain.value = volume;
  ears = c.createBiquadFilter();
  ears.type = "lowpass";
  ears.frequency.value = OPEN_EARS;
  ears.Q.value = 0.3;
  master.connect(ears).connect(squash).connect(c.destination);
  out2 = squash;
  noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const n = noise.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  // Early slaps off the walls, then a long dark tail.
  const ir = c.createBuffer(2, c.sampleRate * 2.4, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / c.sampleRate;
      const k = 0.75 * Math.exp(-t * 2.2);
      lp += (Math.random() * 2 - 1 - lp) * (0.05 + 0.5 * Math.exp(-t * 5));
      d[i] = lp * k * (t < 0.04 ? 0.2 : 1);
    }
    for (const s of [0.062, 0.118, 0.19, 0.31]) {
      const at = Math.floor((s + ch * 0.009) * c.sampleRate);
      for (let i = 0; i < 260; i++) d[at + i]! += (Math.random() * 2 - 1) * 0.55 * (1 - i / 260) * (1 - s * 2);
    }
  }
  const verb = c.createConvolver();
  verb.buffer = ir;
  wet = c.createGain();
  wet.gain.value = 0.5;
  wet.connect(verb).connect(master);
}

export function setListener(e: Ear) {
  Object.assign(ear, e);
}

export function setMix(v: number) {
  volume = Math.max(0, Math.min(1, v));
  if (ctx) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.05);
}

function burst(at: number, dur: number, gain: number, type: BiquadFilterType, from: number, to: number, out: AudioNode, q = 0.7) {
  const c = ctx!;
  const s = c.createBufferSource();
  s.buffer = noise;
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(f).connect(g).connect(out);
  s.start(at, Math.random() * 1.5, dur + 0.02);
}

function thump(at: number, dur: number, gain: number, from: number, to: number, out: AudioNode) {
  const c = ctx!;
  const o = c.createOscillator();
  const g = c.createGain();
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** Position a sound: pan, air absorption, falloff and travel time. */
function placed(x: number, z: number, reach: number, behindWall = false) {
  const c = ctx!;
  const dx = x - ear.x;
  const dz = z - ear.z;
  const d = Math.hypot(dx, dz);
  const side = d > 0.5 ? (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d : 0;
  const pan = c.createStereoPanner();
  pan.pan.value = side * 0.8;
  const air = c.createBiquadFilter();
  air.type = "lowpass";
  air.frequency.value = behindWall ? 620 : 18000 * Math.exp(-d / 26) + 700;
  const g = c.createGain();
  g.gain.value = 1 / (1 + (d / reach) ** 1.35);
  g.connect(air).connect(pan);
  pan.connect(master);
  const send = c.createGain();
  send.gain.value = 0.55 + Math.min(1.2, d / 28);
  pan.connect(send).connect(wet);
  window.setTimeout(() => pan.disconnect(), 4200);
  return { out: g, at: c.currentTime + 0.001 + d / 343, d };
}

function rifle(out: AudioNode, at: number, k: number, heavy: boolean) {
  burst(at, 0.028, 1.5 * k, "highpass", 2600, 1500, out);
  burst(at, 0.13, 1.25 * k, "lowpass", 5200, 260, out);
  burst(at + 0.012, 0.34, 0.5 * k, "lowpass", 1400, 110, out);
  thump(at, 0.17, 1.3 * k, heavy ? 128 : 158, 38, out);
}

export function ownShot(c: AudioContext, heavy: boolean) {
  boot(c);
  const { out, at } = placed(ear.x, ear.z, 10);
  rifle(out, at, 0.85, heavy);
}

/** The bolt: lift, draw, drive, lock. Timed to the cycle animation. */
export function boltWork(c: AudioContext, cycle: number) {
  boot(c);
  const t = c.currentTime;
  const tick = (k: number, hz: number, g: number, dur = 0.03) => {
    burst(t + cycle * k, dur, g, "bandpass", hz, hz * 0.7, master, 3.5);
    burst(t + cycle * k, 0.008, g * 0.8, "highpass", 4200, 3000, master);
  };
  tick(0.24, 2300, 0.32);
  tick(0.4, 1500, 0.3, 0.07);
  tick(0.66, 1750, 0.32, 0.06);
  tick(0.84, 2900, 0.4);
  // Brass on the ground.
  for (const [k, g] of [[0.98, 0.07], [1.12, 0.045], [1.2, 0.03]] as const) burst(t + cycle * k, 0.05, g, "bandpass", 6100 + Math.random() * 900, 5200, master, 14);
}

export function farShot(c: AudioContext, x: number, z: number) {
  boot(c);
  const p = placed(x, z, 13);
  rifle(p.out, p.at, 0.8, false);
}

/** Supersonic snap of a round passing the ear. */
export function snapPast(c: AudioContext, side: number, near: number) {
  boot(c);
  const pan = c.createStereoPanner();
  pan.pan.value = side;
  pan.connect(master);
  const t = c.currentTime;
  burst(t, 0.022, 0.9 * near, "highpass", 3800, 2200, pan);
  burst(t + 0.01, 0.13, 0.25 * near, "bandpass", 2600, 700, pan, 2);
  window.setTimeout(() => pan.disconnect(), 600);
}

/** A round going into something, and what it was. */
export function strike(c: AudioContext, x: number, z: number, what: Solid = "stone") {
  boot(c);
  const { out, at } = placed(x, z, 5);
  if (what === "metal") {
    const hz = 900 + Math.random() * 900;
    burst(at, 0.03, 0.8, "highpass", 3000, 2000, out);
    ping(at, hz, 0.45, 0.3, out);
    if (Math.random() < 0.55) whine(at + 0.02, out);
    return;
  }
  if (what === "wood") {
    burst(at, 0.035, 0.9, "bandpass", 1500, 700, out, 1.5);
    thump(at, 0.09, 0.8, 260, 110, out);
    for (let i = 0; i < 3; i++) burst(at + 0.03 + Math.random() * 0.08, 0.02, 0.28, "bandpass", 2300 + Math.random() * 1600, 1500, out, 4);
    return;
  }
  if (what === "snow" || what === "sand" || what === "dirt" || what === "grass") {
    thump(at, 0.1, 0.8, 170, 60, out);
    burst(at, 0.16, 0.55, "lowpass", what === "snow" ? 2600 : 1400, 240, out);
    return;
  }
  burst(at, 0.05, 0.6, "bandpass", 2400, 900, out, 1.2);
  burst(at + 0.03, 0.22, 0.14, "bandpass", 900, 400, out);
  for (let i = 0; i < 3; i++) burst(at + 0.09 + Math.random() * 0.22, 0.02, 0.12, "bandpass", 2600 + Math.random() * 1800, 1900, out, 5);
  if (Math.random() < 0.22) whine(at + 0.02, out);
}

/** A ricochet going away. */
function whine(at: number, out: AudioNode) {
  const c = ctx!;
  const o = c.createOscillator();
  const g = c.createGain();
  const hz = 2100 + Math.random() * 1500;
  o.type = "sawtooth";
  o.frequency.setValueAtTime(hz, at);
  o.frequency.exponentialRampToValueAtTime(hz * 0.36, at + 0.42);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 9;
  f.frequency.setValueAtTime(hz, at);
  f.frequency.exponentialRampToValueAtTime(hz * 0.36, at + 0.42);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(0.16, at + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
  o.connect(f).connect(g).connect(out);
  o.start(at);
  o.stop(at + 0.45);
}

/* ---------- Boots ---------- */

function boot1(at: number, k: number, what: Solid, out: AudioNode) {
  const v = 0.9 + Math.random() * 0.2;
  if (what === "snow") {
    // Crust first, then the pack squeaking down.
    for (let i = 0; i < 5; i++) burst(at + i * 0.019 + Math.random() * 0.008, 0.035, 0.34 * k, "bandpass", (1500 + i * 260) * v, 900, out, 1.6);
    thump(at, 0.07, 0.3 * k, 105, 55, out);
  } else if (what === "wood") {
    thump(at, 0.1, 0.8 * k, 165 * v, 78, out);
    burst(at, 0.03, 0.5 * k, "bandpass", 720 * v, 430, out, 3);
    burst(at + 0.05, 0.03, 0.2 * k, "bandpass", 1250 * v, 800, out, 3);
  } else if (what === "metal") {
    ping(at, 236 * v, 0.28, 0.2 * k, out);
    burst(at, 0.025, 0.5 * k, "bandpass", 1900 * v, 1100, out, 2);
    thump(at, 0.07, 0.4 * k, 130, 70, out);
  } else if (what === "sand" || what === "dirt" || what === "grass") {
    burst(at, 0.09, 0.5 * k, "lowpass", (what === "sand" ? 1500 : 950) * v, 240, out);
    burst(at + 0.04, 0.08, (what === "grass" ? 0.24 : 0.12) * k, "bandpass", 3100 * v, 1900, out, 0.9);
    thump(at, 0.07, 0.4 * k, 100, 52, out);
  } else {
    burst(at, 0.022, 0.5 * k, "bandpass", 1750 * v, 1000, out, 1.6);
    burst(at, 0.07, 0.55 * k, "lowpass", 640 * v, 150, out);
    burst(at + 0.045, 0.03, 0.2 * k, "bandpass", 2400 * v, 1500, out, 2);
  }
}

/** Your own boots. */
export function ownStep(c: AudioContext, what: Solid, k: number, side: number) {
  boot(c);
  const pan = c.createStereoPanner();
  pan.pan.value = side * 0.16;
  pan.connect(master);
  boot1(c.currentTime, 0.2 * k, what, pan);
  window.setTimeout(() => pan.disconnect(), 700);
}

/** Someone else's. Louder than your own, because you need to hear them. */
export function farStep(c: AudioContext, x: number, z: number, what: Solid, k: number, behindWall: boolean) {
  boot(c);
  if (Math.hypot(x - ear.x, z - ear.z) > 30) return;
  const { out, at } = placed(x, z, 5.5, behindWall);
  boot1(at, 0.85 * k, what, out);
}

/** Coming down from a jump. */
export function land(c: AudioContext, what: Solid, k: number) {
  boot(c);
  const t = c.currentTime;
  thump(t, 0.13, 0.5 * k, 110, 42, master);
  boot1(t, 0.5 * k, what, master);
  boot1(t + 0.035, 0.34 * k, what, master);
}

/* ---------- Hands on the rifle ---------- */

/** Bolt back, clip in the guide, five rounds thumbed down, clip away, bolt home. Same beats as the animation. */
export function reloadWork(c: AudioContext, dur: number, rounds: number) {
  boot(c);
  const bus = c.createGain();
  bus.connect(master);
  const t = c.currentTime;
  const at = (k: number) => t + dur * k;
  const metal = (k: number, hz: number, g: number, len = 0.03) => {
    burst(at(k), len, g, "bandpass", hz, hz * 0.7, bus, 3.5);
    burst(at(k), 0.008, g * 0.7, "highpass", 4200, 3000, bus);
  };
  metal(0.05, 2200, 0.3);
  metal(0.13, 1450, 0.34, 0.07);
  burst(at(0.2), 0.09, 0.07, "bandpass", 1900, 900, bus, 0.8);
  metal(0.33, 3100, 0.34);
  const n = Math.max(1, Math.min(5, rounds));
  for (let i = 0; i < n; i++) {
    const k = 0.38 + (0.26 * (i + 0.5)) / n;
    metal(k, 1700 + i * 130, 0.2, 0.022);
    thump(at(k), 0.03, 0.14, 240, 150, bus);
  }
  ping(at(0.7), 2450, 0.22, 0.06, bus);
  ping(at(0.86), 3300, 0.16, 0.035, bus);
  metal(0.82, 1700, 0.34, 0.06);
  metal(0.95, 2850, 0.42);
  let live = true;
  const off = () => {
    if (!live) return;
    live = false;
    bus.gain.setTargetAtTime(0, c.currentTime, 0.015);
    window.setTimeout(() => bus.disconnect(), 200);
  };
  window.setTimeout(off, dur * 1000 + 500);
  /** Cut short, by a death or a change of weapon. */
  return off;
}

/** Sling, cloth and a hand closing on wood, or steel leaving leather. */
export function drawUp(c: AudioContext, what: "rifle" | "knife" | "nade") {
  boot(c);
  const t = c.currentTime;
  burst(t, 0.13, 0.085, "bandpass", 900, 2100, master, 0.8);
  if (what === "knife") {
    burst(t + 0.06, 0.16, 0.12, "bandpass", 3600, 6200, master, 5);
    ping(t + 0.16, 3900, 0.3, 0.022, master);
  } else if (what === "nade") click(t + 0.12, 2700, 0.1, master);
  else {
    burst(t + 0.14, 0.04, 0.3, "bandpass", 640, 420, master, 2.5);
    click(t + 0.19, 1900, 0.09, master);
  }
}

export function dryFire(c: AudioContext) {
  boot(c);
  click(c.currentTime, 2400, 0.24, master);
}

/* ---------- Telling you what you did ---------- */

/** Your round landed. */
export function hitTick(c: AudioContext, head: boolean) {
  boot(c);
  const t = c.currentTime;
  burst(t, 0.018, 0.6, "bandpass", 3000, 2100, master, 1.4);
  thump(t, 0.05, 0.5, 420, 210, master);
  if (head) ping(t + 0.004, 2093, 0.3, 0.17, master);
}

/** It was the last one they needed. Each in a chain sits a step higher. */
export function killThud(c: AudioContext, head: boolean, chain: number) {
  boot(c);
  const t = c.currentTime + 0.05;
  const up = 2 ** ([0, 2, 4, 7, 12][Math.min(4, Math.max(0, chain - 1))]! / 12);
  thump(t, 0.2, 0.85, 135, 46, master);
  burst(t, 0.05, 0.4, "lowpass", 1700, 300, master);
  ping(t + 0.02, 659.3 * up, 0.5, 0.1, master);
  ping(t + 0.1, 987.8 * up, head ? 0.9 : 0.6, head ? 0.14 : 0.09, master);
}

/** A round has gone into you. */
export function takeHit(c: AudioContext, k: number) {
  boot(c);
  const t = c.currentTime;
  thump(t, 0.16, 1.3 * k, 120, 40, master);
  burst(t, 0.07, 0.9 * k, "lowpass", 1500, 220, master);
  burst(t + 0.015, 0.05, 0.3 * k, "bandpass", 2600, 1400, master, 1.5);
}

/** Two beats of a frightened heart. */
export function heartbeat(c: AudioContext, k: number) {
  boot(c);
  const t = c.currentTime;
  thump(t, 0.13, 0.75 * k, 68, 38, master);
  thump(t + 0.19, 0.15, 0.5 * k, 60, 34, master);
}

/** Ears ring and the world goes dull. `k` 0..1. */
export function deafen(c: AudioContext, k: number) {
  boot(c);
  if (k < 0.08) return;
  const t = c.currentTime;
  const hold = 0.25 + k * 1.1;
  const f = ears.frequency;
  f.cancelScheduledValues(t);
  f.setValueAtTime(Math.max(260, 2600 * (1 - k)), t);
  f.setValueAtTime(Math.max(260, 2600 * (1 - k)), t + hold);
  f.exponentialRampToValueAtTime(OPEN_EARS, t + hold + 1.2 + k * 2.2);
  for (const hz of [3950, 3962]) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.03 * k * volume, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + hold + 1 + k * 2.4);
    o.connect(g).connect(out2);
    o.start(t);
    o.stop(t + hold + 1.1 + k * 2.4);
  }
}

/** You are the last one up. Low strings, one held breath. */
export function lastUp(c: AudioContext) {
  boot(c);
  const { out, at } = placed(ear.x, ear.z, 10);
  out.gain.value = 0.7;
  drum(at, 0.7, out);
  for (const [hz, g] of [[73.4, 0.13], [110, 0.08], [146.8, 0.06]] as const) string(at + 0.05, hz, 2.6, g * 1.5, out);
}

/** The round goes live: one drum and two rising notes. */
export function roundLive(c: AudioContext) {
  boot(c);
  const { out, at } = placed(ear.x, ear.z, 10);
  out.gain.value = 0.45;
  drum(at, 0.8, out);
  string(at + 0.03, 110, 1.6, 0.2, out);
  string(at + 0.11, 164.8, 1.5, 0.15, out);
}

/** Menu. */
export function uiTick(c: AudioContext, press: boolean) {
  boot(c);
  click(c.currentTime, press ? 1500 : 2600, press ? 0.12 : 0.035, master);
}

export function explosion(c: AudioContext, x: number, z: number, big: boolean) {
  boot(c);
  const p = placed(x, z, big ? 34 : 20);
  const k = big ? 1.7 : 1.15;
  burst(p.at, 0.06, 1.6 * k, "highpass", 1800, 700, p.out);
  burst(p.at, big ? 2.2 : 1.1, 1.7 * k, "lowpass", 2600, 60, p.out);
  thump(p.at, big ? 1.3 : 0.7, 2 * k, 92, 24, p.out);
  for (let i = 0; i < 9; i++) burst(p.at + 0.3 + Math.random() * 1.1, 0.05, 0.13, "bandpass", 1200 + Math.random() * 2500, 700, p.out, 2);
}

/** A struck bit of metal: a few partials that die at their own rates. */
function ping(at: number, hz: number, dur: number, gain: number, out: AudioNode) {
  const c = ctx!;
  for (const [k, g, d] of [[1, 1, 1], [2.76, 0.45, 0.55], [5.4, 0.2, 0.3]] as const) {
    const o = c.createOscillator();
    const a = c.createGain();
    o.frequency.value = hz * k;
    a.gain.setValueAtTime(0.0001, at);
    a.gain.exponentialRampToValueAtTime(gain * g, at + 0.002);
    a.gain.exponentialRampToValueAtTime(0.0001, at + dur * d);
    o.connect(a).connect(out);
    o.start(at);
    o.stop(at + dur * d + 0.02);
  }
}

/** A small hard click: a pawl, a latch, a contact. */
function click(at: number, hz: number, gain: number, out: AudioNode) {
  burst(at, 0.014, gain * 2.6, "bandpass", hz, hz * 0.8, out, 1.6);
  burst(at, 0.035, gain * 1.6, "bandpass", hz * 0.42, hz * 0.3, out, 3);
}

/** The Wire's case goes down and its lid comes open. */
export function wireSetDown(c: AudioContext, x: number, z: number) {
  boot(c);
  const { out, at } = placed(x, z, 9);
  burst(at, 0.16, 1.1, "lowpass", 620, 120, out);
  thump(at, 0.12, 0.9, 105, 52, out);
  click(at + 0.17, 2300, 0.5, out);
  click(at + 0.24, 2900, 0.55, out);
  burst(at + 0.27, 0.12, 0.12, "bandpass", 1500, 2400, out, 2);
}

/** One pull of the winding key. It tightens as `done` goes from 0 to 1. */
export function wireWind(c: AudioContext, x: number, z: number, done: number) {
  boot(c);
  const { out, at } = placed(x, z, 9);
  const hz = 1500 + 1100 * done;
  for (let i = 0; i < 4; i++) click(at + i * (0.05 - 0.012 * done) + Math.random() * 0.004, hz * (1 + i * 0.03), 0.3 + 0.08 * i, out);
  // The spring takes the strain.
  burst(at, 0.2, 0.07 + 0.06 * done, "bandpass", 300 + 260 * done, 380 + 340 * done, out, 6);
}

/** The switch goes over, a relay answers, and the coil comes up to a hum. */
export function wireArmed(c: AudioContext, x: number, z: number) {
  boot(c);
  const { out, at } = placed(x, z, 26);
  click(at, 1700, 0.9, out);
  thump(at, 0.2, 0.8, 130, 44, out);
  burst(at, 0.1, 0.5, "lowpass", 1500, 200, out);
  click(at + 0.16, 3100, 0.5, out);
  for (const [hz, g] of [[55, 0.34], [110.4, 0.2], [165.3, 0.09], [221, 0.05]] as const) {
    const o = c.createOscillator();
    const a = c.createGain();
    o.frequency.setValueAtTime(hz * 0.72, at + 0.16);
    o.frequency.exponentialRampToValueAtTime(hz, at + 0.75);
    a.gain.setValueAtTime(0.0001, at + 0.16);
    a.gain.exponentialRampToValueAtTime(g, at + 0.6);
    a.gain.exponentialRampToValueAtTime(0.0001, at + 1.9);
    o.connect(a).connect(out);
    o.start(at + 0.16);
    o.stop(at + 1.95);
  }
}

/** Cutters out, and the cover prised off. */
export function wireOpen(c: AudioContext, x: number, z: number) {
  boot(c);
  const { out, at } = placed(x, z, 9);
  burst(at, 0.13, 0.5, "bandpass", 1900, 3100, out, 2.5);
  click(at + 0.12, 2100, 0.5, out);
  ping(at + 0.12, 1240, 0.18, 0.05, out);
}

/** The jaws bite: a squeeze, then one strand gives. Every strand is a little higher than the last. */
export function wireSnip(c: AudioContext, x: number, z: number, done: number) {
  boot(c);
  const { out, at } = placed(x, z, 9);
  burst(at, 0.05, 0.1, "bandpass", 900, 1500, out, 3);
  burst(at + 0.055, 0.014, 0.6, "highpass", 3600, 2600, out);
  click(at + 0.057, 2500, 0.4, out);
  ping(at + 0.058, 1650 + 800 * done + Math.random() * 60, 0.13, 0.06, out);
}

/** The last strand goes and the hum runs down. */
export function wireDead(c: AudioContext, x: number, z: number) {
  boot(c);
  const { out, at } = placed(x, z, 26);
  burst(at, 0.02, 1, "highpass", 3200, 2000, out);
  click(at + 0.004, 2100, 0.9, out);
  ping(at + 0.006, 1320, 0.5, 0.12, out);
  for (const [hz, g] of [[110, 0.3], [165, 0.12]] as const) {
    const o = c.createOscillator();
    const a = c.createGain();
    o.frequency.setValueAtTime(hz, at);
    o.frequency.exponentialRampToValueAtTime(hz * 0.3, at + 0.9);
    a.gain.setValueAtTime(g, at);
    a.gain.exponentialRampToValueAtTime(0.0001, at + 0.95);
    o.connect(a).connect(out);
    o.start(at);
    o.stop(at + 1);
  }
}

/** Clockwork in the case. The last ten seconds strike a bell as well. */
export function wireTick(c: AudioContext, x: number, z: number, left: number) {
  boot(c);
  const { out, at } = placed(x, z, 24);
  const tock = left % 2 === 1;
  click(at, tock ? 1500 : 2050, 1.3, out);
  thump(at, 0.06, 0.9, tock ? 190 : 240, 120, out);
  if (left <= 10) ping(at, 880, 0.32, 0.24 + 0.02 * (10 - left), out);
}

/**
 * A felt hammer on a long string: overtones a little sharp, the high ones gone first,
 * so it starts with a knock of wood and ends as one soft note.
 */
function string(at: number, hz: number, dur: number, gain: number, out: AudioNode) {
  const c = ctx!;
  for (let n = 1; n <= 6; n++) {
    const f = hz * n * Math.sqrt(1 + 0.0006 * n * n);
    if (f > 5200) break;
    const o = c.createOscillator();
    const a = c.createGain();
    const long = dur / n ** 0.75;
    o.frequency.value = f;
    a.gain.setValueAtTime(0.0001, at);
    a.gain.exponentialRampToValueAtTime(gain / n ** 1.55, at + 0.006);
    a.gain.exponentialRampToValueAtTime((gain * 0.32) / n ** 1.55, at + long * 0.28);
    a.gain.exponentialRampToValueAtTime(0.0001, at + long);
    o.connect(a).connect(out);
    o.start(at);
    o.stop(at + long + 0.02);
  }
  burst(at, 0.03, gain * 0.5, "lowpass", 1300, 300, out);
}

/** A big drum struck once across a field. */
function drum(at: number, gain: number, out: AudioNode) {
  thump(at, 0.7, gain, 92, 41, out);
  thump(at, 0.16, gain * 0.5, 190, 70, out);
  burst(at, 0.09, gain * 0.35, "lowpass", 900, 160, out);
}

/**
 * The round is over. Won: a chord rolled upward and left to ring. Lost: two low notes,
 * the second a step down. Strings and a soft drum, no brass.
 */
export function roundOver(c: AudioContext, win: boolean) {
  boot(c);
  const { out, at } = placed(ear.x, ear.z, 10);
  out.gain.value = 0.8;
  thump(at, 0.6, win ? 0.34 : 0.4, 74, 38, out);
  if (win) {
    string(at, 73.4, 3.2, 0.2, out);
    [146.8, 220, 293.7, 329.6, 370, 440].forEach((hz, i) => string(at + 0.03 + i * 0.062, hz, 2.9 - i * 0.16, 0.15 - i * 0.008, out));
    string(at + 0.5, 587.3, 2.4, 0.1, out);
  } else {
    for (const [hz, g] of [[73.4, 0.24], [146.8, 0.13], [174.6, 0.11]] as const) string(at, hz, 2.2, g, out);
    for (const [hz, g] of [[58.3, 0.26], [116.5, 0.15], [146.8, 0.1]] as const) string(at + 0.62, hz, 2.9, g, out);
  }
}

/** Wind, or rain, under everything. */
export function weatherBed(c: AudioContext, place: Place) {
  boot(c);
  bed?.stop();
  const gain = c.createGain();
  gain.gain.value = 0;
  gain.gain.linearRampToValueAtTime(1, c.currentTime + 2.5);
  gain.connect(master);
  const live: AudioScheduledSourceNode[] = [];
  const layer = (type: BiquadFilterType, hz: number, q: number, g: number, sway: number, rate: number) => {
    const s = c.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    s.playbackRate.value = 0.8 + Math.random() * 0.3;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    const a = c.createGain();
    a.gain.value = g;
    const o = c.createOscillator();
    o.frequency.value = rate;
    const depth = c.createGain();
    depth.gain.value = hz * sway;
    o.connect(depth).connect(f.frequency);
    const lift = c.createGain();
    lift.gain.value = g * 0.5;
    o.connect(lift).connect(a.gain);
    s.connect(f).connect(a).connect(gain);
    s.start();
    o.start();
    live.push(s, o);
  };
  const wind = place === "night" ? 0.075 : place === "open" ? 0.05 : 0.026;
  layer("bandpass", 260, 0.9, wind, 0.4, 0.07);
  layer("bandpass", 620, 4, wind * 0.4, 0.35, 0.11);
  if (place === "rain") {
    layer("highpass", 2400, 0.4, 0.045, 0.05, 0.05);
    layer("bandpass", 900, 0.6, 0.035, 0.1, 0.09);
  }
  bed = {
    gain,
    stop: () => {
      gain.gain.cancelScheduledValues(c.currentTime);
      gain.gain.setTargetAtTime(0, c.currentTime, 0.4);
      window.setTimeout(() => {
        for (const n of live) n.stop();
        gain.disconnect();
      }, 2000);
    },
  };
}
export function stopBed() {
  bed?.stop();
  bed = null;
}

/* ---------- Battle royale ---------- */

/** Lid up: a latch, a creak, wood on wood. */
export function crateOpen(c: AudioContext, x: number, z: number) {
  boot(c);
  const { out, at } = placed(x, z, 7);
  burst(at, 0.03, 0.7, "bandpass", 3200, 2100, out, 3);
  for (let i = 0; i < 5; i++) burst(at + 0.07 + i * 0.045, 0.05, 0.16, "bandpass", 620 + i * 110, 520 + i * 90, out, 9);
  burst(at + 0.34, 0.12, 0.7, "lowpass", 900, 160, out);
  thump(at + 0.34, 0.12, 0.5, 150, 70, out);
}
export function pickUp(c: AudioContext, heavy: boolean) {
  boot(c);
  const { out, at } = placed(ear.x, ear.z, 10);
  burst(at, 0.05, 0.22, "bandpass", 1500, 800, out, 1.4);
  burst(at + 0.05, 0.03, heavy ? 0.5 : 0.25, "bandpass", heavy ? 1900 : 3600, heavy ? 1200 : 3000, out, 4);
  if (heavy) thump(at + 0.05, 0.08, 0.3, 190, 110, out);
}
/** A plate pushed home into its pocket. */
export function plateIn(c: AudioContext) {
  boot(c);
  const { out, at } = placed(ear.x, ear.z, 10);
  burst(at, 0.1, 0.28, "bandpass", 900, 1700, out, 1.2);
  burst(at + 0.1, 0.04, 0.9, "bandpass", 1500, 1000, out, 5);
  thump(at + 0.1, 0.1, 0.6, 210, 90, out);
}
/** A round stopped by the steel. */
export function plateHit(c: AudioContext, broke: boolean) {
  boot(c);
  const { out, at } = placed(ear.x, ear.z, 10);
  for (const [hz, g] of [[1180, 0.5], [1870, 0.32], [2960, 0.2]] as const) burst(at, 0.16, g, "bandpass", hz, hz * 0.97, out, 16);
  thump(at, 0.14, 0.8, 170, 60, out);
  if (broke) for (let i = 0; i < 4; i++) burst(at + 0.06 + i * 0.05, 0.05, 0.35, "bandpass", 2600 - i * 380, 1400, out, 4);
}
export function chuteOpen(c: AudioContext) {
  boot(c);
  const { out, at } = placed(ear.x, ear.z, 10);
  burst(at, 0.35, 0.7, "lowpass", 500, 2600, out);
  burst(at + 0.3, 0.09, 1.1, "lowpass", 2400, 300, out);
  thump(at + 0.3, 0.2, 0.9, 110, 44, out);
}

let aloft: { wind: GainNode; tone: BiquadFilterNode; drone: GainNode } | null = null;
/** Rushing air and engines, each 0 to 1. Call every frame; it glides. */
export function setAloft(c: AudioContext, wind: number, engine: number) {
  if (!aloft && wind <= 0 && engine <= 0) return;
  boot(c);
  if (!aloft) {
    const hiss = c.createBufferSource();
    hiss.buffer = noise;
    hiss.loop = true;
    const tone = c.createBiquadFilter();
    tone.type = "lowpass";
    const w = c.createGain();
    w.gain.value = 0;
    hiss.connect(tone).connect(w).connect(master);
    hiss.start();
    const drone = c.createGain();
    drone.gain.value = 0;
    const dull = c.createBiquadFilter();
    dull.type = "lowpass";
    dull.frequency.value = 340;
    // Two engines a hair apart, so they beat against each other.
    for (const hz of [61, 62.6, 122.4]) {
      const o = c.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = hz;
      o.connect(dull);
      o.start();
    }
    dull.connect(drone).connect(master);
    aloft = { wind: w, tone, drone };
  }
  aloft.wind.gain.setTargetAtTime(wind * 0.3, c.currentTime, 0.12);
  aloft.tone.frequency.setTargetAtTime(250 + wind * 1500, c.currentTime, 0.2);
  aloft.drone.gain.setTargetAtTime(engine * 0.14, c.currentTime, 0.15);
}
