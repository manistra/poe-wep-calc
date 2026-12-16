import type { MetricDef } from "../lib/metrics.ts";
import { metricRerolls } from "../lib/metrics.ts";
import type { Distribution, OddsResult } from "../lib/odds.ts";
import { divinesForConfidence, probAtLeast, probGreater, probLess, quantile } from "../lib/odds.ts";
import type { WeaponModel } from "../lib/weapon.ts";
import { dpsAt } from "../lib/weapon.ts";
import { formatCount, formatDps, formatOneIn, formatPct, formatSigned } from "../lib/format.ts";
import DistributionChart from "./DistributionChart.tsx";
import { DivineOrb } from "./icons.tsx";

export type TargetMode = "better" | "custom";

export interface ConditionSummary {
  key: string;
  label: string;
  p: number;
}

export interface QualitySetting {
  /** The item's own quality. */
  item: number;
  /** True when the trade site would show this item's pDPS at 20% quality. */
  canUseTrade: boolean;
  useTrade: boolean;
  onUseTrade: (value: boolean) => void;
}

interface Props {
  model: WeaponModel;
  metrics: MetricDef[];
  metric: MetricDef | null;
  onMetric: (id: string) => void;
  odds: OddsResult | null;
  includeAttackSpeed: boolean;
  targetMode: TargetMode;
  onTargetMode: (mode: TargetMode) => void;
  customTarget: number | null;
  onCustomTarget: (value: number | null) => void;
  /** Independent conditions (rolls outside the DPS): their chances multiply in. */
  conditions: ConditionSummary[];
  /** Conditions on attack speed while it's counted: the DPS odds given those conditions. */
  speed: SpeedConditions | null;
  quality: QualitySetting;
}

export interface SpeedConditions {
  /** DPS distribution given the conditions; `conditionMass` is their chance. */
  odds: OddsResult;
  conditions: ConditionSummary[];
}

function QualityToggle({ quality }: { quality: QualitySetting }) {
  if (!quality.canUseTrade) return null;
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px] text-parch-dim">
      <span>Physical damage at</span>
      <div className="inline-grid grid-cols-2 gap-0.5 rounded-md border border-ink-600 bg-ink-950/60 p-0.5">
        {(
          [
            [false, `${quality.item}% quality (tooltip)`],
            [true, "20% quality (trade site)"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={label}
            type="button"
            aria-pressed={quality.useTrade === value}
            onClick={() => quality.onUseTrade(value)}
            className={`rounded px-2 py-0.5 text-[11.5px] font-medium ${
              quality.useTrade === value ? "bg-ink-700 text-gold-bright" : "text-parch-faint hover:text-parch"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <span
        className="cursor-help text-parch-faint"
        title="The trade site calculates pDPS as if the weapon had 20% quality when it has less and can still be modified."
      >
        ⓘ
      </span>
    </div>
  );
}

function StepTitle({ n, title }: { n: number; title: string }) {
  return (
    <h2 className="panel-title mb-2.5 flex items-center gap-2">
      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-gold-deep font-sans text-[11px] text-gold-bright">
        {n}
      </span>
      {title}
    </h2>
  );
}

function MetricPicker({ model, metrics, metric, onMetric }: Pick<Props, "model" | "metrics" | "metric" | "onMetric">) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {metrics.map((m) => {
        const rerolls = metricRerolls(model, m);
        const selected = metric?.id === m.id;
        return (
          <button
            key={m.id}
            type="button"
            disabled={!rerolls}
            onClick={() => onMetric(m.id)}
            aria-pressed={selected}
            title={rerolls ? undefined : `A Divine Orb can't change ${m.label} on this item: none of its modifiers roll.`}
            className={`rounded-lg border px-3 py-1.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              selected
                ? "border-gold bg-gradient-to-b from-gold-deep/30 to-gold-deep/10 shadow-[0_0_0_1px_rgba(200,169,110,0.35)]"
                : "border-ink-600 bg-ink-850/70 hover:border-gold-deep"
            }`}
          >
            <div className={`text-[12px] font-medium ${selected ? "text-gold-bright" : "text-parch-dim"}`}>
              {m.label}
            </div>
            <div className="font-display text-[19px] font-semibold leading-tight tabular-nums text-parch">
              {formatDps(dpsAt(model, m.types))}
            </div>
            {!rerolls && <div className="text-[10.5px] text-parch-faint">not rerolled</div>}
          </button>
        );
      })}
    </div>
  );
}

