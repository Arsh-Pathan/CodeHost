"use client";

import React, { useState } from 'react';
import {
  Sparkles,
  Check,
  Loader2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
} from 'lucide-react';
import {
  buildGeneralizedAgentPrompt,
  mintOrReuseMcpToken,
} from '@/lib/mcp-prompt';

interface McpSetupCardProps {
  projectId?: string;
  projectName?: string;
  compact?: boolean;
}

export default function McpSetupCard({
  projectId,
  projectName,
  compact = false,
}: McpSetupCardProps) {
  const [mcpToken, setMcpToken] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mintOrReuseToken = async (forceRefresh = false): Promise<string | null> => {
    setGenerating(true);
    setError(null);
    const token = await mintOrReuseMcpToken(mcpToken, forceRefresh);
    setGenerating(false);
    if (token) {
      setMcpToken(token);
      return token;
    }
    setError('Please sign in again to prepare your AI setup prompt.');
    return null;
  };

  const handleCopyPrompt = async (forceRefresh = false) => {
    const token = await mintOrReuseToken(forceRefresh);
    if (!token) return;

    try {
      await navigator.clipboard.writeText(
        buildGeneralizedAgentPrompt(token, { projectId, projectName })
      );
      setCopiedPrompt(true);
      setTimeout(() => {
        setCopiedPrompt(false);
      }, 2800);
    } catch {
      setError('Clipboard permission blocked. Open Preview prompt to copy manually.');
    }
  };

  const previewText = buildGeneralizedAgentPrompt(
    mcpToken || 'YOUR_90_DAY_MCP_TOKEN',
    { projectId, projectName }
  );

  return (
    <div
      className={
        compact
          ? 'space-y-3'
          : 'bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-5'
      }
    >
      <div className="flex items-start space-x-3">
        {!compact && (
          <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Sparkles size={20} />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center flex-wrap gap-2">
            <h3
              className={
                compact
                  ? 'text-xs font-black uppercase tracking-widest text-slate-900'
                  : 'text-sm font-black uppercase tracking-widest text-slate-900'
              }
            >
              Deploy with AI
            </h3>
            <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 border border-blue-100">
              Global Prompt
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            {projectId && projectName
              ? 'Copy one generalized prompt into any AI coding agent to connect globally and deploy this workspace.'
              : 'Copy one generalized prompt into Antigravity, Cursor, Claude Code, or any AI agent to connect globally.'}
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-600">
          {error}
        </div>
      )}

      {/* Primary 1-Click Copy Prompt Action */}
      <button
        type="button"
        onClick={() => void handleCopyPrompt(false)}
        disabled={generating}
        className={`w-full ${compact ? 'py-3 px-4' : 'py-3.5 px-5'} rounded-xl ${
          copiedPrompt
            ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-500/20'
            : 'bg-[#0052FF] hover:bg-blue-700 shadow-blue-500/15'
        } text-white text-xs font-black uppercase tracking-wider shadow-md transition-all flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50`}
      >
        {generating ? (
          <>
            <Loader2 size={15} className="animate-spin" />
            <span>Preparing Prompt...</span>
          </>
        ) : copiedPrompt ? (
          <>
            <Check size={15} />
            <span>Copied! Paste in any AI chat</span>
          </>
        ) : (
          <>
            <Sparkles size={15} />
            <span>{compact ? 'Copy AI Prompt' : 'Copy Generalized AI Prompt'}</span>
          </>
        )}
      </button>

      {/* Compact 3-step micro-guide */}
      <div className="grid grid-cols-3 gap-1.5 bg-slate-50 border border-slate-200/80 rounded-xl p-2 text-[11px] font-semibold text-slate-600 text-center">
        <span className="truncate">1. Copy prompt</span>
        <span className="truncate border-x border-slate-200/80 px-1">2. Paste in AI chat</span>
        <span className="truncate">3. Press Enter</span>
      </div>

      {mcpToken && (
        <p className="text-[11px] text-slate-500 flex items-center space-x-1.5">
          <ShieldAlert size={13} className="shrink-0 text-amber-600" />
          <span>Includes your private 90-day setup token — paste only in your AI agent and never commit to Git.</span>
        </p>
      )}

      {/* Inline Prompt Preview & Quiet Token Refresh (Zero Popups) */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center space-x-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            {showPreview ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            <span>{showPreview ? 'Hide prompt' : 'Preview prompt'}</span>
          </button>

          {!compact && mcpToken && (
            <button
              type="button"
              onClick={() => void handleCopyPrompt(true)}
              disabled={generating}
              className="inline-flex items-center space-x-1 text-xs font-bold text-slate-500 hover:text-blue-600 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={12} className={generating ? 'animate-spin' : ''} />
              <span>Refresh token</span>
            </button>
          )}
        </div>

        {showPreview && (
          <pre className="mt-2 p-4 max-h-64 overflow-y-auto rounded-2xl bg-black text-neutral-200 font-mono text-[11px] leading-relaxed overflow-x-auto whitespace-pre-wrap border border-neutral-800">
            {previewText}
          </pre>
        )}
      </div>
    </div>
  );
}
