// What can be improved (DPS numbers on weapons, defences on armour), and what role each
// modifier plays for it.

import type { DamageType, DefenceType, ItemMod, ModLine, ParsedItem } from "./types.ts";
import { DAMAGE_TYPE_LABEL, DEFENCE_LABEL, ELEMENTAL_TYPES } from "./types.ts";
import type { RollVar, WeaponModel } from "./weapon.ts";
import { defenceAt, dpsAt } from "./weapon.ts";
import { FLAT_STAT_TYPE } from "./parseItem.ts";
import type { OddsOptions } from "./odds.ts";
import { metricVars } from "./odds.ts";
import { formatNumber, formatRollValue } from "./format.ts";

export interface MetricDef {
  id: string;
  label: string;
  short: string;
  /** `dps`: damage per second of `types`. `defence`: one defence value. */
  kind: "dps" | "defence";
  types: DamageType[];
  defence?: DefenceType;
  /** Decimals to show (DPS 1, defences 0). */
  decimals: number;
}

const dps = (id: string, label: string, short: string, types: DamageType[]): MetricDef => ({
  id,
  label,
  short,
  kind: "dps",
  types,
  decimals: 1,
});

export function availableMetrics(model: WeaponModel): MetricDef[] {
  const metrics: MetricDef[] = [];
  if (model.isWeapon) {
    const has = (t: DamageType) => model.types.includes(t);
    const elements = ELEMENTAL_TYPES.filter(has);
    if (has("phys")) metrics.push(dps("pdps", "Physical DPS", "pDPS", ["phys"]));
    if (elements.length) metrics.push(dps("edps", "Elemental DPS", "eDPS", [...elements]));
    if (has("chaos")) metrics.push(dps("cdps", "Chaos DPS", "cDPS", ["chaos"]));
    const categories = [has("phys"), elements.length > 0, has("chaos")].filter(Boolean).length;
    if (categories > 1) metrics.push(dps("total", "Total DPS", "DPS", [...model.types]));
    if (elements.length > 1) {
      for (const t of elements) metrics.push(dps(t, `${DAMAGE_TYPE_LABEL[t]} DPS`, DAMAGE_TYPE_LABEL[t], [t]));
    }
  }
  for (const t of model.defenceTypes) {
    metrics.push({
      id: t,
      label: DEFENCE_LABEL[t],
      short: DEFENCE_LABEL[t],
      kind: "defence",
      types: [],
      defence: t,
      decimals: 0,
    });
  }
  return metrics;
}

/** Odds-engine options for a metric. */
export function metricOptions(metric: MetricDef, includeAttackSpeed: boolean): OddsOptions {
  return metric.kind === "defence"
    ? { types: [], includeAttackSpeed: false, defence: metric.defence }
    : { types: metric.types, includeAttackSpeed };
}

/** The metric's value on the item as it is now. */
export function metricCurrent(model: WeaponModel, metric: MetricDef): number {
  return metric.kind === "defence" ? defenceAt(model, metric.defence!) : dpsAt(model, metric.types);
}

export function formatMetric(metric: MetricDef | null, x: number): string {
  return formatNumber(x, metric?.decimals ?? 1);
}

/** True when a Divine Orb can change this metric at all. */
export function metricRerolls(model: WeaponModel, metric: MetricDef): boolean {
  return metricVars(model, metricOptions(metric, true)).length > 0;
}

/**
 * How a modifier relates to the chosen metric:
 * - `core`: the metric is built from this roll, so it is always counted (locked).
 * - `speed`: attack speed (DPS only); counted by default but can be ignored.
 * - `fixed`: changes the metric but a Divine Orb doesn't reroll it (rune, fractured ...).
 * - `elsewhere`: damage or defence of another type.
 * - `none`: no effect on the metric.
 */
export type ModRole = "core" | "speed" | "fixed" | "elsewhere" | "none";

const ROLE_RANK: Record<ModRole, number> = { core: 4, speed: 3, fixed: 2, elsewhere: 1, none: 0 };

/** True when a Divine Orb rerolls at least one number on this line (per the model). */
export function lineRerolled(model: WeaponModel, mod: ItemMod, lineIndex: number): boolean {
  return model.rollables.some((v) => v.modId === mod.id && v.lineIndex === lineIndex);
}

function lineRole(line: ModLine, rerolled: boolean, metric: MetricDef): ModRole {
  if (line.stat === "flatDefence" || line.stat === "incDefence") {
    if (metric.kind !== "defence") return "none";
    if (!line.defences?.includes(metric.defence!)) return "elsewhere";
    return rerolled ? "core" : "fixed";
  }
  if (metric.kind === "defence") return "none";
  const types = metric.types;
  const flatType = FLAT_STAT_TYPE[line.stat];
  if (flatType || line.stat === "incPhys") {
    const type = flatType ?? "phys";
    if (!types.includes(type)) return "elsewhere";
    return rerolled ? "core" : "fixed";
  }
  if (line.stat === "attackSpeed") return rerolled ? "speed" : "fixed";
  return "none";
}

export function lineRoleFor(
  model: WeaponModel,
  mod: ItemMod,
  lineIndex: number,
  metric: MetricDef | null,
): ModRole {
  if (!metric) return "none";
  return lineRole(mod.lines[lineIndex], lineRerolled(model, mod, lineIndex), metric);
}

export function modRole(model: WeaponModel, mod: ItemMod, metric: MetricDef | null): ModRole {
  let best: ModRole = "none";
  mod.lines.forEach((_, i) => {
    const role = lineRoleFor(model, mod, i, metric);
    if (ROLE_RANK[role] > ROLE_RANK[best]) best = role;
  });
  return best;
}

/** Rerolled values that can take extra conditions: those outside the DPS, plus attack speed. */
export function conditionableVars(
  model: WeaponModel,
  metric: MetricDef | null,
  includeAttackSpeed: boolean,
): RollVar[] {
  const inMetric = new Set(
    metric ? metricVars(model, metricOptions(metric, includeAttackSpeed)).map((v) => v.key) : [],
  );
  // Attack speed can always take a condition, even while it's counted in the DPS
  // (e.g. "only count results where attack speed rolls its max").
  return model.rollables.filter((v) => !inMetric.has(v.key) || v.stat === "attackSpeed");
}

/** Modifier line as shown in game, e.g. `+26 to Dexterity`. */
export function lineText(line: ModLine): string {
  const parts = line.template.split("#");
  return parts
    .map((part, i) => {
      const v = line.values[i];
      return v ? part + formatRollValue(v.value, v.decimals) : part;
    })
    .join("")
    .trim();
}

/** Human label for one rerolled number, e.g. `Adds 50 to 80 Fire Damage (min)`. */
export function rollLabel(item: ParsedItem, v: RollVar): string {
  const mod = item.mods.find((m) => m.id === v.modId);
  const line = mod?.lines[v.lineIndex];
  if (!line) return v.key;
  const text = lineText(line);
  if (line.values.length < 2) return text;
  const which = v.part ?? (v.valueIndex === 0 ? "first number" : "second number");
  return `${text} (${which})`;
}
