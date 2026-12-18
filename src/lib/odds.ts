// Exact Divine Orb outcome distribution for weapon DPS.
//
// A Divine Orb rerolls every explicit modifier value independently and uniformly
// across its range (each whole number - or each 0.01 step for decimal stats - is
// equally likely). The min and max of an `Adds X to Y` line are separate rolls.
// We build the exact distribution of the chosen DPS by convolving those uniform
// rolls, applying the game's rounding where it happens (physical damage and the
// 2-decimal attacks per second the tooltip and trade site use).

import type { DamageType, DefenceType } from "./types.ts";
import type { Pool, RollVar, WeaponModel } from "./weapon.ts";
import { defenceAt, dpsAt, effective, roundAps, scaleDefence, scalePhys } from "./weapon.ts";

type Dist = Map<number, number>;

const keyOf = (x: number) => Math.round(x * 1e6) / 1e6;

function addTo(d: Dist, value: number, p: number) {
  const k = keyOf(value);
  d.set(k, (d.get(k) ?? 0) + p);
}

/** Every value a roll can land on. */
export function rollValues(v: Pick<RollVar, "min" | "max" | "decimals">): number[] {
  const scale = 10 ** v.decimals;
  const lo = Math.round(v.min * scale);
  const hi = Math.round(v.max * scale);
  const out: number[] = [];
  for (let i = lo; i <= hi; i++) out.push(i / scale);
  return out;
}

/** Conditions on rolls that feed into the DPS itself (e.g. "attack speed at its max roll"). */
type RollConditions = Readonly<Record<string, RollCondition>>;

function meets(x: number, cond: RollCondition, decimals: number): boolean {
  const eps = 10 ** -(decimals + 3);
  return cond.op === "atLeast" ? x >= cond.value - eps : x <= cond.value + eps;
}

/**
 * Outcomes of one roll. With a condition, outcomes that fail it are dropped (their
 * probability is not redistributed), so the result is "this outcome AND the condition".
 */
function varDist(v: RollVar, frozen: ReadonlySet<string>, conds: RollConditions): Dist {
  if (frozen.has(v.key)) return new Map([[keyOf(effective(v)), 1]]);
  const values = rollValues(v);
  const p = 1 / values.length;
  const cond = conds[v.key];
  const d: Dist = new Map();
  for (const x of values) {
    if (cond && !meets(x, cond, v.decimals)) continue;
    addTo(d, effective(v, x), p);
  }
  return d;
}

function convolve(a: Dist, b: Dist): Dist {
  const out: Dist = new Map();
  for (const [x, px] of a) for (const [y, py] of b) addTo(out, x + y, px * py);
  return out;
}

function shift(d: Dist, by: number): Dist {
  const out: Dist = new Map();
  for (const [x, p] of d) addTo(out, x + by, p);
  return out;
}

function poolDist(pool: Pool, frozen: ReadonlySet<string>, conds: RollConditions = {}): Dist {
  let d: Dist = new Map([[keyOf(pool.fixed), 1]]);
  for (const v of pool.vars) d = convolve(d, varDist(v, frozen, conds));
  return d;
}

/** Distribution of (min hit + max hit) for one damage type. */
function hitSumDist(
  model: WeaponModel,
  type: DamageType,
  frozen: ReadonlySet<string>,
  conds: RollConditions,
): Dist {
  const mins = shift(poolDist(model.flatMin[type], frozen, conds), model.base[type].min);
  const maxs = shift(poolDist(model.flatMax[type], frozen, conds), model.base[type].max);
  if (type !== "phys") return convolve(mins, maxs);

  // Physical damage is scaled by local increased Physical Damage and quality, then
  // rounded, so we have to go through every increased-damage outcome.
  const inc = poolDist(model.incPhys, frozen, conds);
  const out: Dist = new Map();
  for (const [i, pi] of inc) {
    const lo: Dist = new Map();
    const hi: Dist = new Map();
    for (const [a, pa] of mins) addTo(lo, scalePhys(a, i, model.quality), pa);
    for (const [b, pb] of maxs) addTo(hi, scalePhys(b, i, model.quality), pb);
    for (const [l, pl] of lo) for (const [h, ph] of hi) addTo(out, l + h, pi * pl * ph);
  }
  return out;
}

