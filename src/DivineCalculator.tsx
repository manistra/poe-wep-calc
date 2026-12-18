import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ParsedItem } from "./lib/types.ts";
import { ItemParseError, looksLikeItemText, parseItem } from "./lib/parseItem.ts";
import { withEstimatedRanges } from "./lib/tiers.ts";
import { TIER_DATA_PATCH } from "./lib/tierData.ts";
import { buildWeaponModel } from "./lib/weapon.ts";
import type { MetricDef } from "./lib/metrics.ts";
import {
  availableMetrics,
  conditionableVars,
  formatMetric,
  metricCurrent,
  metricOptions,
  metricRerolls,
  rollLabel,
} from "./lib/metrics.ts";
import type { RollCondition } from "./lib/odds.ts";
import { computeOdds, metricVars, probAtLeast, probGreater, probRollMeets } from "./lib/odds.ts";
import { formatCount, formatPct, formatRollValue } from "./lib/format.ts";
import { qualityRule } from "./lib/quality.ts";
import type { RecentItem } from "./lib/storage.ts";
import { clearRecent, loadRecent, saveRecent } from "./lib/storage.ts";
import PasteZone, { HowToCopy } from "./components/PasteZone.tsx";
import ItemTooltip from "./components/ItemTooltip.tsx";
import type { ConditionSummary, TargetMode } from "./components/AnalysisPanel.tsx";
import AnalysisPanel from "./components/AnalysisPanel.tsx";
import { ChevronIcon, DivineOrb, InfoIcon, WarningIcon } from "./components/icons.tsx";

const identity = (item: ParsedItem) => `${item.itemClass}|${item.name}|${item.baseType}`;

function defaultMetric(metrics: MetricDef[], model: ReturnType<typeof buildWeaponModel>): string | null {
  // Weapons: the biggest of pDPS / eDPS / cDPS that a divine can change.
  const candidates = metrics.filter((m) => ["pdps", "edps", "cdps"].includes(m.id) && metricRerolls(model, m));
  candidates.sort((a, b) => metricCurrent(model, b) - metricCurrent(model, a));
  // Armour: the defence with the most rerolled numbers (ties: the first shown).
  const defences = metrics
    .filter((m) => m.kind === "defence" && metricRerolls(model, m))
    .sort((a, b) => metricVars(model, metricOptions(b, true)).length - metricVars(model, metricOptions(a, true)).length);
  candidates.push(...defences);
  // No metric at all when a Divine Orb can't change any of them.
  return candidates[0]?.id ?? metrics.find((m) => metricRerolls(model, m))?.id ?? null;
}

