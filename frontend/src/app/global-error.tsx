"use client";

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Home, MessageSquare, RefreshCw } from 'lucide-react';
import { LogoSvg } from '@/components/Logo';
import { SiteFooter } from '@/components/SiteFooter';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-[#0A0B0F] font-sans antialiased flex flex-col justify-between">
        {/* Matching Homepage Header */}
        <header className="fixed top-0 w-full z-50 bg-white/85 backdrop-blur-2xl px-4 sm:px-8 py-3.5 flex items-center justify-between border-b border-slate-100/80">
          <Link href="/" className="flex items-center gap-2.5 text-inherit no-underline">
            <LogoSvg className="w-9 h-9 shrink-0" />
            <span className="text-2xl font-black tracking-tight text-[#0A0B0F]">
              Code<span className="text-[#0052FF]">Host</span>
            </span>
          </Link>

          <div className="hidden lg:flex items-center space-x-7 xl:space-x-9">
            <Link href="/#features" className="text-xs xl:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors">
              Features
            </Link>
            <Link href="/#pricing" className="text-xs xl:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors">
              Pricing
            </Link>
            <Link href="/docs" className="text-xs xl:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors">
              Docs
            </Link>
            <Link href="/terms" className="text-xs xl:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors">
              Terms
            </Link>
          </div>

          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <Link
              href="https://discord.gg/gsh2qpEXT4"
              target="_blank"
              className="hidden sm:inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full bg-[#5865F2]/10 text-[#5865F2] hover:bg-[#5865F2]/20 text-xs font-bold transition-colors"
            >
              <MessageSquare size={13} />
              <span>Discord</span>
            </Link>
            <Link
              href="/dashboard"
              className="px-5 py-2 bg-[#000000] text-white text-xs font-bold rounded-full hover:bg-slate-800 transition-all shadow-sm flex items-center space-x-1.5"
            >
              <span>Dashboard</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-6 pt-32 pb-20">
          <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-12 gap-10 items-center">
            <div className="md:col-span-6 space-y-5 text-center md:text-left">
              <div>
                <h1 className="text-7xl font-black tracking-tighter leading-none text-[#0A0B0F]">
                  5<span className="text-[#0052FF]">0</span>
                  <span className="text-amber-500">0</span>
                </h1>
                <h2 className="text-3xl font-black tracking-tight text-[#0A0B0F] mt-3">
                  Oops! Something went <span className="text-[#0052FF]">wrong.</span>
                </h2>
                <p className="text-sm sm:text-base text-slate-500 mt-3 leading-relaxed">
                  Don&apos;t worry — our cluster hit an unexpected glitch. Click below to retry cleanly.
                </p>
                {error?.digest && (
                  <p className="mt-2 font-mono text-xs text-slate-400">Ref: {error.digest}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => reset()}
                  className="px-6 py-3 rounded-xl bg-[#0052FF] hover:bg-blue-700 text-white text-xs sm:text-sm font-bold inline-flex items-center space-x-2 cursor-pointer"
                >
                  <RefreshCw size={15} />
                  <span>Try Again</span>
                </button>
                <Link
                  href="/"
                  className="px-5 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs sm:text-sm font-bold inline-flex items-center space-x-2"
                >
                  <Home size={15} />
                  <span>Back to Homepage</span>
                </Link>
              </div>
            </div>

            <div className="md:col-span-6 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/illustrations/error-500-repair.png"
                alt="CodeHost engineer and bot repairing cloud server"
                className="w-full max-w-md h-auto object-contain mix-blend-multiply"
              />
            </div>
          </div>
        </main>

        <SiteFooter />
      </body>
    </html>
  );
}
