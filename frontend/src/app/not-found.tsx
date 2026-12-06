"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft, Gamepad2, Home } from 'lucide-react';
import { useClientPathname } from '@/lib/client-hooks';
import PacketCatchGame from '@/components/PacketCatchGame';
import { SiteFooter } from '@/components/SiteFooter';

export default function NotFound() {
  const currentPath = useClientPathname('/requested-route');
  const [playMode, setPlayMode] = useState(false);

  return (
    <div className="min-h-screen bg-white text-[#0A0B0F] flex flex-col justify-between">
      <main className="flex-1 flex items-center justify-center px-6 pt-32 pb-20">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Copy & Actions */}
          <div className="lg:col-span-6 space-y-5 text-center lg:text-left">
            <div>
              <h1 className="text-7xl sm:text-8xl font-black tracking-tighter leading-none text-[#0A0B0F] select-none">
                4<span className="text-[#0052FF]">0</span>
                <span className="text-amber-500">4</span>
              </h1>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-[#0A0B0F] mt-3">
                Oops! Something went <span className="text-[#0052FF]">wrong.</span>
              </h2>
              <p className="text-sm sm:text-base text-slate-500 mt-3 leading-relaxed max-w-md mx-auto lg:mx-0">
                We couldn&apos;t find <span className="font-mono text-slate-700">{currentPath}</span>. Head back home or launch our mini-game while you&apos;re here.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
              <Link
                href="/"
                className="px-6 py-3 rounded-xl bg-[#0052FF] hover:bg-blue-700 text-white text-xs sm:text-sm font-bold inline-flex items-center space-x-2 transition-colors"
              >
                <Home size={15} />
                <span>Back to Homepage</span>
              </Link>

              <button
                type="button"
                onClick={() => setPlayMode((v) => !v)}
                className={`px-5 py-3 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center space-x-2 transition-colors cursor-pointer ${
                  playMode
                    ? 'bg-[#000000] text-white border-[#0A0B0F]'
                    : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
                }`}
              >
                <Gamepad2 size={15} className={playMode ? 'text-blue-400' : 'text-[#0052FF]'} />
                <span>{playMode ? 'Show Illustration' : 'Play: Catch Packets'}</span>
              </button>
            </div>
          </div>

          {/* Right Open Visual */}
          <div className="lg:col-span-6 flex justify-center">
            {playMode ? (
              <div className="w-full max-w-md space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500">
                    Edge Mini-Game &middot; Catch 200 OK
                  </span>
                  <button
                    type="button"
                    onClick={() => setPlayMode(false)}
                    className="text-xs font-semibold text-[#0052FF] hover:underline inline-flex items-center space-x-1 cursor-pointer"
                  >
                    <ArrowLeft size={12} />
                    <span>Illustration</span>
                  </button>
                </div>
                <PacketCatchGame mode="404" />
              </div>
            ) : (
              <Image
                src="/illustrations/error-404-bot.png"
                alt="CodeHost 404 server bot illustration"
                width={640}
                height={480}
                priority
                className="w-full max-w-md h-auto object-contain mix-blend-multiply animate-gentle-float"
              />
            )}
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
