// Rune calculator. The calculation and history below are unchanged from the original
// app (src/Calculator.tsx before the Divine Odds rebuild). Added around it: filling the
// inputs from a pasted item (weapon or armour), and a rune picker that sets the rune %.
import React, { useState, useEffect } from "react";
import ResultsTable from "./ResultsTable.tsx";
import { RuneIcon, WarningIcon } from "../components/icons.tsx";
import { ItemParseError, looksLikeItemText, parseItem } from "../lib/parseItem.ts";
import type { RuneFill, RuneTarget } from "../lib/runeFill.ts";
import { RUNE_PERCENT, nextRuneCount, runeFillFromItem } from "../lib/runeFill.ts";

const RUNE_SLOTS = 5;

/** Runes lit for a typed percentage: that many when it's a whole number of runes, else none. */
function runeCountForPercent(value: string): number {
  const n = parseFloat(value) / RUNE_PERCENT;
  return Number.isInteger(n) && n >= 0 && n <= RUNE_SLOTS ? n : 0;
}

interface CalculationResult {
  id: string;
  pdps: string;
  increasedPhys: string;
  increasedRune: string;
  result: number;
  timestamp: number;
}

const Calculator: React.FC<{ active: boolean }> = ({ active }) => {
  const [pdps, setPdps] = useState<string>("");
  const [increasedPhys, setIncreasedPhys] = useState<string>("");
  const [increasedRune, setIncreasedRune] = useState<string>("0");

  const [results, setResults] = useState<CalculationResult[]>([]);
  const [runeCount, setRuneCount] = useState(0);
  const [fill, setFill] = useState<RuneFill | null>(null);
  const [fillTarget, setFillTarget] = useState<RuneTarget["id"] | null>(null);
  const [fillError, setFillError] = useState<string | null>(null);

  const setRunePercent = (value: string) => {
    setIncreasedRune(value);
    setRuneCount(runeCountForPercent(value));
  };

  const clickRune = (index: number) => {
    const next = nextRuneCount(runeCount, index);
    setRuneCount(next);
    setIncreasedRune(String(next * RUNE_PERCENT));
  };

  /** Puts one of the pasted item's totals (pDPS, Armour ...) into the inputs. */
  const applyTarget = (target: RuneTarget) => {
    setFillTarget(target.id);
    setPdps(String(Math.round(target.total * 10 ** target.decimals) / 10 ** target.decimals));
    setIncreasedPhys(String(target.increased));
    setIncreasedRune(String(target.runePercent));
    setRuneCount(runeCountForPercent(String(target.runePercent)));
  };

  // Ctrl+V of a copied item (while this tab is showing) fills in the inputs.
  useEffect(() => {
    if (!active) return;
    const onPaste = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData("text") ?? "";
      if (!looksLikeItemText(text)) return; // ordinary pastes into the fields work as usual
      e.preventDefault();
      try {
        const result = runeFillFromItem(parseItem(text));
        if ("error" in result) {
          setFillError(result.error);
          return;
        }
        setFillError(null);
        setFill(result);
        applyTarget(result.targets[0]);
      } catch (err) {
        setFillError(err instanceof ItemParseError ? err.message : "Couldn't read this item text.");
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [active]);

  const current = fill?.targets.find((t) => t.id === fillTarget) ?? null;

  useEffect(() => {
    const savedResults = localStorage.getItem("calculationResults");
    if (savedResults) {
      setResults(JSON.parse(savedResults));
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("calculationResults", JSON.stringify(results));
  }, [results]);

  const calculateResult = () => {
    const pdpsNum = parseFloat(pdps);
    const physNum = parseFloat(increasedPhys);

    if (isNaN(pdpsNum) || isNaN(physNum)) {
      alert("Please enter valid numbers");
      return;
    }

    const modifier =
      1 + (parseFloat(increasedRune) > 0 ? parseFloat(increasedRune) / 100 : 0);

    console.log(modifier);
    const calculatedResult =
      (pdpsNum / (physNum / 100 + 1)) * (physNum / 100 + modifier);

    const newResult: CalculationResult = {
      id: Date.now().toString(),
      pdps,
      increasedPhys,
      increasedRune,
      result: calculatedResult,
      timestamp: Date.now(),
    };

    setResults((prev) => [newResult, ...prev].slice(0, 50));
  };

  const clearHistory = () => {
    setResults([]);
    localStorage.removeItem("calculationResults");
  };

  const latest = results[0];

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 px-4 pb-10 pt-6">
      <div className="panel overflow-hidden">
        <div className="flex items-center gap-3 border-b border-ink-600 bg-gradient-to-b from-ink-700/60 to-transparent px-6 py-4">
          <RuneIcon size={36} />
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-wide text-gold-bright">Rune Calculator</h1>
            <p className="text-[12.5px] text-parch-dim">
              See what a total becomes with an extra rune percentage added to its percentage increase.
            </p>
          </div>
        </div>

        <form
          // The browser's own number validation would block decimals like 511.2; the
          // calculation does its own check ("Please enter valid numbers").
          noValidate
          className="space-y-4 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            calculateResult();
          }}
        >
          <p className="text-[12.5px] text-parch-dim">
            Press <span className="kbd">Ctrl</span> + <span className="kbd">V</span> with a copied item (weapon or armour)
            to fill these in, or type them yourself.
          </p>
          {fillError && (
            <p className="flex items-start gap-1.5 rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-[12.5px] text-bad">
              <WarningIcon className="mt-0.5 shrink-0" />
              {fillError}
            </p>
          )}
          {fill && current && !fillError && (
            <div className="space-y-2 rounded-lg border border-ink-500 bg-ink-850/80 px-3 py-2 text-[12.5px] text-parch-dim">
              <p>
                Filled from <span className="text-parch">{fill.name}</span>: {current.label} and its % increased, without
                its runes.{" "}
                {current.runePercent ? `Its runes (${current.runePercent}%) are entered below. ` : ""}
                {fill.quality.note}
              </p>
              {fill.targets.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-parch-faint">Use:</span>
                  {fill.targets.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={t.id === current.id}
                      onClick={() => applyTarget(t)}
                      className={`rounded-full border px-2.5 py-0.5 text-[11.5px] ${
                        t.id === current.id
                          ? "border-gold bg-gold-deep/20 text-gold-bright"
                          : "border-ink-600 bg-ink-850 text-parch-dim hover:border-gold-deep"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-parch-dim">Total Amount</span>
              <input
                type="number"
                step="any"
                value={pdps}
                onChange={(e) => setPdps(e.target.value)}
                className="field w-full tabular-nums"
                placeholder="Enter Total Amount"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-parch-dim">Percentage Increase</span>
              <input
                type="number"
                step="any"
                value={increasedPhys}
                onChange={(e) => setIncreasedPhys(e.target.value)}
                className="field w-full tabular-nums"
                placeholder="Enter Percentage Increase"
              />
            </label>
          </div>

          <div>
            <span className="mb-1.5 block text-[12px] font-medium text-parch-dim">
              Runes <span className="text-parch-faint">({RUNE_PERCENT}% each · click the first rune to clear)</span>
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <div className="flex gap-2" role="group" aria-label="Runes">
                {Array.from({ length: RUNE_SLOTS }, (_, i) => i < runeCount).map((on, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${i + 1} rune${i ? "s" : ""}${on ? " (selected)" : ""}`}
                    onClick={() => clickRune(i)}
                    className={`rounded-full p-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 ${
                      on
                        ? "bg-[#1b2a4a]/60 shadow-[0_0_14px_rgba(96,150,255,0.55)] ring-1 ring-[#6f9bff]/70"
                        : "opacity-35 grayscale hover:opacity-70 hover:grayscale-0"
                    }`}
                  >
                    <RuneIcon size={44} />
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2">
                <span className="text-[12px] text-parch-dim">Rune Percentage Increase</span>
                <input
                  type="number"
                  step="any"
                  value={increasedRune}
                  onChange={(e) => setRunePercent(e.target.value)}
                  className="field w-24 text-right font-semibold tabular-nums"
                  placeholder="Enter Rune Percentage Increase"
                />
                <span className="text-[12px] text-parch-faint">%</span>
              </label>
            </div>
          </div>

          <button type="submit" className="btn btn-primary w-full py-2 text-[14px]">
            Calculate
          </button>
        </form>

        {latest && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-ink-600 bg-ink-950/40 px-6 py-4">
            <div>
              <div className="text-[11px] uppercase tracking-[0.14em] text-gold-dim">Total Amount with Runes</div>
              <div className="font-display text-[34px] font-bold leading-none tabular-nums text-gold-bright">
                {latest.result.toFixed(2)}
              </div>
            </div>
            <div className="text-[12.5px] text-parch-dim">
              from {latest.pdps} at {latest.increasedPhys}% with {latest.increasedRune}% rune
            </div>
          </div>
        )}
      </div>

      <ResultsTable results={results} onClearHistory={clearHistory} />
    </div>
  );
};

export default Calculator;