/** The Divine Orb odds tab. `active` is false while another tab is showing. */
export default function DivineCalculator({ active }: { active: boolean }) {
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
      if (!active) return; // another tab is showing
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
  }, [loadText, active]);

  const item = useMemo(
    () => (parsed ? withEstimatedRanges(parsed, tierOverrides) : null),
    [parsed, tierOverrides],
  );
  // 20% quality below 20 on modifiable items (like the trade site), otherwise the item's own.
  const quality = item ? qualityRule(item) : null;
  const qualityOverride = quality?.override;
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
      model && metric
        ? computeOdds(model, metricOptions(metric, includeAttackSpeed))
        : null,
    [model, metric, includeAttackSpeed],
  );

  const conditionable = useMemo(
    () => (model ? conditionableVars(model, metric, includeAttackSpeed) : []),
    [model, metric, includeAttackSpeed],
  );
  const conditionableKeys = useMemo(() => new Set(conditionable.map((v) => v.key)), [conditionable]);

  // Conditions split in two: rolls that feed the DPS (attack speed while it's counted) are
  // counted together with the DPS; every other roll is independent, so its chance multiplies.
  const { conditionSummaries, speedSummaries, speedConditions } = useMemo(() => {
    const independent: ConditionSummary[] = [];
    const speed: ConditionSummary[] = [];
    const speedConds: Record<string, RollCondition> = {};
    if (!item) return { conditionSummaries: independent, speedSummaries: speed, speedConditions: speedConds };
    const inMetric = new Set(
      metric && model ? metricVars(model, metricOptions(metric, includeAttackSpeed)).map((v) => v.key) : [],
    );
    for (const v of conditionable) {
      const cond = conditions[v.key];
      if (!cond || !Number.isFinite(cond.value)) continue;
      const label = `${rollLabel(item, v)} ${cond.op === "atLeast" ? "≥" : "≤"} ${formatRollValue(cond.value, v.decimals)}`;
      const summary = { key: v.key, label, p: probRollMeets(v, cond) };
      if (inMetric.has(v.key)) {
        speed.push(summary);
        speedConds[v.key] = cond;
      } else {
        independent.push(summary);
      }
    }
    return { conditionSummaries: independent, speedSummaries: speed, speedConditions: speedConds };
  }, [item, model, metric, includeAttackSpeed, conditionable, conditions]);

  const speedOdds = useMemo(
    () =>
      model && metric && speedSummaries.length
        ? computeOdds(model, { ...metricOptions(metric, includeAttackSpeed), conditions: speedConditions })
        : null,
    [model, metric, includeAttackSpeed, speedSummaries, speedConditions],
  );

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

  // A concrete count for the explanation, e.g. "628 of 1,440 combinations".
  let howCount: string | null = null;
  if (odds && metric && odds.vars.length) {
    const custom = targetMode === "custom" && customTarget !== null && Number.isFinite(customTarget);
    const p = custom ? probAtLeast(odds.dist, customTarget!) : probGreater(odds.dist, odds.current);
    const hits = Math.round(p * odds.combinations);
    howCount = `For this item, the ${odds.vars.length} rolls behind ${metric.label} can land in ${formatCount(
      odds.combinations,
    )} equally likely ways. ${formatCount(hits)} of them ${
      custom ? `reach ${formatMetric(metric, customTarget!)}` : `beat your current ${formatMetric(metric, odds.current)}`
    }, so the chance is ${formatCount(hits)} ÷ ${formatCount(odds.combinations)} = ${formatPct(p)}.`;
  }

  const reset = () => {
    parsedRef.current = null;
    setParsed(null);
    setRaw("");
    setError(null);
  };

  return (
    <div className="w-full">
      {!item || !model ? (
        <main className="flex min-h-[calc(100vh-4rem)] items-center px-4 py-8">
          <PasteZone
            error={error}
            onText={(t, remember) => loadText(t, remember ? "paste" : "typed")}
            recent={recent}
            onClearRecent={() => setRecent(clearRecent())}
          />
        </main>
      ) : (
        <div className="mx-auto max-w-[1360px] px-4 pb-10 pt-2">
          <header className="mb-4 flex flex-wrap items-center gap-3">
            <button type="button" onClick={reset} className="flex items-center gap-2" title="Start over">
              <DivineOrb size={30} />
              <span className="font-display text-[19px] font-semibold tracking-wide text-gold-bright">Divine Odds</span>
            </button>
            <span className="hidden text-[12px] text-parch-faint md:inline">
              Press <span className="kbd">Ctrl</span> + <span className="kbd">V</span> anywhere to load another item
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
                <div className="mt-3 space-y-2.5 leading-relaxed">
                  <p>
                    <span className="font-semibold text-parch">It's not a simulation.</span> Nothing is clicked or
                    rolled at random. The app lists every result a Divine Orb can give and counts them, so the
                    percentages are exact.
                  </p>
                  <p>
                    <span className="font-semibold text-parch">What a Divine Orb does.</span> It rerolls every number
                    on the item's modifiers at once. Each value in a range is equally likely, and each number rolls on
                    its own (the two numbers in “Adds 19 to 25” are separate rolls). Runes, enchantments and
                    fractured modifiers don't change.
                  </p>
                  <p>
                    <span className="font-semibold text-parch">From rolls to the result.</span> Physical damage,
                    Armour, Evasion and Energy Shield are each (base + added) × (1 + increased %) × (1 + quality %),
                    rounded like the game. Elemental and chaos damage are simply added. DPS = average hit × attacks per
                    second. The base is worked out from your tooltip, so any weapon or armour piece works.
                  </p>
                  <p>
                    <span className="font-semibold text-parch">Counting.</span>{" "}
                    {howCount ?? "Every combination of the rolls that affect what you're improving is equally likely; the chance is the share of combinations that meet your goal."}{" "}
                    With millions of combinations the app adds the rolls up step by step instead of listing each one
                    (same answer, much faster).
                  </p>
                  <p>
                    <span className="font-semibold text-parch">Conditions.</span> Other modifiers roll independently,
                    so their chances are multiplied in. On weapons, attack speed changes the DPS itself, so an attack
                    speed condition is counted together with the DPS instead.
                  </p>
                  <p>
                    <span className="font-semibold text-parch">Divines needed.</span> With a chance of p per Divine
                    Orb you need 1 ÷ p of them on average. “90% sure” is how many it takes to hit the goal at least
                    once in 9 out of 10 tries.
                  </p>
                </div>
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
                qualityNote={quality?.note ?? null}
                targetMode={targetMode}
                onTargetMode={setTargetMode}
                customTarget={customTarget}
                onCustomTarget={setCustomTarget}
                conditions={conditionSummaries}
                speed={speedOdds ? { odds: speedOdds, conditions: speedSummaries } : null}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
