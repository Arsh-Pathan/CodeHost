"use client";

import React from 'react';
import Link from 'next/link';
import { Home, RefreshCw } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAFAFA] text-[#0F172A] font-sans antialiased flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-4xl bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-6 space-y-4 text-center md:text-left">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold uppercase tracking-wider">
                HTTP 500 &middot; Recovery Mode
              </span>
              <h1 className="text-7xl font-black tracking-tighter leading-none text-[#0F172A]">
                5<span className="text-[#2563EB]">0</span>
                <span className="text-amber-500">0</span>
              </h1>
              <h2 className="text-2xl font-black tracking-tight text-[#0F172A]">
                Oops! Something went <span className="text-[#2563EB]">wrong.</span>
              </h2>
              <p className="text-sm text-slate-500 leading-relaxed">
                Don&apos;t worry — our cluster hit an unexpected glitch rendering this screen. Click below to retry cleanly.
              </p>
              {error?.digest && (
                <div className="inline-block px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-xs text-slate-600">
                  Ref: {error.digest}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => reset()}
                  className="px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center space-x-2 cursor-pointer"
                >
                  <RefreshCw size={14} />
                  <span>Try Again</span>
                </button>
                <Link
                  href="/"
                  className="px-4 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center space-x-2"
                >
                  <Home size={14} />
                  <span>Back to Homepage</span>
                </Link>
              </div>
            </div>

            <div className="md:col-span-6 bg-slate-50 rounded-2xl border border-slate-200/80 p-4 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/illustrations/error-500-repair.png"
                alt="CodeHost engineer and bot repairing cloud server"
                className="w-full max-w-sm h-auto object-contain mix-blend-multiply"
              />
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
