// Rune calculator. The logic below is unchanged from the original app
// (src/Calculator.tsx before the Divine Odds rebuild); only the markup is restyled.
import React, { useState, useEffect } from "react";
import ResultsTable from "./ResultsTable.tsx";
import { RuneIcon } from "../components/icons.tsx";

interface CalculationResult {
  id: string;
  pdps: string;
  increasedPhys: string;
  increasedRune: string;
  result: number;
  timestamp: number;
}

const Calculator: React.FC = () => {
  const [pdps, setPdps] = useState<string>("");
  const [increasedPhys, setIncreasedPhys] = useState<string>("");
  const [increasedRune, setIncreasedRune] = useState<string>("0");

  const [results, setResults] = useState<CalculationResult[]>([]);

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
          <RuneIcon width={30} height={30} />
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-wide text-gold-bright">Rune Calculator</h1>
            <p className="text-[12.5px] text-parch-dim">
              See what a total becomes with an extra rune percentage added to its percentage increase.
            </p>
          </div>
        </div>

        <form
          className="grid gap-4 p-6 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            calculateResult();
          }}
        >
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-parch-dim">Total Amount</span>
            <input
              type="number"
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
              value={increasedPhys}
              onChange={(e) => setIncreasedPhys(e.target.value)}
              className="field w-full tabular-nums"
              placeholder="Enter Percentage Increase"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-parch-dim">Rune Percentage Increase</span>
            <input
              type="number"
              value={increasedRune}
              onChange={(e) => setIncreasedRune(e.target.value)}
              className="field w-full tabular-nums"
              placeholder="Enter Rune Percentage Increase"
            />
          </label>

          <button type="submit" className="btn btn-primary w-full py-2 text-[14px] sm:col-span-3">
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
