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
  PlusCircle,
} from 'lucide-react';
import { useClientPathname } from '@/lib/client-hooks';
import { LogoWithText } from '@/components/Logo';
import PacketCatchGame from '@/components/PacketCatchGame';

export default function NotFound() {
  const currentPath = useClientPathname('/requested-route');
  const [playMode, setPlayMode] = useState(false);

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0F172A] flex flex-col justify-between px-4 sm:px-6 pt-24 pb-10">
      <main className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-5xl bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 sm:p-10 lg:p-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Copy & Actions */}
            <div className="lg:col-span-6 space-y-5 text-center lg:text-left">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-[11px] font-bold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                <span>HTTP 404 &middot; Route Not Found</span>
              </div>

              <div>
                <h1 className="text-7xl sm:text-8xl font-black tracking-tighter leading-none text-[#0F172A] select-none">
                  4<span className="text-[#2563EB]">0</span>
                  <span className="text-amber-500">4</span>
                </h1>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0F172A] mt-3">
                  Oops! Something went <span className="text-[#2563EB]">wrong.</span>
                </h2>
                <p className="text-sm sm:text-base text-slate-500 mt-2.5 leading-relaxed max-w-md mx-auto lg:mx-0">
                  We couldn&apos;t find the page or subdomain route you requested. Don&apos;t worry — our cluster and support routes are ready to guide you back.
                </p>
              </div>

              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/90 font-mono text-xs text-slate-600 max-w-full overflow-hidden">
                <span className="text-slate-400 shrink-0">Path:</span>
                <span className="truncate font-semibold text-slate-800">{currentPath}</span>
              </div>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
                <Link
                  href="/"
                  className="px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-bold inline-flex items-center space-x-2 shadow-xs transition-colors"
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
                  <span>{playMode ? 'Show Illustration' : 'Play: Catch Packets'}</span>
                </button>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-xs font-semibold text-slate-500">
                <Link href="/dashboard" className="inline-flex items-center space-x-1.5 hover:text-[#2563EB] transition-colors">
                  <LayoutDashboard size={13} />
                  <span>Dashboard</span>
                </Link>
                <Link href="/dashboard/new" className="inline-flex items-center space-x-1.5 hover:text-[#2563EB] transition-colors">
                  <PlusCircle size={13} />
                  <span>New Server</span>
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

            {/* Right Interactive Visual Panel */}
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
                  <PacketCatchGame mode="404" />
                </div>
              ) : (
                <div className="relative bg-slate-50/70 rounded-2xl border border-slate-200/70 p-4 sm:p-6 flex flex-col items-center">
                  <Image
                    src="/illustrations/error-404-bot.png"
                    alt="CodeHost 404 server bot illustration"
                    width={640}
                    height={480}
                    priority
                    className="w-full max-w-md h-auto object-contain mix-blend-multiply animate-gentle-float"
                  />
                  <span className="mt-2 text-[11px] font-medium text-slate-400">
                    Bored waiting? Hit <strong className="text-slate-600">Play: Catch Packets</strong> above.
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
