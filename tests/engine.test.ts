// Run with: npm test  (Node's built-in test runner; Node 22.6+ strips TypeScript types)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { parseItem } from "../src/lib/parseItem.ts";
import { withEstimatedRanges } from "../src/lib/tiers.ts";
import type { RollVar, WeaponModel } from "../src/lib/weapon.ts";
import { buildWeaponModel, damageAt, dpsAt, roundAps } from "../src/lib/weapon.ts";
import type { OddsOptions } from "../src/lib/odds.ts";
import {
  computeOdds,
  divinesForConfidence,
  metricVars,
  probAtLeast,
  probGreater,
  probLess,
  probRollAtLeast,
  rollValues,
} from "../src/lib/odds.ts";
import { availableMetrics, conditionableVars, modRole } from "../src/lib/metrics.ts";
import type { DamageType } from "../src/lib/types.ts";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

const SWORD = fixture("empyrean-scratch.txt");

// A made-up spear exercising quality, the hybrid %phys/accuracy prefix, flat fire and attack speed.
// Base: 15-28 physical, 1.45 attacks per second. Quality is its own multiplier:
// Physical: (15+25)*1.70*1.20 = 81.6 -> 82, (28+40)*1.70*1.20 = 138.72 -> 139. APS: 1.45*1.24 = 1.798 -> 1.80.
const SPEAR = `Item Class: Spears
Rarity: Rare
Test Point
Hunting Spear
--------
Quality: +20% (augmented)
Physical Damage: 82-139 (augmented)
Fire Damage: 50-80 (fire)
Critical Hit Chance: 5.00%
Attacks per Second: 1.80 (augmented)
--------
Requires: Level 70
--------
Item Level: 80
--------
{ Prefix Modifier "Tempered" (Tier: 2) — Damage, Physical, Attack }
Adds 25(21-31) to 40(36-53) Physical Damage
{ Prefix Modifier "Emperor's" (Tier: 2) — Damage, Physical, Attack }
70(65-74)% increased Physical Damage
+160(150-174) to Accuracy Rating
{ Prefix Modifier "Blasting" (Tier: 3) — Damage, Elemental, Fire, Attack }
Adds 50(47-59) to 80(74-97) Fire Damage
{ Suffix Modifier "of Infamy" (Tier: 2) — Attack, Speed }
24(23-25)% increased Attack Speed
{ Suffix Modifier "of the Leopard" (Tier: 3) — Attribute }
+26(25-27) to Dexterity
`;

/** Enumerates every combination of the metric's rolls and checks the engine against it. */
function bruteForce(model: WeaponModel, opts: OddsOptions) {
  const vars = metricVars(model, opts);
  const outcomes: number[] = [];
  const assign = new Map<string, number>();
  const walk = (i: number) => {
    if (i === vars.length) {
      outcomes.push(dpsAt(model, opts.types, (v: RollVar) => v.sign * (assign.get(v.key) ?? v.current)));
      return;
    }
    for (const x of rollValues(vars[i])) {
      assign.set(vars[i].key, x);
      walk(i + 1);
    }
  };
  walk(0);
  return outcomes;
}

function assertMatchesBruteForce(model: WeaponModel, opts: OddsOptions) {
  const odds = computeOdds(model, opts);
  const outcomes = bruteForce(model, opts);
  const n = outcomes.length;
  const current = dpsAt(model, opts.types);
  const eps = 1e-9;
  assert.equal(odds.combinations, n);
  assert.ok(Math.abs(odds.current - current) < eps);
  const better = outcomes.filter((x) => x > current + 1e-6).length / n;
  const worse = outcomes.filter((x) => x < current - 1e-6).length / n;
  assert.ok(Math.abs(probGreater(odds.dist, current) - better) < eps, `P(better) ${probGreater(odds.dist, current)} vs ${better}`);
  assert.ok(Math.abs(probLess(odds.dist, current) - worse) < eps);
  const target = current * 1.03;
  const reach = outcomes.filter((x) => x >= target - 1e-6).length / n;
  assert.ok(Math.abs(probAtLeast(odds.dist, target) - reach) < eps);
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const x of outcomes) {
    sum += x;
    if (x < min) min = x;
    if (x > max) max = x;
  }
  assert.ok(Math.abs(odds.expected - sum / n) < 1e-6);
  assert.ok(Math.abs(odds.min - min) < 1e-6);
  assert.ok(Math.abs(odds.max - max) < 1e-6);
  return odds;
}

