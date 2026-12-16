// Fills in roll ranges for older item copies (before patch 0.5 plain Ctrl+C had no
// ranges) by looking the rolled numbers up in the bundled PoE 2 tier tables.

import type { ModLine, ParsedItem, StatKind } from "./types.ts";
import type { FlatTier, RangeTier, TierTables } from "./tierData.ts";
import { TIER_GROUPS } from "./tierData.ts";

export function tierTablesFor(itemClass: string): TierTables | null {
  for (const group of Object.values(TIER_GROUPS)) {
    if (group.itemClasses.includes(itemClass)) return group.tables;
  }
  return null;
}

const FLAT_TABLE: Partial<Record<StatKind, keyof TierTables>> = {
  flatPhys: "flatPhys",
  flatFire: "flatFire",
  flatCold: "flatCold",
  flatLightning: "flatLightning",
};

const inRange = (v: number, [lo, hi]: [number, number]) => v >= lo && v <= hi;
const width = ([lo, hi]: [number, number]) => hi - lo + 1;

interface Candidate {
  tier: number;
  name: string;
  ranges: [number, number][];
  /** Chance of rolling exactly these numbers on this tier (all tiers weigh the same). */
  likelihood: number;
  /** True for the hybrid %phys + accuracy prefix (an item can have only one). */
  hybrid?: boolean;
}

/** Key for overriding the guessed tier of one modifier line. */
export const tierKey = (modId: string, lineIndex: number) => `${modId}:${lineIndex}`;

function pick(line: ModLine, candidates: Candidate[], override?: string): { line: ModLine; chosen?: Candidate } {
  if (!candidates.length) return { line };
  const sorted = [...candidates].sort((a, b) => b.likelihood - a.likelihood || a.tier - b.tier);
  const best = sorted.find((c) => c.name === override) ?? sorted[0];
  return {
    chosen: best,
    line: {
      ...line,
      values: line.values.map((v, i) =>
        best.ranges[i] ? { ...v, min: best.ranges[i][0], max: best.ranges[i][1], estimated: true } : v,
      ),
      tierGuess: {
        tier: best.tier,
        name: best.name,
        options: sorted.map((c) => ({ tier: c.tier, name: c.name })),
      },
    },
  };
}

interface GuessContext {
  tables: TierTables;
  itemLevel: number;
  /** Explicit accuracy values on the item (any could belong to a hybrid prefix). */
  accuracy: number[];
  /** Set once a %phys line has been explained by the hybrid prefix. */
  hybridTaken: boolean;
}

function guessLine(line: ModLine, ctx: GuessContext, override?: string): { line: ModLine; chosen?: Candidate } {
  if (line.values.some((v) => v.min !== undefined)) return { line };
  const [a, b] = line.values.map((v) => v.value);
  const allowed = <T extends { ilvl: number }>(t: T) => t.ilvl <= ctx.itemLevel;
  const { tables } = ctx;

  const flatKey = FLAT_TABLE[line.stat];
  if (flatKey && line.values.length >= 2) {
    const rows = (tables[flatKey] as FlatTier[]).filter(allowed);
    return pick(
      line,
      rows
        .filter((t) => inRange(a, t.min) && inRange(b, t.max))
        .map((t) => ({
          tier: t.tier,
          name: t.name,
          ranges: [t.min, t.max],
          likelihood: 1 / (width(t.min) * width(t.max)),
        })),
      override,
    );
  }

  if (line.stat === "incPhys" && !/reduced/i.test(line.template)) {
    const single = tables.incPhys.filter(allowed).filter((t) => inRange(a, t.range));
    // The hybrid prefix also explains an accuracy line, so its accuracy must fit too.
    // (A plain copy may sum several accuracy mods into one line: it can only be higher.)
    const hybrid = ctx.hybridTaken
      ? []
      : tables.hybridPhysAcc
          .filter(allowed)
          .filter((t) => inRange(a, t.incPhys) && ctx.accuracy.some((acc) => acc >= t.accuracy[0]));
    return pick(
      line,
      [
        ...single.map((t) => ({ tier: t.tier, name: t.name, ranges: [t.range], likelihood: 1 / width(t.range) })),
        ...hybrid.map((t) => ({
          tier: t.tier,
          name: t.name,
          ranges: [t.incPhys],
          likelihood:
            (1 / width(t.incPhys)) *
            (ctx.accuracy.some((acc) => inRange(acc, t.accuracy)) ? 1 : 0.5),
          hybrid: true,
        })),
      ],
      override,
    );
  }

  if (line.stat === "attackSpeed" && !/reduced/i.test(line.template)) {
    return pick(
      line,
      tables.attackSpeed
        .filter(allowed)
        .filter((t: RangeTier) => inRange(a, t.range))
        .map((t) => ({ tier: t.tier, name: t.name, ranges: [t.range], likelihood: 1 / width(t.range) })),
      override,
    );
  }

  return { line };
}

/**
 * For copies without roll ranges, returns a copy of the item with ranges guessed for the
 * DPS modifiers of rare and magic items. `overrides` picks a different tier for a line
 * (see `tierKey`). Unique modifiers have their own ranges, so they are left alone.
 * Copies that include ranges are returned unchanged.
 */
export function withEstimatedRanges(item: ParsedItem, overrides: Record<string, string> = {}): ParsedItem {
  if (item.format === "advanced" || item.rarity.toLowerCase() === "unique") return item;
  const tables = tierTablesFor(item.itemClass);
  if (!tables) return item;
  const ctx: GuessContext = {
    tables,
    itemLevel: item.itemLevel ?? 100,
    accuracy: item.mods
      .filter((m) => m.source === "explicit")
      .flatMap((m) => m.lines.filter((l) => l.stat === "accuracy").map((l) => l.values[0]?.value ?? 0)),
    hybridTaken: false,
  };
  return {
    ...item,
    mods: item.mods.map((mod) => {
      if (mod.source !== "explicit" || mod.fractured || mod.affix === "unique") return mod;
      return {
        ...mod,
        lines: mod.lines.map((l, i) => {
          const { line, chosen } = guessLine(l, ctx, overrides[tierKey(mod.id, i)]);
          if (chosen?.hybrid) ctx.hybridTaken = true;
          return line;
        }),
      };
    }),
  };
}
