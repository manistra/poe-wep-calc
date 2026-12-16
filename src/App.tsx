import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import backgroundImage from "./assets/poe-bg.jpg";
import type { ParsedItem } from "./lib/types.ts";
import { ItemParseError, looksLikeItemText, parseItem } from "./lib/parseItem.ts";
import { withEstimatedRanges } from "./lib/tiers.ts";
import { TIER_DATA_PATCH } from "./lib/tierData.ts";
import { buildWeaponModel, dpsAt } from "./lib/weapon.ts";
import type { MetricDef } from "./lib/metrics.ts";
import { availableMetrics, conditionableVars, metricRerolls, rollLabel } from "./lib/metrics.ts";
import type { RollCondition } from "./lib/odds.ts";
import { computeOdds, probRollMeets } from "./lib/odds.ts";
import { formatRollValue } from "./lib/format.ts";
import type { RecentItem } from "./lib/storage.ts";
import { clearRecent, loadRecent, saveRecent } from "./lib/storage.ts";
import PasteZone, { HowToCopy } from "./components/PasteZone.tsx";
import ItemTooltip from "./components/ItemTooltip.tsx";
import type { ConditionSummary, TargetMode } from "./components/AnalysisPanel.tsx";
import AnalysisPanel from "./components/AnalysisPanel.tsx";
import { ChevronIcon, DivineOrb, InfoIcon, WarningIcon } from "./components/icons.tsx";

const identity = (item: ParsedItem) => `${item.itemClass}|${item.name}|${item.baseType}`;

function defaultMetric(metrics: MetricDef[], model: ReturnType<typeof buildWeaponModel>): string | null {
  const candidates = metrics.filter((m) => ["pdps", "edps", "cdps"].includes(m.id) && metricRerolls(model, m));
  candidates.sort((a, b) => dpsAt(model, b.types) - dpsAt(model, a.types));
  // No metric at all when a Divine Orb can't change any of them.
  return candidates[0]?.id ?? metrics.find((m) => metricRerolls(model, m))?.id ?? null;
}

