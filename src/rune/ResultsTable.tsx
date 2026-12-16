// Rune calculation history. Same data and columns as the original app; restyled.
import React from "react";
import { CloseIcon } from "../components/icons.tsx";

interface CalculationResult {
  id: string;
  pdps: string;
  increasedPhys: string;
  increasedRune: string;
  result: number;
  timestamp: number;
}

interface ResultsTableProps {
  results: CalculationResult[];
  onClearHistory: () => void;
}

const ResultsTable: React.FC<ResultsTableProps> = ({
  results,
  onClearHistory,
}) => {
  if (results.length === 0) return null;

  return (
    <div className="panel p-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="panel-title">Calculation History</h3>
        <button type="button" onClick={onClearHistory} className="btn btn-ghost">
          <CloseIcon width={12} height={12} /> Clear History
        </button>
      </div>
      <div className="max-h-96 overflow-auto rounded-lg border border-ink-600">
        <table className="w-full min-w-[560px] border-collapse text-[13px]">
          <thead className="sticky top-0 bg-ink-800">
            <tr className="text-left text-[11.5px] font-medium text-gold-dim">
              <th className="px-3 py-2 font-medium">Total Amount</th>
              <th className="px-3 py-2 font-medium">Percentage Increase</th>
              <th className="px-3 py-2 font-medium">Rune Percentage Increase</th>
              <th className="px-3 py-2 font-medium">Total Amount with Runes</th>
              <th className="px-3 py-2 font-medium">Time</th>
            </tr>
          </thead>
          <tbody>
            {results.map((result) => (
              <tr key={result.id} className="border-t border-ink-700 hover:bg-ink-800/60">
                <td className="px-3 py-2 tabular-nums text-parch-dim">{result.pdps}</td>
                <td className="px-3 py-2 tabular-nums text-parch-dim">{result.increasedPhys}%</td>
                <td className="px-3 py-2 tabular-nums text-parch-dim">{result.increasedRune}%</td>
                <td className="px-3 py-2 font-semibold tabular-nums text-gold-bright">
                  {result.result.toFixed(2)}
                </td>
                <td className="px-3 py-2 text-parch-faint">{new Date(result.timestamp).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ResultsTable;
