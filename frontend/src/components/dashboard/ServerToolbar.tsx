'use client';

import React from 'react';
import { LayoutGrid, LayoutList, RefreshCw, Search, X } from 'lucide-react';
import { DashboardViewMode } from '@/lib/client-hooks';
import { SortOption, StatusFilter } from './types';

interface ServerToolbarProps {
  statusFilter: StatusFilter;
  onStatusFilterChange: (filter: StatusFilter) => void;
  statusCounts: {
    all: number;
    running: number;
    sleeping: number;
    building: number;
    failed: number;
  };
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  searchPlaceholder?: string;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  viewMode: DashboardViewMode;
  onViewModeChange: (mode: DashboardViewMode) => void;
  refreshing: boolean;
  onRefresh: () => void;
  hasBuildingProject: boolean;
}

export default function ServerToolbar({
  statusFilter,
  onStatusFilterChange,
  statusCounts,
  searchQuery,
  onSearchChange,
  searchInputRef,
  searchPlaceholder = 'Search servers or URLs...',
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  refreshing,
  onRefresh,
  hasBuildingProject,
}: ServerToolbarProps) {
  const filterTabs: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: statusCounts.all },
    { id: 'running', label: 'Online', count: statusCounts.running },
    { id: 'sleeping', label: 'Sleeping', count: statusCounts.sleeping },
    ...(statusCounts.building > 0
      ? [{ id: 'building' as const, label: 'Building', count: statusCounts.building }]
      : []),
    ...(statusCounts.failed > 0
      ? [{ id: 'failed' as const, label: 'Failed', count: statusCounts.failed }]
      : []),
  ];

  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      {/* Status Segmented Track */}
      <div className="bg-slate-100/90 p-1 rounded-xl border border-slate-200/70 inline-flex flex-wrap items-center gap-0.5 self-start">
        {filterTabs.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onStatusFilterChange(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center space-x-1.5 ${
                active
                  ? 'bg-white text-[#0A0B0F] shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded ${
                  active ? 'bg-slate-100 text-slate-700' : 'text-slate-400'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Right Controls */}
      <div className="flex flex-wrap items-center gap-2">
        {hasBuildingProject && (
          <div className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-blue-50/90 border border-blue-200/80 text-[11px] font-semibold text-[#0052FF]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0052FF] animate-pulse" />
            <span>Live sync</span>
          </div>
        )}

        {/* Search Input with '/' shortcut hint */}
        <div className="relative flex-1 sm:flex-none sm:w-56 min-w-[180px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full h-9 pl-8.5 pr-8 bg-white border border-slate-200/90 rounded-lg text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0052FF] focus:ring-2 focus:ring-blue-500/10 transition-all"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X size={13} />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="hidden sm:inline-flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 h-5 min-w-5 px-1 rounded border border-slate-200 bg-slate-50 text-[10px] font-mono text-slate-400 pointer-events-none"
            >
              /
            </kbd>
          )}
        </div>

        {/* Sort Selector */}
        <select
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value as SortOption)}
          aria-label="Sort servers"
          className="h-9 px-3 bg-white border border-slate-200/90 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0052FF] cursor-pointer"
        >
          <option value="updated">Recently Updated</option>
          <option value="newest">Newest</option>
          <option value="name">Name (A-Z)</option>
        </select>

        {/* Segmented View Switcher */}
        <div
          role="group"
          aria-label="View mode"
          className="inline-flex items-center bg-slate-100/90 p-0.5 rounded-lg border border-slate-200/80 h-9"
        >
          <button
            type="button"
            onClick={() => onViewModeChange('list')}
            aria-pressed={viewMode === 'list'}
            title="List view"
            className={`h-full px-2 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer ${
              viewMode === 'list'
                ? 'bg-white text-[#0A0B0F] shadow-2xs'
                : 'text-slate-400 hover:text-slate-700'
            }`}
          >
            <LayoutList size={15} />
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('grid')}
            aria-pressed={viewMode === 'grid'}
            title="Grid view"
            className={`h-full px-2 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-white text-[#0A0B0F] shadow-2xs'
                : 'text-slate-400 hover:text-slate-700'
            }`}
          >
            <LayoutGrid size={15} />
          </button>
        </div>

        {/* Refresh Button */}
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          title="Refresh servers"
          aria-label="Refresh servers"
          className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-white border border-slate-200/90 text-slate-500 hover:text-[#0A0B0F] hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin text-[#0052FF]' : ''} />
        </button>
      </div>
    </div>
  );
}