/** Keeps a picked target within the outcomes that can actually happen. */
const clampTarget = (odds: OddsResult, v: number) => Math.min(odds.max, Math.max(odds.min, v));

function TargetPicker({ odds, metric, targetMode, onTargetMode, customTarget, onCustomTarget }: {
  odds: OddsResult;
  metric: MetricDef;
} & Pick<Props, "targetMode" | "onTargetMode" | "customTarget" | "onCustomTarget">) {
  const target = customTarget ?? odds.current;
  // Presets that come from the distribution keep their exact value, so they stay reachable.
  const presets: { label: string; value: number }[] = [
    { label: "+2%", value: odds.current * 1.02 },
    { label: "+5%", value: odds.current * 1.05 },
    { label: "+10%", value: odds.current * 1.1 },
    { label: "Top 25%", value: quantile(odds.dist, 0.75) },
    { label: "Top 10%", value: quantile(odds.dist, 0.9) },
    { label: "Best roll", value: odds.max },
  ];
  return (
    <div>
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-ink-600 bg-ink-950/60 p-1 text-[13px]">
        {(
          [
            ["better", `Beat my current ${metric.short}`],
            ["custom", "Reach a target"],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            aria-pressed={targetMode === mode}
            onClick={() => {
              onTargetMode(mode);
              if (mode === "custom" && customTarget === null) onCustomTarget(quantile(odds.dist, 0.75));
            }}
            className={`rounded-md px-3 py-1 font-medium transition-colors ${
              targetMode === mode ? "bg-ink-700 text-gold-bright shadow-inner" : "text-parch-faint hover:text-parch"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {targetMode === "custom" && (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center gap-3">
            <label className="text-[12.5px] text-parch-dim" htmlFor="target-input">
              At least
            </label>
            <input
              id="target-input"
              type="number"
              className="field w-28 py-1 text-right font-semibold tabular-nums"
              step={0.1}
              value={customTarget === null ? "" : Math.round(customTarget * 100) / 100}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                onCustomTarget(e.target.value === "" || Number.isNaN(v) ? null : v);
              }}
            />
            <span className="text-[12.5px] text-parch-faint">{metric.short}</span>
            <span className="ml-auto text-[11.5px] tabular-nums text-parch-faint">
              {odds.current > 0 ? `${formatSigned(((target - odds.current) / odds.current) * 100, 1)}% vs now` : ""}
            </span>
          </div>
          <input
            type="range"
            min={odds.min}
            max={odds.max}
            step="any"
            value={clampTarget(odds, target)}
            onChange={(e) => onCustomTarget(parseFloat(e.target.value))}
            className="w-full accent-[#c8a96e]"
            aria-label="Target DPS"
          />
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => onCustomTarget(p.value)}
                className="rounded-full border border-ink-600 bg-ink-850 px-2.5 py-0.5 text-[11.5px] text-parch-dim hover:border-gold-deep hover:text-gold-bright"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub, tone }: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: "good" | "bad";
}) {
  return (
    <div className="min-w-0 rounded-lg border border-ink-600/80 bg-ink-950/50 px-3 py-1.5">
      <div className="truncate text-[11px] text-parch-faint">{label}</div>
      <div
        className={`text-[15px] font-semibold tabular-nums ${tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : "text-parch"}`}
      >
        {value}
      </div>
      {sub && <div className="truncate text-[11px] tabular-nums text-parch-faint">{sub}</div>}
    </div>
  );
}

function Results({ odds, metric, targetMode, customTarget, onCustomTarget, conditions, speed }: {
  odds: OddsResult;
  metric: MetricDef;
} & Pick<Props, "targetMode" | "customTarget" | "onCustomTarget" | "conditions" | "speed">) {
  const { dist, current } = odds;
  const custom = targetMode === "custom" && customTarget !== null && Number.isFinite(customTarget);
  const target = custom ? customTarget! : current;
  const goal = (d: Distribution) => (custom ? probAtLeast(d, target) : probGreater(d, current));
  const pMain = goal(dist);
  // Attack speed feeds the DPS, so its conditions are counted together with the goal:
  // P(goal and speed) = P(speed) × P(goal given speed).
  const pWithSpeed = speed
    ? speed.odds.conditionMass > 0
      ? speed.odds.conditionMass * goal(speed.odds.dist)
      : 0
    : pMain;
  const pAll = pWithSpeed * conditions.reduce((p, c) => p * c.p, 1);
  const conditionCount = conditions.length + (speed?.conditions.length ?? 0);
  const pWorse = probLess(dist, current);
  const pSame = Math.max(0, 1 - probGreater(dist, current) - pWorse);
  const isPerfect = odds.max <= current + 1e-6;
  const unreachable = custom && pMain === 0;
  const headline = conditionCount ? pAll : pMain;

  const goalText = custom
    ? `to reach at least ${formatDps(target)} ${metric.short}`
    : `to roll higher ${metric.short} than now (${formatDps(current)})`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-gold-deep/50 bg-gradient-to-br from-[#2a1f10] via-ink-900 to-ink-900 p-3.5">
        <div className="flex min-w-[13.5rem] flex-1 items-center gap-3.5">
          <DivineOrb size={50} className="shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-[0.14em] text-gold-dim">Chance per Divine Orb</div>
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-display text-[38px] font-bold leading-none tabular-nums text-gold-bright">
                {formatPct(headline)}
              </span>
              <span className="text-[13px] tabular-nums text-parch-dim">{formatOneIn(headline)}</span>
            </div>
            <div className="mt-1 text-[12.5px] text-parch-dim">
              {goalText}
              {conditionCount > 0 && (
                <>
                  {" "}
                  <span className="text-parch">
                    and {conditionCount} extra condition{conditionCount > 1 ? "s" : ""}
                  </span>{" "}
                  <span className="text-parch-faint">(DPS alone: {formatPct(pMain)})</span>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="shrink-0" title="Divines needed for this chance of hitting the goal at least once">
          <div className="mb-1 text-[10.5px] uppercase tracking-[0.12em] text-parch-faint">Divines to be</div>
          <div className="grid grid-cols-4 gap-1 text-center">
            {[0.5, 0.75, 0.9, 0.99].map((c) => (
              <div key={c} className="min-w-[44px] rounded-md border border-ink-600/80 bg-ink-950/60 px-1.5 py-1">
                <div className="text-[14px] font-semibold tabular-nums text-parch">
                  {formatCount(divinesForConfidence(headline, c))}
                </div>
                <div className="text-[10px] text-parch-faint">{Math.round(c * 100)}% sure</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {isPerfect && !custom && (
        <div className="rounded-lg border border-good/40 bg-good/10 px-3 py-2 text-[13px] text-good">
          This is already the best possible {metric.label} roll. A Divine Orb can only keep it the same or make it worse.
        </div>
      )}
      {unreachable && (
        <div className="rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-[13px] text-bad">
          Out of reach: a perfect roll gives {formatDps(odds.max)} {metric.short}.
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Stat
          label="Worse than now"
          value={formatPct(pWorse)}
          tone={pWorse > 0.5 ? "bad" : undefined}
          sub={pSame > 1e-9 ? `${formatPct(pSame)} stays the same` : "never stays the same"}
        />
        <Stat
          label="Average after a divine"
          value={formatDps(odds.expected)}
          sub={`${formatSigned(odds.expected - current)} vs now`}
          tone={odds.expected > current + 0.05 ? "good" : odds.expected < current - 0.05 ? "bad" : undefined}
        />
        <Stat
          label="Worst → best roll"
          value={`${formatDps(odds.min)} – ${formatDps(odds.max)}`}
          sub={
            odds.max > odds.min
              ? `yours is ${Math.round(((current - odds.min) / (odds.max - odds.min)) * 100)}% of the way up`
              : undefined
          }
        />
      </div>

      <div>
        <div className="mb-0.5 flex items-baseline justify-between gap-2">
          <h3 className="text-[12px] font-medium text-parch-dim">Every possible {metric.short} after one Divine Orb</h3>
          <span className="hidden text-[11px] text-parch-faint sm:inline">click to set a target</span>
        </div>
        <DistributionChart
          dist={dist}
          current={current}
          target={target}
          mode={custom ? "atLeast" : "greater"}
          unit={metric.short}
          onPickTarget={(v) => onCustomTarget(clampTarget(odds, v))}
        />
      </div>

      {conditionCount > 0 && (
        <div className="rounded-lg border border-ink-600/80 bg-ink-950/50 p-3 text-[12px]">
          <div className="mb-1 text-parch-dim">How the extra conditions combine</div>
          <div className="flex justify-between gap-3 text-parch-faint">
            <span className="min-w-0">
              {metric.label} goal
              {speed && speed.conditions.length > 0 && <> with {speed.conditions.map((c) => c.label).join(" and ")}</>}
            </span>
            <span className="tabular-nums text-parch">{formatPct(pWithSpeed)}</span>
          </div>
          {speed && speed.conditions.length > 0 && (
            <div className="text-[11px] text-parch-faint">
              Attack speed is part of the DPS, so it's counted together with the goal (it rolls{" "}
              {speed.conditions.map((c) => formatPct(c.p)).join(", ")} on its own; DPS goal alone is {formatPct(pMain)}).
            </div>
          )}
          {conditions.map((c) => (
            <div key={c.key} className="flex justify-between gap-3 text-parch-faint">
              <span className="truncate">× {c.label}</span>
              <span className="tabular-nums text-parch">{formatPct(c.p)}</span>
            </div>
          ))}
          <div className="mt-1 flex justify-between border-t border-ink-600 pt-1 font-medium text-gold-bright">
            <span>All together</span>
            <span className="tabular-nums">{formatPct(pAll)}</span>
          </div>
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-parch-faint">
        Exact, not simulated: all {formatCount(odds.combinations)} equally likely roll combinations of the{" "}
        {odds.vars.length} rerolled number{odds.vars.length > 1 ? "s" : ""} behind {metric.label} are counted.
      </p>
    </div>
  );
}

export default function AnalysisPanel(props: Props) {
  const { model, metrics, metric, odds, conditions } = props;

  if (!model.isWeapon || !metric || !odds || odds.vars.length === 0) {
    const pAll = conditions.reduce((p, c) => p * c.p, 1);
    return (
      <section className="panel p-4">
        <StepTitle n={1} title="Roll odds" />
        <p className="text-[13px] text-parch-dim">
          {model.isWeapon
            ? "A Divine Orb can't change this weapon's DPS: none of its damage or attack speed modifiers have a roll range (or they're fractured)."
            : "This item has no attack damage, so there's no DPS to improve."}{" "}
          You can still check the odds for individual rolls: use{" "}
          <span className="text-gold-bright">Add condition</span> on any modifier.
        </p>
        {conditions.length > 0 && (
          <div className="mt-3 flex items-center gap-4 rounded-xl border border-gold-deep/50 bg-ink-950/60 p-4">
            <DivineOrb size={44} />
            <div>
              <div className="font-display text-[34px] font-bold leading-none tabular-nums text-gold-bright">
                {formatPct(pAll)}
              </div>
              <div className="text-[12.5px] text-parch-dim">
                to meet all {conditions.length} condition{conditions.length > 1 ? "s" : ""} · {formatOneIn(pAll)}
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-3">
      <section className="panel p-4">
        <StepTitle n={1} title="What do you want to improve?" />
        <MetricPicker model={model} metrics={metrics} metric={metric} onMetric={props.onMetric} />
        <QualityToggle quality={props.quality} />
        <p className="mt-2 text-[12px] text-parch-faint">
          Locked modifiers are always counted.{" "}
          {model.attackSpeed.vars.length > 0
            ? props.includeAttackSpeed
              ? "Attack speed is counted; switch it off to compare damage per hit, or add a condition (e.g. its max roll)."
              : "Attack speed is ignored, so this compares damage per hit."
            : "No attack speed roll on this weapon."}
        </p>
        <div className="my-3.5 h-px bg-ink-600/70" />
        <StepTitle n={2} title="Goal" />
        <TargetPicker
          odds={odds}
          metric={metric}
          targetMode={props.targetMode}
          onTargetMode={props.onTargetMode}
          customTarget={props.customTarget}
          onCustomTarget={props.onCustomTarget}
        />
      </section>
      <section className="panel p-4">
        <StepTitle n={3} title="Odds" />
        <Results
          odds={odds}
          metric={metric}
          targetMode={props.targetMode}
          customTarget={props.customTarget}
          onCustomTarget={(v) => {
            props.onTargetMode("custom");
            props.onCustomTarget(v);
          }}
          conditions={conditions}
          speed={props.speed}
        />
      </section>
    </div>
  );
}
