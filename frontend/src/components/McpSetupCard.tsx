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
import { fetchApi, API_URL } from '@/lib/api';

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
  const mcpEndpoint = `${API_URL.replace(/\/$/, '')}/mcp`;

  const [mcpToken, setMcpToken] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mintOrReuseToken = async (forceRefresh = false): Promise<string | null> => {
    if (mcpToken && !forceRefresh) return mcpToken;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetchApi('/auth/mcp-token', { method: 'POST' });
      if (res?.token) {
        setMcpToken(res.token);
        return res.token;
      }
    } catch {
      // Fallback to active session JWT if /auth/mcp-token is unavailable
    } finally {
      setGenerating(false);
    }

    const sessionToken = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (sessionToken) {
      setMcpToken(sessionToken);
      return sessionToken;
    }

    setError('Please sign in again to prepare your AI setup prompt.');
    return null;
  };

  const buildConfigJson = (token: string) =>
    JSON.stringify(
      {
        mcpServers: {
          codehost: {
            url: mcpEndpoint,
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        },
      },
      null,
      2
    );

  const buildAgentPrompt = (token: string) => {
    const configBlock = buildConfigJson(token);
    const setupSection = [
      '1. Connect CodeHost MCP (skip if the `codehost` MCP tools are already connected):',
      `   - Streamable HTTP URL: ${mcpEndpoint}`,
      `   - Header: Authorization: Bearer ${token}`,
      '',
      '   Add this server to your coding agent MCP config if needed:',
      '   - Antigravity: ~/.gemini/antigravity/mcp_config.json',
      '   - Cursor: ~/.cursor/mcp.json (or project .cursor/mcp.json)',
      `   - Claude Code CLI: claude mcp add --transport http codehost ${mcpEndpoint} --header "Authorization: Bearer ${token}" (or .mcp.json)`,
      '   - Windsurf: ~/.codeium/windsurf/mcp_config.json',
      '',
      '```json',
      configBlock,
      '```',
      '',
      '   Security: Keep this token private and never commit it to Git.',
    ];

    if (projectId && projectName) {
      const liveUrl = `https://${projectName.toLowerCase()}.code-host.online`;
      return [
        `Connect CodeHost MCP (if not already set up) and deploy this workspace to my CodeHost project "${projectName}" (projectId: "${projectId}").`,
        '',
        ...setupSection,
        '',
        '2. Deploy Workspace:',
        `   - Call \`write_project_files\` with \`projectId: "${projectId}"\` to upload the project source files (skip node_modules, .git, .next, dist, build, __pycache__, and .env files).`,
        `   - Call \`deploy_files\` with \`projectId: "${projectId}"\` to build and launch the container.`,
        `   - Call \`get_project_logs\` with \`projectId: "${projectId}"\` to verify the app starts cleanly.`,
        `   - Once live, share the URL: ${liveUrl}`,
      ].join('\n');
    }

    return [
      'Connect CodeHost MCP (if not already set up) and deploy this project to CodeHost.',
      '',
      ...setupSection,
      '',
      '2. Deploy Workspace:',
      '   - Call `list_projects` to view existing projects, or call `create_project` with a unique lowercase slug `name` and `tier: "free"` to create one.',
      '   - Upload this workspace with `write_project_files` (skip node_modules, .git, .next, dist, build, __pycache__, and .env files) and call `deploy_files`, OR call `deploy_github` for a public GitHub repository.',
      '   - Call `get_project_logs` to monitor startup and return the live `https://<name>.code-host.online` URL.',
    ].join('\n');
  };

  const handleCopyPrompt = async (forceRefresh = false) => {
    const token = await mintOrReuseToken(forceRefresh);
    if (!token) return;

    try {
      await navigator.clipboard.writeText(buildAgentPrompt(token));
      setCopiedPrompt(true);
      setTimeout(() => {
        setCopiedPrompt(false);
      }, 2800);
    } catch {
      setError('Clipboard permission blocked. Use Preview prompt below to copy manually.');
    }
  };

  const previewText = buildAgentPrompt(mcpToken || 'YOUR_90_DAY_MCP_TOKEN');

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
              1-Click Prompt
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            {projectId && projectName
              ? 'Paste one prompt into Antigravity, Cursor, or Claude Code — setup and deployment are both included.'
              : 'Paste one prompt into Antigravity, Cursor, or Claude Code to connect CodeHost and deploy projects.'}
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-600">
          {error}
        </div>
      )}

      {/* Single Primary Copy Prompt Action */}
      <button
        type="button"
        onClick={() => void handleCopyPrompt(false)}
        disabled={generating}
        className={`w-full ${compact ? 'py-3 px-4' : 'py-3.5 px-5'} rounded-xl ${
          copiedPrompt
            ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-500/20'
            : 'bg-blue-600 hover:bg-blue-500 shadow-blue-500/15'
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
            <span>Copied! Paste in your AI chat</span>
          </>
        ) : (
          <>
            <Sparkles size={15} />
            <span>{compact ? 'Copy AI Prompt' : 'Copy AI Setup & Deploy Prompt'}</span>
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

      {/* Prompt Preview & Optional Quiet Token Refresh */}
      <div>
        <div className="flex items-center justify-between gap-2">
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
          <pre className="mt-2 p-3.5 max-h-64 overflow-y-auto rounded-2xl bg-slate-50 text-slate-800 font-mono text-[11px] leading-relaxed overflow-x-auto whitespace-pre-wrap border border-slate-200">
            {previewText}
          </pre>
        )}
      </div>
    </div>
  );
}
