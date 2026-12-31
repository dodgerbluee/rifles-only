/**
 * Synthesised battlefield audio: layered rifle reports with distance, delay and
 * an outdoor tail, plus a weather bed. No samples to download or license.
 */
type Ear = { x: number; y: number; z: number; yaw: number };
export type Place = "open" | "rain" | "night" | "stone";

let ctx: AudioContext | null = null;
let master: GainNode;
let wet: GainNode;
let bed: { gain: GainNode; stop: () => void } | null = null;
let volume = 0.7;
let noise: AudioBuffer;
const ear: Ear = { x: 0, y: 0, z: 0, yaw: 0 };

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
  master.connect(squash).connect(c.destination);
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
function placed(x: number, z: number, reach: number) {
  const c = ctx!;
  const dx = x - ear.x;
  const dz = z - ear.z;
  const d = Math.hypot(dx, dz);
  const side = d > 0.5 ? (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d : 0;
  const pan = c.createStereoPanner();
  pan.pan.value = side * 0.8;
  const air = c.createBiquadFilter();
  air.type = "lowpass";
  air.frequency.value = 18000 * Math.exp(-d / 26) + 700;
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

export function strike(c: AudioContext, x: number, z: number) {
  boot(c);
  const p = placed(x, z, 5);
  burst(p.at, 0.05, 0.5, "bandpass", 2400, 900, p.out, 1.2);
  burst(p.at + 0.03, 0.22, 0.12, "bandpass", 900, 400, p.out);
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
