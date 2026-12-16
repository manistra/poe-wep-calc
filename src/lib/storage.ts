// Recently pasted items, kept in this browser only.

export interface RecentItem {
  id: string;
  name: string;
  baseType: string;
  rarity: string;
  raw: string;
  savedAt: number;
}

const KEY = "divineOdds.recentItems.v1";
const MAX = 8;

export function loadRecent(): RecentItem[] {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function saveRecent(entry: Omit<RecentItem, "id" | "savedAt">): RecentItem[] {
  // The same weapon pasted again (e.g. after a Divine Orb) replaces its older entry.
  const same = (r: RecentItem) => r.name === entry.name && r.baseType === entry.baseType;
  const list = loadRecent().filter((r) => !same(r) && r.raw.trim() !== entry.raw.trim());
  const next = [{ ...entry, id: String(Date.now()), savedAt: Date.now() }, ...list].slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage can be unavailable (private mode); the list just won't persist.
  }
  return next;
}

export function clearRecent(): RecentItem[] {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  return [];
}
