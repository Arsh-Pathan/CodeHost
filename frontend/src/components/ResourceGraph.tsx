"use client";

import React, { useState, useRef, useMemo } from "react";

export interface ResourceSample {
  ts: number;
  cpu: number;
  memUsageMB: number;
  memLimitMB: number;
  memPercent: number;
}

interface ResourceGraphProps {
  samples: ResourceSample[];
  isRunning: boolean;
  socketStatus: "connected" | "reconnecting" | "offline";
  tierMemLimitMB: number;
}

type MetricView = "both" | "cpu" | "ram";

const CHART_W = 320;
const CHART_H = 104;
const PAD_Y = 8;

function formatClock(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

export function ResourceGraph({
  samples,
  isRunning,
  socketStatus,
  tierMemLimitMB,
}: ResourceGraphProps) {
  const [view, setView] = useState<MetricView>("both");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgWrapRef = useRef<HTMLDivElement>(null);

  const summary = useMemo(() => {
    if (samples.length === 0) {
      return {
        peakCpu: 0,
        avgCpu: 0,
        peakMemMB: 0,
        avgMemMB: 0,
        cpuCeiling: 100,
      };
    }
    let sumCpu = 0;
    let peakCpu = 0;
    let sumMem = 0;
    let peakMemMB = 0;
    for (const s of samples) {
      sumCpu += s.cpu;
      if (s.cpu > peakCpu) peakCpu = s.cpu;
      sumMem += s.memUsageMB;
      if (s.memUsageMB > peakMemMB) peakMemMB = s.memUsageMB;
    }
    const cpuCeiling =
      view === "cpu"
        ? Math.max(25, Math.ceil(peakCpu / 25) * 25)
        : Math.max(100, Math.ceil(peakCpu / 50) * 50);

    return {
      peakCpu: Number(peakCpu.toFixed(1)),
      avgCpu: Number((sumCpu / samples.length).toFixed(1)),
      peakMemMB: Math.round(peakMemMB),
      avgMemMB: Math.round(sumMem / samples.length),
      cpuCeiling,
    };
  }, [samples, view]);

  const coords = useMemo(() => {
    if (samples.length === 0) return [];
    const usableH = CHART_H - PAD_Y * 2;
    const count = samples.length;
    return samples.map((s, i) => {
      const x = count === 1 ? CHART_W - 6 : (i / (count - 1)) * CHART_W;
      const cpuNorm = Math.min(Math.max(s.cpu / summary.cpuCeiling, 0), 1);
      const memNorm = Math.min(Math.max(s.memPercent / 100, 0), 1);
      return {
        x,
        cpuY: PAD_Y + usableH * (1 - cpuNorm),
        memY: PAD_Y + usableH * (1 - memNorm),
        sample: s,
      };
    });
  }, [samples, summary.cpuCeiling]);

  const cpuPath = useMemo(() => {
    if (coords.length < 2) return "";
    return coords.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.cpuY.toFixed(1)}`).join(" ");
  }, [coords]);

  const cpuArea = useMemo(() => {
    if (coords.length < 2) return "";
    const first = coords[0];
    const last = coords[coords.length - 1];
    return `${cpuPath} L${last.x.toFixed(1)},${CHART_H} L${first.x.toFixed(1)},${CHART_H} Z`;
  }, [cpuPath, coords]);

  const memPath = useMemo(() => {
    if (coords.length < 2) return "";
    return coords.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.memY.toFixed(1)}`).join(" ");
  }, [coords]);

  const memArea = useMemo(() => {
    if (coords.length < 2) return "";
    const first = coords[0];
    const last = coords[coords.length - 1];
    return `${memPath} L${last.x.toFixed(1)},${CHART_H} L${first.x.toFixed(1)},${CHART_H} Z`;
  }, [memPath, coords]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (coords.length === 0 || !svgWrapRef.current) return;
    if (coords.length === 1) {
      setHoverIdx(0);
      return;
    }
    const rect = svgWrapRef.current.getBoundingClientRect();
    const relX = Math.min(Math.max(e.clientX - rect.left, 0), rect.width);
    const ratio = rect.width > 0 ? relX / rect.width : 0;
    const idx = Math.round(ratio * (coords.length - 1));
    setHoverIdx(Math.min(Math.max(idx, 0), coords.length - 1));
  };

  const activePoint = hoverIdx !== null && coords[hoverIdx] ? coords[hoverIdx] : null;
  const latestPoint = coords.length > 0 ? coords[coords.length - 1] : null;
  const maxCeilingLabel = view === "cpu" ? `${summary.cpuCeiling}%` : view === "ram" ? `${tierMemLimitMB}MB` : "100%";
  const midCeilingLabel = view === "cpu" ? `${Math.round(summary.cpuCeiling / 2)}%` : view === "ram" ? `${Math.round(tierMemLimitMB / 2)}MB` : "50%";

  return (
    <div className="pt-4 border-t border-slate-100 space-y-3">
      {/* Header row: Title + Metric filter pills */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            Telemetry ({samples.length}/60)
          </span>
          {!isRunning && samples.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[9px] font-bold uppercase">
              Paused
            </span>
          )}
        </div>

        <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200/70">
          {(["both", "cpu", "ram"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setView(m)}
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                view === m
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {m === "both" ? "Both" : m.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Chart Frame */}
      <div
        ref={svgWrapRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHoverIdx(null)}
        className="relative h-28 w-full rounded-2xl bg-slate-50/80 border border-slate-200/80 overflow-hidden select-none touch-none"
      >
        {/* Horizontal Gridlines & Y-Axis labels */}
        <div className="absolute inset-0 pointer-events-none flex flex-col justify-between py-2 px-2.5 text-[9px] font-mono text-slate-400">
          <div className="flex items-center justify-between border-b border-dashed border-slate-200/80 pb-0.5">
            <span>{maxCeilingLabel}</span>
          </div>
          <div className="flex items-center justify-between border-b border-dashed border-slate-200/70 pb-0.5">
            <span>{midCeilingLabel}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>0</span>
            <span className="text-[9px] text-slate-400">
              {samples.length > 1
                ? `Last ${Math.max(1, Math.round((samples[samples.length - 1].ts - samples[0].ts) / 1000))}s`
                : isRunning
                  ? socketStatus === "reconnecting"
                    ? "Reconnecting..."
                    : "5s interval"
                  : "Offline"}
            </span>
          </div>
        </div>

        {/* SVG Curves */}
        {coords.length > 0 ? (
          <svg
            viewBox={`0 0 ${CHART_W} ${CHART_H}`}
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
          >
            <defs>
              <linearGradient id="cg-cpu-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
              </linearGradient>
              <linearGradient id="cg-mem-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563eb" stopOpacity="0.20" />
                <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {(view === "both" || view === "ram") && memArea && (
              <path d={memArea} fill="url(#cg-mem-fill)" />
            )}
            {(view === "both" || view === "cpu") && cpuArea && (
              <path d={cpuArea} fill="url(#cg-cpu-fill)" />
            )}
            {(view === "both" || view === "ram") && memPath && (
              <path
                d={memPath}
                fill="none"
                stroke="#2563eb"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {(view === "both" || view === "cpu") && cpuPath && (
              <path
                d={cpuPath}
                fill="none"
                stroke="#10b981"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Hover vertical crosshair */}
            {activePoint && (
              <line
                x1={activePoint.x}
                y1={0}
                x2={activePoint.x}
                y2={CHART_H}
                stroke="#64748b"
                strokeWidth="1"
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
        ) : null}

        {/* Non-distorted crisp HTML dots for hover & latest point */}
        {activePoint ? (
          <>
            {(view === "both" || view === "cpu") && (
              <span
                className="absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full bg-emerald-500 ring-2 ring-white shadow-xs pointer-events-none"
                style={{
                  left: `${(activePoint.x / CHART_W) * 100}%`,
                  top: `${(activePoint.cpuY / CHART_H) * 100}%`,
                }}
              />
            )}
            {(view === "both" || view === "ram") && (
              <span
                className="absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full bg-blue-600 ring-2 ring-white shadow-xs pointer-events-none"
                style={{
                  left: `${(activePoint.x / CHART_W) * 100}%`,
                  top: `${(activePoint.memY / CHART_H) * 100}%`,
                }}
              />
            )}
          </>
        ) : (
          latestPoint &&
          isRunning && (
            <>
              {(view === "both" || view === "cpu") && (
                <span
                  className="absolute w-2 h-2 -ml-1 -mt-1 rounded-full bg-emerald-500 ring-2 ring-emerald-200 animate-pulse pointer-events-none"
                  style={{
                    left: `${(latestPoint.x / CHART_W) * 100}%`,
                    top: `${(latestPoint.cpuY / CHART_H) * 100}%`,
                  }}
                />
              )}
              {(view === "both" || view === "ram") && (
                <span
                  className="absolute w-2 h-2 -ml-1 -mt-1 rounded-full bg-blue-600 ring-2 ring-blue-200 animate-pulse pointer-events-none"
                  style={{
                    left: `${(latestPoint.x / CHART_W) * 100}%`,
                    top: `${(latestPoint.memY / CHART_H) * 100}%`,
                  }}
                />
              )}
            </>
          )
        )}

        {/* Empty / Single-sample status overlay */}
        {samples.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center px-4 text-center pointer-events-none">
            <span className="px-2.5 py-1 rounded-lg bg-white/90 border border-slate-200 text-[10px] font-semibold text-slate-500 shadow-2xs">
              {isRunning
                ? "Collecting live samples (updates every 5s)..."
                : "Start server to stream live CPU & RAM metrics"}
            </span>
          </div>
        )}
        {samples.length === 1 && isRunning && !activePoint && (
          <div className="absolute inset-0 flex items-center justify-center px-4 text-center pointer-events-none">
            <span className="px-2.5 py-1 rounded-lg bg-white/90 border border-slate-200 text-[10px] font-semibold text-slate-500 shadow-2xs">
              First sample captured — building live curve...
            </span>
          </div>
        )}

        {/* Interactive Scrub Tooltip */}
        {activePoint && (
          <div
            className="absolute top-1.5 z-10 pointer-events-none px-2.5 py-1.5 rounded-lg bg-slate-900/95 text-white text-[10px] font-mono shadow-lg border border-slate-700/80 whitespace-nowrap"
            style={{
              left:
                activePoint.x > CHART_W * 0.55
                  ? undefined
                  : `${Math.min((activePoint.x / CHART_W) * 100 + 2, 65)}%`,
              right:
                activePoint.x > CHART_W * 0.55
                  ? `${Math.min(100 - (activePoint.x / CHART_W) * 100 + 2, 65)}%`
                  : undefined,
            }}
          >
            <div className="text-slate-400 text-[9px] mb-0.5">
              {formatClock(activePoint.sample.ts)}
            </div>
            <div className="flex items-center space-x-2.5">
              <span className="text-emerald-400 font-bold">
                CPU {activePoint.sample.cpu}%
              </span>
              <span className="text-blue-400 font-bold">
                RAM {activePoint.sample.memUsageMB}/{activePoint.sample.memLimitMB}MB
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Legend + Peak/Avg summary strip */}
      <div className="grid grid-cols-2 gap-2 text-[10px]">
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70">
          <span className="flex items-center space-x-1.5 font-bold text-slate-600">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>CPU</span>
          </span>
          <span className="font-mono font-bold text-slate-800 tabular-nums">
            Peak {summary.peakCpu}% &middot; Avg {summary.avgCpu}%
          </span>
        </div>
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70">
          <span className="flex items-center space-x-1.5 font-bold text-slate-600">
            <span className="w-2 h-2 rounded-full bg-blue-600" />
            <span>RAM</span>
          </span>
          <span className="font-mono font-bold text-slate-800 tabular-nums">
            Peak {summary.peakMemMB}MB &middot; Avg {summary.avgMemMB}MB
          </span>
        </div>
      </div>
    </div>
  );
}
