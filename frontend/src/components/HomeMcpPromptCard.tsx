"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Copy, Loader2, Sparkles } from 'lucide-react';
import { copyGeneralizedAgentPrompt } from '@/lib/mcp-prompt';

export default function HomeMcpPromptCard() {
  const [copying, setCopying] = useState(false);
  const [copiedState, setCopiedState] = useState<'none' | 'with_token' | 'template'>('none');

  const handleCopyPromptClick = async () => {
    setCopying(true);
    const result = await copyGeneralizedAgentPrompt();
    setCopying(false);

    if (result.ok) {
      setCopiedState(result.withLiveToken ? 'with_token' : 'template');
      setTimeout(() => setCopiedState('none'), 3000);
    }
  };

  const isCopied = copiedState !== 'none';

  return (
    <div
      id="mcp"
      className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 flex flex-col justify-between shadow-xs hover:border-blue-200 transition-colors scroll-mt-24"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-blue-600">
            04 &middot; Deploy with AI (MCP)
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-black uppercase tracking-wider">
            Global Setup
          </span>
        </div>

        <h3 className="text-xl sm:text-2xl font-black text-black tracking-tight mt-2">
          Connect once globally. Deploy from any chat.
        </h3>
        <p className="text-sm text-slate-500 font-medium mt-2 leading-relaxed max-w-xl">
          Copy one universal prompt and paste it into Antigravity, Cursor, Claude Code, or any AI agent. It connects CodeHost globally and deploys your apps for you.
        </p>
      </div>

      {/* Pitch-black chat simulation */}
      <div className="mt-6 space-y-4">
        <div className="bg-black border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-3 text-xs font-mono">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-800">
            <span className="text-[11px] font-semibold text-neutral-300">
              Universal AI Agent Prompt &middot; Works Everywhere
            </span>
            <span className="text-[10px] text-neutral-500 hidden sm:inline">
              api.code-host.online/mcp
            </span>
          </div>

          <div className="space-y-2 text-[11px] leading-relaxed">
            <div className="text-blue-400">
              <span className="text-neutral-500">You:</span> &ldquo;Install CodeHost MCP globally &amp; deploy my project&rdquo;
            </div>
            <div className="flex items-center gap-2 text-emerald-400">
              <Check size={12} className="shrink-0" />
              <span>Saved globally across all workspaces · Live at https://app.code-host.online</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopyPromptClick()}
            disabled={copying}
            className={`flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-white text-xs sm:text-sm font-bold shadow-xs transition-all cursor-pointer active:scale-[0.99] disabled:opacity-60 ${
              isCopied
                ? 'bg-emerald-600 hover:bg-emerald-500'
                : 'bg-[#0052FF] hover:bg-blue-700'
            }`}
          >
            {copying ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                <span>Preparing Prompt...</span>
              </>
            ) : copiedState === 'with_token' ? (
              <>
                <Check size={15} />
                <span>Copied! Paste in your AI chat</span>
              </>
            ) : copiedState === 'template' ? (
              <>
                <Check size={15} />
                <span>Copied Generalized Prompt!</span>
              </>
            ) : (
              <>
                <Sparkles size={15} />
                <span>Copy AI Prompt</span>
                <Copy size={14} className="opacity-85" />
              </>
            )}
          </button>

          <Link
            href="/docs#mcp-server"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 transition-colors shrink-0"
          >
            <span>MCP Docs</span>
            <ArrowRight size={13} />
          </Link>
        </div>

        {copiedState === 'template' && (
          <p className="text-[11px] text-slate-500">
            Prompt copied!{' '}
            <Link href="/login?redirect=%2Fdashboard%2Fprofile" className="text-[#0052FF] font-semibold hover:underline">
              Sign in to auto-embed your 90-day MCP token
            </Link>
            .
          </p>
        )}
      </div>
    </div>
  );
}