test("parses the advanced (Ctrl+Alt+C) copy of the example sword", () => {
  const item = parseItem(SWORD);
  assert.equal(item.format, "advanced");
  assert.equal(item.itemClass, "Two Hand Swords");
  assert.equal(item.rarity, "Rare");
  assert.equal(item.name, "Empyrean Scratch");
  assert.equal(item.baseType, "Balanced Longsword");
  assert.equal(item.itemLevel, 84);
  assert.deepEqual(item.weapon.damage.phys, [333, 447]);
  assert.equal(item.weapon.aps, 1.2);
  assert.equal(item.weapon.crit, 5);
  assert.deepEqual(item.grantsSkills, ["Parry"]);

  const rune = item.mods.find((m) => m.source === "rune");
  assert.ok(rune);
  assert.equal(rune.lines[0].stat, "incPhys");
  assert.equal(rune.lines[0].values[0].value, 36);

  const explicit = item.mods.filter((m) => m.source === "explicit");
  assert.equal(explicit.length, 6);
  const [flat, inc, ulaman, , , essence] = explicit;
  assert.equal(flat.name, "Gleaming");
  assert.equal(flat.tier, 5);
  assert.equal(flat.affix, "prefix");
  assert.deepEqual(flat.tags, ["Damage", "Physical", "Attack"]);
  assert.equal(flat.lines[0].stat, "flatPhys");
  assert.deepEqual(flat.lines[0].values.map((v) => [v.value, v.min, v.max]), [
    [19, 13, 20],
    [25, 23, 34],
  ]);
  assert.equal(inc.lines[0].stat, "incPhys");
  assert.ok(ulaman.desecrated);
  assert.equal(ulaman.lines[0].stat, "other");
  assert.ok(essence.crafted);
  assert.equal(essence.lines[0].values[0].min, undefined);
});

test("reconstructs the sword's base damage and pDPS from the tooltip", () => {
  const model = buildWeaponModel(parseItem(SWORD));
  assert.deepEqual(model.base.phys, { min: 92, max: 124 });
  assert.equal(model.incPhys.fixed, 36);
  assert.equal(roundAps(model.baseAps), 1.2);
  assert.deepEqual(damageAt(model, "phys"), [333, 447]);
  assert.equal(dpsAt(model, ["phys"]), 468);
  assert.deepEqual(model.warnings, []);
  assert.deepEqual(model.types, ["phys"]);
});

test("sword pDPS odds match brute-force enumeration", () => {
  const model = buildWeaponModel(parseItem(SWORD));
  const odds = assertMatchesBruteForce(model, { types: ["phys"], includeAttackSpeed: true });
  assert.equal(odds.combinations, 8 * 12 * 15);
  // 628 of the 1440 combinations beat 468 pDPS.
  assert.ok(Math.abs(probGreater(odds.dist, odds.current) - 628 / 1440) < 1e-12);
});

