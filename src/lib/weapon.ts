// Turns a parsed item into a weapon damage model: base damage, fixed contributions
// (runes, quality, fractured mods ...) and the rolls a Divine Orb rerolls.
//
// Tooltip formulas (PoE 2 1.0, matching Path of Building and real items):
//   physical = round_half_up((base + added) × (1 + Σ local increased%/100) × (1 + quality/100))
//   elemental / chaos = base + added (no multipliers)
//   attacks per second = base × (1 + Σ local attack speed%/100), shown to 2 decimals
//   DPS = (min + max) / 2 × shown attacks per second

import type { DamageType, DefenceType, ItemMod, ParsedItem, RollValue, StatKind } from "./types.ts";
import { DAMAGE_TYPES, DAMAGE_TYPE_LABEL, DEFENCE_LABEL, DEFENCE_TYPES } from "./types.ts";
import { FLAT_STAT_TYPE } from "./parseItem.ts";

/** Round half up, the way the game rounds weapon damage and attack speed. */
export const roundHalfUp = (x: number): number => Math.floor(x + 0.5 + 1e-9);

/** Local physical damage after increased and quality multipliers. */
export function scalePhys(baseAndAdded: number, increased: number, quality: number): number {
  return roundHalfUp((baseAndAdded * (100 + increased) * (100 + quality)) / 10000);
}

export const roundAps = (x: number): number => roundHalfUp(x * 100) / 100;

/**
 * Local defence (Armour, Evasion Rating or Energy Shield) after increased and quality
 * multipliers: round_half_up((base + added) × (1 + increased%/100) × (1 + quality%/100)).
 */
export function scaleDefence(baseAndAdded: number, increased: number, quality: number): number {
  return roundHalfUp((baseAndAdded * (100 + increased) * (100 + quality)) / 10000);
}

/** One defence on an armour piece: solved base plus fixed and rerolled parts. */
export interface DefencePools {
  base: number;
  flat: Pool;
  inc: Pool;
}

/** One rerollable number on the item. */
export interface RollVar {
  key: string;
  modId: string;
  lineIndex: number;
  valueIndex: number;
  stat: StatKind;
  /** For `Adds X to Y` lines: which side of the hit this number is. */
  part?: "min" | "max";
  min: number;
  max: number;
  current: number;
  decimals: number;
  /** -1 for `reduced` lines, so the effective value is `sign * roll`. */
  sign: 1 | -1;
  /** Magnitude multiplier from a `— N% Increased` header (1 when absent). */
  scale: number;
  estimated: boolean;
}

/** A stat on the weapon: a fixed part plus independent rerollable parts. */
export interface Pool {
  fixed: number;
  vars: RollVar[];
}

export interface ModelOptions {
  /** Compute physical damage at this quality instead of the item's (trade site uses 20). */
  qualityOverride?: number;
  /** Whether a Divine Orb rerolls crafted (essence) modifiers. Default true. */
  craftedRerolls?: boolean;
}

export interface WeaponModel {
  /** True when the item has attack damage to work with. */
  isWeapon: boolean;
  /** Damage types the weapon deals (base, rune or mod). */
  types: DamageType[];
  base: Record<DamageType, { min: number; max: number }>;
  flatMin: Record<DamageType, Pool>;
  flatMax: Record<DamageType, Pool>;
  /** Local increased physical damage: explicit, hybrid, runes, enchants (not quality). */
  incPhys: Pool;
  /** Quality used for physical damage (the item's, or the override). */
  quality: number;
  /** Quality used for defences: as above, or 0 with "Quality does not increase Defences". */
  defenceQuality: number;
  attackSpeed: Pool;
  baseAps: number;
  shownAps?: number;
  /** Defences the item shows (Armour / Evasion Rating / Energy Shield property lines). */
  defenceTypes: DefenceType[];
  defence: Record<DefenceType, DefencePools>;
  /** Every number a Divine Orb rerolls on this item, DPS-relevant or not. */
  rollables: RollVar[];
  /** DPS-relevant lines whose roll range is unknown (plain copies), so they are treated as fixed. */
  unknownRanges: string[];
  /** Mods whose values scale other modifiers; that scaling is held at its current value. */
  scalesOtherMods: boolean;
  warnings: string[];
}

