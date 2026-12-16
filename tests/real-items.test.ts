// Regression tests against real copied items (PoE 2 0.1 – 1.0) with known base stats.
// Sources: Exiled-Exchange-2 and Sidekick parser fixtures and issues (see tests/fixtures).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { parseItem } from "../src/lib/parseItem.ts";
import { withEstimatedRanges } from "../src/lib/tiers.ts";
import type { ModelOptions } from "../src/lib/weapon.ts";
import { buildWeaponModel, damageAt, dpsAt, roundAps } from "../src/lib/weapon.ts";
import { availableMetrics } from "../src/lib/metrics.ts";
import { computeOdds, probGreater } from "../src/lib/odds.ts";
import type { DamageType } from "../src/lib/types.ts";

const load = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}.txt`, import.meta.url), "utf8");

function model(name: string, opts: ModelOptions = {}) {
  const item = withEstimatedRanges(parseItem(load(name)));
  return { item, model: buildWeaponModel(item, opts) };
}

/** The rebuilt model must reproduce every damage line and the attack speed of the tooltip. */
function assertReproducesTooltip(name: string, opts: ModelOptions = {}) {
  const { item, model: m } = model(name, opts);
  assert.deepEqual(m.warnings, [], `${name}: ${m.warnings.join(" | ")}`);
  for (const [type, range] of Object.entries(item.weapon.damage)) {
    assert.deepEqual(damageAt(m, type as DamageType), range, `${name} ${type}`);
  }
  assert.equal(roundAps(m.baseAps * (1 + (m.attackSpeed.fixed + m.attackSpeed.vars.reduce((s, v) => s + v.sign * v.current, 0)) / 100)), item.weapon.aps);
  // pDPS matches (min + max) / 2 × shown attacks per second, like the trade site.
  const phys = item.weapon.damage.phys;
  if (phys) assert.ok(Math.abs(dpsAt(m, ["phys"]) - ((phys[0] + phys[1]) / 2) * item.weapon.aps!) < 1e-9);
  return { item, model: m };
}

test("A · 1.0 Esoteric Crossbow: base 29-87 @ 1.45, implicit rerolls too", () => {
  const { item, model: m } = assertReproducesTooltip("esoteric-crossbow-1.0");
  assert.deepEqual(m.base.phys, { min: 29, max: 87 });
  assert.equal(roundAps(m.baseAps), 1.45);
  assert.deepEqual(item.weapon.damage.lightning, [3, 190]);
  assert.equal(item.weapon.reloadTime, 0.82);
  // `18(15-20)% chance to double Projectiles` is an implicit with a range: Divine rerolls it.
  const implicit = item.mods.find((x) => x.source === "implicit")!;
  assert.ok(m.rollables.some((v) => v.modId === implicit.id));
  // `increased Elemental Damage with Attacks` is global, not tooltip.
  assert.equal(item.mods.find((x) => x.name === "Empowering")!.lines[0].stat, "other");
  assert.deepEqual(availableMetrics(m).map((x) => x.id), ["pdps", "edps", "total"]);
});

test("B · every modifier type: enchant, runes, implicit, fractured, desecrated, corrupted", () => {
  const { item, model: m } = assertReproducesTooltip("gemini-crossbow-all-mod-types");
  assert.ok(item.corrupted);
  assert.equal(item.quality, 20);
  assert.deepEqual(m.base.phys, { min: 28, max: 112 });
  assert.equal(m.incPhys.fixed, 18);
  assert.equal(m.quality, 20);
  assert.ok(item.mods.find((x) => x.name === "Electrocuting")!.fractured);
  assert.ok(item.mods.find((x) => x.name === "of Siphoning")!.desecrated);
  // The fractured lightning mod is locked, so eDPS can't change.
  assert.equal(m.flatMin.lightning.vars.length, 0);
  assert.deepEqual([m.flatMin.lightning.fixed, m.flatMax.lightning.fixed], [10, 273]);
  assert.equal(item.mods.filter((x) => x.source === "enchant").length, 1);
  assert.deepEqual(item.grantsSkills, ["Level 18 Cackling Companions"]);
});

test("C · Obliterator Bow: quality is its own multiplier (288-534), crafted header", () => {
  const { item, model: m } = assertReproducesTooltip("obliterator-bow-runes");
  assert.deepEqual(m.base.phys, { min: 62, max: 115 });
  assert.equal(m.incPhys.fixed, 38);
  assert.equal(roundAps(m.baseAps), 1.1);
  assert.ok(item.mods.find((x) => x.name === "of Calamity")!.crafted);
  assert.ok(item.mods.find((x) => x.name === "Razor-sharp")!.desecrated);
  // Additive quality would give 328-607; the real tooltip is 288-534.
  assert.deepEqual(damageAt(m, "phys"), [288, 534]);
});

test("D · combined Elemental Damage line is split by its (fire)/(cold)/(lightning) tags", () => {
  const { item, model: m } = assertReproducesTooltip("rider-bow-combined-elemental");
  assert.deepEqual(item.weapon.damage, {
    phys: [36, 61],
    fire: [27, 36],
    cold: [9, 13],
    lightning: [5, 82],
  });
  assert.deepEqual(availableMetrics(m).map((x) => x.id), ["pdps", "edps", "total", "fire", "cold", "lightning"]);
  // A two-line suffix (accuracy + light radius) parses as one modifier.
  assert.equal(item.mods.find((x) => x.name === "of Radiance")!.lines.length, 2);
});

test("E · desecrated hybrid %phys + crafted attack speed (and the crafted toggle)", () => {
  const { model: m } = assertReproducesTooltip("artillery-bow-desecrated-hybrid");
  assert.deepEqual(m.base.phys, { min: 39, max: 72 });
  assert.equal(m.incPhys.vars.length, 2);
  assert.equal(m.attackSpeed.vars.length, 1);
  const kept = assertReproducesTooltip("artillery-bow-desecrated-hybrid", { craftedRerolls: false }).model;
  assert.equal(kept.attackSpeed.vars.length, 0);
  assert.equal(kept.attackSpeed.fixed, 9);
});

test("F · 0.3 format: thousands comma, (fractured)/(desecrated) line suffixes, 605 ms base", () => {
  const { item, model: m } = assertReproducesTooltip("siege-crossbow-0.3-suffixes");
  assert.deepEqual(item.weapon.damage.phys, [414, 1043]);
  assert.equal(item.quality, 29);
  assert.deepEqual(m.base.phys, { min: 29, max: 115 });
  const infamy = item.mods.find((x) => x.name === "of Infamy")!;
  assert.ok(infamy.fractured);
  assert.equal(m.attackSpeed.vars.length, 0);
  assert.equal(m.attackSpeed.fixed, 25);
  assert.ok(item.mods.find((x) => x.name === "Flaring")!.desecrated);
  // 1.65 × 1.25 = 2.0625 would show 2.06; the game shows 2.07 because the base is 1000/605.
  assert.equal(item.weapon.aps, 2.07);
  assert.ok(Math.abs(m.baseAps - 1000 / 605) < 0.002);
});

test("G · unique: reversed reduced range, Unscalable Value lines, flavour text", () => {
  const { item, model: m } = assertReproducesTooltip("tyrannys-grip-unique");
  assert.deepEqual(m.base.phys, { min: 9, max: 12 });
  const [as] = m.attackSpeed.vars;
  assert.deepEqual([as.sign, as.min, as.max, as.current], [-1, 10, 15, 13]);
  const splash = item.mods.find((x) => x.lines[0].template.startsWith("Strikes deal Splash"))!;
  assert.equal(splash.lines[0].template, "Strikes deal Splash Damage");
  assert.ok(!item.mods.some((x) => x.lines.some((l) => l.raw.startsWith("The might"))));
  assertMatchesExact(m, ["phys"]);
});

test("H · unique with a cold line", () => {
  const { item, model: m } = assertReproducesTooltip("shiversting-unique");
  assert.deepEqual(item.weapon.damage.cold, [15, 32]);
  assert.deepEqual(m.base.cold, { min: 0, max: 0 });
  assert.deepEqual(m.base.phys, { min: 12, max: 22 });
});

test("I · quality 19 rounds half-up (208-349), fractured accuracy", () => {
  const { model: m } = assertReproducesTooltip("regalia-longsword-q19");
  assert.deepEqual(m.base.phys, { min: 63, max: 104 });
  assert.equal(m.incPhys.fixed, 32);
  // Trade-site view: the same weapon at 20% quality.
  const trade = buildWeaponModel(parseItem(load("regalia-longsword-q19")), { qualityOverride: 20 });
  assert.deepEqual(damageAt(trade, "phys"), [210, 352]);
});

test("J · sanctified item with values outside their ranges", () => {
  const { item, model: m } = assertReproducesTooltip("elegant-crossbow-sanctified");
  assert.ok(item.sanctified);
  assert.deepEqual(item.weapon.damage.fire, [373, 601]);
  assert.equal(m.flatMin.fire.vars.length, 3);
  // `+4(3)` is a sanctified fixed value: no range to roll.
  const essence = item.mods.find((x) => x.lines[0].template === "+# to Level of all Attack Skills")!;
  assert.deepEqual([essence.lines[0].values[0].value, essence.lines[0].values[0].min, essence.lines[0].values[0].max], [4, 3, 3]);
});

test("K · rune lightning stays fixed; desecrated and fractured line suffixes", () => {
  const { item, model: m } = assertReproducesTooltip("gemini-bow-rune-lightning");
  assert.deepEqual(m.base.phys, { min: 39, max: 72 });
  assert.deepEqual([m.flatMin.lightning.fixed, m.flatMax.lightning.fixed], [2, 120]);
  assert.equal(m.flatMin.lightning.vars.length, 1);
  assert.ok(item.mods.find((x) => x.name === "Electrocuting")!.desecrated);
  assert.ok(item.mods.find((x) => x.name === "of Unmaking")!.fractured);
  assertMatchesExact(m, ["phys", "lightning"]);
});

test("L · simple 0.1 copy with chaos: tiers estimated, chaos only in total DPS", () => {
  const { item, model: m } = assertReproducesTooltip("cultist-bow-simple-chaos");
  assert.equal(item.format, "simple");
  assert.deepEqual(item.weapon.damage.chaos, [41, 69]);
  assert.deepEqual(m.base.chaos, { min: 41, max: 69 });
  assert.deepEqual(availableMetrics(m).map((x) => x.id), ["pdps", "edps", "cdps", "total"]);
  const total = availableMetrics(m).find((x) => x.id === "total")!;
  assert.deepEqual(total.types, ["phys", "lightning", "chaos"]);
  const edps = availableMetrics(m).find((x) => x.id === "edps")!;
  assert.deepEqual(edps.types, ["lightning"]);
  // 35% fits no single %phys tier but the item has accuracy: the hybrid prefix.
  const inc = item.mods.find((x) => x.lines[0].stat === "incPhys")!;
  assert.equal(inc.lines[0].tierGuess?.name, "Mercenary's");
});

test("M · simple talisman with an (implicit) suffix and no DPS mods", () => {
  const { item, model: m } = assertReproducesTooltip("alpha-talisman-simple");
  assert.equal(item.mods.find((x) => x.source === "implicit")!.lines[0].template, "+#% to Block chance");
  assert.equal(m.rollables.length, 0);
});

test("N · 1.0 trap tool, quality 8", () => {
  const { model: m } = assertReproducesTooltip("hook-trap-1.0");
  assert.deepEqual(m.base.phys, { min: 40, max: 67 });
  assertMatchesExact(m, ["phys", "lightning"]);
});

test("trade-site pDPS: a quality 0 item counts as 20% (Cumbrous Crossbow, 207.75)", () => {
  // Shown 55-176 at Q0 with 48% increased; trade pDPS = (66 + 211) / 2 × 1.5 = 207.75.
  const text = `Item Class: Crossbows
