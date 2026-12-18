// Which quality the calculations use, following the trade site (checked against live
// 1.0 listings for weapons and armour):
// - below 20% and not corrupted: calculated at 20%
// - 20% or more: the item's own quality
// - below 20% on a corrupted item: the item's own quality, even 0%

import type { ParsedItem } from "./types.ts";

export interface QualityRule {
  /** Quality the calculations use. */
  quality: number;
  /** Set when the calculations use a different quality from the item's. */
  override?: number;
  /** One-line explanation for the user. */
  note: string;
}

export function qualityRule(item: ParsedItem): QualityRule {
  const q = item.quality;
  if (q >= 20) return { quality: q, note: `Calculated at this item's ${q}% quality.` };
  if (!item.corrupted) {
    return {
      quality: 20,
      override: 20,
      note: `Calculated at 20% quality, like the trade site (this item has ${q}%).`,
    };
  }
  return {
    quality: q,
    note: `Calculated at this item's ${q}% quality: it's corrupted, so its quality can't be raised.`,
  };
}
