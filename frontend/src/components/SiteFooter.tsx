"use client";

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { LogoWithText } from '@/components/Logo';

export function SiteFooter() {
  return (
    <footer className="py-20 px-4 sm:px-8 bg-white border-t border-slate-200/80 text-slate-500 font-medium">
      <div className="max-w-7xl mx-auto">
        {/* 4 Clean Columns matching homepage reference */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 lg:gap-12 pb-16 border-b border-slate-100">
          {/* Column 1: PRODUCTS & SOLUTIONS */}
          <div className="space-y-4">
            <h4 className="font-black text-slate-900 text-[11px] uppercase tracking-widest">
              Products &amp; Platform
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li>
                <Link href="/#templates" className="hover:text-blue-600 transition-colors flex items-center space-x-1.5">
                  <span>1-Click Starter Marketplace</span>
                  <span className="text-[9px] font-black uppercase px-1.5 py-0.2 bg-amber-100 text-amber-700 rounded-full">Hot</span>
                </Link>
              </li>
              <li>
                <Link href="/#features" className="hover:text-blue-600 transition-colors">
                  Automated CI/CD Pipelines
                </Link>
              </li>
              <li>
                <Link href="/#databases" className="hover:text-blue-600 transition-colors">
                  Managed PostgreSQL &amp; Redis
                </Link>
              </li>
              <li>
                <Link href="/#features" className="hover:text-blue-600 transition-colors">
                  Scale-to-Zero Auto-Sleep
                </Link>
              </li>
              <li>
                <Link href="/#capabilities" className="hover:text-blue-600 transition-colors">
                  Custom Domains &amp; Free TLS
                </Link>
              </li>
              <li>
                <Link href="/docs#mcp-server" className="hover:text-blue-600 transition-colors flex items-center space-x-1.5">
                  <span>Model Context Protocol (MCP)</span>
                  <span className="text-[9px] font-black uppercase px-1.5 py-0.2 bg-blue-100 text-blue-700 rounded-full">New</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: DEVELOPERS & RUNTIMES */}
          <div className="space-y-4">
            <h4 className="font-black text-slate-900 text-[11px] uppercase tracking-widest">
              Developers &amp; Runtimes
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li>
                <Link href="/#stacks" className="hover:text-blue-600 transition-colors">
                  Universal Framework Detection
                </Link>
              </li>
              <li>
                <Link href="/#stacks" className="hover:text-blue-600 transition-colors">
                  Node, Python, Go, Rust &amp; Bun
                </Link>
              </li>
              <li>
                <Link href="/docs" className="hover:text-blue-600 transition-colors">
                  Dockerfile Custom Sandboxes
                </Link>
              </li>
              <li>
                <Link href="/#features" className="hover:text-blue-600 transition-colors">
                  Live WebSocket Stdout Logs
                </Link>
              </li>
              <li>
                <Link href="/dashboard/profile" className="hover:text-blue-600 transition-colors">
                  API Keys &amp; Agent Tokens
                </Link>
              </li>
              <li>
                <Link href="/docs" className="hover:text-blue-600 transition-colors flex items-center space-x-1 text-blue-600 font-semibold">
                  <span>REST API &amp; CLI Reference</span>
                  <ArrowUpRight size={13} />
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: POLICIES & LICENSING */}
          <div className="space-y-4">
            <h4 className="font-black text-slate-900 text-[11px] uppercase tracking-widest">
              Policies &amp; Governance
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li>
                <Link href="/terms" className="hover:text-blue-600 transition-colors">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-blue-600 transition-colors">
                  Privacy &amp; Cookie Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-blue-600 transition-colors">
                  Student Fair Use Rules
                </Link>
              </li>
              <li>
                <Link href="/#pricing" className="hover:text-blue-600 transition-colors">
                  Transparent Prepaid Pricing
                </Link>
              </li>
              <li>
                <Link href="/docs" className="hover:text-blue-600 transition-colors">
                  Hardened OCI Isolation &amp; Security
                </Link>
              </li>
              <li>
                <Link href="/status" className="hover:text-emerald-600 transition-colors flex items-center space-x-1.5 font-bold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span>System Status: 99.98%</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: ORDER & CONNECT */}
          <div className="space-y-4">
            <h4 className="font-black text-slate-900 text-[11px] uppercase tracking-widest">
              Order &amp; Connect
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li>
                <Link href="/signup" className="hover:text-blue-600 transition-colors flex items-center space-x-1 text-blue-600 font-bold">
                  <span>Start Hosting Free (₹0)</span>
                  <ArrowUpRight size={13} />
                </Link>
              </li>
              <li>
                <Link href="https://discord.gg/gsh2qpEXT4" target="_blank" className="hover:text-[#5865F2] transition-colors flex items-center space-x-1 text-[#5865F2] font-semibold">
                  <span>Discord Community &amp; Tickets</span>
                  <ArrowUpRight size={13} />
                </Link>
              </li>
              <li>
                <Link href="https://github.com/Arsh-Pathan/CodeHost" target="_blank" className="hover:text-slate-900 transition-colors flex items-center space-x-1">
                  <span>GitHub Organization</span>
                  <ArrowUpRight size={13} />
                </Link>
              </li>
              <li>
                <Link href="/#contact" className="hover:text-blue-600 transition-colors flex items-center space-x-1 font-semibold text-slate-700">
                  <span>Contact Support</span>
                  <ArrowUpRight size={13} />
                </Link>
              </li>
              <li>
                <Link
                  href="https://www.trustpilot.com/evaluate/code-host.online"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#00B67A] transition-colors flex items-center space-x-1 font-semibold text-slate-700"
                >
                  <span>Rate us on Trustpilot</span>
                  <ArrowUpRight size={13} />
                </Link>
              </li>
              <li>
                <Link href="/#pricing" className="hover:text-blue-600 transition-colors flex items-center space-x-1.5">
                  <span>Student Hackathon Grants</span>
                  <span className="text-[9px] font-black uppercase px-1.5 py-0.2 bg-emerald-100 text-emerald-700 rounded-full">Apply</span>
                </Link>
              </li>
              <li>
                <Link href="mailto:support@code-host.online" className="hover:text-blue-600 transition-colors flex items-center space-x-1">
                  <span>Priority Support Emergency</span>
                  <ArrowUpRight size={13} />
                </Link>
              </li>
              <li>
                <Link href="https://discord.gg/gsh2qpEXT4" target="_blank" className="hover:text-blue-600 transition-colors flex items-center space-x-1 text-slate-400">
                  <span>Powered by CSky Developments</span>
                  <ArrowUpRight size={13} />
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 flex flex-col md:flex-row justify-between items-center gap-6 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="scale-90 origin-left">
              <LogoWithText />
            </div>
            <span className="text-slate-300 hidden md:inline">|</span>
            <Link href="/#features" className="hover:text-slate-700 transition-colors">Features</Link>
            <Link href="/#templates" className="hover:text-slate-700 transition-colors">Templates</Link>
            <Link href="/#stacks" className="hover:text-slate-700 transition-colors">Compatibility</Link>
            <Link href="/#pricing" className="hover:text-slate-700 transition-colors">Pricing</Link>
            <Link href="/docs" className="hover:text-slate-700 transition-colors">Docs</Link>
            <Link href="https://discord.gg/gsh2qpEXT4" target="_blank" className="hover:text-[#5865F2] transition-colors">Discord</Link>
            <Link href="/terms" className="hover:text-slate-700 transition-colors">Terms</Link>
            <Link href="/privacy" className="hover:text-slate-700 transition-colors">Privacy</Link>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 text-center sm:text-right">
            <p>&copy; {new Date().getFullYear()} CodeHost by Arsh Pathan. All rights reserved.</p>
            <span className="hidden sm:inline text-slate-300">&middot;</span>
            <p className="text-slate-400 text-[11px]">Core infrastructure powered by <strong className="text-slate-600 font-semibold">CSky Developments</strong>.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
