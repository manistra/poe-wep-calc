// Quality rule, rune picker cascade and filling the rune calculator from a pasted item.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { parseItem } from "../src/lib/parseItem.ts";
import { qualityRule } from "../src/lib/quality.ts";
import { nextRuneCount, runeFillFromItem } from "../src/lib/runeFill.ts";

const load = (name: string) => readFileSync(new URL(`./fixtures/${name}.txt`, import.meta.url), "utf8");

test("quality: 20% below 20 on modifiable items, the item's own otherwise", () => {
  const sword = parseItem(load("empyrean-scratch")); // 0%, not corrupted
  assert.equal(qualityRule(sword).quality, 20);
  assert.equal(qualityRule(sword).override, 20);

  const q29 = parseItem(load("siege-crossbow-0.3-suffixes")); // 29%
  assert.equal(qualityRule(q29).quality, 29);
  assert.equal(qualityRule(q29).override, undefined);

  const corrupted = parseItem(load("empyrean-scratch") + "--------\nCorrupted\n");
  assert.equal(qualityRule(corrupted).quality, 0);
  assert.equal(qualityRule(corrupted).override, undefined);
  assert.match(qualityRule(corrupted).note, /corrupted/);
});

test("rune picker cascades: click the 3rd lights 1-3, the 1st clears", () => {
  assert.equal(nextRuneCount(0, 2), 3);
  assert.equal(nextRuneCount(3, 4), 5);
  assert.equal(nextRuneCount(5, 4), 4); // clicking the highest lit rune removes it
  assert.equal(nextRuneCount(4, 0), 0); // first rune clears all
  assert.equal(nextRuneCount(0, 0), 1); // ...and selects one when none are lit
  assert.equal(nextRuneCount(4, 1), 2);
});

test("rune fill from a weapon: pDPS and %phys without its runes", () => {
  const fill = runeFillFromItem(parseItem(load("empyrean-scratch")));
  assert.ok(!("error" in fill));
  const [t] = fill.targets;
  assert.equal(t.id, "pdps");
  assert.equal(t.runePercent, 36);
  assert.equal(t.increased, 164);
  // At 20% quality without runes: (92+19)×2.64×1.2 = 351.6 -> 352, (124+25)×2.64×1.2 = 472.0 -> 472.
  assert.ok(Math.abs(t.total - ((352 + 472) / 2) * 1.2) < 1e-9);
});

test("rune fill from a trade-site copy: no Item Class line, no ranges, (fractured) suffix", () => {
  // Copied from the trade site: no "Item Class:", an extra item-type line, no roll ranges,
  // a "Bonded: ... (rune)" line and a price note. Ranges don't matter for the rune calculator.
  for (const text of [load("behemoth-scratch-trade"), load("behemoth-scratch-trade").replace(/\n/g, "\r\n")]) {
    const fill = runeFillFromItem(parseItem(text));
    assert.ok(!("error" in fill));
    assert.equal(fill.name, "Behemoth Scratch");
    const [t] = fill.targets;
    assert.equal(t.id, "pdps");
    assert.equal(t.runePercent, 36);
    assert.equal(t.increased, 168);
    // Base 92-124 + 18-31 at 168% and 20% quality: 354-498 -> 426 × 1.20.
    assert.ok(Math.abs(t.total - 426 * 1.2) < 1e-9);
  }
});
