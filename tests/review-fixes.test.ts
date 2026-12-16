// Regression tests for defects found in the independent review.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { parseItem } from "../src/lib/parseItem.ts";
import { withEstimatedRanges } from "../src/lib/tiers.ts";
import { buildWeaponModel, solveBaseAps } from "../src/lib/weapon.ts";
import { availableMetrics, metricRerolls } from "../src/lib/metrics.ts";
import {
  computeOdds,
  defaultConditionOp,
  probAtLeast,
  probGreater,
  probRollMeets,
  quantile,
  rollValues,
} from "../src/lib/odds.ts";

const load = (name: string) => readFileSync(new URL(`./fixtures/${name}.txt`, import.meta.url), "utf8");

/** Strips headers and ranges: what a pre-0.5 plain Ctrl+C copy looked like. */
const toSimple = (text: string) => text.replace(/\{[^\n]*\}\n/g, "").replace(/(\d+(?:\.\d+)?)\([^)]*\)/g, "$1");

test("old-format uniques don't borrow rare tier ranges", () => {
  const item = withEstimatedRanges(parseItem(toSimple(load("shiversting-unique"))));
  assert.equal(item.format, "simple");
  assert.ok(item.mods.every((m) => m.lines.every((l) => !l.tierGuess)));
  const model = buildWeaponModel(item);
  assert.equal(model.incPhys.vars.length, 0);
  // Each unknown line is listed once, even `Adds X to Y` lines with two numbers.
  assert.deepEqual(model.unknownRanges, [
    "78% increased Physical Damage",
    "Adds 15 to 32 Cold Damage",
  ]);
});

test("hybrid %phys tier needs a matching accuracy value and is used at most once", () => {
  const base = (lines: string) => `Item Class: Two Hand Swords
Rarity: Rare
Grim Saw
Regalia Longsword
--------
Physical Damage: 100-200 (augmented)
Attacks per Second: 1.25
--------
Item Level: 82
--------
${lines}
`;
  const lowAccuracy = withEstimatedRanges(
    parseItem(base("77% increased Physical Damage\n+57 to Accuracy Rating")),
  );
  assert.equal(lowAccuracy.mods[0].lines[0].tierGuess?.name, "Wicked");

  const two = withEstimatedRanges(
    parseItem(base("78% increased Physical Damage\n76% increased Physical Damage\n+180 to Accuracy Rating")),
  );
  const names = two.mods.slice(0, 2).map((m) => m.lines[0].tierGuess?.name);
  assert.equal(names.filter((n) => n === "Dictator's").length, 1);
});

test("decimal stats roll in 0.01 steps even when the text drops trailing zeros", () => {
  const item = parseItem(load("obliterator-bow-runes"));
  const model = buildWeaponModel(item);
  const leech = model.rollables.find((v) => item.mods.find((m) => m.id === v.modId)!.name === "of the Vampire")!;
  assert.equal(rollValues(leech).length, 91);
  assert.ok(Math.abs(probRollMeets(leech, { op: "atLeast", value: 9.6 }) - 31 / 91) < 1e-12);

  const whole = parseItem(`Item Class: Bows
Rarity: Magic
Leeching Bow
--------
Physical Damage: 10-20
Attacks per Second: 1.10
--------
{ Suffix Modifier "of the Desperate" (Tier: 1) — Mana, Physical, Attack }
Leeches 8(8-10)% of Physical Damage as Mana
`);
  const v = buildWeaponModel(whole).rollables[0];
  assert.equal(rollValues(v).length, 201);
});

test("base attack time: listed 0.05 speeds win (Gemini 625 ms, Obliterator 909 ms)", () => {
  assert.equal(Math.round(1000 / solveBaseAps(1.89, 18)), 625);
  assert.equal(Math.round(1000 / solveBaseAps(1.27, 15)), 909);
  assert.equal(Math.round(1000 / solveBaseAps(2.07, 25)), 605);

  const model = buildWeaponModel(parseItem(load("gemini-crossbow-all-mod-types")));
  const odds = computeOdds(model, { types: ["phys"], includeAttackSpeed: true });
  assert.ok(Math.abs(probGreater(odds.dist, odds.current) - 0.5946) < 0.0005);
});

test("conditions on reduced attack speed default to 'no slower than now'", () => {
  const model = buildWeaponModel(parseItem(load("tyrannys-grip-unique")));
  const [as] = model.attackSpeed.vars;
  assert.equal(defaultConditionOp(as), "atMost");
  assert.equal(probRollMeets(as, { op: "atMost", value: 13 }), 4 / 6);
  const strength = model.rollables.find((v) => v.stat === "other")!;
  assert.equal(defaultConditionOp(strength), "atLeast");
});

test("a weapon with no rerolled damage offers no DPS metric to roll", () => {
  const item = parseItem(`Item Class: Bows
Rarity: Magic
Bow of the Lynx
--------
Physical Damage: 10-20
Attacks per Second: 1.10
--------
Item Level: 50
--------
{ Suffix Modifier "of the Lynx" (Tier: 2) — Attribute }
+20(17-20) to Dexterity
`);
  const model = buildWeaponModel(item);
  assert.ok(availableMetrics(model).every((m) => !metricRerolls(model, m)));
  assert.equal(model.rollables.length, 1);
});

test("'Best roll' and quantile targets stay reachable", () => {
  const model = buildWeaponModel(parseItem(load("gemini-crossbow-all-mod-types")));
  for (const types of [["phys"], ["lightning"], ["phys", "lightning"]] as const) {
    const odds = computeOdds(model, { types, includeAttackSpeed: true });
    assert.ok(probAtLeast(odds.dist, odds.max) > 0);
    assert.ok(probAtLeast(odds.dist, quantile(odds.dist, 0.9)) >= 0.1 - 1e-9);
  }
});
