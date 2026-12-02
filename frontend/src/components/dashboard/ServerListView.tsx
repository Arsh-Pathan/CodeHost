'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Check,
  Clock,
  Copy,
  Cpu,
  ExternalLink,
  FolderCode,
  GitBranch,
  Globe,
  Loader2,
  Play,
  Square,
  Terminal,
} from 'lucide-react';
import {
  DashboardProject,
  formatExactTime,
  formatRamMb,
  formatRelativeTime,
  getServerIconMeta,
  getStatusMeta,
  getTierSpec,
  isFreeRenewalSoon,
  parseRepoSlug,
} from './types';

interface ServerListViewProps {
  projects: DashboardProject[];
  nowMs: number | null;
  copiedId: string | null;
  onCopyUrl: (projectId: string, domain: string) => void;
  cardActionLoading: Record<string, boolean>;
  onQuickAction: (projectId: string, projectName: string, action: 'restart' | 'stop') => void;
  showOwner?: boolean;
}

export default function ServerListView({
  projects,
  nowMs,
  copiedId,
  onCopyUrl,
  cardActionLoading,
  onQuickAction,
  showOwner = false,
}: ServerListViewProps) {
  return (
    <div className="space-y-3">
      {projects.map((project, index) => {
        const status = getStatusMeta(project.status);
        const tier = getTierSpec(project.tier);
        const domain = project.customDomain || `${project.name.toLowerCase()}.code-host.online`;
        const repoSlug = parseRepoSlug(project.repoUrl);
        const iconMeta = getServerIconMeta(project.name);
        const ServerIcon = iconMeta.icon;
        const isRunning = project.status === 'running';
        const isBuilding = project.status === 'building' || project.status === 'queued';
        const busy = Boolean(cardActionLoading[project.id]);
        const updatedAt = project.updatedAt || project.createdAt;
        const renewSoon = isFreeRenewalSoon(project, nowMs);
        const staggerDelay = `${Math.min(index * 35, 210)}ms`;

        return (
          <div
            key={project.id}
            style={{ animationDelay: staggerDelay }}
            className="group relative bg-white rounded-2xl border border-slate-200/85 hover:border-blue-300/80 hover:shadow-md transition-all p-4 sm:px-5 sm:py-4 overflow-hidden animate-fadeIn shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              {/* Left & Center: Identity + Readable Metadata */}
              <div className="flex items-start sm:items-center space-x-3.5 min-w-0 flex-1">
                <Link
                  href={`/dashboard/project/${project.id}`}
                  className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${iconMeta.containerClass}`}
                  aria-label={`Open ${project.name}`}
                >
                  <ServerIcon size={20} />
                </Link>

                <div className="min-w-0 flex-1 space-y-1.5">
                  {/* Top Line: Server Name + Status + Optional Badges */}
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/dashboard/project/${project.id}`}
                      className="text-[15px] font-bold text-[#0F172A] group-hover:text-[#2563EB] transition-colors truncate"
                    >
                      {project.name}
                    </Link>

                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${status.pillClass}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full mr-1.5 ${status.dotClass} ${
                          status.pulse ? 'animate-pulse' : ''
                        }`}
                      />
                      {status.label}
                    </span>

                    {project.customDomain && (
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-50 text-[#2563EB] border border-blue-200/70">
                        Custom Domain
                      </span>
                    )}

                    {showOwner && project.user && (
                      <span
                        title={project.user.email}
                        className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200/80"
                      >
                        @{project.user.username}
                      </span>
                    )}

                    {renewSoon && (
                      <Link
                        href={`/dashboard/project/${project.id}?renew=1`}
                        className="text-[10px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/90 hover:bg-amber-100 transition-colors"
                      >
                        Renew soon
                      </Link>
                    )}
                  </div>

                  {/* Second Line: Domain + Metadata Pills */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                    {/* URL & Copy */}
                    <div className="inline-flex items-center space-x-1.5 min-w-0 max-w-full">
                      <Globe size={12} className={isRunning ? 'text-[#2563EB] shrink-0' : 'text-slate-400 shrink-0'} />
                      <span
                        className={`font-mono truncate max-w-[230px] sm:max-w-[300px] ${
                          isRunning ? 'text-slate-700' : 'text-slate-400'
                        }`}
                      >
                        {domain}
                      </span>
                      <button
                        type="button"
                        onClick={() => onCopyUrl(project.id, domain)}
                        title="Copy server URL"
                        aria-label={`Copy URL for ${project.name}`}
                        className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                      >
                        {copiedId === project.id ? (
                          <Check size={12} className="text-emerald-600" />
                        ) : (
                          <Copy size={11} />
                        )}
                      </button>
                    </div>

                    <span className="hidden sm:inline text-slate-200" aria-hidden="true">|</span>

                    {/* Tier + Hardware Specs */}
                    <div className="inline-flex items-center space-x-1.5">
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold uppercase tracking-wider border ${tier.badgeClass}`}
                      >
                        {tier.label}
                      </span>
                      <span className="inline-flex items-center space-x-1 text-[11px] font-mono text-slate-500 tabular-nums">
                        <Cpu size={11} className="text-slate-400 shrink-0" />
                        <span>
                          {tier.cpus} vCPU · {formatRamMb(tier.ramMb)}
                        </span>
                      </span>
                    </div>

                    <span className="hidden sm:inline text-slate-200" aria-hidden="true">|</span>

                    {/* Deployment Source */}
                    <div className="inline-flex items-center space-x-1.5 text-[11px] text-slate-500 min-w-0">
                      {repoSlug ? (
                        <>
                          <GitBranch size={12} className="text-[#2563EB] shrink-0" />
                          <span className="font-medium text-slate-700 truncate max-w-[170px]" title={repoSlug}>
                            {repoSlug}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-500 border border-slate-200/70 shrink-0">
                            {project.repoBranch || 'main'}
                          </span>
                        </>
                      ) : (
                        <>
                          <FolderCode size={12} className="text-slate-400 shrink-0" />
                          <span className="font-medium">Files / ZIP</span>
                        </>
                      )}
                    </div>

                    <span className="hidden sm:inline text-slate-200" aria-hidden="true">|</span>

                    {/* Updated Time */}
                    <span
                      title={formatExactTime(updatedAt)}
                      className="inline-flex items-center space-x-1 text-[11px] text-slate-400 font-medium tabular-nums"
                    >
                      <Clock size={11} className="shrink-0" />
                      <span>Updated {formatRelativeTime(updatedAt)}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Friendly Action Controls */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2.5 border-t border-slate-100 lg:pt-0 lg:border-t-0 shrink-0">
                {isRunning && (
                  <a
                    href={`https://${domain}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Open https://${domain}`}
                    className="h-9 px-3 inline-flex items-center space-x-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#2563EB] border border-blue-200/70 text-xs font-semibold transition-colors"
                  >
                    <ExternalLink size={13} />
                    <span>Open</span>
                  </a>
                )}

                {!isBuilding && (
                  <button
                    type="button"
                    onClick={() => onQuickAction(project.id, project.name, isRunning ? 'stop' : 'restart')}
                    disabled={busy}
                    className={`h-9 px-3 inline-flex items-center space-x-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                      isRunning
                        ? 'bg-white border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50/40'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {busy ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : isRunning ? (
                      <Square size={12} />
                    ) : (
                      <Play size={12} />
                    )}
                    <span>{isRunning ? 'Stop' : 'Start'}</span>
                  </button>
                )}

                <Link
                  href={`/dashboard/project/${project.id}`}
                  className="h-9 px-3.5 inline-flex items-center space-x-1.5 rounded-xl bg-[#0F172A] hover:bg-[#2563EB] text-white text-xs font-semibold transition-colors shadow-2xs"
                >
                  <Terminal size={13} />
                  <span>Open Console</span>
                  <ArrowUpRight size={12} className="opacity-80" />
                </Link>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
