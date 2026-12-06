'use client';

import React from 'react';
import { Loader2, Plus } from 'lucide-react';
import { DashboardProject, formatRamMb, getTierSpec } from './types';

interface OverviewMetricsBarProps {
  projects: DashboardProject[];
  serverLimit: number;
  walletBalance: number;
  unlockingSlot: boolean;
  onUnlockSlot: () => void;
  onOpenTopUp: () => void;
}

export default function OverviewMetricsBar({
  projects,
  serverLimit,
  walletBalance,
  unlockingSlot,
  onUnlockSlot,
  onOpenTopUp,
}: OverviewMetricsBarProps) {
  let onlineCount = 0;
  let sleepingCount = 0;
  let buildingCount = 0;
  let failedCount = 0;
  let totalCpus = 0;
  let totalRamMb = 0;
  let totalStorageGb = 0;
  let monthlyCredits = 0;

  for (const project of projects) {
    if (project.status === 'running') onlineCount++;
    else if (project.status === 'idle' || project.status === 'stopped') sleepingCount++;
    else if (project.status === 'building' || project.status === 'queued') buildingCount++;
    else if (project.status === 'failed') failedCount++;

    const spec = getTierSpec(project.tier);
    totalCpus += spec.cpus;
    totalRamMb += spec.ramMb;
    totalStorageGb += spec.storageGb;
    monthlyCredits += spec.creditsPerMonth;
  }

  const isLimitReached = projects.length >= serverLimit;
  const capacityPercent = serverLimit > 0 ? Math.min(100, Math.round((projects.length / serverLimit) * 100)) : 0;

  const statusParts: string[] = [];
  if (sleepingCount > 0) statusParts.push(`${sleepingCount} sleeping`);
  if (buildingCount > 0) statusParts.push(`${buildingCount} building`);
  if (failedCount > 0) statusParts.push(`${failedCount} failed`);
  const activeSubtext =
    projects.length === 0
      ? 'No servers deployed yet'
      : statusParts.length > 0
      ? statusParts.join(' · ')
      : 'All servers healthy';

  const formattedCpus = Number.isInteger(totalCpus) ? `${totalCpus}` : totalCpus.toFixed(1);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/85 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="grid grid-cols-2 lg:grid-cols-4">
        {/* 1. Active Servers */}
        <div className="p-4 sm:p-5 border-b border-r border-slate-200/80 lg:border-b-0 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Active Servers
            </span>
            {onlineCount > 0 && (
              <span className="inline-flex items-center space-x-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 rounded-md">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live</span>
              </span>
            )}
          </div>
          <div className="mt-2 flex items-baseline space-x-1">
            <span className="text-2xl font-bold text-[#0A0B0F] tracking-tight font-mono tabular-nums">
              {onlineCount}
            </span>
            <span className="text-xs font-mono font-medium text-slate-400 tabular-nums">
              / {projects.length}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 truncate">{activeSubtext}</p>
        </div>

        {/* 2. Server Slots */}
        <div className="p-4 sm:p-5 border-b border-slate-200/80 lg:border-b-0 lg:border-r flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Server Slots
            </span>
            {isLimitReached ? (
              <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded-md">
                Limit reached
              </span>
            ) : (
              <span className="text-[10px] font-mono font-medium text-slate-500 tabular-nums">
                {serverLimit - projects.length} free
              </span>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex items-baseline space-x-1">
              <span className="text-2xl font-bold text-[#0A0B0F] tracking-tight font-mono tabular-nums">
                {projects.length}
              </span>
              <span className="text-xs font-mono font-medium text-slate-400 tabular-nums">
                / {serverLimit}
              </span>
            </div>

            {isLimitReached && (
              <button
                type="button"
                onClick={onUnlockSlot}
                disabled={unlockingSlot}
                className="inline-flex items-center space-x-1 px-2 py-1 rounded-lg bg-blue-50 hover:bg-[#0052FF] text-[#0052FF] hover:text-white border border-blue-200/80 hover:border-[#0052FF] text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              >
                {unlockingSlot ? (
                  <Loader2 size={11} className="animate-spin" />
                ) : (
                  <Plus size={11} />
                )}
                <span>Unlock +1 (25 cr)</span>
              </button>
            )}
          </div>

          <div className="mt-2">
            {serverLimit <= 10 ? (
              <div className="flex items-center gap-1" aria-label={`${projects.length} of ${serverLimit} slots used`}>
                {Array.from({ length: serverLimit }).map((_, idx) => {
                  const used = idx < projects.length;
                  return (
                    <span
                      key={idx}
                      className={`h-1.5 flex-1 rounded-full transition-colors ${
                        used ? (isLimitReached ? 'bg-amber-500' : 'bg-[#0052FF]') : 'bg-slate-100'
                      }`}
                    />
                  );
                })}
              </div>
            ) : (
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isLimitReached ? 'bg-amber-500' : 'bg-[#0052FF]'
                  }`}
                  style={{ width: `${capacityPercent}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {/* 3. Allocated Compute */}
        <div className="p-4 sm:p-5 border-r border-slate-200/80 flex flex-col justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Allocated Compute
          </span>
          <div className="mt-2 flex items-baseline space-x-1.5 truncate">
            <span className="text-lg sm:text-xl font-bold text-[#0A0B0F] tracking-tight font-mono tabular-nums truncate">
              {projects.length === 0 ? '0 vCPU' : `${formattedCpus} vCPU`}
            </span>
            <span className="text-slate-300 font-mono">·</span>
            <span className="text-sm sm:text-base font-semibold text-slate-700 font-mono tabular-nums">
              {projects.length === 0 ? '0 MB' : formatRamMb(totalRamMb)}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 truncate font-mono">
            {totalStorageGb} GB NVMe across {projects.length} {projects.length === 1 ? 'server' : 'servers'}
          </p>
        </div>

        {/* 4. Compute Credits */}
        <div className="p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Compute Credits
            </span>
            <button
              type="button"
              onClick={onOpenTopUp}
              className="text-[11px] font-semibold text-[#0052FF] hover:text-blue-700 transition-colors cursor-pointer"
            >
              + Top up
            </button>
          </div>
          <div className="mt-2 flex items-baseline space-x-1">
            <span className="text-2xl font-bold text-[#0A0B0F] tracking-tight font-mono tabular-nums">
              {walletBalance}
            </span>
            <span className="text-xs font-mono font-semibold text-slate-400">cr</span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 truncate">
            {monthlyCredits > 0 ? `${monthlyCredits} cr/mo est.` : 'Free tier · ₹0/mo'}
          </p>
        </div>
      </div>
    </div>
  );
}
