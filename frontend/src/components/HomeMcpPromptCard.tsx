"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Copy, Sparkles } from 'lucide-react';
import CopyPromptModal from '@/components/CopyPromptModal';
import {
  MCP_CLIENT_META,
  savePendingPromptConfig,
  type McpClientId,
  type McpPromptConfig,
} from '@/lib/mcp-prompt';

export default function HomeMcpPromptCard() {
  const router = useRouter();
  const [client, setClient] = useState<McpClientId>('antigravity');
  const [modalOpen, setModalOpen] = useState(false);

  const activeConfig: McpPromptConfig = {
    client,
    goal: 'deploy_workspace',
  };

  const handleCopyPromptClick = () => {
    const hasToken = typeof window !== 'undefined' && Boolean(localStorage.getItem('token'));
    if (hasToken) {
      setModalOpen(true);
      return;
    }

    savePendingPromptConfig(activeConfig);
    router.push('/login?redirect=%2Fdashboard%3FmcpPrompt%3D1');
  };

  return (
    <>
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
            Paste one short prompt into Antigravity, Cursor, Claude Code, or Windsurf. Your agent installs CodeHost globally and deploys projects for you.
          </p>
        </div>

        {/* Visual Chat Simulation in Pitch Black */}
        <div className="mt-6 space-y-4">
          <div className="bg-black border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-3 text-xs font-mono">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-800">
              <div className="flex flex-wrap items-center gap-1.5">
                {(Object.keys(MCP_CLIENT_META) as McpClientId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setClient(id)}
                    className={`px-2.5 py-1 rounded-lg font-sans text-[11px] font-semibold transition-colors cursor-pointer ${
                      client === id
                        ? 'bg-blue-600 text-white'
                        : 'bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800'
                    }`}
                  >
                    {MCP_CLIENT_META[id].label}
                  </button>
                ))}
              </div>
              <span className="hidden sm:inline text-[10px] text-neutral-500">
                {MCP_CLIENT_META[client].globalTarget}
              </span>
            </div>

            <div className="space-y-2 text-[11px] leading-relaxed">
              <div className="text-blue-400">
                <span className="text-neutral-500">You:</span> &ldquo;Connect CodeHost MCP globally &amp; deploy my app&rdquo;
              </div>
              <div className="flex items-center gap-2 text-emerald-400">
                <Check size={12} className="shrink-0" />
                <span>Saved globally for all workspaces · Live at https://app.code-host.online</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyPromptClick}
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0052FF] hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-sm shadow-blue-600/20 transition-all cursor-pointer active:scale-[0.99]"
            >
              <Sparkles size={15} />
              <span>Copy AI Prompt</span>
              <Copy size={14} className="opacity-85" />
            </button>

            <Link
              href="/docs#mcp-server"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 transition-colors shrink-0"
            >
              <span>MCP Docs</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </div>

      <CopyPromptModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        initialConfig={activeConfig}
      />
    </>
  );
}