/**
 * Whether a Divine Orb rerolls this modifier's values. It rerolls implicit and explicit
 * modifiers (prefixes, suffixes, unique mods, revealed desecrated mods). Runes / soul cores
 * and enchantments keep their values, and fractured mods are locked.
 */
export function isDivineable(mod: ItemMod, opts: ModelOptions = {}): boolean {
  if (mod.fractured || mod.unrevealed) return false;
  if (mod.crafted && opts.craftedRerolls === false) return false;
  return mod.source === "explicit" || mod.source === "implicit";
}

export function isRollable(v: RollValue): v is RollValue & { min: number; max: number } {
  return v.min !== undefined && v.max !== undefined && v.max > v.min;
}

const emptyPool = (): Pool => ({ fixed: 0, vars: [] });

const perType = <T>(make: () => T): Record<DamageType, T> =>
  Object.fromEntries(DAMAGE_TYPES.map((t) => [t, make()])) as Record<DamageType, T>;

/** Value a roll contributes to the weapon, after `reduced` sign and magnitude scaling. */
export function effective(v: Pick<RollVar, "sign" | "scale" | "current">, roll: number = v.current): number {
  return v.sign * (v.scale === 1 ? roll : Math.trunc(roll * v.scale + 1e-9));
}

export function poolCurrent(pool: Pool): number {
  return pool.fixed + pool.vars.reduce((s, v) => s + effective(v), 0);
}

