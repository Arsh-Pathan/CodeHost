'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Check,
  Copy,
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
  getProjectMonogram,
  getStatusMeta,
  getTierSpec,
  parseRepoSlug,
} from './types';

interface ServerListViewProps {
  projects: DashboardProject[];
  copiedId: string | null;
  onCopyUrl: (projectId: string, domain: string) => void;
  cardActionLoading: Record<string, boolean>;
  onQuickAction: (projectId: string, projectName: string, action: 'restart' | 'stop') => void;
}

export default function ServerListView({
  projects,
  copiedId,
  onCopyUrl,
  cardActionLoading,
  onQuickAction,
}: ServerListViewProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/85 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      {/* Desktop Table Header */}
      <div className="hidden lg:grid lg:grid-cols-[minmax(240px,1.7fr)_110px_minmax(150px,1.1fr)_175px_100px_190px] items-center gap-4 px-5 py-2.5 bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        <div>Server</div>
        <div>Status</div>
        <div>Source</div>
        <div>Plan &amp; Specs</div>
        <div>Updated</div>
        <div className="text-right">Actions</div>
      </div>

      {/* Rows */}
      <div>
        {projects.map((project, index) => {
          const status = getStatusMeta(project.status);
          const tier = getTierSpec(project.tier);
          const domain = project.customDomain || `${project.name.toLowerCase()}.code-host.online`;
          const repoSlug = parseRepoSlug(project.repoUrl);
          const monogram = getProjectMonogram(project.name);
          const isRunning = project.status === 'running';
          const isBuilding = project.status === 'building' || project.status === 'queued';
          const busy = Boolean(cardActionLoading[project.id]);
          const updatedAt = project.updatedAt || project.createdAt;
          const staggerDelay = `${Math.min(index * 35, 210)}ms`;

          return (
            <div
              key={project.id}
              style={{ animationDelay: staggerDelay }}
              className="relative group border-t border-slate-100 first:border-t-0 hover:bg-slate-50/75 transition-colors animate-fadeIn"
            >
              {/* Left Status Accent Rail */}
              <span
                aria-hidden="true"
                className={`absolute inset-y-0 left-0 w-[3px] ${status.barClass}`}
              />

              {/* Desktop Row */}
              <div className="hidden lg:grid lg:grid-cols-[minmax(240px,1.7fr)_110px_minmax(150px,1.1fr)_175px_100px_190px] items-center gap-4 px-5 py-3.5">
                {/* Server Cell */}
                <div className="flex items-center space-x-3 min-w-0">
                  <Link
                    href={`/dashboard/project/${project.id}`}
                    className="w-9 h-9 rounded-lg border border-slate-200/90 bg-slate-50 font-mono text-xs font-bold text-slate-700 group-hover:border-blue-200 group-hover:bg-blue-50/70 group-hover:text-[#2563EB] flex items-center justify-center shrink-0 transition-colors"
                  >
                    {monogram}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center space-x-2 min-w-0">
                      <Link
                        href={`/dashboard/project/${project.id}`}
                        className="text-sm font-bold text-[#0F172A] group-hover:text-[#2563EB] transition-colors truncate"
                      >
                        {project.name}
                      </Link>
                      {project.customDomain && (
                        <span className="shrink-0 text-[9px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-50 text-[#2563EB] border border-blue-200/70">
                          Custom
                        </span>
                      )}
                    </div>
                    <div className="flex items-center space-x-1.5 mt-0.5 min-w-0">
                      <Globe size={11} className={isRunning ? 'text-slate-400 shrink-0' : 'text-slate-300 shrink-0'} />
                      <span
                        className={`text-xs font-mono truncate ${
                          isRunning ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        {domain}
                      </span>
                      <button
                        type="button"
                        onClick={() => onCopyUrl(project.id, domain)}
                        title="Copy server URL"
                        aria-label={`Copy URL for ${project.name}`}
                        className="p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
                      >
                        {copiedId === project.id ? (
                          <Check size={12} className="text-emerald-600" />
                        ) : (
                          <Copy size={11} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Status Cell */}
                <div>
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
                </div>

                {/* Source Cell */}
                <div className="min-w-0">
                  {repoSlug ? (
                    <div className="flex items-center space-x-1.5 min-w-0">
                      <GitBranch size={13} className="text-[#2563EB] shrink-0" />
                      <span className="text-xs font-medium text-slate-700 truncate" title={repoSlug}>
                        {repoSlug}
                      </span>
                      <span className="shrink-0 text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-500 border border-slate-200/70">
                        {project.repoBranch || 'main'}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center space-x-1.5 text-slate-500 min-w-0">
                      <FolderCode size={13} className="text-slate-400 shrink-0" />
                      <span className="text-xs font-medium truncate">Files / ZIP</span>
                    </div>
                  )}
                </div>

                {/* Plan & Specs Cell */}
                <div className="flex items-center space-x-2 min-w-0">
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider border ${tier.badgeClass}`}
                  >
                    {tier.label}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 truncate tabular-nums">
                    {tier.cpus} vCPU · {formatRamMb(tier.ramMb)}
                  </span>
                </div>

                {/* Updated Cell */}
                <div>
                  <span
                    title={formatExactTime(updatedAt)}
                    className="text-xs text-slate-500 font-medium tabular-nums"
                  >
                    {formatRelativeTime(updatedAt)}
                  </span>
                </div>

                {/* Actions Cell */}
                <div className="flex items-center justify-end space-x-1.5">
                  {isRunning && (
                    <a
                      href={`https://${domain}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Open https://${domain}`}
                      aria-label={`Open ${project.name}`}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-white border border-slate-200/90 text-slate-500 hover:text-[#2563EB] hover:border-blue-200 transition-colors"
                    >
                      <ExternalLink size={13} />
                    </a>
                  )}

                  {!isBuilding && (
                    <button
                      type="button"
                      onClick={() => onQuickAction(project.id, project.name, isRunning ? 'stop' : 'restart')}
                      disabled={busy}
                      className={`h-8 px-2.5 inline-flex items-center space-x-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                        isRunning
                          ? 'bg-white border-slate-200/90 text-slate-600 hover:text-rose-600 hover:border-rose-200'
                          : 'bg-emerald-50 border-emerald-200/80 text-emerald-700 hover:bg-emerald-100'
                      }`}
                    >
                      {busy ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : isRunning ? (
                        <Square size={11} />
                      ) : (
                        <Play size={11} />
                      )}
                      <span>{isRunning ? 'Stop' : 'Wake'}</span>
                    </button>
                  )}

                  <Link
                    href={`/dashboard/project/${project.id}`}
                    className="h-8 px-2.5 inline-flex items-center space-x-1 rounded-lg bg-slate-900 hover:bg-[#2563EB] text-white text-[11px] font-semibold transition-colors"
                  >
                    <Terminal size={12} />
                    <span>Console</span>
                    <ArrowUpRight size={11} className="opacity-75" />
                  </Link>
                </div>
              </div>

              {/* Mobile / Tablet Row */}
              <div className="lg:hidden p-4 pl-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center space-x-3 min-w-0">
                    <Link
                      href={`/dashboard/project/${project.id}`}
                      className="w-9 h-9 rounded-lg border border-slate-200/90 bg-slate-50 font-mono text-xs font-bold text-slate-700 flex items-center justify-center shrink-0"
                    >
                      {monogram}
                    </Link>
                    <div className="min-w-0">
                      <div className="flex items-center space-x-1.5">
                        <Link
                          href={`/dashboard/project/${project.id}`}
                          className="text-sm font-bold text-[#0F172A] truncate"
                        >
                          {project.name}
                        </Link>
                        {project.customDomain && (
                          <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.2 rounded bg-blue-50 text-[#2563EB] border border-blue-200/70">
                            Custom
                          </span>
                        )}
                      </div>
                      <div className="flex items-center space-x-1.5 mt-0.5 min-w-0">
                        <span className="text-xs font-mono text-slate-500 truncate">{domain}</span>
                        <button
                          type="button"
                          onClick={() => onCopyUrl(project.id, domain)}
                          aria-label={`Copy URL for ${project.name}`}
                          className="p-0.5 text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer"
                        >
                          {copiedId === project.id ? (
                            <Check size={12} className="text-emerald-600" />
                          ) : (
                            <Copy size={11} />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${status.pillClass}`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full mr-1.5 ${status.dotClass} ${
                        status.pulse ? 'animate-pulse' : ''
                      }`}
                    />
                    {status.label}
                  </span>
                </div>

                {/* Compact Metadata */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-500">
                  <span className="inline-flex items-center space-x-1">
                    {repoSlug ? (
                      <>
                        <GitBranch size={12} className="text-[#2563EB]" />
                        <span className="font-medium text-slate-700 truncate max-w-[160px]">{repoSlug}</span>
                        <span className="font-mono text-[10px] text-slate-400">
                          ({project.repoBranch || 'main'})
                        </span>
                      </>
                    ) : (
                      <>
                        <FolderCode size={12} className="text-slate-400" />
                        <span>Files / ZIP</span>
                      </>
                    )}
                  </span>

                  <span className="inline-flex items-center space-x-1.5">
                    <span
                      className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold uppercase border ${tier.badgeClass}`}
                    >
                      {tier.label}
                    </span>
                    <span className="font-mono tabular-nums">
                      {tier.cpus} vCPU · {formatRamMb(tier.ramMb)}
                    </span>
                  </span>

                  <span className="text-slate-400">Updated {formatRelativeTime(updatedAt)}</span>
                </div>

                {/* Mobile Actions */}
                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-1.5">
                    {isRunning && (
                      <a
                        href={`https://${domain}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-2.5 inline-flex items-center space-x-1 rounded-lg bg-blue-50 text-[#2563EB] text-[11px] font-semibold border border-blue-200/70"
                      >
                        <ExternalLink size={12} />
                        <span>Open</span>
                      </a>
                    )}

                    {!isBuilding && (
                      <button
                        type="button"
                        onClick={() => onQuickAction(project.id, project.name, isRunning ? 'stop' : 'restart')}
                        disabled={busy}
                        className={`h-8 px-2.5 inline-flex items-center space-x-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                          isRunning
                            ? 'bg-white border-slate-200 text-slate-600'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        }`}
                      >
                        {busy ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : isRunning ? (
                          <Square size={11} />
                        ) : (
                          <Play size={11} />
                        )}
                        <span>{isRunning ? 'Stop' : 'Wake'}</span>
                      </button>
                    )}
                  </div>

                  <Link
                    href={`/dashboard/project/${project.id}`}
                    className="h-8 px-3 inline-flex items-center space-x-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold"
                  >
                    <Terminal size={12} />
                    <span>Console</span>
                    <ArrowUpRight size={11} />
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