export default function App() {
  const [raw, setRaw] = useState("");
  const [parsed, setParsed] = useState<ParsedItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [metricId, setMetricId] = useState<string | null>(null);
  const [includeAttackSpeed, setIncludeAttackSpeed] = useState(true);
  const [targetMode, setTargetMode] = useState<TargetMode>("better");
  const [customTarget, setCustomTarget] = useState<number | null>(null);
  const [conditions, setConditions] = useState<Record<string, RollCondition>>({});
  const [tierOverrides, setTierOverrides] = useState<Record<string, string>>({});
  const [craftedRerolls, setCraftedRerolls] = useState(true);
  const [tradeQuality, setTradeQuality] = useState(false);
  const [recent, setRecent] = useState<RecentItem[]>(loadRecent);
  const [showText, setShowText] = useState(false);
  const parsedRef = useRef<ParsedItem | null>(null);

  /** Parses pasted text. `source` decides how errors are shown and whether it's a new item. */
  const loadText = useCallback((text: string, source: "paste" | "typed" | "edit") => {
    if (source === "edit") setRaw(text);
    try {
      const item = parseItem(text);
      const prev = parsedRef.current;
      if (!prev || identity(prev) !== identity(item)) {
        // A different item: start fresh. Editing the same item keeps your choices.
        setMetricId(null);
        setIncludeAttackSpeed(true);
        setTargetMode("better");
        setCustomTarget(null);
        setConditions({});
        setTierOverrides({});
      }
      parsedRef.current = item;
      setParsed(item);
      setRaw(text);
      setError(null);
      setEditError(null);
      if (source === "paste") {
        setShowText(false);
        setRecent(saveRecent({ name: item.name, baseType: item.baseType, rarity: item.rarity, raw: text }));
      }
    } catch (e) {
      const message = e instanceof ItemParseError ? e.message : "Couldn't read this item text.";
      if (source === "edit") setEditError(message);
      else setError(message);
    }
  }, []);

  // Ctrl+V anywhere on the page loads an item.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const text = e.clipboardData?.getData("text") ?? "";
      if (!text.trim()) return;
      const inField = !!target?.closest("input, textarea, [contenteditable='true']");
      // Text boxes keep normal pasting, except that an item pasted into a small input
      // (e.g. the target box) still loads that item.
      if (inField && (target?.closest("textarea, [contenteditable='true']") || !looksLikeItemText(text))) return;
      e.preventDefault();
      if (looksLikeItemText(text)) loadText(text, "paste");
      else setError("That doesn't look like a Path of Exile item. Hover the item in game and press Ctrl+C.");
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [loadText]);

  const item = useMemo(
    () => (parsed ? withEstimatedRanges(parsed, tierOverrides) : null),
    [parsed, tierOverrides],
  );
  const modifiable = !!item && !item.corrupted && !item.sanctified && !item.mirrored && !item.unmodifiable;
  // The trade site shows pDPS at 20% quality for modifiable items below 20%.
  const canUseTradeQuality = modifiable && !!item && item.quality < 20 && !!item.weapon.damage.phys;
  const qualityOverride = canUseTradeQuality && tradeQuality ? 20 : undefined;
  const model = useMemo(
    () => (item ? buildWeaponModel(item, { craftedRerolls, qualityOverride }) : null),
    [item, craftedRerolls, qualityOverride],
  );
  const metrics = useMemo(() => (model ? availableMetrics(model) : []), [model]);
  const metric =
    metrics.find((m) => m.id === metricId) ??
    metrics.find((m) => m.id === (model ? defaultMetric(metrics, model) : null)) ??
    null;

  const odds = useMemo(
    () =>
      model && metric && model.isWeapon
        ? computeOdds(model, { types: metric.types, includeAttackSpeed })
        : null,
    [model, metric, includeAttackSpeed],
  );

  const conditionable = useMemo(
    () => (model ? conditionableVars(model, metric, includeAttackSpeed) : []),
    [model, metric, includeAttackSpeed],
  );
  const conditionableKeys = useMemo(() => new Set(conditionable.map((v) => v.key)), [conditionable]);

  const conditionSummaries: ConditionSummary[] = useMemo(() => {
    if (!item) return [];
    return conditionable
      .filter((v) => conditions[v.key] !== undefined && Number.isFinite(conditions[v.key].value))
      .map((v) => {
        const cond = conditions[v.key];
        const label = `${rollLabel(item, v)} ${cond.op === "atLeast" ? "≥" : "≤"} ${formatRollValue(cond.value, v.decimals)}`;
        return { key: v.key, label, p: probRollMeets(v, cond) };
      });
  }, [item, conditionable, conditions]);

  const notices: { tone: "warn" | "info"; text: React.ReactNode }[] = [];
  if (item && model) {
    const blocked = [
      item.corrupted && "corrupted",
      item.sanctified && "sanctified",
      item.mirrored && "mirrored",
      item.unmodifiable && "unmodifiable",
    ].filter(Boolean);
    if (blocked.length) {
      notices.push({
        tone: "warn",
        text: `This item is ${blocked.join(" and ")}, so Divine Orbs can't be used on it. The odds below are for reference only.`,
      });
    }
    if (item.mods.some((m) => m.lines.some((l) => l.tierGuess))) {
      notices.push({
        tone: "info",
        text: (
          <>
            This copy has no roll ranges (the older copy format), so ranges were estimated from the PoE 2{" "}
            {TIER_DATA_PATCH} tier tables (marked ≈). For exact results, copy the item again with{" "}
            <span className="kbd">Ctrl</span> + <span className="kbd">C</span> in the current game, which includes
            tiers and ranges.
          </>
        ),
      });
    }
    if (model.unknownRanges.length) {
      notices.push({
        tone: "warn",
        text: `This copy has no roll range for: ${model.unknownRanges.join("; ")}. ${
          item.rarity.toLowerCase() === "unique"
            ? "Unique modifiers have their own ranges, which aren't in the bundled tier tables, so these"
            : "These"
        } are treated as fixed. Copy the item again with Ctrl+C in the current game for exact results.`,
      });
    }
    if (model.scalesOtherMods) {
      notices.push({
        tone: "warn",
        text: "This item has a modifier that scales other modifiers' values. That scaling roll is held at its current value, so results are approximate.",
      });
    }
    for (const w of model.warnings) notices.push({ tone: "warn", text: w });
  }

  const reset = () => {
    parsedRef.current = null;
    setParsed(null);
    setRaw("");
    setError(null);
  };

  return (
    <div
      className="min-h-screen w-full bg-ink-950 bg-cover bg-fixed bg-center bg-no-repeat"
      style={{ backgroundImage: `linear-gradient(rgba(8,6,4,0.72), rgba(8,6,4,0.88)), url(${backgroundImage})` }}
    >
      {!item || !model ? (
        <main className="flex min-h-screen items-center px-4 py-10">
          <PasteZone
            error={error}
            onText={(t, remember) => loadText(t, remember ? "paste" : "typed")}
            recent={recent}
            onClearRecent={() => setRecent(clearRecent())}
          />
        </main>
      ) : (
        <div className="mx-auto max-w-[1360px] px-4 pb-10 pt-4">
          <header className="mb-4 flex flex-wrap items-center gap-3">
            <button type="button" onClick={reset} className="flex items-center gap-2" title="Start over">
              <DivineOrb size={30} />
              <span className="font-display text-[19px] font-semibold tracking-wide text-gold-bright">Divine Odds</span>
            </button>
            <span className="hidden text-[12px] text-parch-faint md:inline">
              Press <span className="kbd">Ctrl</span> + <span className="kbd">V</span> anywhere to load another weapon
            </span>
            <div className="ml-auto flex gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setShowText((s) => !s)}>
                {showText ? "Hide item text" : "Edit item text"}
              </button>
              <button type="button" className="btn btn-primary" onClick={reset}>
                New item
              </button>
            </div>
          </header>

          {error && (
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-[13px] text-bad">
              <WarningIcon /> {error}
            </div>
          )}

          {notices.length > 0 && (
            <div className="mb-4 space-y-2">
              {notices.map((n, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[12.5px] ${
                    n.tone === "warn"
                      ? "border-[#8a5a2b]/60 bg-[#3a2410]/70 text-[#f0c58f]"
                      : "border-ink-500 bg-ink-850/80 text-parch-dim"
                  }`}
                >
                  {n.tone === "warn" ? <WarningIcon className="mt-0.5 shrink-0" /> : <InfoIcon className="mt-0.5 shrink-0" />}
                  <div>{n.text}</div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
            <div className="min-w-0 space-y-4">
              <ItemTooltip
                key={identity(item)}
                item={item}
                model={model}
                metric={metric}
                includeAttackSpeed={includeAttackSpeed}
                onIncludeAttackSpeed={setIncludeAttackSpeed}
                conditionable={conditionableKeys}
                conditions={conditions}
                onTierOverride={(key, name) => setTierOverrides((prev) => ({ ...prev, [key]: name }))}
                craftedRerolls={craftedRerolls}
                onCraftedRerolls={setCraftedRerolls}
                onConditionChange={(key, value) =>
                  setConditions((prev) => {
                    const next = { ...prev };
                    if (value === null) delete next[key];
                    else next[key] = value;
                    return next;
                  })
                }
              />

              {showText && (
                <div className="panel p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="panel-title">Item text</h2>
                    <span className="text-[11px] text-parch-faint">Edit numbers to try what-ifs</span>
                  </div>
                  <textarea
                    value={raw}
                    onChange={(e) => loadText(e.target.value, "edit")}
                    spellCheck={false}
                    className="field h-72 w-full resize-y font-mono text-[12px] leading-relaxed"
                  />
                  {editError && <p className="mt-1 text-[12px] text-bad">{editError}</p>}
                </div>
              )}

              <details className="panel group p-4 text-[12.5px] text-parch-dim">
                <summary className="flex cursor-pointer list-none items-center justify-between">
                  <span className="panel-title">How the odds are worked out</span>
                  <ChevronIcon className="transition-transform group-open:rotate-180" />
                </summary>
                <ul className="mt-3 list-disc space-y-1.5 pl-4 leading-relaxed">
                  <li>
                    A Divine Orb rerolls the numbers on every implicit and explicit modifier at once. Each number lands
                    on any value in its range with equal chance.
                  </li>
                  <li>
                    The two numbers in “Adds X to Y” roll separately, and so do the two lines of a hybrid modifier.
                    Runes, soul cores, enchantments and fractured modifiers keep their values.
                  </li>
                  <li>
                    Physical damage = (base + added) × (1 + increased% from mods and runes) × (1 + quality%), rounded
                    like the tooltip. Elemental and chaos damage are added flat. DPS = average hit × attacks per second
                    (2 decimals, as shown in game and on the trade site). Chaos is never part of elemental DPS;
                    like the trade site, it counts towards total DPS (and has its own Chaos DPS option).
                  </li>
                  <li>
                    Base damage and attack speed are worked out from your tooltip, so any base type works. If the
                    rebuilt numbers don’t match the tooltip exactly, you’ll see a warning.
                  </li>
                  <li>
                    Every combination of rolls is counted exactly, so the percentages are not estimates. The only
                    exception is an old copy without ranges, where ranges come from the tier tables.
                  </li>
                  <li>
                    Turning attack speed off keeps it at its current value, so you compare damage per hit. Conditions on
                    other modifiers multiply in, because those numbers roll independently.
                  </li>
                </ul>
                <div className="mt-3 border-t border-ink-600 pt-3">
                  <HowToCopy compact />
                </div>
              </details>
            </div>

            <div className="min-w-0 lg:sticky lg:top-4">
              <AnalysisPanel
                model={model}
                metrics={metrics}
                metric={metric}
                onMetric={(id) => {
                  setMetricId(id);
                  setTargetMode("better");
                  setCustomTarget(null);
                }}
                odds={odds}
                includeAttackSpeed={includeAttackSpeed}
                quality={{
                  item: item.quality,
                  canUseTrade: canUseTradeQuality,
                  useTrade: tradeQuality,
                  onUseTrade: setTradeQuality,
                }}
                targetMode={targetMode}
                onTargetMode={setTargetMode}
                customTarget={customTarget}
                onCustomTarget={setCustomTarget}
                conditions={conditionSummaries}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