Rarity: Magic
Heavy Cumbrous Crossbow
--------
Physical Damage: 55-176 (augmented)
Attacks per Second: 1.50
--------
Item Level: 50
--------
{ Prefix Modifier "Serrated" (Tier: 7) — Damage, Physical, Attack }
48(40-49)% increased Physical Damage
`;
  const item = parseItem(text);
  assert.equal(dpsAt(buildWeaponModel(item), ["phys"]), ((55 + 176) / 2) * 1.5);
  assert.equal(dpsAt(buildWeaponModel(item, { qualityOverride: 20 }), ["phys"]), 207.75);
});

test("unrevealed desecrated modifiers are kept but have no values", () => {
  const text = `Item Class: Two Hand Swords
Rarity: Rare
Grim Edge
Corroded Blade
--------
Physical Damage: 20-40
Attacks per Second: 1.20
--------
Item Level: 70
--------
{ Prefix Modifier "Veiled" }
Desecrated Prefix
{ Suffix Modifier "Veiled" }
Desecrated Suffix
`;
  const item = parseItem(text);
  assert.equal(item.mods.length, 2);
  assert.ok(item.mods.every((x) => x.unrevealed && x.lines.length === 0));
  assert.equal(buildWeaponModel(item).rollables.length, 0);
});

/** Spot check: P(better) from the engine equals brute-force enumeration over all combinations. */
function assertMatchesExact(m: ReturnType<typeof buildWeaponModel>, types: DamageType[]) {
  const odds = computeOdds(m, { types, includeAttackSpeed: true });
  const vars = odds.vars;
  const assign = new Map<string, number>();
  let better = 0;
  let total = 0;
  const walk = (i: number) => {
    if (i === vars.length) {
      const dps = dpsAt(m, types, (v) => v.sign * (assign.get(v.key) ?? v.current));
      total++;
      if (dps > odds.current + 1e-6) better++;
      return;
    }
    for (let x = vars[i].min; x <= vars[i].max; x++) {
      assign.set(vars[i].key, x);
      walk(i + 1);
    }
  };
  walk(0);
  assert.equal(total, odds.combinations);
  assert.ok(Math.abs(probGreater(odds.dist, odds.current) - better / total) < 1e-9);
}