test("spear: quality, hybrid prefix, fire and attack speed", () => {
  const item = parseItem(SPEAR);
  assert.equal(item.quality, 20);
  const model = buildWeaponModel(item);
  assert.deepEqual(model.base.phys, { min: 15, max: 28 });
  assert.deepEqual(model.base.fire, { min: 0, max: 0 });
  assert.equal(roundAps(model.baseAps), 1.45);
  assert.deepEqual(model.warnings, []);
  assert.deepEqual(model.types, ["phys", "fire"]);
  assert.equal(model.incPhys.fixed, 0);
  assert.equal(model.quality, 20);
  assert.equal(model.incPhys.vars.length, 1);
  assert.equal(model.attackSpeed.vars.length, 1);

  for (const types of [["phys"], ["fire"], ["phys", "fire"]] as DamageType[][]) {
    for (const includeAttackSpeed of [true, false]) {
      assertMatchesBruteForce(model, { types, includeAttackSpeed });
    }
  }
});

test("metrics and modifier roles follow the chosen DPS", () => {
  const item = parseItem(SPEAR);
  const model = buildWeaponModel(item);
  const metrics = availableMetrics(model);
  assert.deepEqual(metrics.map((m) => m.id), ["pdps", "edps", "total"]);
  const [pdps, edps] = metrics;
  const mods = item.mods;
  const byName = (n: string) => mods.find((m) => m.name === n)!;
  assert.equal(modRole(model, byName("Tempered"), pdps), "core");
  assert.equal(modRole(model, byName("Emperor's"), pdps), "core");
  assert.equal(modRole(model, byName("Blasting"), pdps), "elsewhere");
  assert.equal(modRole(model, byName("of Infamy"), pdps), "speed");
  assert.equal(modRole(model, byName("of the Leopard"), pdps), "none");
  assert.equal(modRole(model, byName("Blasting"), edps), "core");
  assert.equal(modRole(model, byName("Tempered"), edps), "elsewhere");

  // Accuracy on the hybrid prefix and Dexterity can take extra conditions; the phys rolls can't.
  const keys = conditionableVars(model, pdps, true).map((v) => v.stat);
  assert.ok(keys.includes("accuracy"));
  assert.ok(keys.includes("other"));
  assert.ok(keys.includes("flatFire"));
  assert.ok(!keys.includes("flatPhys"));
  assert.ok(!keys.includes("incPhys"));
  // Attack speed can take a condition whether it's counted or ignored.
  assert.ok(keys.includes("attackSpeed"));
  assert.ok(conditionableVars(model, pdps, false).some((v) => v.stat === "attackSpeed"));
});

test("plain Ctrl+C copy: ranges come from the tier table and give the same odds", () => {
  const plain = SWORD.replace(/\{[^\n]*\}\n/g, "").replace(/(\d+)\(\d+-\d+\)/g, "$1");
  const parsed = parseItem(plain);
  assert.equal(parsed.format, "simple");
  const item = withEstimatedRanges(parsed);
  const flat = item.mods.find((m) => m.lines[0].stat === "flatPhys")!;
  assert.equal(flat.lines[0].tierGuess?.name, "Gleaming");
  assert.deepEqual(flat.lines[0].values.map((v) => [v.min, v.max, v.estimated]), [
    [13, 20, true],
    [23, 34, true],
  ]);
  const inc = item.mods.find((m) => m.source === "explicit" && m.lines[0].stat === "incPhys")!;
  assert.equal(inc.lines[0].tierGuess?.name, "Tyrannical");

  const exact = computeOdds(buildWeaponModel(parseItem(SWORD)), { types: ["phys"], includeAttackSpeed: true });
  const estimated = computeOdds(buildWeaponModel(item), { types: ["phys"], includeAttackSpeed: true });
  assert.equal(probGreater(estimated.dist, estimated.current), probGreater(exact.dist, exact.current));
});

