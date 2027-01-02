import * as THREE from "three";
import { packLook } from "../../look";
import { cutCloth, fromWire, type Order, type Wire } from "./cut";

/**
 * Detailed heads and clothes take a tenth of a second or more each, which a match cannot
 * stop for. So a soldier first appears in a coarse cut made on the spot, and a worker sews the
 * good one. The coarse cut is then worn whenever they are too far off to tell.
 *
 * Outfits repeat across a match and every respawn, so both are kept by the choices that shape
 * them. Disposing one only drops its GPU copy; it uploads again if another soldier wears it.
 */
const ROUGH = { head: 9, suit: 26 };
const GOOD = { head: 4, suit: 13 };
/** For the editor, where one face fills the screen. */
const FINE = { head: 2, suit: 8 };
/** Oldest outfits go first once this many are held. */
const KEEP = 160;

const made = new Map<string, THREE.BufferGeometry>();
const waiting = new Map<string, Set<(g: THREE.BufferGeometry) => void>>();
const orders = new Map<string, Order>();
const queue: string[] = [];
/** A few hands, so a page of faces fills in quickly. */
let workers: Worker[] | null | undefined;
const idle: Worker[] = [];

function keep(key: string, g: THREE.BufferGeometry) {
  made.set(key, g);
  if (made.size > KEEP) made.delete(made.keys().next().value!);
  return g;
}

function deliver(key: string, g: THREE.BufferGeometry) {
  keep(key, g);
  const who = waiting.get(key);
  waiting.delete(key);
  orders.delete(key);
  who?.forEach((fn) => fn(g));
}

function shop() {
  if (workers !== undefined) return workers;
  try {
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));
    workers = Array.from({ length: n }, () => {
      const w = new Worker(new URL("./tailor.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e: MessageEvent<Wire & { key: string }>) => {
        idle.push(w);
        handOut();
        deliver(e.data.key, fromWire(e.data));
      };
      w.onerror = () => {
        // No workers here. Finish what was ordered on this thread, a piece at a time.
        workers = null;
        const next = () => {
          const first = orders.entries().next().value;
          if (!first) return;
          deliver(first[0], cutCloth(first[1]));
          setTimeout(next, 60);
        };
        next();
      };
      idle.push(w);
      return w;
    });
  } catch {
    workers = null;
  }
  return workers;
}

/** Whoever is free takes the next order, and the editor's own figure goes to the front. */
function handOut() {
  while (idle.length && queue.length) {
    const at = Math.max(0, queue.findIndex((k) => orders.get(k)!.cell < GOOD[orders.get(k)!.what]));
    const key = queue.splice(at, 1)[0]!;
    idle.pop()!.postMessage({ ...orders.get(key)!, key });
  }
}

// Only what shapes the piece: suits are shared between faces, and heads between coats.
function nameOf(o: Order) {
  const look = packLook(o.look);
  const own = o.what === "head" ? look.slice(0, 4) + look[7] + look.slice(9) : look.slice(4, 7) + (o.look.accessory === "scarf" ? "s" : "");
  return `${o.what}|${o.team}|${own}|${o.cell}`;
}

function ask(o: Order, then: (g: THREE.BufferGeometry) => void) {
  const key = nameOf(o);
  const have = made.get(key);
  if (have) return then(have);
  if (waiting.has(key)) return void waiting.get(key)!.add(then);
  waiting.set(key, new Set([then]));
  orders.set(key, o);
  if (shop()) {
    queue.push(key);
    handOut();
  } else setTimeout(() => waiting.has(key) && deliver(key, cutCloth(o)), 60);
}

/** One piece on its own, in the good cut. */
export const sew = (o: Omit<Order, "cell">) => new Promise<THREE.BufferGeometry>((done) => ask({ ...o, cell: GOOD[o.what] }, done));

const size = new THREE.Vector2();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/**
 * Dress `mesh`: rough at once, good when it is ready, rough again at a distance. `was` is what
 * it wore before; the editor keeps that on until the new piece is done.
 */
export function dress(mesh: THREE.Mesh, order: Omit<Order, "cell">, fine = false, was?: THREE.BufferGeometry) {
  const want = { ...order, cell: (fine ? FINE : GOOD)[order.what] };
  const coarse = { ...order, cell: ROUGH[order.what] };
  let good = made.get(nameOf(want));
  const rough = made.get(nameOf(coarse)) ?? (fine && (good || was) ? undefined : keep(nameOf(coarse), cutCloth(coarse)));
  mesh.geometry = good ?? (fine ? was : undefined) ?? rough!;
  if (!good)
    ask(want, (g) => {
      good = g;
      mesh.geometry = g;
    });
  if (fine) return;
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    if (!good || !rough || !(camera instanceof THREE.PerspectiveCamera)) return;
    // Pixels per metre where they stand, so a scope brings the detail back.
    const d = _a.setFromMatrixPosition(mesh.matrixWorld).distanceTo(_b.setFromMatrixPosition(camera.matrixWorld));
    const px = (renderer.getDrawingBufferSize(size).y * camera.projectionMatrix.elements[5]!) / 2 / Math.max(0.1, d);
    const near = mesh.geometry === good;
    if (near && px < 44) mesh.geometry = rough;
    else if (!near && px > 52) mesh.geometry = good;
  };
}
