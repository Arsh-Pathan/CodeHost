"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowRight, Copy, Sparkles } from 'lucide-react';
import CopyPromptModal from '@/components/CopyPromptModal';
import {
  MCP_CLIENT_META,
  MCP_GOAL_META,
  getMcpEndpointUrl,
  savePendingPromptConfig,
  type McpClientId,
  type McpPromptConfig,
  type McpPromptGoal,
} from '@/lib/mcp-prompt';

export default function HomeMcpPromptCard() {
  const router = useRouter();
  const endpointUrl = getMcpEndpointUrl();

  const [client, setClient] = useState<McpClientId>('antigravity');
  const [goal, setGoal] = useState<McpPromptGoal>('deploy_workspace');
  const [projectName, setProjectName] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const activeConfig: McpPromptConfig = {
    client,
    goal,
    projectName: projectName.trim() || undefined,
    githubUrl: goal === 'deploy_github' ? githubUrl.trim() || undefined : undefined,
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
        className="lg:col-span-7 bg-white rounded-3xl border border-blue-200/90 p-6 sm:p-8 flex flex-col justify-between shadow-xs scroll-mt-24"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
          <div className="sm:col-span-8">
            <div className="flex items-center space-x-2.5">
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-blue-600">
                04 &middot; Deploy with AI (MCP)
              </span>
              <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-black uppercase tracking-wider">
                New
              </span>
            </div>
            <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight mt-2">
              Deploy your apps using AI &mdash; Claude, Cursor &amp; Antigravity.
            </h3>
            <p className="text-sm text-slate-500 font-medium mt-2 leading-relaxed">
              Configure your AI agent setup below and click <strong>Copy Prompt</strong>. Connect directly to our intelligent MCP server for autonomous deployments, docs lookup, diagnostics, and milestone tracking.
            </p>
          </div>
          <div className="sm:col-span-4 flex justify-center">
            <Image
              src="/illustrations/ai-agent-deploy.png"
              alt="AI coding assistant deploying to CodeHost cloud"
              width={320}
              height={240}
              className="w-full max-w-[200px] sm:max-w-full h-auto object-contain mix-blend-multiply"
            />
          </div>
        </div>

        <div className="mt-6 space-y-3.5">
          {/* Interactive Client Selector */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                1. Choose AI Coding Agent
              </span>
              <span className="px-2 py-0.5 rounded-md bg-blue-600/10 border border-blue-200 font-mono text-[10px] font-semibold text-blue-700 truncate max-w-[220px] sm:max-w-none">
                {endpointUrl}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(Object.keys(MCP_CLIENT_META) as McpClientId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setClient(id)}
                  className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    client === id
                      ? 'bg-[#0F172A] text-white border-[#0F172A] shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-200 hover:bg-white'
                  }`}
                >
                  {MCP_CLIENT_META[id].label}
                </button>
              ))}
            </div>
          </div>

          {/* Workflow & Optional Target Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="home-mcp-goal" className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                2. Setup Workflow
              </label>
              <select
                id="home-mcp-goal"
                value={goal}
                onChange={(e) => setGoal(e.target.value as McpPromptGoal)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500 focus:bg-white"
              >
                {(Object.keys(MCP_GOAL_META) as McpPromptGoal[]).map((id) => (
                  <option key={id} value={id}>
                    {MCP_GOAL_META[id].label} &mdash; {MCP_GOAL_META[id].shortDesc}
                  </option>
                ))}
              </select>
            </div>

            {goal === 'deploy_github' ? (
              <div>
                <label htmlFor="home-mcp-github" className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  3. GitHub Repo URL (Optional)
                </label>
                <input
                  id="home-mcp-github"
                  type="url"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/owner/repo"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="home-mcp-project" className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  3. Preferred Subdomain (Optional)
                </label>
                <input
                  id="home-mcp-project"
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  placeholder="my-cool-app"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleCopyPromptClick}
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-sm shadow-blue-600/20 transition-all cursor-pointer active:scale-[0.99]"
            >
              <Sparkles size={15} />
              <span>Copy Prompt</span>
              <Copy size={14} className="opacity-85" />
            </button>

            <Link
              href="/docs#mcp-server"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 transition-colors shrink-0"
            >
              <span>View MCP Docs</span>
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
