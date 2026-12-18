import { useEffect, useState } from "react";
import backgroundImage from "./assets/poe-bg.jpg";
import DivineCalculator from "./DivineCalculator.tsx";
import RuneCalculator from "./rune/Calculator.tsx";
import { DivineOrb, RuneIcon } from "./components/icons.tsx";

type Tab = "divine" | "rune";

// Each tab has its own URL (`#/` and `#/rune`), so both can be open in separate browser tabs.
const TABS: { id: Tab; hash: string; label: string; title: string }[] = [
  { id: "divine", hash: "#/", label: "Divine Orb odds", title: "Divine Odds · PoE 2" },
  { id: "rune", hash: "#/rune", label: "Rune calculator", title: "Rune Calculator · PoE 2" },
];

const tabFromHash = (): Tab => (/^#\/?rune\b/i.test(window.location.hash) ? "rune" : "divine");

export default function App() {
  const [tab, setTab] = useState<Tab>(tabFromHash);

  useEffect(() => {
    const onHashChange = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    document.title = TABS.find((t) => t.id === tab)!.title;
  }, [tab]);

  return (
    <div
      className="min-h-screen w-full bg-ink-950 bg-cover bg-fixed bg-center bg-no-repeat"
      style={{ backgroundImage: `linear-gradient(rgba(8,6,4,0.72), rgba(8,6,4,0.88)), url(${backgroundImage})` }}
    >
      <nav className="mx-auto flex max-w-[1360px] items-center gap-3 px-4 pt-3" aria-label="Calculators">
        <div className="inline-flex gap-1 rounded-lg border border-ink-600 bg-ink-900/85 p-1 shadow-panel backdrop-blur-md">
          {TABS.map((t) => {
            const selected = t.id === tab;
            return (
              <a
                key={t.id}
                href={t.hash}
                aria-current={selected ? "page" : undefined}
                className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 ${
                  selected ? "bg-ink-700 text-gold-bright shadow-inner" : "text-parch-faint hover:text-parch"
                }`}
              >
                {t.id === "divine" ? <DivineOrb size={20} /> : <RuneIcon size={20} />}
                {t.label}
              </a>
            );
          })}
        </div>
        <span className="hidden text-[11.5px] text-parch-faint md:inline">
          Ctrl + click a tab to open it in its own browser tab
        </span>
      </nav>

      {/* Both stay mounted so switching tabs keeps what you entered. */}
      <div hidden={tab !== "divine"}>
        <DivineCalculator active={tab === "divine"} />
      </div>
      <div hidden={tab !== "rune"}>
        <RuneCalculator active={tab === "rune"} />
      </div>
    </div>
  );
}
