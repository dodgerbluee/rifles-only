/** The battle royale half of the HUD: plates, bandages, spare rounds, what you just picked up, and the storm. */
import { esc, flag, html } from "./hud";
import { formatTime } from "./match";
import { ITEM_NAME, isGun, PLATE_HP, WORN_MAX, zoneDps, type Kit, type RoyaleSnap } from "./royale";

let plates: HTMLElement;
let bag: HTMLElement;
let guns: HTMLElement;
let feed: HTMLElement;
let veil: HTMLElement;
let made = false;

function make() {
  if (made) return;
  made = true;
  const el = (id: string, parent: Element, before?: Element | null) => {
    const e = document.createElement("div");
    e.id = id;
    parent.insertBefore(e, before ?? null);
    return e;
  };
  const vitals = document.querySelector("#vitals")!;
  plates = el("plates", vitals, document.querySelector("#hp"));
  bag = el("bag", vitals);
  guns = el("guns", document.querySelector("#hud-right")!, document.querySelector("#nades"));
  feed = el("loot-feed", document.body);
  veil = el("storm-veil", document.body, document.querySelector("#kar-glass"));
}

export function lootNote(kind: keyof typeof ITEM_NAME, n: number) {
  make();
  const row = document.createElement("span");
  row.textContent = isGun(kind) || n === 1 ? ITEM_NAME[kind] : `${n} ${kind === "ammo" ? "rounds" : kind === "plate" ? "plates" : ITEM_NAME[kind]}`;
  feed.prepend(row);
  while (feed.childElementCount > 5) feed.lastElementChild!.remove();
  window.setTimeout(() => row.remove(), 2600);
}

export function paintKit(k: Kit | null, slot: number, inStorm: boolean) {
  make();
  flag(document.body, "royale", !!k);
  flag(veil, "on", !!k && inStorm);
  if (!k) {
    flag(document.body, "unarmed", false);
    return;
  }
  flag(document.body, "unarmed", !k.guns[0] && !k.guns[1]);
  html(plates, Array.from({ length: WORN_MAX }, (_, i) => `<i><b style="transform:scaleX(${Math.max(0, Math.min(1, (k.armour - i * PLATE_HP) / PLATE_HP))})"></b></i>`).join(""));
  const cell = (key: string, name: string, n: number) => `<span class="${n ? "" : "none"}"><kbd>${key}</kbd>${name}<b>${n}</b></span>`;
  html(bag, cell("X", "Plates", k.plates) + cell("Z", "Bandages", k.meds));
  html(
    guns,
    k.guns.map((g, i) => `<span class="${i === slot ? "on" : ""}${g ? "" : " none"}"><kbd>${i + 1}</kbd>${g ? esc(ITEM_NAME[g]) : "No rifle"}</span>`).join("") + `<span class="spare"><b>${k.ammo}</b> spare</span>`,
  );
}

/** The line under the clock. */
export function royaleTag(r: RoyaleSnap) {
  const left = `<b>${r.left} left</b>`;
  if (r.stage === "wait") return `<b>${r.seats} players</b><span>The plane leaves soon</span>`;
  if (r.stage === "plane") return `${left}<span>Pick your spot</span>`;
  if (r.stage === "over") return "";
  return r.zone.closing ? `${left}<span class="live">The storm is moving</span>` : `${left}<span>until the storm moves</span>`;
}
export const royaleClock = (r: RoyaleSnap, clock: number) => (r.stage === "plane" ? "" : formatTime(clock));
export const stormLine = (r: RoyaleSnap) => `<span>You are in the storm, losing ${zoneDps(r.zone)} health a second. Get to the circle</span>`;

const ORD = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
export const placeText = (place: number, seats: number) => `${ORD(place)} of ${Math.max(place, seats)}`;
