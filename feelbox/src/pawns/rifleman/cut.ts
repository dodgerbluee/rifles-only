import * as THREE from "three";
import type { Appearance } from "../../look";
import type { Team } from "../../match";
import { sculptHead } from "./head";
import { PALETTES } from "./palette";
import { bodyGeometry } from "./skin";

export type Order = { what: "head" | "suit"; look: Appearance; team: Team; cell: number };

/** Make one piece of a soldier, here and now. */
export function cutCloth({ what, look, team, cell }: Order): THREE.BufferGeometry {
  return what === "head" ? sculptHead(look, PALETTES[team], cell).geometry() : bodyGeometry(look, PALETTES[team], cell);
}

export type Wire = { index: Uint32Array | Uint16Array; attrs: { name: string; array: THREE.TypedArray; size: number; normalized: boolean }[] };

export function toWire(g: THREE.BufferGeometry): Wire {
  return {
    index: g.index!.array as Uint32Array,
    attrs: Object.entries(g.attributes).map(([name, a]) => ({ name, array: a.array, size: a.itemSize, normalized: a.normalized })),
  };
}

export function fromWire(w: Wire) {
  const g = new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(w.index, 1));
  for (const a of w.attrs) g.setAttribute(a.name, new THREE.BufferAttribute(a.array, a.size, a.normalized));
  return g;
}
