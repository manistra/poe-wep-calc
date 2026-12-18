// Shared types for item parsing, the weapon model and the odds engine.

export type DamageType = "phys" | "fire" | "cold" | "lightning" | "chaos";

export const DAMAGE_TYPES: readonly DamageType[] = [
  "phys",
  "fire",
  "cold",
  "lightning",
  "chaos",
];

export const ELEMENTAL_TYPES: readonly DamageType[] = ["fire", "cold", "lightning"];

export const DAMAGE_TYPE_LABEL: Record<DamageType, string> = {
  phys: "Physical",
  fire: "Fire",
  cold: "Cold",
  lightning: "Lightning",
  chaos: "Chaos",
};

/** Defences shown on armour pieces, shields and foci. */
export type DefenceType = "armour" | "evasion" | "es" | "ward";

export const DEFENCE_TYPES: readonly DefenceType[] = ["armour", "evasion", "es", "ward"];

export const DEFENCE_LABEL: Record<DefenceType, string> = {
  armour: "Armour",
  evasion: "Evasion",
  es: "Energy Shield",
  ward: "Runic Ward",
};

/** The property line name for each defence, as the game prints it. */
export const DEFENCE_PROPERTY: Record<DefenceType, string> = {
  armour: "Armour",
  evasion: "Evasion Rating",
  es: "Energy Shield",
  ward: "Runic Ward",
};

/** What a single modifier line does, as far as weapon DPS or item defences are concerned. */
export type StatKind =
  | "flatDefence"
  | "incDefence"
  | "flatPhys"
  | "flatFire"
  | "flatCold"
  | "flatLightning"
  | "flatChaos"
  | "incPhys"
  | "attackSpeed"
  | "accuracy"
  | "critChance"
  | "other";

/** One number on a modifier line, e.g. the `19` in `Adds 19(13-20) to 25(23-34) ...`. */
export interface RollValue {
  value: number;
  /** Lowest possible roll, when known. */
  min?: number;
  /** Highest possible roll, when known. */
  max?: number;
  /** Number of decimals the value rolls with (0 for integers). */
  decimals: number;
  /** True when the range was looked up from the bundled tier table, not read from the item. */
  estimated?: boolean;
}

export interface ModLine {
  /** Line as pasted. */
  raw: string;
  /** Line with numbers replaced by `#`, e.g. `Adds # to # Physical Damage`. */
  template: string;
  values: RollValue[];
  stat: StatKind;
  /** For `flatDefence` / `incDefence` lines: the defences the number applies to. */
  defences?: DefenceType[];
  /** Set when the roll range was guessed from the tier table (plain Ctrl+C copies). */
  tierGuess?: TierGuess;
}

export interface TierGuess {
  tier: number;
  name: string;
  /** Every tier the numbers fit, most likely first (includes the chosen one). */
  options: { tier: number; name: string }[];
}

export type ModSource = "explicit" | "implicit" | "rune" | "enchant";

export type AffixType = "prefix" | "suffix" | "unique" | "implicit" | "rune" | "enchant" | "unknown";

export interface ItemMod {
  id: string;
  source: ModSource;
  affix: AffixType;
  name?: string;
  tier?: number;
  tags: string[];
  fractured: boolean;
  desecrated: boolean;
  crafted: boolean;
  /** An unrevealed desecrated modifier (`{ Prefix Modifier "Veiled" }`): no values yet. */
  unrevealed?: boolean;
  /**
   * Magnitude multiplier from a `— 60% Increased` header tag. The copied values are
   * unscaled; the item really has trunc(value × magnitude).
   */
  magnitude?: number;
  lines: ModLine[];
}

export interface WeaponProps {
  damage: Partial<Record<DamageType, [number, number]>>;
  aps?: number;
  crit?: number;
  reloadTime?: number;
}

export type ItemFormat = "advanced" | "simple";

export interface ParsedItem {
  raw: string;
  itemClass: string;
  rarity: string;
  name: string;
  baseType: string;
  quality: number;
  itemLevel?: number;
  corrupted: boolean;
  mirrored: boolean;
  unidentified: boolean;
  /** Sanctified items can't be modified further. */
  sanctified: boolean;
  unmodifiable: boolean;
  weapon: WeaponProps;
  /** Defence property lines (`Armour: 512`, `Evasion Rating: ...`, `Energy Shield: ...`). */
  defences: Partial<Record<DefenceType, number>>;
  /** `Block chance: 25%` on shields and bucklers. */
  block?: number;
  mods: ItemMod[];
  /** `advanced` when the paste carried `{ Prefix Modifier ... }` headers with roll ranges (Ctrl+Alt+C). */
  format: ItemFormat;
  sockets?: string;
  grantsSkills: string[];
  requirements?: string;
  warnings: string[];
}
