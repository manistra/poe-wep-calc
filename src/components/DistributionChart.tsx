import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Distribution } from "../lib/odds.ts";
import { probAtLeast, probGreater } from "../lib/odds.ts";
import { formatDps, formatPct } from "../lib/format.ts";

const defaultFormat = (x: number) => formatDps(x);

interface Props {
  dist: Distribution;
  current: number;
  /** Success threshold. */
  target: number;
  /** `greater`: success is strictly above target (beat current). `atLeast`: at or above. */
  mode: "greater" | "atLeast";
  unit: string;
  /** Formats values for labels (defaults to 1 decimal). */
  format?: (x: number) => string;
  onPickTarget?: (value: number) => void;
}

const HEIGHT = 170;
const PAD = { top: 26, right: 14, bottom: 30, left: 14 };

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  // Start at 0 and measure: a fixed starting width would hold narrow layouts open.
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceTicks(min: number, max: number, count: number): number[] {
  const span = max - min;
  if (span <= 0) return [min];
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) ?? 10 * mag;
  const ticks: number[] = [];
  for (let t = Math.ceil(min / step) * step; t <= max + 1e-9; t += step) ticks.push(t);
  return ticks;
}

interface Bar {
  from: number;
  to: number;
  success: number;
  fail: number;
}

