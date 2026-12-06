'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, BookOpen, Box, GitBranch, Globe, Plus } from 'lucide-react';
import { STARTER_TEMPLATES_MAP } from '@/lib/starter-templates';

const FEATURED_TEMPLATE_IDS = ['nextjs', 'fastapi', 'express', 'portfolio'] as const;

interface EmptyServersStateProps {
  isUnverified: boolean;
}

export default function EmptyServersState({ isUnverified }: EmptyServersStateProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/85 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      {/* Top Split Hero */}
      <div className="p-6 sm:p-8 lg:p-10 bg-slate-50/50 border-b border-slate-200/80">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Copy & CTAs */}
          <div className="lg:col-span-7 space-y-4">
            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-white border border-slate-200/90 text-[10px] font-mono font-bold uppercase tracking-widest text-[#0052FF] shadow-2xs">
              Ready to Deploy
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0A0B0F] tracking-tight">
              Launch your first cloud server
            </h2>
            <p className="text-sm text-slate-600 max-w-lg leading-relaxed">
              Connect a GitHub repository, upload a ZIP archive, or start from a pre-configured runtime template.
              Every server gets an isolated container and automatic HTTPS on <span className="font-mono text-slate-800">.code-host.online</span>.
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              {isUnverified ? (
                <span className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-slate-200 text-slate-500 text-sm font-semibold cursor-not-allowed select-none">
                  <Plus size={16} />
                  <span>Verify email to create server</span>
                </span>
              ) : (
                <Link
                  href="/dashboard/new"
                  className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-[#0052FF] hover:bg-blue-700 text-white text-sm font-semibold shadow-xs transition-colors"
                >
                  <Plus size={16} />
                  <span>New Server</span>
                </Link>
              )}

              <Link
                href="/docs"
                className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-700 text-sm font-semibold transition-colors"
              >
                <BookOpen size={15} className="text-slate-400" />
                <span>Docs &amp; MCP</span>
              </Link>
            </div>
          </div>

          {/* Right Launch Illustration + 3-Step Pipeline Card */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-xl border border-slate-200/90 p-3 flex items-center justify-center shadow-2xs">
              <Image
                src="/illustrations/launch-first-server.png"
                alt="Launch your first CodeHost server"
                width={420}
                height={315}
                className="w-full max-w-[260px] h-auto object-contain mix-blend-multiply"
              />
            </div>

            <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs space-y-3">
              <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400">
                Deployment Pipeline
              </p>

              {[
                {
                  step: '01',
                  title: 'Source',
                  desc: 'GitHub repo, ZIP upload, or MCP agent',
                  icon: GitBranch,
                },
                {
                  step: '02',
                  title: 'Container Build',
                  desc: 'Auto-detected stack in isolated sandbox',
                  icon: Box,
                },
                {
                  step: '03',
                  title: 'Live HTTPS',
                  desc: 'Instant SSL subdomain & live logs',
                  icon: Globe,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="flex items-center space-x-3 p-2.5 rounded-lg bg-slate-50/80 border border-slate-200/70"
                  >
                    <span className="text-[11px] font-mono font-bold text-[#0052FF] bg-blue-50 border border-blue-200/70 px-1.5 py-0.5 rounded">
                      {item.step}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#0A0B0F]">{item.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{item.desc}</p>
                    </div>
                    <Icon size={15} className="text-slate-400 shrink-0" />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Instant Starter Templates */}
      <div className="p-6 sm:p-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-500">
              Instant Starter Templates
            </h3>
          </div>
          {!isUnverified && (
            <Link
              href="/dashboard/new"
              className="text-xs font-semibold text-[#0052FF] hover:text-blue-700 inline-flex items-center space-x-1"
            >
              <span>All templates</span>
              <ArrowRight size={13} />
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {FEATURED_TEMPLATE_IDS.map((tplId) => {
            const tpl = STARTER_TEMPLATES_MAP[tplId];
            if (!tpl) return null;

            return (
              <Link
                key={tpl.id}
                href={isUnverified ? '#' : `/dashboard/new?template=${tpl.id}`}
                className={`group p-4 rounded-xl border border-slate-200/85 bg-slate-50/40 hover:bg-white hover:border-blue-300 hover:shadow-xs transition-all flex flex-col justify-between ${
                  isUnverified ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-white border border-slate-200/90 text-slate-600">
                      {tpl.tag}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400 group-hover:text-[#0052FF] inline-flex items-center space-x-0.5 transition-colors">
                      <span>Deploy</span>
                      <ArrowRight size={12} />
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-[#0A0B0F] group-hover:text-[#0052FF] transition-colors">
                    {tpl.name}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                    {tpl.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
