// Parses the text Path of Exile 2 puts on the clipboard when you copy an item.
//
// Since patch 0.5 plain Ctrl+C copies the *advanced* format: `{ Prefix Modifier ... }`
// headers plus `value(min-max)` roll ranges. Older copies (and chat links before 0.5.5)
// are the *simple* format: bare lines, with `(implicit)` / `(rune)` / `(fractured)` ...
// suffixes. Both are accepted.

import type {
  AffixType,
  DamageType,
  ItemMod,
  ModLine,
  ModSource,
  ParsedItem,
  RollValue,
  StatKind,
  DefenceType,
} from "./types.ts";
import { ELEMENTAL_TYPES } from "./types.ts";

export class ItemParseError extends Error {}

const SEPARATOR = /^-{3,}$/;

/**
 * A number on a modifier line, optionally followed by its roll range:
 * `19`, `19(13-20)`, `13(15-10)` (reduced stats list the range backwards),
 * `-10(-15--5)`, `1.5(1.01-1.5)`, and `4(3)` (a sanctified value with a fixed range).
 */
const NUMBER_RE =
  /(?<![\w.])(-?\d+(?:\.\d+)?)(?:\((-?\d+(?:\.\d+)?)(?:-(-?\d+(?:\.\d+)?))?\))?/g;

/** Trailing markers the game appends to lines, e.g. `(rune)`, `(augmented)`. */
const MARKER_RE =
  /\s*\((rune|implicit|enchant|enchanted|crafted|fractured|desecrated|augmented|unmet|veiled|mutated|sanctified)\)\s*$/i;

/** Lines like `Strikes deal Splash Damage — Unscalable Value`. */
const UNSCALABLE_RE = /\s+[—–]\s+Unscalable Value\s*$/i;

/** Whole-line status flags. */
const FLAG_LINES: Record<
  string,
  keyof Pick<ParsedItem, "corrupted" | "mirrored" | "unidentified" | "sanctified" | "unmodifiable"> | null
> = {
  corrupted: "corrupted",
  "twice corrupted": "corrupted",
  mirrored: "mirrored",
  unidentified: "unidentified",
  sanctified: "sanctified",
  unmodifiable: "unmodifiable",
  "fractured item": null,
  "synthesised item": null,
  split: null,
};

