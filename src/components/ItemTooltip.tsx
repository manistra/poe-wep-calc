import { useState } from "react";
import type { ItemMod, ModLine, ParsedItem, TierGuess } from "../lib/types.ts";
import { DAMAGE_TYPES, DAMAGE_TYPE_LABEL, DEFENCE_LABEL, DEFENCE_TYPES } from "../lib/types.ts";
import type { MetricDef, ModRole } from "../lib/metrics.ts";
import { lineRoleFor, modRole, rollLabel } from "../lib/metrics.ts";
import type { RollVar, WeaponModel } from "../lib/weapon.ts";
import { isRollable } from "../lib/weapon.ts";
import type { RollCondition } from "../lib/odds.ts";
import { defaultConditionOp, probRollMeets } from "../lib/odds.ts";
import { tierKey } from "../lib/tiers.ts";
import { formatNumber, formatPct, formatRollValue } from "../lib/format.ts";
import { CloseIcon, LockIcon, PlusIcon } from "./icons.tsx";

interface Props {
  item: ParsedItem;
  model: WeaponModel;
  metric: MetricDef | null;
  includeAttackSpeed: boolean;
  onIncludeAttackSpeed: (value: boolean) => void;
  conditionable: ReadonlySet<string>;
  conditions: Record<string, RollCondition>;
  onConditionChange: (key: string, value: RollCondition | null) => void;
  onTierOverride: (key: string, tierName: string) => void;
  craftedRerolls: boolean;
  onCraftedRerolls: (value: boolean) => void;
}

const RARITY_COLOR: Record<string, string> = {
  normal: "text-parch",
  magic: "text-mod-magic",
  rare: "text-mod-rare",
  unique: "text-mod-unique",
};

const DAMAGE_COLOR: Record<string, string> = {
  phys: "text-parch",
  fire: "text-[#e07b56]",
  cold: "text-[#7fb5ea]",
  lightning: "text-[#f2d55b]",
  chaos: "text-[#d07bd6]",
};

function lineColor(mod: ItemMod): string {
  if (mod.fractured) return "text-mod-fractured";
  if (mod.desecrated) return "text-mod-desecrated";
  if (mod.crafted) return "text-mod-crafted";
  return "text-mod-magic";
}