/** A sorted discrete distribution with its running total. */
export interface Distribution {
  values: Float64Array;
  probs: Float64Array;
  /** cum[i] = P(X <= values[i]) */
  cum: Float64Array;
}

export interface OddsOptions {
  /** Damage types that make up the DPS being improved (ignored when `defence` is set). */
  types: readonly DamageType[];
  /** Improve this defence (Armour / Evasion / Energy Shield) instead of DPS. */
  defence?: DefenceType;
  /** When false, attack speed rolls are held at their current value. */
  includeAttackSpeed: boolean;
  /**
   * Conditions on rolls that feed into this DPS (by roll key). The result is then the
   * DPS distribution *given* those conditions, and `conditionMass` is their chance.
   */
  conditions?: Readonly<Record<string, RollCondition>>;
}

export interface OddsResult {
  current: number;
  min: number;
  max: number;
  expected: number;
  dist: Distribution;
  /** Rerolled values that feed into this DPS. */
  vars: RollVar[];
  /** Number of equally likely roll combinations behind the distribution. */
  combinations: number;
  /** Chance that `conditions` hold (1 without conditions). The distribution is conditional on them. */
  conditionMass: number;
}

/** Rolls that feed into the given DPS (whether or not attack speed is counted). */
export function metricVars(model: WeaponModel, opts: OddsOptions): RollVar[] {
  if (opts.defence) {
    if (!model.defenceTypes.includes(opts.defence)) return [];
    const d = model.defence[opts.defence];
    return [...d.flat.vars, ...d.inc.vars];
  }
  const vars: RollVar[] = [];
  for (const type of opts.types) {
    if (!model.types.includes(type)) continue;
    vars.push(...model.flatMin[type].vars, ...model.flatMax[type].vars);
    if (type === "phys") vars.push(...model.incPhys.vars);
  }
  if (opts.includeAttackSpeed) vars.push(...model.attackSpeed.vars);
  return vars;
}

export function computeOdds(model: WeaponModel, opts: OddsOptions): OddsResult {
  const frozen = new Set<string>();
  if (!opts.includeAttackSpeed) for (const v of model.attackSpeed.vars) frozen.add(v.key);
  const conds = opts.conditions ?? {};

  const points: [number, number][] = [];
  if (opts.defence) {
    // Defence = round((base + flat) × (1 + increased) × (1 + quality)): every flat and
    // increased outcome pair, since the rounding happens after the multipliers.
    const d = model.defence[opts.defence];
    const flat = shift(poolDist(d.flat, frozen, conds), d.base);
    const inc = poolDist(d.inc, frozen, conds);
    const out: Dist = new Map();
    for (const [i, pi] of inc) {
      for (const [f, pf] of flat) addTo(out, scaleDefence(f, i, model.defenceQuality), pi * pf);
    }
    for (const [v, p] of out) points.push([v, p]);
  } else {
    let hit: Dist = new Map([[0, 1]]);
    for (const type of opts.types) {
      if (model.types.includes(type)) hit = convolve(hit, hitSumDist(model, type, frozen, conds));
    }
    const attackSpeed = poolDist(model.attackSpeed, frozen, conds);
    for (const [s, ps] of hit) {
      for (const [a, pa] of attackSpeed) {
        points.push([(s / 2) * roundAps(model.baseAps * (1 + a / 100)), ps * pa]);
      }
    }
  }
  points.sort((x, y) => x[0] - y[0]);

  const values: number[] = [];
  const probs: number[] = [];
  for (const [v, p] of points) {
    const last = values.length - 1;
    if (last >= 0 && Math.abs(values[last] - v) <= 1e-9 * Math.max(1, Math.abs(v))) {
      probs[last] += p;
    } else {
      values.push(v);
      probs.push(p);
    }
  }
  const cum = new Float64Array(values.length);
  let running = 0;
  let expected = 0;
  for (let i = 0; i < values.length; i++) {
    running += probs[i];
    cum[i] = running;
    expected += values[i] * probs[i];
  }
  // Normalise: removes floating point drift, and turns "outcome AND conditions" into
  // "outcome given the conditions" when some outcomes were dropped.
  const mass = running;
  if (running <= 0) running = 1;
  for (let i = 0; i < cum.length; i++) cum[i] /= running;

  const vars = metricVars(model, opts);
  return {
    current: opts.defence ? defenceAt(model, opts.defence) : dpsAt(model, opts.types),
    min: values[0] ?? 0,
    max: values[values.length - 1] ?? 0,
    expected: expected / running,
    dist: {
      values: Float64Array.from(values),
      probs: Float64Array.from(probs.map((p) => p / running)),
      cum,
    },
    vars,
    combinations: vars.reduce((n, v) => n * rollValues(v).length, 1),
    conditionMass: Object.keys(conds).length ? mass : 1,
  };
}

