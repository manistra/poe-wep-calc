// Turns a pasted item into the rune calculator's inputs: a total (physical DPS on
// weapons, a defence on armour) and its % increased *without* the runes already
// socketed, plus the runes' own %.

import type { DefenceType, ParsedItem } from "./types.ts";
import { DEFENCE_LABEL } from "./types.ts";
import type { WeaponModel } from "./weapon.ts";
import { buildWeaponModel, defenceAt, dpsAt, poolCurrent } from "./weapon.ts";
import type { QualityRule } from "./quality.ts";
import { qualityRule } from "./quality.ts";

/** % increased one rune gives in the picker. */
export const RUNE_PERCENT = 18;

/**
 * Runes fill up in order: clicking the 3rd lights runes 1-3. Clicking the 1st while any are
 * lit clears them all; clicking the highest lit rune removes just that one.
 */
export function nextRuneCount(count: number, clicked: number): number {
  if (clicked === 0 && count > 0) return 0;
  if (count === clicked + 1) return clicked;
  return clicked + 1;
}

export interface RuneTarget {
  id: "pdps" | DefenceType;
  label: string;
  /** The total without the socketed runes' % increased. */
  total: number;
  /** Local % increased without runes. */
  increased: number;
  /** % increased the item's runes give now. */
  runePercent: number;
  decimals: number;
}

export interface RuneFill {
  name: string;
  /** What the item can fill in: physical DPS on weapons, each defence on armour. */
  targets: RuneTarget[];
  quality: QualityRule;
}

const signed = (template: string, value: number) => (/\breduced\b/i.test(template) ? -value : value);

function runeIncrease(item: ParsedItem, matches: (stat: string, defences?: DefenceType[]) => boolean): number {
  return item.mods
    .filter((m) => m.source === "rune")
    .flatMap((m) => m.lines)
    .filter((l) => matches(l.stat, l.defences))
    .reduce((sum, l) => sum + signed(l.template, l.values[0]?.value ?? 0), 0);
}

function physTarget(item: ParsedItem, model: WeaponModel): RuneTarget | null {
  if (!model.isWeapon || !model.types.includes("phys")) return null;
  const runePercent = runeIncrease(item, (stat) => stat === "incPhys");
  const withoutRunes = { ...model, incPhys: { ...model.incPhys, fixed: model.incPhys.fixed - runePercent } };
  return {
    id: "pdps",
    label: "Physical DPS",
    total: dpsAt(withoutRunes, ["phys"]),
    increased: poolCurrent(model.incPhys) - runePercent,
    runePercent,
    decimals: 2,
  };
}

function defenceTarget(item: ParsedItem, model: WeaponModel, t: DefenceType): RuneTarget {
  const runePercent = runeIncrease(item, (stat, defences) => stat === "incDefence" && !!defences?.includes(t));
  const d = model.defence[t];
  const withoutRunes: WeaponModel = {
    ...model,
    defence: { ...model.defence, [t]: { ...d, inc: { ...d.inc, fixed: d.inc.fixed - runePercent } } },
  };
  return {
    id: t,
    label: DEFENCE_LABEL[t],
    total: defenceAt(withoutRunes, t),
    increased: poolCurrent(d.inc) - runePercent,
    runePercent,
    decimals: 0,
  };
}

export function runeFillFromItem(item: ParsedItem): RuneFill | { error: string } {
  const quality = qualityRule(item);
  const model = buildWeaponModel(item, { qualityOverride: quality.override });
  const targets = [
    physTarget(item, model),
    ...model.defenceTypes.map((t) => defenceTarget(item, model, t)),
  ].filter((t): t is RuneTarget => t !== null);
  if (!targets.length) {
    return {
      error:
        "This item has nothing the rune calculator can use: it needs physical damage or a defence (Armour, Evasion, Energy Shield).",
    };
  }
  return { name: item.name, targets, quality };
}
