import { useState } from "react";
import type { RecentItem } from "../lib/storage.ts";
import { EXAMPLES } from "../lib/examples.ts";
import { ClipboardIcon, CloseIcon, DivineOrb, WarningIcon } from "./icons.tsx";

interface Props {
  error: string | null;
  /** `remember` is true for real pastes (saved to Recent), false for typed text. */
  onText: (text: string, remember: boolean) => void;
  recent: RecentItem[];
  onClearRecent: () => void;
}

const RARITY_TEXT: Record<string, string> = {
  rare: "text-mod-rare",
  unique: "text-mod-unique",
  magic: "text-mod-magic",
};

export function HowToCopy({ compact = false }: { compact?: boolean }) {
  return (
    <ol className={`space-y-1.5 text-parch-dim ${compact ? "text-[12px]" : "text-[13.5px]"}`}>
      <li>
        <span className="text-gold-bright">1.</span> In Path of Exile 2, hover a weapon or armour piece and press{" "}
        <span className="kbd">Ctrl</span> + <span className="kbd">C</span>{" "}
        <span className="text-parch-faint">(the copy includes tiers and roll ranges)</span>
      </li>
      <li>
        <span className="text-gold-bright">2.</span> Come back here and press <span className="kbd">Ctrl</span> +{" "}
        <span className="kbd">V</span> <span className="text-parch-faint">anywhere on the page</span>
      </li>
    </ol>
  );
}

export default function PasteZone({ error, onText, recent, onClearRecent }: Props) {
  const [text, setText] = useState("");
  const [clipboardError, setClipboardError] = useState<string | null>(null);

  const readClipboard = async () => {
    setClipboardError(null);
    try {
      const value = await navigator.clipboard.readText();
      setText(value);
      onText(value, true);
    } catch {
      setClipboardError("Your browser blocked clipboard access. Press Ctrl+V instead.");
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="panel overflow-hidden">
        <div className="flex flex-col items-center gap-2 border-b border-ink-600 bg-gradient-to-b from-ink-700/60 to-transparent px-6 pb-5 pt-7 text-center">
          <DivineOrb size={64} />
          <h1 className="font-display text-[28px] font-semibold tracking-wide text-gold-bright">
            Divine Odds
          </h1>
          <p className="max-w-xl text-[14px] text-parch-dim">
            Paste a Path of Exile 2 weapon or armour piece to see the exact chance that a Divine Orb raises its DPS,
            Armour, Evasion or Energy Shield.
          </p>
        </div>

        <div className="grid gap-5 p-6 md:grid-cols-[1fr_1.1fr]">
          <div className="space-y-4">
            <HowToCopy />
            <p className="text-[12px] text-parch-faint">
              Older copies without roll ranges work too: the ranges are then estimated from the PoE 2 tier
              tables.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={readClipboard}>
                <ClipboardIcon /> Paste from clipboard
              </button>
              {EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setText(ex.text);
                    onText(ex.text, false);
                  }}
                >
                  Try an example
                </button>
              ))}
            </div>
            {clipboardError && <p className="text-[12px] text-bad">{clipboardError}</p>}
          </div>

          <div>
            <label htmlFor="item-text" className="sr-only">
              Item text
            </label>
            <textarea
              id="item-text"
              value={text}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData("text");
                if (pasted.trim()) {
                  e.preventDefault();
                  setText(pasted);
                  onText(pasted, true);
                }
              }}
              onChange={(e) => {
                const value = e.target.value;
                setText(value);
                // Typed text only loads once it looks like a whole item (header plus a section).
                if (/^\s*(Item Class|Rarity):/m.test(value) && /^-{4,}\s*$/m.test(value) && /\n\s*\S/.test(value.split(/^-{4,}\s*$/m)[1] ?? "")) {
                  onText(value, false);
                }
              }}
              spellCheck={false}
              placeholder={"Item Class: Two Hand Swords\nRarity: Rare\n...\n\nPaste the copied item here"}
              className="field h-52 w-full resize-none font-mono text-[12px] leading-relaxed"
            />
            {error && (
              <p className="mt-2 flex items-start gap-1.5 text-[12.5px] text-bad">
                <WarningIcon className="mt-0.5 shrink-0" /> {error}
              </p>
            )}
          </div>
        </div>

        {recent.length > 0 && (
          <div className="border-t border-ink-600 px-6 py-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="panel-title">Recent items</h2>
              <button
                type="button"
                onClick={onClearRecent}
                className="inline-flex items-center gap-1 text-[11.5px] text-parch-faint hover:text-bad"
              >
                <CloseIcon width={11} height={11} /> Clear
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {recent.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onText(r.raw, false)}
                  className="rounded-md border border-ink-600 bg-ink-850 px-3 py-1.5 text-left hover:border-gold-deep"
                >
                  <div className={`text-[13px] font-medium ${RARITY_TEXT[r.rarity.toLowerCase()] ?? "text-parch"}`}>
                    {r.name}
                  </div>
                  {r.baseType !== r.name && <div className="text-[11px] text-parch-faint">{r.baseType}</div>}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