function LineText({ line, className }: { line: ModLine; className: string }) {
  const parts = line.template.split("#");
  return (
    <div className={`text-[14px] leading-snug ${className}`}>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < line.values.length && (
            <span className="font-semibold">
              {formatRollValue(line.values[i].value, line.values[i].decimals)}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}

function RollGauge({ value, min, max, decimals, estimated }: {
  value: number;
  min: number;
  max: number;
  decimals: number;
  estimated?: boolean;
}) {
  const pct = Math.min(1, Math.max(0, (value - min) / (max - min)));
  return (
    <span
      className="inline-flex items-center gap-1.5 tabular-nums"
      title={`Rolled ${formatRollValue(value, decimals)} of ${formatRollValue(min, decimals)}–${formatRollValue(max, decimals)} (${Math.round(pct * 100)}% of the range)${estimated ? " · range estimated from tier table" : ""}`}
    >
      <span className="relative h-1.5 w-10 overflow-hidden rounded-full bg-ink-600">
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-gold-deep to-gold-bright"
          style={{ width: `${Math.max(6, pct * 100)}%` }}
        />
      </span>
      <span className="text-parch-faint">
        {estimated && "≈"}
        {formatRollValue(min, decimals)}–{formatRollValue(max, decimals)}
      </span>
    </span>
  );
}

const AFFIX_LABEL: Record<string, string> = {
  prefix: "Prefix",
  suffix: "Suffix",
  unique: "Unique",
  implicit: "Implicit",
  rune: "Rune",
  enchant: "Enchant",
  unknown: "Modifier",
};

function fixedReason(mod: ItemMod, item: ParsedItem): string {
  if (mod.source === "rune") return "Rune";
  if (mod.source === "enchant") return "Enchant";
  if (mod.fractured) return "Fractured";
  if (mod.crafted) return "Crafted";
  if (item.format === "simple" && mod.lines.some((l) => l.values.some((v) => v.min === undefined))) {
    return "No range";
  }
  return "Fixed value";
}

const FIXED_HINT: Record<string, string> = {
  Rune: "Runes and soul cores keep their values when you use a Divine Orb.",
  Enchant: "Enchantments are not rerolled by a Divine Orb.",
  Fractured: "Fractured modifiers are locked, including their values.",
  Crafted: "You've set crafted (essence) modifiers to keep their values.",
  "Fixed value": "This modifier has no roll range, so a Divine Orb can't change it.",
  "No range":
    "This copy has no roll range for this value, so it is treated as fixed. Copy the item again with Ctrl+C in the current game to include ranges.",
};

function Chip({ children, tone, title }: { children: React.ReactNode; tone: "gold" | "dim"; title?: string }) {
  return (
    <span
      title={title}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${
        tone === "gold"
          ? "border-gold-deep/70 bg-gold-deep/15 text-gold-bright"
          : "border-ink-600 bg-ink-850 text-parch-faint"
      }`}
    >
      {children}
    </span>
  );
}

function RoleControl({ role, mod, item, metric, includeAttackSpeed, onIncludeAttackSpeed }: {
  role: ModRole;
  mod: ItemMod;
  item: ParsedItem;
  metric: MetricDef | null;
  includeAttackSpeed: boolean;
  onIncludeAttackSpeed: (v: boolean) => void;
}) {
  if (!metric) return null;
  switch (role) {
    case "core":
      return (
        <Chip
          tone="gold"
          title={`${metric.label} is built from this roll, so it is always part of the calculation.`}
        >
          <LockIcon width={11} height={11} /> Required
        </Chip>
      );
    case "speed":
      return (
        <button
          type="button"
          role="switch"
          aria-checked={includeAttackSpeed}
          onClick={() => onIncludeAttackSpeed(!includeAttackSpeed)}
          title={
            includeAttackSpeed
              ? "Attack speed is counted. Turn off to compare damage per hit only (it still rerolls, but is ignored)."
              : "Attack speed is ignored: it is held at its current value. Turn on to count it."
          }
          className="group inline-flex shrink-0 items-center gap-2 rounded-full border border-ink-600 bg-ink-850 py-0.5 pl-0.5 pr-2.5 text-[11px] font-medium text-parch-dim hover:border-gold-deep"
        >
          <span
            className={`relative h-4 w-7 rounded-full transition-colors ${includeAttackSpeed ? "bg-gold-deep" : "bg-ink-600"}`}
          >
            <span
              className={`absolute top-0.5 h-3 w-3 rounded-full bg-parch shadow transition-all ${includeAttackSpeed ? "left-3.5" : "left-0.5"}`}
            />
          </span>
          {includeAttackSpeed ? "Counted" : "Ignored"}
        </button>
      );
    case "fixed": {
      const reason = fixedReason(mod, item);
      return (
        <Chip tone="dim" title={FIXED_HINT[reason]}>
          Fixed · {reason}
        </Chip>
      );
    }
    case "elsewhere":
      return <Chip tone="dim">Not in {metric.short}</Chip>;
    default:
      return null;
  }
}

function ConditionEditor({ item, vars, conditions, onChange }: {
  item: ParsedItem;
  vars: RollVar[];
  conditions: Record<string, RollCondition>;
  onChange: (key: string, value: RollCondition | null) => void;
}) {
  return (
    <div className="mt-2 space-y-1.5 rounded-md border border-ink-600 bg-ink-950/60 p-2">
      <div className="text-[11px] text-parch-faint">
        Also require these rolls after the Divine Orb:
      </div>
      {vars.map((v) => {
        const cond = conditions[v.key];
        const op = cond?.op ?? defaultConditionOp(v);
        const step = 10 ** -v.decimals;
        const label = rollLabel(item, v);
        return (
          <div key={v.key} className="flex flex-wrap items-center gap-2 text-[12px]">
            <span className="min-w-0 flex-1 truncate text-parch-dim" title={label}>
              {label}
            </span>
            <button
              type="button"
              className="w-6 rounded border border-ink-600 bg-ink-850 text-center text-parch hover:border-gold-deep"
              title={op === "atLeast" ? "At least (click for at most)" : "At most (click for at least)"}
              aria-label={op === "atLeast" ? "At least" : "At most"}
              onClick={() =>
                onChange(v.key, {
                  op: op === "atLeast" ? "atMost" : "atLeast",
                  value: cond?.value ?? v.current,
                })
              }
            >
              {op === "atLeast" ? "≥" : "≤"}
            </button>
            <input
              type="number"
              className="field w-20 py-0.5 text-right tabular-nums"
              min={v.min}
              max={v.max}
              step={step}
              value={cond ? cond.value : ""}
              placeholder={formatRollValue(v.current, v.decimals)}
              onChange={(e) => {
                const val = e.target.value === "" ? null : parseFloat(e.target.value);
                onChange(v.key, val === null || Number.isNaN(val) ? null : { op, value: val });
              }}
              aria-label={`${op === "atLeast" ? "Minimum" : "Maximum"} roll for ${label}`}
            />
            {!cond && (
              <button
                type="button"
                className="text-[11px] text-gold-dim underline-offset-2 hover:text-gold-bright hover:underline"
                onClick={() => onChange(v.key, { op, value: v.current })}
                title={op === "atLeast" ? "Keep this roll or higher" : "Keep this roll or lower (lower is better here)"}
              >
                keep current
              </button>
            )}
            {cond && (
              <>
                <span className="w-16 text-right tabular-nums text-gold-bright">
                  {formatPct(probRollMeets(v, cond))}
                </span>
                <button
                  type="button"
                  aria-label="Remove condition"
                  className="text-parch-faint hover:text-bad"
                  onClick={() => onChange(v.key, null)}
                >
                  <CloseIcon width={12} height={12} />
                </button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

function TierPicker({ guess, onPick }: { guess: TierGuess; onPick: (name: string) => void }) {
  const label = (o: { tier: number; name: string }) => `≈ T${o.tier} ${o.name}`;
  if (guess.options.length < 2) {
    return (
      <span title="Tier guessed from the rolled numbers (older copy without roll ranges)">
        {label(guess)}
      </span>
    );
  }
  return (
    <label className="inline-flex items-center gap-1" title="These numbers fit more than one tier. Pick the right one if you know it.">
      <span className="sr-only">Tier</span>
      <select
        value={guess.name}
        onChange={(e) => onPick(e.target.value)}
        className="rounded border border-gold-deep/60 bg-ink-850 px-1 py-0 text-[11px] text-gold-bright focus:outline-none focus:ring-1 focus:ring-gold/50"
      >
        {guess.options.map((o) => (
          <option key={o.name} value={o.name}>
            {label(o)}
          </option>
        ))}
      </select>
      <span className="text-[10.5px]">({guess.options.length} tiers fit)</span>
    </label>
  );
}

function ModRow(props: {
  item: ParsedItem;
  mod: ItemMod;
  model: WeaponModel;
  metric: MetricDef | null;
  includeAttackSpeed: boolean;
  onIncludeAttackSpeed: (v: boolean) => void;
  conditionable: ReadonlySet<string>;
  conditions: Record<string, RollCondition>;
  onConditionChange: (key: string, value: RollCondition | null) => void;
  onTierOverride: (key: string, tierName: string) => void;
  craftedRerolls: boolean;
  onCraftedRerolls: (value: boolean) => void;
}) {
  const { mod, model, metric, includeAttackSpeed, conditionable, conditions } = props;
  const rolledKeys = new Set(model.rollables.filter((v) => v.modId === mod.id).map((v) => v.key));
  const hasRanges = mod.lines.some((l) => l.values.some(isRollable));
  const role = modRole(model, mod, metric);
  const condVars = model.rollables.filter((v) => v.modId === mod.id && conditionable.has(v.key));
  const activeConds = condVars.filter((v) => conditions[v.key] !== undefined).length;
  const [open, setOpen] = useState(false);
  const showEditor = open || activeConds > 0;

  const highlighted = role === "core" || (role === "speed" && includeAttackSpeed);
  const dimmed = metric !== null && (role === "none" || role === "elsewhere");

  return (
    <div
      className={`relative rounded-md border-l-2 px-3 py-2 transition-colors ${
        highlighted
          ? "border-gold bg-gold-deep/10"
          : role === "speed"
            ? "border-ink-500 bg-ink-800/40"
            : "border-transparent"
      }`}
    >
      <div className="flex items-start gap-3">
        <div className={`min-w-0 flex-1 ${dimmed ? "opacity-70" : ""}`}>
          {mod.unrevealed && (
            <div className="text-[14px] italic leading-snug text-mod-desecrated">
              Unrevealed desecrated {mod.affix === "suffix" ? "suffix" : "prefix"}
            </div>
          )}
          {mod.lines.map((line, i) => {
            const lineRole = lineRoleFor(model, mod, i, metric);
            const lineDim = metric && mod.lines.length > 1 && (lineRole === "none" || lineRole === "elsewhere");
            return (
              <LineText
                key={i}
                line={line}
                className={`${lineColor(mod)} ${lineDim ? "opacity-70" : ""}`}
              />
            );
          })}
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-parch-faint">
            <span className="uppercase tracking-wider">
              {mod.desecrated && "Desecrated "}
              {mod.fractured && "Fractured "}
              {mod.crafted && "Crafted "}
              {AFFIX_LABEL[mod.affix]}
              {mod.tier !== undefined && ` T${mod.tier}`}
            </span>
            {mod.lines.map((line, li) =>
              line.tierGuess ? (
                <TierPicker
                  key={li}
                  guess={line.tierGuess}
                  onPick={(name) => props.onTierOverride(tierKey(mod.id, li), name)}
                />
              ) : null,
            )}
            {mod.name && <span className="italic">“{mod.name}”</span>}
            {mod.lines.flatMap((line, li) =>
                line.values.map((v, vi) =>
                  isRollable(v) && rolledKeys.has(`${mod.id}:${li}:${vi}`) ? (
                    <RollGauge
                      key={`${li}-${vi}`}
                      value={v.value}
                      min={v.min}
                      max={v.max}
                      decimals={v.decimals}
                      estimated={v.estimated}
                    />
                  ) : null,
                ),
              )}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5 pt-0.5">
          <RoleControl
            role={role}
            mod={mod}
            item={props.item}
            metric={metric}
            includeAttackSpeed={includeAttackSpeed}
            onIncludeAttackSpeed={props.onIncludeAttackSpeed}
          />
          {mod.crafted && hasRanges && (
            <button
              type="button"
              role="switch"
              aria-checked={props.craftedRerolls}
              onClick={() => props.onCraftedRerolls(!props.craftedRerolls)}
              className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] text-parch-faint hover:text-gold-bright"
              title="Crafted (essence) modifiers are very likely rerolled by a Divine Orb like any other explicit modifier, but it isn't officially documented. Switch off to keep them fixed."
            >
              <span
                className={`relative h-3 w-5 rounded-full transition-colors ${props.craftedRerolls ? "bg-gold-deep" : "bg-ink-600"}`}
              >
                <span
                  className={`absolute top-0.5 h-2 w-2 rounded-full bg-parch transition-all ${props.craftedRerolls ? "left-2.5" : "left-0.5"}`}
                />
              </span>
              {props.craftedRerolls ? "Crafted: rerolls" : "Crafted: kept"}
            </button>
          )}
          {condVars.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (showEditor) {
                  condVars.forEach((v) => props.onConditionChange(v.key, null));
                  setOpen(false);
                } else setOpen(true);
              }}
              className={`inline-flex items-center gap-1 whitespace-nowrap text-[11px] ${
                activeConds ? "text-gold-bright" : "text-parch-faint hover:text-gold-bright"
              }`}
              title="Require this roll to stay at or above a value too"
            >
              {showEditor ? <CloseIcon width={10} height={10} /> : <PlusIcon width={10} height={10} />}
              {showEditor ? "Remove condition" : "Add condition"}
            </button>
          )}
        </div>
      </div>
      {showEditor && condVars.length > 0 && (
        <ConditionEditor
          item={props.item}
          vars={condVars}
          conditions={conditions}
          onChange={props.onConditionChange}
        />
      )}
    </div>
  );
}

export default function ItemTooltip(props: Props) {
  const { item, model, metric } = props;
  const rarity = item.rarity.toLowerCase();
  const fixedMods = item.mods.filter((m) => m.source !== "explicit");
  const explicitMods = item.mods.filter((m) => m.source === "explicit");
  const nameColor = RARITY_COLOR[rarity] ?? "text-parch";

  return (
    <div className="panel overflow-hidden">
      {/* header */}
      <div className="relative border-b border-ink-600 bg-gradient-to-b from-ink-700/70 to-ink-850/40 px-5 py-3 text-center">
        <div className={`font-display text-[19px] font-semibold leading-tight ${nameColor}`}>{item.name}</div>
        {item.baseType && item.baseType !== item.name && (
          <div className={`font-display text-[15px] leading-tight ${nameColor} opacity-90`}>{item.baseType}</div>
        )}
        <div className="mt-1 text-[11px] uppercase tracking-[0.12em] text-parch-faint">
          {[item.itemClass, item.itemLevel ? `Item level ${item.itemLevel}` : null, item.rarity]
            .filter(Boolean)
            .join(" · ")}
        </div>
      </div>

      {/* properties */}
      <div className="space-y-0.5 px-5 py-3 text-center text-[13px]">
        {item.quality > 0 && (
          <div>
            <span className="text-mod-property">Quality: </span>
            <span className="text-mod-magic">+{item.quality}%</span>
          </div>
        )}
        {DAMAGE_TYPES.map((t) => {
          const range = item.weapon.damage[t];
          if (!range) return null;
          return (
            <div key={t}>
              <span className="text-mod-property">{DAMAGE_TYPE_LABEL[t]} Damage: </span>
              <span className={`font-semibold tabular-nums ${DAMAGE_COLOR[t]}`}>
                {range[0]}-{range[1]}
              </span>
            </div>
          );
        })}
        {item.weapon.crit !== undefined && (
          <div>
            <span className="text-mod-property">Critical Hit Chance: </span>
            <span className="tabular-nums text-parch">{item.weapon.crit.toFixed(2)}%</span>
          </div>
        )}
        {item.weapon.aps !== undefined && (
          <div>
            <span className="text-mod-property">Attacks per Second: </span>
            <span className="tabular-nums text-parch">{item.weapon.aps.toFixed(2)}</span>
          </div>
        )}
        {item.weapon.reloadTime !== undefined && (
          <div>
            <span className="text-mod-property">Reload Time: </span>
            <span className="tabular-nums text-parch">{item.weapon.reloadTime.toFixed(2)}</span>
          </div>
        )}
        {DEFENCE_TYPES.map((t) =>
          item.defences[t] === undefined ? null : (
            <div key={t}>
              <span className="text-mod-property">{t === "evasion" ? "Evasion Rating" : DEFENCE_LABEL[t]}: </span>
              <span className="font-semibold tabular-nums text-parch">{formatNumber(item.defences[t]!)}</span>
            </div>
          ),
        )}
        {item.block !== undefined && (
          <div>
            <span className="text-mod-property">Block chance: </span>
            <span className="tabular-nums text-parch">{item.block}%</span>
          </div>
        )}
        {!model.isWeapon && !model.defenceTypes.length && (
          <div className="text-parch-faint">No damage or defences on this item.</div>
        )}
      </div>

      {fixedMods.length > 0 && (
        <>
          <div className="divider-ornament" />
          <div className="space-y-0.5 px-2 py-2">
            {fixedMods.map((mod) => (
              <ModRow key={mod.id} mod={mod} {...props} />
            ))}
          </div>
        </>
      )}

      {item.grantsSkills.length > 0 && (
        <>
          <div className="divider-ornament" />
          <div className="px-5 py-2 text-center text-[13px] text-parch-dim">
            {item.grantsSkills.map((s) => (
              <div key={s}>
                <span className="text-mod-property">Grants Skill: </span>
                {s}
              </div>
            ))}
          </div>
        </>
      )}

      <div className="divider-ornament" />
      <div className="space-y-0.5 px-2 py-2">
        {explicitMods.length === 0 && (
          <div className="px-3 py-2 text-center text-[13px] text-parch-faint">No explicit modifiers.</div>
        )}
        {explicitMods.map((mod) => (
          <ModRow key={mod.id} mod={mod} {...props} />
        ))}
      </div>

      {(item.corrupted || item.mirrored || item.unidentified) && (
        <>
          <div className="divider-ornament" />
          <div className="px-5 py-2 text-center text-[13px] font-semibold text-mod-corrupted">
            {[item.corrupted && "Corrupted", item.mirrored && "Mirrored", item.unidentified && "Unidentified"]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </>
      )}
      {metric && (
        <div className="border-t border-ink-600 bg-ink-950/40 px-4 py-2 text-[11px] text-parch-faint">
          <span className="text-gold-dim">Gold rows</span> feed into {metric.label}. Tooltip values are rolled
          numbers; the bars show where each roll sits in its range.
        </div>
      )}
    </div>
  );
}
