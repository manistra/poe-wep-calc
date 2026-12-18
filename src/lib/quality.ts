// Which quality the calculations use, following the trade site:
// - below 20% on an item that can still be modified: calculated at 20%
// - 20% or more: the item's own quality
// - below 20% on a corrupted (or otherwise unmodifiable) item: the item's own quality, even 0%

import type { ParsedItem } from "./types.ts";

export interface QualityRule {
  /** Quality the calculations use. */
  quality: number;
  /** Set when the calculations use a different quality from the item's. */
  override?: number;
  /** One-line explanation for the user. */
  note: string;
}

export function isModifiable(item: ParsedItem): boolean {
  return !item.corrupted && !item.sanctified && !item.mirrored && !item.unmodifiable;
}

export function qualityRule(item: ParsedItem): QualityRule {
  const q = item.quality;
  if (q >= 20) return { quality: q, note: `Calculated at this item's ${q}% quality.` };
  if (isModifiable(item)) {
    return {
      quality: 20,
      override: 20,
      note: `Calculated at 20% quality, like the trade site (this item has ${q}%).`,
    };
  }
  const why = item.corrupted
    ? "corrupted"
    : item.sanctified
      ? "sanctified"
      : item.mirrored
        ? "mirrored"
        : "unmodifiable";
  return {
    quality: q,
    note: `Calculated at this item's ${q}% quality: it's ${why}, so its quality can't be raised.`,
  };
}
