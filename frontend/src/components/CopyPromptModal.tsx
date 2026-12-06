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
} from 'lucide-react';
import {
  MCP_CLIENT_META,
  buildPersonalizedAgentPrompt,
  mintOrReuseMcpToken,
  type McpClientId,
  type McpPromptConfig,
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
      key={`${initialConfig.client}-${initialConfig.projectId || ''}`}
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
  const [client, setClient] = useState<McpClientId>(initialConfig.client || 'antigravity');
  const [token, setToken] = useState<string | null>(initialToken ?? null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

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
        setError('Please sign in again to generate your prompt.');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [token, onTokenMinted]);

  const loadingToken = (!token && !error) || refreshing;
  const promptText = token
    ? buildPersonalizedAgentPrompt(token, { ...initialConfig, client }, userContext)
    : '';

  const handleRefreshToken = async () => {
    setRefreshing(true);
    setError(null);
    const refreshed = await mintOrReuseMcpToken(token, true);
    if (refreshed) {
      setToken(refreshed);
      onTokenMinted?.(refreshed);
    } else {
      setError('Unable to refresh token right now.');
    }
    setRefreshing(false);
  };

  const handleCopy = async () => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2600);
    } catch {
      setError('Clipboard blocked — please select and copy the text below.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="copy-prompt-modal-title"
    >
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#2563EB] shrink-0">
              <Sparkles size={17} />
            </div>
            <div className="min-w-0">
              <h2 id="copy-prompt-modal-title" className="text-base font-extrabold text-black">
                Copy AI Prompt
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Installs CodeHost MCP globally for {MCP_CLIENT_META[client].label}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close prompt modal"
            className="p-2 rounded-xl text-slate-400 hover:text-black hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {/* Clean Single-Row Client Selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(MCP_CLIENT_META) as McpClientId[]).map((clientId) => (
              <button
                key={clientId}
                type="button"
                onClick={() => setClient(clientId)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                  client === clientId
                    ? 'bg-black text-white border-black'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {MCP_CLIENT_META[clientId].label}
              </button>
            ))}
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
                Paste into your AI coding chat
              </span>
              {token && (
                <button
                  type="button"
                  onClick={() => void handleRefreshToken()}
                  disabled={loadingToken}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-black cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={11} className={loadingToken ? 'animate-spin' : ''} />
                  <span>New token</span>
                </button>
              )}
            </div>

            {loadingToken && !token ? (
              <div className="h-48 rounded-2xl bg-black border border-neutral-800 flex flex-col items-center justify-center gap-2 text-slate-300 text-xs">
                <Loader2 size={18} className="animate-spin text-blue-400" />
                <span>Preparing your global MCP prompt...</span>
              </div>
            ) : (
              <pre className="rounded-2xl bg-black border border-neutral-800 p-4 text-[11px] font-mono text-neutral-200 overflow-x-auto max-h-64 whitespace-pre-wrap leading-relaxed select-all">
                {promptText}
              </pre>
            )}
          </div>

          <p className="text-[11px] text-slate-500">
            Includes your private 90-day MCP token — keep it out of public Git repos.
          </p>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3">
          <Link
            href="/docs#mcp-server"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#2563EB] transition-colors"
          >
            <span>MCP Docs</span>
            <ExternalLink size={12} />
          </Link>

          <button
            type="button"
            disabled={!token || loadingToken}
            onClick={() => void handleCopy()}
            className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm shadow-blue-600/20 transition-all cursor-pointer disabled:opacity-50"
          >
            {copied ? (
              <>
                <Check size={15} />
                <span>Copied! Paste in AI Chat</span>
              </>
            ) : (
              <>
                <Copy size={15} />
                <span>Copy Prompt</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