export function buildWeaponModel(item: ParsedItem, opts: ModelOptions = {}): WeaponModel {
  const model: WeaponModel = {
    isWeapon: false,
    types: [],
    base: perType(() => ({ min: 0, max: 0 })),
    flatMin: perType(emptyPool),
    flatMax: perType(emptyPool),
    incPhys: emptyPool(),
    quality: opts.qualityOverride ?? item.quality,
    defenceQuality: opts.qualityOverride ?? item.quality,
    attackSpeed: emptyPool(),
    baseAps: 0,
    shownAps: item.weapon.aps,
    defenceTypes: [],
    defence: Object.fromEntries(
      DEFENCE_TYPES.map((t) => [t, { base: 0, flat: emptyPool(), inc: emptyPool() }]),
    ) as Record<DefenceType, DefencePools>,
    rollables: [],
    unknownRanges: [],
    scalesOtherMods: false,
    warnings: [...item.warnings],
  };

  for (const mod of item.mods) {
    const divineable = isDivineable(mod, opts);
    const scale = mod.magnitude ?? 1;
    mod.lines.forEach((line, lineIndex) => {
      if (/modifier magnitudes/i.test(line.template)) model.scalesOtherMods = true;
      const sign: 1 | -1 = /\breduced\b/i.test(line.template) ? -1 : 1;
      const flatType = FLAT_STAT_TYPE[line.stat];

      // Register every rerollable number (also used for "also keep this roll" conditions).
      line.values.forEach((v, valueIndex) => {
        if (!divineable || !isRollable(v)) return;
        model.rollables.push({
          key: `${mod.id}:${lineIndex}:${valueIndex}`,
          modId: mod.id,
          lineIndex,
          valueIndex,
          stat: line.stat,
          part: flatType ? (valueIndex === 0 ? "min" : "max") : undefined,
          min: v.min,
          max: v.max,
          current: v.value,
          decimals: v.decimals,
          sign,
          scale,
          estimated: !!v.estimated,
        });
      });

      const addTo = (pool: Pool, valueIndex: number) => {
        const v = line.values[valueIndex];
        if (!v) return;
        const rv = model.rollables.find((r) => r.key === `${mod.id}:${lineIndex}:${valueIndex}`);
        if (rv) {
          pool.vars.push(rv);
        } else {
          pool.fixed += effective({ sign, scale, current: v.value });
          if (divineable && v.min === undefined && item.format === "simple" && !model.unknownRanges.includes(line.raw)) {
            model.unknownRanges.push(line.raw);
          }
        }
      };

      if (flatType && line.values.length >= 2) {
        addTo(model.flatMin[flatType], 0);
        addTo(model.flatMax[flatType], 1);
      } else if (line.stat === "incPhys") {
        addTo(model.incPhys, 0);
      } else if (line.stat === "attackSpeed") {
        addTo(model.attackSpeed, 0);
      } else if (line.stat === "flatDefence" || line.stat === "incDefence") {
        // A hybrid line (e.g. `#% increased Armour and Evasion`) is one roll feeding several defences.
        for (const t of line.defences ?? []) {
          addTo(line.stat === "flatDefence" ? model.defence[t].flat : model.defence[t].inc, 0);
        }
      }
    });
  }

  // Back out base damage from what the tooltip shows (always with the item's own quality).
  const shown = item.weapon.damage;
  const incNow = poolCurrent(model.incPhys);
  for (const type of DAMAGE_TYPES) {
    const range = shown[type];
    const flatMinNow = poolCurrent(model.flatMin[type]);
    const flatMaxNow = poolCurrent(model.flatMax[type]);
    const hasMods = model.flatMin[type].vars.length > 0 || flatMinNow !== 0 || flatMaxNow !== 0;
    if (!range) {
      if (hasMods) {
        model.warnings.push(
          `The item has ${DAMAGE_TYPE_LABEL[type]} damage modifiers but no ${DAMAGE_TYPE_LABEL[type]} damage in its properties.`,
        );
      }
      continue;
    }
    model.types.push(type);
    const apply =
      type === "phys" ? (x: number) => scalePhys(x, incNow, item.quality) : (x: number) => x;
    model.base[type] = {
      min: solveBase(range[0], flatMinNow, apply),
      max: solveBase(range[1], flatMaxNow, apply),
    };
    const rebuilt = [
      apply(model.base[type].min + flatMinNow),
      apply(model.base[type].max + flatMaxNow),
    ];
    if (rebuilt[0] !== range[0] || rebuilt[1] !== range[1]) {
      model.warnings.push(
        `${DAMAGE_TYPE_LABEL[type]} damage on the tooltip (${range[0]}-${range[1]}) doesn't exactly match its modifiers (rebuilt ${rebuilt[0]}-${rebuilt[1]}). Results are close, but a modifier may not have been recognised.`,
      );
    }
  }

  if (item.weapon.aps) model.baseAps = solveBaseAps(item.weapon.aps, poolCurrent(model.attackSpeed));

  // Defences: back out the base the same way, using the item's own quality.
  const noDefenceQuality = item.mods.some((m) =>
    m.lines.some((l) => /^Quality does not increase Defences$/i.test(l.template)),
  );
  if (noDefenceQuality) model.defenceQuality = 0;
  const itemDefenceQuality = noDefenceQuality ? 0 : item.quality;
  for (const t of DEFENCE_TYPES) {
    const shownValue = item.defences[t];
    if (shownValue === undefined) continue;
    model.defenceTypes.push(t);
    const d = model.defence[t];
    const flatNow = poolCurrent(d.flat);
    const incNow = poolCurrent(d.inc);
    const apply = (x: number) => scaleDefence(x, incNow, itemDefenceQuality);
    d.base = solveBase(shownValue, flatNow, apply);
    const rebuilt = apply(d.base + flatNow);
    if (rebuilt !== shownValue) {
      model.warnings.push(
        `${DEFENCE_LABEL[t]} on the tooltip (${shownValue}) doesn't exactly match its modifiers (rebuilt ${rebuilt}). Results are close, but a modifier may not have been recognised.`,
      );
    }
  }

  model.isWeapon = model.types.length > 0 && !!item.weapon.aps;
  return model;
}

