// Armour, Evasion, Energy Shield and Runic Ward on armour pieces.
// Fixtures: 44 real copied items (PoE 2 0.1 - 1.0) whose defences were verified against the
// game's base tables; tests/fixtures/defence/expected.json lists each base and shown value.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { parseItem } from "../src/lib/parseItem.ts";
import type { WeaponModel } from "../src/lib/weapon.ts";
import { buildWeaponModel, defenceAt } from "../src/lib/weapon.ts";
import { availableMetrics, metricOptions, modRole } from "../src/lib/metrics.ts";
import { computeOdds, probGreater, rollValues } from "../src/lib/odds.ts";
import { runeFillFromItem } from "../src/lib/runeFill.ts";
import { qualityRule } from "../src/lib/quality.ts";
import type { DefenceType } from "../src/lib/types.ts";

const dir = new URL("./fixtures/defence/", import.meta.url);
const expected: Record<
  string,
  { file: string; title: string; defences: Partial<Record<DefenceType, { shown: number; base: number }>> }
> = JSON.parse(readFileSync(new URL("expected.json", dir), "utf8"));
const load = (id: string) => parseItem(readFileSync(new URL(expected[id].file, dir), "utf8"));

test("all 44 real armour copies rebuild every defence exactly from the solved base", () => {
  for (const [id, e] of Object.entries(expected)) {
    const item = load(id);
    const model = buildWeaponModel(item);
    assert.deepEqual([...model.defenceTypes].sort(), Object.keys(e.defences).sort(), `${id} defences`);
    for (const [t, d] of Object.entries(e.defences) as [DefenceType, { shown: number; base: number }][]) {
      assert.equal(item.defences[t], d.shown, `${id} ${t} parsed`);
      assert.equal(model.defence[t].base, d.base, `${id} ${t} base`);
      assert.equal(defenceAt(model, t), d.shown, `${id} ${t} rebuilt`);
    }
    assert.deepEqual(
      model.warnings.filter((w) => /tooltip/.test(w)),
      [],
      `${id}: ${model.warnings.join(" | ")}`,
    );
  }
});

/** P(better) from the engine equals brute-force enumeration over every roll. */
function assertDefenceOddsExact(model: WeaponModel, t: DefenceType) {
  const odds = computeOdds(model, { types: [], includeAttackSpeed: false, defence: t });
  const assign = new Map<string, number>();
  let better = 0;
  let total = 0;
  let sum = 0;
  const walk = (i: number) => {
    if (i === odds.vars.length) {
      const v = defenceAt(model, t, (r) => r.sign * (assign.get(r.key) ?? r.current));
      total++;
      sum += v;
      if (v > odds.current) better++;
      return;
    }
    for (const x of rollValues(odds.vars[i])) {
      assign.set(odds.vars[i].key, x);
      walk(i + 1);
    }
  };
  walk(0);
  assert.equal(total, odds.combinations);
  assert.ok(Math.abs(probGreater(odds.dist, odds.current) - better / total) < 1e-12);
  assert.ok(Math.abs(odds.expected - sum / total) < 1e-9);
  return odds;
}

test("defence odds match brute force (ES body, AR/EV hybrid, focus at 20% quality)", () => {
  // B1: Sacramental Robe, four rerolled ES numbers.
  const robe = buildWeaponModel(load("B1"));
  const es = assertDefenceOddsExact(robe, "es");
  assert.ok(es.vars.length >= 4);
  // B3: Death Mail, one hybrid "% increased Armour and Evasion" roll feeds both.
  const mail = buildWeaponModel(load("B3"));
  assertDefenceOddsExact(mail, "armour");
  assertDefenceOddsExact(mail, "evasion");
  // A1 at the trade-site 20% quality.
  const focus = load("A1");
  assertDefenceOddsExact(buildWeaponModel(focus, { qualityOverride: qualityRule(focus).override }), "es");
});

test("metrics and roles on a hybrid armour", () => {
  const item = load("B3");
  const model = buildWeaponModel(item);
  const metrics = availableMetrics(model);
  assert.deepEqual(metrics.map((m) => m.id), ["armour", "evasion"]);
  const [armour, evasion] = metrics;
  const hybrid = item.mods.find((m) => m.lines.some((l) => l.template === "#% increased Armour and Evasion"))!;
  assert.equal(modRole(model, hybrid, armour), "core");
  assert.equal(modRole(model, hybrid, evasion), "core");
  const flatEv = item.mods.find((m) => m.lines.length === 1 && m.lines[0].template === "+# to Evasion Rating");
  if (flatEv) {
    assert.equal(modRole(model, flatEv, armour), "elsewhere");
    assert.equal(modRole(model, flatEv, evasion), "core");
  }
  // DPS-only roles never apply to armour.
  assert.ok(metricOptions(armour, true).defence === "armour");
});

test("Runic Ward is its own defence and iron runes don't touch it", () => {
  const model = buildWeaponModel(load("B10")); // Runeforged Divine Crown: AR / ES / Ward
  assert.deepEqual(model.defenceTypes, ["armour", "es", "ward"]);
  assert.equal(model.defence.ward.inc.vars.length, 0);
  assert.equal(model.defence.ward.inc.fixed, 0);
});

test("quality: armour below 20% is calculated at 20%; corrupted keeps its own", () => {
  const plain = load("B9"); // 0% quality, not corrupted
  assert.equal(qualityRule(plain).quality, 20);
  const at20 = buildWeaponModel(plain, { qualityOverride: 20 });
  // Base 197 Armour with 69% increased: (197)×1.69×1.2 = 399.5 -> 400.
  assert.equal(defenceAt(at20, "armour"), 400);
  const corrupted = load("B26"); // corrupted, 22%
  assert.equal(qualityRule(corrupted).quality, 22);
});

test("rune calculator fill from armour: defence and % increased without its runes", () => {
  const fill = runeFillFromItem(load("B2")); // Vile Robe, two iron runes (36%)
  assert.ok(!("error" in fill));
  const es = fill.targets.find((t) => t.id === "es")!;
  assert.equal(es.runePercent, 36);
  // 38% + 103% increased from mods, without the runes.
  assert.equal(es.increased, 141);
  const hybrid = runeFillFromItem(load("B3"));
  assert.ok(!("error" in hybrid));
  assert.deepEqual(hybrid.targets.map((t) => t.id), ["armour", "evasion"]);
});