const STAT_PATTERNS: { re: RegExp; stat: StatKind }[] = [
  { re: /^Adds # to # Physical Damage$/i, stat: "flatPhys" },
  { re: /^Adds # to # Fire Damage$/i, stat: "flatFire" },
  { re: /^Adds # to # Cold Damage$/i, stat: "flatCold" },
  { re: /^Adds # to # Lightning Damage$/i, stat: "flatLightning" },
  { re: /^Adds # to # Chaos Damage$/i, stat: "flatChaos" },
  { re: /^#% (increased|reduced) Physical Damage$/i, stat: "incPhys" },
  { re: /^#% (increased|reduced) Attack Speed$/i, stat: "attackSpeed" },
  { re: /^\+?# to Accuracy Rating$/i, stat: "accuracy" },
  { re: /^\+?#% to Critical (Hit|Strike) Chance$/i, stat: "critChance" },
];

export const FLAT_STAT_TYPE: Partial<Record<StatKind, DamageType>> = {
  flatPhys: "phys",
  flatFire: "fire",
  flatCold: "cold",
  flatLightning: "lightning",
  flatChaos: "chaos",
};

function decimalsOf(s: string | undefined): number {
  if (!s) return 0;
  const dot = s.indexOf(".");
  return dot === -1 ? 0 : s.length - dot - 1;
}

/** `1,043` -> `1043` (the game uses thousands separators on big numbers). */
const stripThousands = (s: string) => s.replace(/(\d),(?=\d{3}(?!\d))/g, "$1");

export function classifyTemplate(template: string): StatKind {
  for (const { re, stat } of STAT_PATTERNS) if (re.test(template)) return stat;
  if (defenceTargets(template)) return defenceTargets(template)!.kind;
  return "other";
}

const DEFENCE_NAMES: Record<string, DefenceType> = {
  armour: "armour",
  evasion: "evasion",
  "evasion rating": "evasion",
  "energy shield": "es",
  "runic ward": "ward",
};

/**
 * Local defence modifiers on armour items, e.g. `+# to Armour`, `+# to maximum Energy Shield`,
 * `#% increased Armour`, `#% increased Armour and Evasion`,
 * `#% increased Armour, Evasion and Energy Shield` (runes).
 * (On jewellery the same words are global; the model only uses defences the item shows.)
 */
export function defenceTargets(template: string): { kind: "flatDefence" | "incDefence"; defences: DefenceType[] } | null {
  const flat = /^\+?# to (?:maximum )?(Armour|Evasion Rating|Energy Shield|Runic Ward)$/i.exec(template);
  if (flat) {
    const t = DEFENCE_NAMES[flat[1].toLowerCase()];
    // Energy Shield and Runic Ward always say "maximum"; Armour and Evasion never do.
    const needsMaximum = t === "es" || t === "ward";
    if (needsMaximum !== /maximum/i.test(template)) return null;
    return { kind: "flatDefence", defences: [t] };
  }
  const inc = /^#% (?:increased|reduced) (.+)$/i.exec(template);
  if (inc) {
    const parts = inc[1].split(/,\s*|\s+and\s+/i).map((p) => p.trim().toLowerCase());
    const defences = parts.map((p) => DEFENCE_NAMES[p]);
    if (defences.length && defences.every(Boolean)) {
      return { kind: "incDefence", defences: [...new Set(defences)] };
    }
  }
  return null;
}

export function stripMarkers(line: string): { text: string; markers: string[] } {
  const markers: string[] = [];
  let text = line.replace(UNSCALABLE_RE, "");
  for (;;) {
    const m = MARKER_RE.exec(text);
    if (!m) break;
    markers.push(m[1].toLowerCase());
    text = text.slice(0, m.index).replace(UNSCALABLE_RE, "");
  }
  return { text: text.trim(), markers };
}

/**
 * Stats the game stores in hundredths. Their text drops trailing zeros (`9.6(9-9.9)`,
 * even `8(8-10)`), so the roll step can't be read from the digits shown.
 */
const HUNDREDTHS_TEMPLATES = [
  /^Leeches #% of .+ as (Life|Mana)$/i,
  /^\+?#% to Critical (Hit|Strike) Chance$/i,
];

export function parseModLine(raw: string): ModLine {
  const { text } = stripMarkers(stripThousands(raw));
  const values: RollValue[] = [];
  const template = text.replace(NUMBER_RE, (_m, v: string, lo?: string, hi?: string) => {
    const value = parseFloat(v);
    const decimals = Math.max(decimalsOf(v), decimalsOf(lo), decimalsOf(hi));
    if (lo !== undefined) {
      const a = parseFloat(lo);
      const b = hi !== undefined ? parseFloat(hi) : a;
      values.push({ value, min: Math.min(a, b), max: Math.max(a, b), decimals });
    } else {
      values.push({ value, decimals });
    }
    return "#";
  });
  // Any decimal on the line (or a known hundredths stat) means every number on it rolls in 0.01 steps.
  if (values.some((v) => v.decimals > 0) || HUNDREDTHS_TEMPLATES.some((re) => re.test(template))) {
    for (const v of values) v.decimals = Math.max(2, v.decimals);
  }
  const stat = classifyTemplate(template);
  const defences = stat === "flatDefence" || stat === "incDefence" ? defenceTargets(template)!.defences : undefined;
  return { raw, template, values, stat, ...(defences ? { defences } : {}) };
}

interface HeaderInfo {
  source: ModSource;
  affix: AffixType;
  name?: string;
  tier?: number;
  tags: string[];
  fractured: boolean;
  desecrated: boolean;
  crafted: boolean;
  unrevealed?: boolean;
  magnitude?: number;
}

/** Parses `{ Desecrated Prefix Modifier "Ulaman's" (Tier: 1) — Damage, Attack }`. */
export function parseModHeader(line: string): HeaderInfo | null {
  const m = /^\{\s*(.*?)\s*\}$/.exec(line);
  if (!m) return null;
  const content = m[1];
  if (!/modifier/i.test(content)) return null;

  // Everything after the first dash is tags, plus optional `— 60% Increased`. Most copies use
  // an em dash; some 1.0 copies use a plain " - ".
  const parts = content.split(/\s[—–-]\s/);
  const head = parts[0];
  let magnitude: number | undefined;
  const tags: string[] = [];
  for (const part of parts.slice(1)) {
    const scale = /^(\d+(?:\.\d+)?)% Increased$/i.exec(part.trim());
    if (scale) {
      magnitude = 1 + parseFloat(scale[1]) / 100;
      continue;
    }
    tags.push(
      ...part
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    );
  }
  const headLower = head.toLowerCase();

  let affix: AffixType = "unknown";
  let source: ModSource = "explicit";
  if (headLower.includes("prefix")) affix = "prefix";
  else if (headLower.includes("suffix")) affix = "suffix";
  else if (headLower.includes("unique")) affix = "unique";
  else if (headLower.includes("implicit")) {
    affix = "implicit";
    source = "implicit";
  } else if (headLower.includes("rune") || headLower.includes("socket")) {
    affix = "rune";
    source = "rune";
  } else if (headLower.includes("enchant")) {
    affix = "enchant";
    source = "enchant";
  }

  const name = /"([^"]+)"/.exec(head)?.[1];
  const tierMatch = /\((?:Tier|Rank):\s*(\d+)\)/i.exec(head);
  return {
    source,
    affix,
    name,
    tier: tierMatch ? parseInt(tierMatch[1], 10) : undefined,
    tags,
    fractured: headLower.includes("fractured"),
    desecrated: headLower.includes("desecrated"),
    crafted: headLower.includes("crafted"),
    unrevealed: name === "Veiled",
    magnitude,
  };
}

function isReminderText(line: string): boolean {
  return line.startsWith("(") && line.endsWith(")");
}

/** `Key: value` lines are item properties (Armour, Spirit, Level ...), never modifiers. */
function isPropertyLine(line: string): boolean {
  return /^[A-Z][A-Za-z' ()]{1,40}:\s/.test(line);
}

/** Every `a-b` range on a property line, with the `(fire)`-style tag that follows it. */
function parseRanges(s: string): { range: [number, number]; tag?: string }[] {
  const out: { range: [number, number]; tag?: string }[] = [];
  for (const m of stripThousands(s).matchAll(/(\d+)\s*-\s*(\d+)(?:\s*\((\w+)\))?/g)) {
    out.push({ range: [parseInt(m[1], 10), parseInt(m[2], 10)], tag: m[3]?.toLowerCase() });
  }
  return out;
}

export function looksLikeItemText(text: string): boolean {
  return /^\s*(Item Class|Rarity):/m.test(text);
}

export function parseItem(text: string): ParsedItem {
  const lines = text.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim());
  const sections: string[][] = [];
  let current: string[] = [];
  for (const line of lines) {
    if (SEPARATOR.test(line)) {
      if (current.length) sections.push(current);
      current = [];
    } else if (line) {
      current.push(line);
    }
  }
  if (current.length) sections.push(current);

  if (!sections.length || !sections[0].some((l) => /^(Item Class|Rarity):/.test(l))) {
    throw new ItemParseError(
      "This doesn't look like a Path of Exile item. Hover an item in game, press Ctrl+C, then paste here.",
    );
  }

  const item: ParsedItem = {
    raw: text,
    itemClass: "",
    rarity: "",
    name: "",
    baseType: "",
    quality: 0,
    corrupted: false,
    mirrored: false,
    unidentified: false,
    sanctified: false,
    unmodifiable: false,
    weapon: { damage: {} },
    defences: {},
    mods: [],
    format: "simple",
    grantsSkills: [],
    warnings: [],
  };

  const nameLines: string[] = [];
  for (const line of sections[0]) {
    const cls = /^Item Class:\s*(.+)$/.exec(line);
    const rarity = /^Rarity:\s*(.+)$/.exec(line);
    if (cls) item.itemClass = cls[1].trim();
    else if (rarity) item.rarity = rarity[1].trim();
    else nameLines.push(line);
  }
  item.name = nameLines[0] ?? "";
  item.baseType = nameLines[1] ?? nameLines[0] ?? "";

  let modCounter = 0;
  const newMod = (info: Omit<ItemMod, "id" | "lines">): ItemMod => {
    const mod: ItemMod = { id: `m${modCounter++}`, lines: [], ...info };
    item.mods.push(mod);
    return mod;
  };

  // Lines that may be explicit modifiers in a simple copy, grouped per section.
  const plainCandidates: { section: number; line: string }[] = [];
  let pendingElemental: { range: [number, number]; tag?: string }[] | null = null;
  let sawHeader = false;

  sections.slice(1).forEach((section, sectionIndex) => {
    let block: ItemMod | null = null;
    for (const line of section) {
      const header = parseModHeader(line);
      if (header) {
        sawHeader = true;
        block = newMod(header);
        continue;
      }
      if (block) {
        if (isReminderText(line)) continue;
        // 0.3-era copies mark fractured / desecrated on the line instead of the header.
        const { markers } = stripMarkers(line);
        if (markers.includes("fractured")) block.fractured = true;
        if (markers.includes("desecrated")) block.desecrated = true;
        if (markers.includes("crafted")) block.crafted = true;
        if (block.unrevealed) continue; // `Desecrated Prefix` placeholder line
        block.lines.push(parseModLine(line));
        continue;
      }

      let m: RegExpExecArray | null;
      if ((m = /^Quality(?: \([^)]*\))?:\s*\+?(\d+)%/.exec(line))) {
        item.quality = parseInt(m[1], 10);
      } else if ((m = /^(Physical|Fire|Cold|Lightning|Chaos) Damage:\s*(.+)$/.exec(line))) {
        const range = parseRanges(m[2])[0]?.range;
        const type = (m[1] === "Physical" ? "phys" : m[1].toLowerCase()) as DamageType;
        if (range) item.weapon.damage[type] = range;
      } else if ((m = /^Elemental Damage:\s*(.+)$/.exec(line))) {
        pendingElemental = parseRanges(m[1]);
      } else if ((m = /^(Armour|Evasion Rating|Energy Shield|Runic Ward):\s*([\d,]+)/.exec(line))) {
        item.defences[DEFENCE_NAMES[m[1].toLowerCase()]] = parseInt(stripThousands(m[2]), 10);
      } else if ((m = /^Block chance:\s*([\d.]+)%/i.exec(line))) {
        item.block = parseFloat(m[1]);
      } else if ((m = /^Critical (?:Hit|Strike) Chance:\s*([\d.]+)%/.exec(line))) {
        item.weapon.crit = parseFloat(m[1]);
      } else if ((m = /^Attacks per Second:\s*([\d.]+)/.exec(line))) {
        item.weapon.aps = parseFloat(m[1]);
      } else if ((m = /^Reload Time:\s*([\d.]+)/.exec(line))) {
        item.weapon.reloadTime = parseFloat(m[1]);
      } else if ((m = /^Item Level:\s*(\d+)/.exec(line))) {
        item.itemLevel = parseInt(m[1], 10);
      } else if ((m = /^Sockets:\s*(.*)$/.exec(line))) {
        item.sockets = m[1].trim();
      } else if ((m = /^Requires:?\s*(.*)$/.exec(line))) {
        item.requirements = m[1].replace(/\s*\((unmet|augmented)\)/g, "").trim();
      } else if ((m = /^Grants Skill:\s*(.+)$/.exec(line))) {
        item.grantsSkills.push(m[1].trim());
      } else if (line.toLowerCase() in FLAG_LINES) {
        const flag = FLAG_LINES[line.toLowerCase()];
        if (flag) item[flag] = true;
      } else if (/^Note:/.test(line) || line === "Requirements:" || isPropertyLine(line)) {
        // Price notes and other properties (Armour, Spirit, Level, Str ...) are not modifiers.
      } else {
        const { markers } = stripMarkers(line);
        const source: ModSource | null = markers.includes("rune")
          ? "rune"
          : markers.includes("implicit")
            ? "implicit"
            : markers.includes("enchant") || markers.includes("enchanted")
              ? "enchant"
              : null;
        if (source) {
          const mod = newMod({
            source,
            affix: source,
            tags: [],
            fractured: false,
            desecrated: false,
            crafted: false,
          });
          mod.lines.push(parseModLine(line));
        } else {
          plainCandidates.push({ section: sectionIndex, line });
        }
      }
    }
  });

  if (sawHeader) {
    // Unheaded leftover lines in an advanced copy are flavour text.
    item.format = "advanced";
  } else {
    // Simple copy: unmarked lines are explicit modifiers, one per line. Skip a trailing
    // number-free section on uniques - that's flavour text.
    const bySection = new Map<number, string[]>();
    for (const { section, line } of plainCandidates) {
      const list = bySection.get(section) ?? [];
      list.push(line);
      bySection.set(section, list);
    }
    const sectionIds = [...bySection.keys()];
    sectionIds.forEach((sid, idx) => {
      const sectionLines = bySection.get(sid)!;
      const isFlavour =
        item.rarity.toLowerCase() === "unique" &&
        idx === sectionIds.length - 1 &&
        idx > 0 &&
        sectionLines.every((l) => !/\d/.test(l));
      if (isFlavour) return;
      for (const line of sectionLines) {
        const { markers } = stripMarkers(line);
        const mod = newMod({
          source: "explicit",
          affix: item.rarity.toLowerCase() === "unique" ? "unique" : "unknown",
          tags: [],
          fractured: markers.includes("fractured"),
          desecrated: markers.includes("desecrated"),
          crafted: markers.includes("crafted"),
        });
        mod.lines.push(parseModLine(line));
      }
    });
  }

  // Keep unrevealed mods (shown as such); drop other header blocks without lines.
  item.mods = item.mods.filter((m) => m.lines.length > 0 || m.unrevealed);

  // A combined line lists two or more elements: `27-36 (fire), 9-13 (cold), 5-82 (lightning)`.
  const elemental = pendingElemental as { range: [number, number]; tag?: string }[] | null;
  if (elemental && elemental.length) {
    const untagged = elemental.filter((e) => !e.tag || !ELEMENTAL_TYPES.includes(e.tag as DamageType));
    if (untagged.length) {
      // Very old copies tagged every range `(augmented)`; fall back to the elements that have mods.
      const present = ELEMENTAL_TYPES.filter((t) =>
        item.mods.some((mod) => mod.lines.some((l) => FLAT_STAT_TYPE[l.stat] === t)),
      );
      const order = present.length === elemental.length ? present : ELEMENTAL_TYPES;
      if (present.length !== elemental.length) {
        item.warnings.push(
          "Couldn't tell which element each Elemental Damage range belongs to; assumed Fire, Cold, Lightning order.",
        );
      }
      elemental.forEach((e, i) => {
        if (order[i]) item.weapon.damage[order[i]] = e.range;
      });
    } else {
      for (const e of elemental) item.weapon.damage[e.tag as DamageType] = e.range;
    }
  }

  return item;
}
