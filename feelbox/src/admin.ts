import {
  teamBotCount,
  type Match,
  type Slot,
  type Team,
} from "./match";
import { isAdmin } from "./account";
import { TUNING_FIELDS, tuning } from "./tuning";
import type { BotSkill } from "./bots";
import { MESH_STYLES } from "./pawns/ids";
import { meshStyle } from "./pawn";

export const rules = {
  godmode: false,
  friendlyFire: false,
  highlights: true,
  oneShot: false,
  classicPawn: false,
  minimapEnemies: true,
  botSkill: "normal" as BotSkill,
};

export function bindAdmin(opts: {
  match: Match;
  onAdd: (team: Team) => void;
  onRemove: (team: Team) => void;
  onRestart: () => void;
  onKick: (slot: Slot) => void;
  onBan?: (slot: Slot) => void;
  onCow: (slot: Slot) => void;
  onPawnStyle?: (classic: boolean) => void;
  onMeshStyle?: (id: string) => void;
  onRules?: () => void;
}) {
  const panel = document.querySelector<HTMLElement>("#admin")!;
  const god = document.querySelector<HTMLInputElement>("#admin-god")!;
  const ff = document.querySelector<HTMLInputElement>("#admin-ff")!;
  const hl = document.querySelector<HTMLInputElement>("#admin-hl")!;
  const one = document.querySelector<HTMLInputElement>("#admin-oneshot")!;
  const radar = document.querySelector<HTMLInputElement>("#admin-radar");
  const skill = document.querySelector<HTMLSelectElement>("#admin-bot-skill");
  const classicPawn = document.querySelector<HTMLInputElement>("#admin-classic-pawn");
  const meshSel = document.querySelector<HTMLSelectElement>("#admin-mesh");
  const emberN = document.querySelector("#admin-ember")!;
  const stoneN = document.querySelector("#admin-stone")!;
  const pick = document.querySelector<HTMLSelectElement>("#admin-player")!;
  const knobs = document.querySelector("#admin-knobs")!;

  knobs.replaceChildren();
  for (const f of TUNING_FIELDS) {
    const row = document.createElement("label");
    row.className = "admin-knob";
    const name = document.createElement("span");
    name.textContent = f.label;
    const input = document.createElement("input");
    input.type = "range";
    input.min = String(f.min);
    input.max = String(f.max);
    input.step = String(f.step);
    input.value = String(tuning[f.key]);
    const val = document.createElement("b");
    val.textContent = String(tuning[f.key]);
    input.addEventListener("input", () => {
      const n = Number(input.value);
      (tuning[f.key] as number) = n;
      val.textContent = Number.isInteger(f.step) ? String(n) : n.toFixed(2);
    });
    row.append(name, input, val);
    knobs.append(row);
  }

  const selected = (): Slot | undefined => opts.match.slots.find((s) => String(s.id) === pick.value);

  const pushRules = () => opts.onRules?.();

  const sync = () => {
    god.checked = rules.godmode;
    ff.checked = rules.friendlyFire;
    hl.checked = rules.highlights;
    one.checked = rules.oneShot;
    if (radar) radar.checked = rules.minimapEnemies;
    if (skill) skill.value = rules.botSkill;
    if (classicPawn) classicPawn.checked = rules.classicPawn;
    if (meshSel) {
      if (!meshSel.childElementCount) {
        for (const s of MESH_STYLES) {
          const o = document.createElement("option");
          o.value = s.id;
          o.textContent = s.label;
          meshSel.append(o);
        }
      }
      meshSel.value = meshStyle.current;
    }
    emberN.textContent = String(teamBotCount(opts.match, "ember"));
    stoneN.textContent = String(teamBotCount(opts.match, "stone"));
    const cur = pick.value;
    pick.replaceChildren();
    for (const s of opts.match.slots) {
      const o = document.createElement("option");
      o.value = String(s.id);
      const key = s.playerKey ? ` · ${s.playerKey}` : s.kind === "human" ? " · no key" : "";
      o.textContent = `${s.name} · ${s.team === "ember" ? "Ember" : "Stone"}${s.kind === "human" ? " · human" : ""}${key}`;
      pick.append(o);
    }
    if ([...pick.options].some((o) => o.value === cur)) pick.value = cur;
  };

  god.addEventListener("change", () => {
    rules.godmode = god.checked;
  });
  ff.addEventListener("change", () => {
    rules.friendlyFire = ff.checked;
    pushRules();
  });
  hl.addEventListener("change", () => {
    rules.highlights = hl.checked;
    pushRules();
  });
  one.addEventListener("change", () => {
    rules.oneShot = one.checked;
    pushRules();
  });
  radar?.addEventListener("change", () => {
    rules.minimapEnemies = radar.checked;
  });
  skill?.addEventListener("change", () => {
    rules.botSkill = skill.value as BotSkill;
    pushRules();
  });
  classicPawn?.addEventListener("change", () => {
    opts.onPawnStyle?.(classicPawn.checked);
  });
  meshSel?.addEventListener("change", () => {
    opts.onMeshStyle?.(meshSel.value);
  });

  const add = (team: Team) => {
    opts.onAdd(team);
    sync();
  };
  const sub = (team: Team) => {
    opts.onRemove(team);
    sync();
  };

  document.querySelector("#admin-ember-add")!.addEventListener("click", () => add("ember"));
  document.querySelector("#admin-ember-sub")!.addEventListener("click", () => sub("ember"));
  document.querySelector("#admin-stone-add")!.addEventListener("click", () => add("stone"));
  document.querySelector("#admin-stone-sub")!.addEventListener("click", () => sub("stone"));
  document.querySelector("#admin-restart")!.addEventListener("click", () => opts.onRestart());
  document.querySelector("#admin-kick")!.addEventListener("click", () => {
    const s = selected();
    if (s) opts.onKick(s);
    sync();
  });
  document.querySelector("#admin-ban")?.addEventListener("click", () => {
    const s = selected();
    if (s) (opts.onBan ?? opts.onKick)(s);
    sync();
  });
  document.querySelector("#admin-cow")!.addEventListener("click", () => {
    const s = selected();
    if (s) opts.onCow(s);
  });

  addEventListener("keydown", (e) => {
    if (e.code !== "Backquote" && e.code !== "F10") return;
    const open = !document.body.classList.contains("admin");
    // The server refuses anyone else; this only spares them a panel that does nothing.
    if (open && !isAdmin()) return;
    e.preventDefault();
    document.body.classList.toggle("admin", open);
    panel.classList.toggle("on", open);
    if (open) document.exitPointerLock();
    sync();
  });

  panel.addEventListener("mousedown", (e) => e.stopPropagation());
  sync();
  return { sync };
}
