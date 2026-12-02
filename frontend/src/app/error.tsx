"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Gamepad2,
  Home,
  LayoutDashboard,
  RefreshCw,
} from 'lucide-react';
import { LogoWithText } from '@/components/Logo';
import PacketCatchGame from '@/components/PacketCatchGame';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [playMode, setPlayMode] = useState(false);

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0F172A] flex flex-col justify-between px-4 sm:px-6 pt-24 pb-10">
      <main className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-5xl bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 sm:p-10 lg:p-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-6 space-y-5 text-center lg:text-left">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-rose-50 border border-rose-200/80 text-rose-700 text-[11px] font-bold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                <span>HTTP 500 &middot; Temporary Hiccup</span>
              </div>

              <div>
                <h1 className="text-7xl sm:text-8xl font-black tracking-tighter leading-none text-[#0F172A] select-none">
                  5<span className="text-[#2563EB]">0</span>
                  <span className="text-amber-500">0</span>
                </h1>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0F172A] mt-3">
                  Oops! Something went <span className="text-[#2563EB]">wrong.</span>
                </h2>
                <p className="text-sm sm:text-base text-slate-500 mt-2.5 leading-relaxed max-w-md mx-auto lg:mx-0">
                  Don&apos;t worry — our team and self-healing cluster are right on it. Try reloading this view or head back to your dashboard.
                </p>
              </div>

              {error?.digest && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/90 font-mono text-xs text-slate-600">
                  <span className="text-slate-400">Reference:</span>
                  <span className="font-semibold text-slate-800">{error.digest}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => reset()}
                  className="px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-bold inline-flex items-center space-x-2 shadow-xs transition-colors cursor-pointer"
                >
                  <RefreshCw size={15} />
                  <span>Try Again</span>
                </button>

                <Link
                  href="/"
                  className="px-4 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs sm:text-sm font-bold inline-flex items-center space-x-2 transition-colors"
                >
                  <Home size={15} />
                  <span>Back to Homepage</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setPlayMode((v) => !v)}
                  className={`px-4 py-3 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center space-x-2 transition-colors cursor-pointer ${
                    playMode
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
                  }`}
                >
                  <Gamepad2 size={15} className={playMode ? 'text-blue-400' : 'text-[#2563EB]'} />
                  <span>{playMode ? 'Illustration' : 'Play Mini-Game'}</span>
                </button>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-xs font-semibold text-slate-500">
                <Link href="/dashboard" className="inline-flex items-center space-x-1.5 hover:text-[#2563EB] transition-colors">
                  <LayoutDashboard size={13} />
                  <span>Dashboard</span>
                </Link>
                <Link href="/docs" className="inline-flex items-center space-x-1.5 hover:text-[#2563EB] transition-colors">
                  <BookOpen size={13} />
                  <span>Docs</span>
                </Link>
                <Link href="/status" className="inline-flex items-center space-x-1.5 hover:text-[#2563EB] transition-colors">
                  <Activity size={13} />
                  <span>System Status</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              {playMode ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500">
                      Edge Mini-Game &middot; Catch 200 OK
                    </span>
                    <button
                      type="button"
                      onClick={() => setPlayMode(false)}
                      className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center space-x-1 cursor-pointer"
                    >
                      <ArrowLeft size={12} />
                      <span>Illustration</span>
                    </button>
                  </div>
                  <PacketCatchGame mode="500" />
                </div>
              ) : (
                <div className="relative bg-slate-50/70 rounded-2xl border border-slate-200/70 p-4 sm:p-6 flex flex-col items-center">
                  <Image
                    src="/illustrations/error-500-repair.png"
                    alt="CodeHost engineer and bot repairing cloud server"
                    width={640}
                    height={480}
                    priority
                    className="w-full max-w-md h-auto object-contain mix-blend-multiply animate-gentle-float"
                  />
                  <span className="mt-2 text-[11px] font-medium text-slate-400">
                    Reconnecting cables... or hit <strong className="text-slate-600">Play Mini-Game</strong> above.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto pt-6 flex items-center justify-between text-xs text-slate-400">
        <div className="scale-90 origin-left">
          <LogoWithText />
        </div>
        <span>CodeHost Cloud &bull; Always Online</span>
      </footer>
    </div>
  );
}