export default function DistributionChart({ dist, current, target, mode, unit, format = defaultFormat, onPickTarget }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hoverX, setHoverX] = useState<number | null>(null);

  const n = dist.values.length;
  const min = dist.values[0];
  const max = dist.values[n - 1];
  const isSuccess = (v: number) =>
    mode === "greater" ? v > target + 1e-6 * Math.max(1, target) : v >= target - 1e-6 * Math.max(1, target);

  const bars = useMemo<Bar[]>(() => {
    if (!n) return [];
    const span = max - min;
    const count = span < 1e-9 ? 1 : Math.min(56, n);
    const w = span / count || 1;
    const out: Bar[] = Array.from({ length: count }, (_, i) => ({
      from: min + i * w,
      to: min + (i + 1) * w,
      success: 0,
      fail: 0,
    }));
    for (let i = 0; i < n; i++) {
      const b = span < 1e-9 ? 0 : Math.min(count - 1, Math.floor((dist.values[i] - min) / w));
      if (isSuccess(dist.values[i])) out[b].success += dist.probs[i];
      else out[b].fail += dist.probs[i];
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dist, target, mode]);

  if (!n) return null;
  if (width <= 0) return <div ref={ref} className="w-full" style={{ height: HEIGHT }} />;

  const innerW = Math.max(10, width - PAD.left - PAD.right);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const span = max - min;
  const lo = span < 1e-9 ? min - 1 : min;
  const hi = span < 1e-9 ? max + 1 : max;
  const x = (v: number) => PAD.left + ((v - lo) / (hi - lo)) * innerW;
  const invX = (px: number) => lo + ((px - PAD.left) / innerW) * (hi - lo);
  const peak = Math.max(...bars.map((b) => b.success + b.fail));
  const y = (p: number) => (p / peak) * innerH;
  const slot = innerW / bars.length;
  const gap = slot > 6 ? 1.5 : 0.5;
  const ticks = niceTicks(lo, hi, Math.max(2, Math.floor(innerW / 90)));

  const hoverValue = hoverX === null ? null : Math.min(max, Math.max(min, invX(hoverX)));
  const clampX = (v: number) => Math.min(PAD.left + innerW, Math.max(PAD.left, x(v)));

  const handleMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    setHoverX(px >= PAD.left - 4 && px <= PAD.left + innerW + 4 ? px : null);
  };

  const labelAnchor = (px: number) =>
    px < PAD.left + 50 ? "start" : px > PAD.left + innerW - 50 ? "end" : "middle";

  return (
    <div ref={ref} className="relative w-full select-none">
      <svg
        width={width}
        height={HEIGHT}
        className={onPickTarget ? "cursor-crosshair" : undefined}
        onPointerMove={handleMove}
        onPointerLeave={() => setHoverX(null)}
        onClick={() => {
          if (hoverValue !== null && onPickTarget) onPickTarget(hoverValue);
        }}
        role="img"
        aria-label={`Distribution of ${unit} after a Divine Orb, from ${format(min)} to ${format(max)}`}
      >
        <defs>
          <linearGradient id="bar-success" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#ecd39a" />
            <stop offset="100%" stopColor="#a8823f" />
          </linearGradient>
        </defs>

        {/* baseline */}
        <line
          x1={PAD.left}
          x2={PAD.left + innerW}
          y1={PAD.top + innerH + 0.5}
          y2={PAD.top + innerH + 0.5}
          stroke="#3a2f23"
        />

        {bars.map((b, i) => {
          const bx = PAD.left + i * slot + gap / 2;
          const bw = Math.max(1, slot - gap);
          const hf = y(b.fail);
          const hs = y(b.success);
          const base = PAD.top + innerH;
          return (
            <g key={i}>
              {b.fail > 0 && (
                <rect x={bx} y={base - hf} width={bw} height={hf} fill="#4d3f2f" rx={1} />
              )}
              {b.success > 0 && (
                <rect
                  x={bx}
                  y={base - hf - hs}
                  width={bw}
                  height={hs}
                  fill="url(#bar-success)"
                  rx={1}
                />
              )}
            </g>
          );
        })}

        {/* ticks */}
        {ticks.map((t) => (
          <text
            key={t}
            x={x(t)}
            y={HEIGHT - 8}
            textAnchor={labelAnchor(x(t))}
            className="fill-parch-faint text-[10px] tabular-nums"
          >
            {Number.isInteger(t) ? t : t.toFixed(1)}
          </text>
        ))}

        {/* current marker */}
        <g>
          <line
            x1={clampX(current)}
            x2={clampX(current)}
            y1={PAD.top - 6}
            y2={PAD.top + innerH}
            stroke="#d8ccb8"
            strokeDasharray="3 3"
            strokeWidth={1.25}
          />
          <text
            x={clampX(current)}
            y={PAD.top - 11}
            textAnchor={labelAnchor(clampX(current))}
            className="fill-parch text-[10.5px] font-semibold"
          >
            Now {format(current)}
          </text>
        </g>

        {mode === "atLeast" && Math.abs(target - current) > 1e-6 && (
          <g>
            <line
              x1={clampX(target)}
              x2={clampX(target)}
              y1={PAD.top - 6}
              y2={PAD.top + innerH}
              stroke="#ecd39a"
              strokeWidth={1.5}
            />
            <text
              x={clampX(target)}
              y={PAD.top + 10}
              dx={x(target) > PAD.left + innerW - 60 ? -4 : 4}
              textAnchor={x(target) > PAD.left + innerW - 60 ? "end" : "start"}
              className="fill-gold-bright text-[10.5px] font-semibold"
            >
              Target {format(target)}
            </text>
          </g>
        )}

        {hoverX !== null && hoverValue !== null && (
          <line
            x1={hoverX}
            x2={hoverX}
            y1={PAD.top}
            y2={PAD.top + innerH}
            stroke="#ecd39a"
            strokeOpacity={0.45}
          />
        )}
      </svg>

      {hoverX !== null && hoverValue !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-md border border-gold-deep/60 bg-ink-950/95 px-2 py-1 text-[11px] text-parch shadow-lg"
          style={{ left: Math.min(width - 70, Math.max(70, hoverX)) }}
        >
          <span className="tabular-nums text-gold-bright">{formatPct(probAtLeast(dist, hoverValue))}</span>{" "}
          to reach ≥ {format(hoverValue)}
          {onPickTarget && <span className="text-parch-faint"> · click to set target</span>}
        </div>
      )}

      <div className="mt-1 flex items-center justify-between text-[11px] text-parch-faint">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-gradient-to-b from-gold-bright to-[#a8823f]" />
          {mode === "greater" ? "Higher than now" : "Meets target"} ·{" "}
          {formatPct(mode === "greater" ? probGreater(dist, target) : probAtLeast(dist, target))}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-ink-500" />
          Everything else
        </span>
      </div>
    </div>
  );
}