test("plain copy: ambiguous flat damage picks the likeliest tier and can be overridden", () => {
  const plain = `Item Class: One Hand Swords
Rarity: Magic
Gleaming Sword of Skill
--------
Physical Damage: 20-40 (augmented)
Attacks per Second: 1.55 (augmented)
--------
Item Level: 80
--------
Adds 14 to 25 Physical Damage
6% increased Attack Speed
`;
  const parsed = parseItem(plain);
  const guess = withEstimatedRanges(parsed).mods[0].lines[0].tierGuess!;
  assert.deepEqual(guess.options.map((o) => o.name), ["Gleaming", "Annealed"]);
  assert.equal(guess.name, "Gleaming");

  const overridden = withEstimatedRanges(parsed, { [`${parsed.mods[0].id}:0`]: "Annealed" });
  const line = overridden.mods[0].lines[0];
  assert.equal(line.tierGuess!.name, "Annealed");
  assert.deepEqual(line.values.map((v) => [v.min, v.max]), [
    [13, 20],
    [23, 35],
  ]);
  const speed = overridden.mods[1].lines[0];
  assert.equal(speed.tierGuess!.name, "of Skill");
  assert.deepEqual([speed.values[0].min, speed.values[0].max], [5, 7]);
});

test("fractured mods and runes are not rerolled", () => {
  const text = SWORD.replace(
    '{ Prefix Modifier "Tyrannical" (Tier: 2) — Damage, Physical, Attack }',
    '{ Fractured Prefix Modifier "Tyrannical" (Tier: 2) — Damage, Physical, Attack }',
  );
  const item = parseItem(text);
  const model = buildWeaponModel(item);
  assert.equal(model.incPhys.vars.length, 0);
  assert.equal(model.incPhys.fixed, 36 + 164);
  const odds = assertMatchesBruteForce(model, { types: ["phys"], includeAttackSpeed: true });
  assert.equal(odds.combinations, 8 * 12);
  const metric = availableMetrics(model)[0];
  assert.equal(modRole(model, item.mods.find((m) => m.name === "Tyrannical")!, metric), "fixed");
});

test("flags, combined elemental line and reduced attack speed", () => {
  const text = `Item Class: Two Hand Maces
Rarity: Rare
Doom Knell
Temple Maul
--------
Physical Damage: 100-200
Elemental Damage: 10-20 (augmented), 1-50 (augmented)
Attacks per Second: 1.10
--------
Item Level: 82
--------
{ Desecrated Prefix Modifier "Kurgal's" (Tier: 1) — Damage, Physical, Attack, Speed }
120(110-154)% increased Physical Damage
15% reduced Attack Speed
{ Prefix Modifier "Blasting" (Tier: 3) — Damage, Elemental, Fire, Attack }
Adds 10(9-12) to 20(18-25) Fire Damage
{ Prefix Modifier "Humming" (Tier: 10) — Damage, Elemental, Lightning, Attack }
Adds 1 to 50(40-60) Lightning Damage
--------
Corrupted
`;
  const item = parseItem(text);
  assert.ok(item.corrupted);
  assert.deepEqual(item.weapon.damage.fire, [10, 20]);
  assert.deepEqual(item.weapon.damage.lightning, [1, 50]);
  const model = buildWeaponModel(item);
  assert.equal(model.attackSpeed.fixed, -15);
  assert.ok(Math.abs(model.baseAps - 1.1 / 0.85) < 0.01);
  const metrics = availableMetrics(model).map((m) => m.id);
  assert.deepEqual(metrics, ["pdps", "edps", "total", "fire", "lightning"]);
  assertMatchesBruteForce(model, { types: ["phys", "fire", "lightning"], includeAttackSpeed: true });
});

test("rejects text that isn't an item", () => {
  assert.throws(() => parseItem("hello world"));
});

test("single-roll and confidence helpers", () => {
  assert.equal(probRollAtLeast({ min: 86, max: 99, decimals: 0 }, 98), 2 / 14);
  assert.equal(probRollAtLeast({ min: 1.01, max: 1.5, decimals: 2 }, 1.5), 1 / 50);
  assert.equal(divinesForConfidence(0.5, 0.75), 2);
  assert.equal(divinesForConfidence(0, 0.5), Infinity);
  assert.equal(divinesForConfidence(1, 0.99), 1);
});
