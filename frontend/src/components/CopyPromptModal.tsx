"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  X,
  Copy,
  Check,
  Sparkles,
  RefreshCw,
  Loader2,
  ShieldAlert,
  ExternalLink,
  Terminal,
} from 'lucide-react';
import {
  MCP_CLIENT_META,
  MCP_GOAL_META,
  buildMcpServerConfigJson,
  buildPersonalizedAgentPrompt,
  mintOrReuseMcpToken,
  type McpClientId,
  type McpPromptConfig,
  type McpPromptGoal,
} from '@/lib/mcp-prompt';

interface CopyPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialConfig: McpPromptConfig;
  initialToken?: string | null;
  userContext?: {
    username?: string | null;
    email?: string | null;
    tier?: string | null;
  };
  onTokenMinted?: (token: string) => void;
}

export default function CopyPromptModal({
  isOpen,
  onClose,
  initialConfig,
  initialToken = null,
  userContext,
  onTokenMinted,
}: CopyPromptModalProps) {
  if (!isOpen) return null;
  return (
    <CopyPromptModalInner
      key={`${initialConfig.client}-${initialConfig.goal}-${initialConfig.projectId || ''}-${initialConfig.githubUrl || ''}`}
      onClose={onClose}
      initialConfig={initialConfig}
      initialToken={initialToken}
      userContext={userContext}
      onTokenMinted={onTokenMinted}
    />
  );
}

function CopyPromptModalInner({
  onClose,
  initialConfig,
  initialToken,
  userContext,
  onTokenMinted,
}: Omit<CopyPromptModalProps, 'isOpen'>) {
  const [config, setConfig] = useState<McpPromptConfig>(initialConfig);
  const [token, setToken] = useState<string | null>(initialToken ?? null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedMode, setCopiedMode] = useState<'prompt' | 'json' | null>(null);

  useEffect(() => {
    if (token) return;
    let cancelled = false;

    void Promise.resolve().then(async () => {
      const minted = await mintOrReuseMcpToken(null, false);
      if (cancelled) return;
      if (minted) {
        setToken(minted);
        onTokenMinted?.(minted);
      } else {
        setError('Could not mint an MCP token. Please refresh your session or sign in again.');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [token, onTokenMinted]);

  const loadingToken = (!token && !error) || refreshing;
  const clientMeta = MCP_CLIENT_META[config.client];
  const promptText = token ? buildPersonalizedAgentPrompt(token, config, userContext) : '';
  const configJson = token ? buildMcpServerConfigJson(token) : '';

  const handleRefreshToken = async () => {
    setRefreshing(true);
    setError(null);
    const refreshed = await mintOrReuseMcpToken(token, true);
    if (refreshed) {
      setToken(refreshed);
      onTokenMinted?.(refreshed);
    } else {
      setError('Unable to refresh MCP token right now.');
    }
    setRefreshing(false);
  };

  const handleCopy = async (mode: 'prompt' | 'json') => {
    if (!token) return;
    const text = mode === 'prompt' ? promptText : configJson;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode(null), 2600);
    } catch {
      setError('Clipboard access was denied. Select the text below and copy manually.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="copy-prompt-modal-title"
    >
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#2563EB] shrink-0">
              <Sparkles size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id="copy-prompt-modal-title" className="text-base font-extrabold text-[#0F172A]">
                  Your Personalized AI Prompt
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
                  90-Day MCP Token Included
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {userContext?.username
                  ? `Configured for ${userContext.username}${config.projectName ? ` · project "${config.projectName}"` : ''}`
                  : 'Ready to paste directly into your AI coding agent'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close prompt modal"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                AI Coding Agent
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(MCP_CLIENT_META) as McpClientId[]).map((clientId) => (
                  <button
                    key={clientId}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, client: clientId }))}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                      config.client === clientId
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {MCP_CLIENT_META[clientId].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Workflow Goal
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(MCP_GOAL_META) as McpPromptGoal[]).map((goalId) => (
                  <button
                    key={goalId}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, goal: goalId }))}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer truncate ${
                      config.goal === goalId
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                    title={MCP_GOAL_META[goalId].shortDesc}
                  >
                    {MCP_GOAL_META[goalId].label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-slate-600">
            <Terminal size={14} className="text-[#2563EB] shrink-0 mt-0.5" />
            <span>{clientMeta.hint}</span>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700 flex items-center gap-2">
              <ShieldAlert size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Generated Setup &amp; Action Prompt
              </span>
              {token && (
                <button
                  type="button"
                  onClick={() => void handleRefreshToken()}
                  disabled={loadingToken}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={11} className={loadingToken ? 'animate-spin' : ''} />
                  <span>Rotate token</span>
                </button>
              )}
            </div>

            {loadingToken && !token ? (
              <div className="h-56 rounded-2xl bg-[#0F172A] flex flex-col items-center justify-center gap-2 text-slate-300 text-xs">
                <Loader2 size={20} className="animate-spin text-blue-400" />
                <span>Minting your 90-day MCP token &amp; preparing prompt...</span>
              </div>
            ) : (
              <pre className="rounded-2xl bg-[#0F172A] border border-slate-800 p-4 text-[11px] font-mono text-slate-200 overflow-x-auto max-h-64 whitespace-pre-wrap leading-relaxed select-all">
                {promptText || 'Unable to generate prompt.'}
              </pre>
            )}
          </div>

          <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200/80 rounded-xl px-3.5 py-2 font-medium">
            Keep this prompt private — it embeds a 90-day MCP Bearer token authorized for your account. Change your password anytime in Profile to revoke existing tokens.
          </p>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/docs#mcp-server"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#2563EB] transition-colors"
          >
            <span>MCP Documentation</span>
            <ExternalLink size={12} />
          </Link>

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              disabled={!token || loadingToken}
              onClick={() => void handleCopy('json')}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {copiedMode === 'json' ? (
                <>
                  <Check size={14} className="text-emerald-600" />
                  <span>JSON Copied</span>
                </>
              ) : (
                <>
                  <Copy size={14} />
                  <span>Copy JSON Only</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!token || loadingToken}
              onClick={() => void handleCopy('prompt')}
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm shadow-blue-600/20 transition-all cursor-pointer disabled:opacity-50"
            >
              {copiedMode === 'prompt' ? (
                <>
                  <Check size={15} />
                  <span>Copied to Clipboard!</span>
                </>
              ) : (
                <>
                  <Copy size={15} />
                  <span>Copy to Clipboard</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
