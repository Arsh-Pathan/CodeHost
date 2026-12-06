"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, MessageSquare } from 'lucide-react';
import { LogoWithText } from '@/components/Logo';
import { useHasAuthToken } from '@/lib/client-hooks';

export function SiteHeader() {
  const pathname = usePathname();
  const isLoggedIn = useHasAuthToken();

  const isHiddenRoute =
    pathname?.startsWith('/dashboard') ||
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/auth/callback');

  if (isHiddenRoute) return null;

  return (
    <div className="fixed top-0 w-full z-50 print:hidden">
      <nav className="w-full bg-white/85 backdrop-blur-2xl px-3.5 sm:px-8 py-3 sm:py-3.5 flex items-center justify-between gap-2 border-b border-slate-100/80 transition-all">
        <div className="shrink-0">
          <LogoWithText href="/" />
        </div>

        <div className="hidden lg:flex items-center space-x-7 xl:space-x-9">
          <Link
            href={pathname === '/' ? '#features' : '/#features'}
            className="text-xs xl:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            Features
          </Link>
          <Link
            href={pathname === '/' ? '#pricing' : '/#pricing'}
            className="text-xs xl:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            Pricing
          </Link>
          <Link
            href="/docs"
            className={`text-xs xl:text-sm font-semibold transition-colors ${
              pathname === '/docs' ? 'text-blue-600' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Docs
          </Link>
          <Link
            href="/terms"
            className={`text-xs xl:text-sm font-semibold transition-colors ${
              pathname === '/terms' ? 'text-blue-600' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Terms
          </Link>
          <Link
            href={pathname === '/' ? '#contact' : '/#contact'}
            className="text-xs xl:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            Contact
          </Link>
        </div>

        <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
          <Link
            href="https://discord.gg/gsh2qpEXT4"
            target="_blank"
            className="hidden sm:inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full bg-[#5865F2]/10 text-[#5865F2] hover:bg-[#5865F2]/20 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquare size={13} />
            <span>Discord</span>
          </Link>

          {isLoggedIn ? (
            <Link
              href="/dashboard"
              className="px-4 sm:px-5 py-2 bg-[#000000] text-white text-xs font-bold rounded-full hover:bg-slate-800 transition-all shadow-sm active:scale-95 flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Dashboard</span>
              <ArrowRight size={13} />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-900 px-2.5 sm:px-3 py-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                Login
              </Link>
              <Link
                href="/signup"
                className="px-3.5 sm:px-5 py-2 bg-[#000000] text-white text-xs font-bold rounded-full hover:bg-slate-800 transition-all shadow-sm active:scale-95 flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Get Started</span>
                <ArrowRight size={13} />
              </Link>
            </>
          )}
        </div>
      </nav>
    </div>
  );
}