/** Finds the integer base damage that reproduces the tooltip value. */
function solveBase(shownValue: number, flat: number, apply: (x: number) => number): number {
  const unit = apply(1000) / 1000 || 1;
  const estimate = shownValue / unit - flat;
  let best: number | null = null;
  for (let b = Math.floor(estimate) - 3; b <= Math.ceil(estimate) + 3; b++) {
    if (b < 0) continue;
    if (apply(b + flat) === shownValue) {
      if (best === null || Math.abs(b - estimate) < Math.abs(best - estimate)) best = b;
    }
  }
  return best ?? Math.max(0, Math.round(estimate));
}

/**
 * The game stores base attack time in whole milliseconds, so a "1.65" base is really
 * 1000/605. Find the attack time that reproduces the shown attacks per second. Several
 * usually do; weapon bases are listed in 0.05 steps, so prefer the attack time whose
 * speed sits closest to such a value.
 */
export function solveBaseAps(shown: number, attackSpeedPct: number): number {
  const factor = 1 + attackSpeedPct / 100;
  const estimate = shown / factor;
  const msEstimate = 1000 / estimate;
  let best: number | null = null;
  let bestScore = Infinity;
  for (let ms = Math.floor(msEstimate) - 25; ms <= Math.ceil(msEstimate) + 25; ms++) {
    if (ms <= 0) continue;
    if (Math.abs(roundAps((1000 / ms) * factor) - shown) >= 1e-9) continue;
    const speed = 1000 / ms;
    const offGrid = Math.abs(speed - Math.round(speed * 20) / 20);
    const score = offGrid + Math.abs(ms - msEstimate) * 1e-9;
    if (score < bestScore) {
      best = ms;
      bestScore = score;
    }
  }
  return best ? 1000 / best : estimate;
}

/** A function giving the effective value of each rerollable number. */
export type RollSource = (v: RollVar) => number;

export const currentRolls: RollSource = (v) => effective(v);

function poolAt(pool: Pool, rolls: RollSource): number {
  return pool.fixed + pool.vars.reduce((s, v) => s + rolls(v), 0);
}

export function damageAt(
  model: WeaponModel,
  type: DamageType,
  rolls: RollSource = currentRolls,
): [number, number] {
  const lo = model.base[type].min + poolAt(model.flatMin[type], rolls);
  const hi = model.base[type].max + poolAt(model.flatMax[type], rolls);
  if (type !== "phys") return [lo, hi];
  const inc = poolAt(model.incPhys, rolls);
  return [scalePhys(lo, inc, model.quality), scalePhys(hi, inc, model.quality)];
}

/** Attacks per second as the tooltip shows it (2 decimals). */
export function apsAt(model: WeaponModel, rolls: RollSource = currentRolls): number {
  return roundAps(model.baseAps * (1 + poolAt(model.attackSpeed, rolls) / 100));
}

/** DPS of the given damage types: average hit times shown attacks per second. */
export function dpsAt(
  model: WeaponModel,
  types: readonly DamageType[],
  rolls: RollSource = currentRolls,
): number {
  let hitSum = 0;
  for (const type of types) {
    if (!model.types.includes(type)) continue;
    const [lo, hi] = damageAt(model, type, rolls);
    hitSum += lo + hi;
  }
  return (hitSum / 2) * apsAt(model, rolls);
}

/** A defence (Armour / Evasion Rating / Energy Shield) as the tooltip would show it. */
export function defenceAt(model: WeaponModel, t: DefenceType, rolls: RollSource = currentRolls): number {
  const d = model.defence[t];
  return scaleDefence(d.base + poolAt(d.flat, rolls), poolAt(d.inc, rolls), model.defenceQuality);
}
