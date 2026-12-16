export function formatDps(x: number): string {
  return x.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function formatNumber(x: number, decimals = 0): string {
  return x.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Percentages that stay readable from 99.9% down to 0.0001%. */
export function formatPct(p: number): string {
  if (p <= 0) return "0%";
  if (p >= 1) return "100%";
  const pct = p * 100;
  if (pct >= 99.95) return ">99.9%";
  if (pct >= 10) return `${pct.toFixed(1)}%`;
  if (pct >= 1) return `${pct.toFixed(2)}%`;
  if (pct >= 0.01) return `${pct.toFixed(3)}%`;
  return `${pct.toPrecision(2)}%`;
}

/** `1 in 37` style odds. */
export function formatOneIn(p: number): string {
  if (p <= 0) return "never";
  if (p >= 1) return "every time";
  const n = 1 / p;
  if (n < 10) return `1 in ${n.toFixed(1)}`;
  return `1 in ${formatNumber(Math.round(n))}`;
}

export function formatCount(n: number): string {
  if (!Number.isFinite(n)) return "∞";
  return formatNumber(n);
}

export function formatSigned(x: number, decimals = 1): string {
  const s = formatNumber(Math.abs(x), decimals);
  if (Math.abs(x) < 0.5 * 10 ** -decimals) return `±${formatNumber(0, decimals)}`;
  return x > 0 ? `+${s}` : `−${s}`;
}

/** A rolled number as the game shows it: `9.6`, `7.59`, `164` (no trailing zeros). */
export function formatRollValue(x: number, decimals: number): string {
  return decimals ? String(Number(x.toFixed(decimals))) : String(x);
}