const tolerance = (x: number) => 1e-6 * Math.max(1, Math.abs(x));

/** Index of the first value >= x (with a small tolerance), or values.length. */
function lowerBound(values: Float64Array, x: number): number {
  let lo = 0;
  let hi = values.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (values[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** P(X <= values[i-1]), i.e. the probability mass strictly before index i. */
const massBefore = (d: Distribution, i: number) => (i <= 0 ? 0 : d.cum[i - 1]);

export function probAtLeast(d: Distribution, x: number): number {
  return 1 - massBefore(d, lowerBound(d.values, x - tolerance(x)));
}

export function probGreater(d: Distribution, x: number): number {
  return 1 - massBefore(d, lowerBound(d.values, x + tolerance(x)));
}

export function probLess(d: Distribution, x: number): number {
  return massBefore(d, lowerBound(d.values, x - tolerance(x)));
}

/** Value at the given quantile q in [0, 1]. */
export function quantile(d: Distribution, q: number): number {
  if (!d.values.length) return 0;
  let lo = 0;
  let hi = d.values.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (d.cum[mid] < q - 1e-12) lo = mid + 1;
    else hi = mid;
  }
  return d.values[lo];
}

export interface Bin {
  from: number;
  to: number;
  p: number;
}

export function histogram(d: Distribution, binCount: number): Bin[] {
  const n = d.values.length;
  if (!n) return [];
  const min = d.values[0];
  const max = d.values[n - 1];
  if (max - min < 1e-9) return [{ from: min, to: max, p: 1 }];
  const width = (max - min) / binCount;
  const bins: Bin[] = Array.from({ length: binCount }, (_, i) => ({
    from: min + i * width,
    to: min + (i + 1) * width,
    p: 0,
  }));
  for (let i = 0; i < n; i++) {
    const b = Math.min(binCount - 1, Math.floor((d.values[i] - min) / width));
    bins[b].p += d.probs[i];
  }
  return bins;
}

/** Divines needed to reach `confidence` chance of at least one success. */
export function divinesForConfidence(p: number, confidence: number): number {
  if (p <= 0) return Infinity;
  if (p >= 1) return 1;
  return Math.ceil(Math.log(1 - confidence) / Math.log(1 - p));
}

/** Chance that a single roll lands at or above `threshold`. */
export function probRollAtLeast(v: Pick<RollVar, "min" | "max" | "decimals">, threshold: number): number {
  return probRollMeets(v, { op: "atLeast", value: threshold });
}

/** A requirement on one rerolled number, compared with the number as shown on the item. */
export interface RollCondition {
  op: "atLeast" | "atMost";
  value: number;
}

export function probRollMeets(v: Pick<RollVar, "min" | "max" | "decimals">, cond: RollCondition): number {
  const values = rollValues(v);
  const eps = 10 ** -(v.decimals + 3);
  const ok =
    cond.op === "atLeast"
      ? values.filter((x) => x >= cond.value - eps)
      : values.filter((x) => x <= cond.value + eps);
  return ok.length / values.length;
}

/**
 * Which direction is "better" for a roll by default: lower numbers are better on
 * `reduced` attack speed / physical damage lines, higher everywhere else.
 */
export function defaultConditionOp(v: Pick<RollVar, "sign" | "stat">): RollCondition["op"] {
  return v.sign === -1 && (v.stat === "attackSpeed" || v.stat === "incPhys") ? "atMost" : "atLeast";
}
