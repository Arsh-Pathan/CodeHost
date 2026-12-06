"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Logo } from './Logo';
import {
  Server,
  Settings,
  LogOut,
  ChevronRight,
  Menu,
  PanelLeft,
  X,
  BookOpen,
  Compass,
  CreditCard,
  LifeBuoy,
  Gift,
  Coins,
  Plus,
  ExternalLink,
  type LucideIcon,
} from 'lucide-react';
import UserAvatar from './UserAvatar';
import CreditTopUpModal from './CreditTopUpModal';
import TrustpilotReviewPrompt from './TrustpilotReviewPrompt';
import { fetchApi, clearClientAuth } from '@/lib/api';
import {
  useSidebarCollapsed,
  setSidebarCollapsed,
  useCachedUser,
  setCachedUser,
  useCachedWalletBalance,
  setCachedWalletBalance,
} from '@/lib/client-hooks';

interface PanelLayoutProps {
  children: React.ReactNode;
  user: {
    email: string;
    username: string;
    role: string;
    name?: string | null;
    avatarUrl?: string | null;
    provider?: string | null;
    tier?: string | null;
  } | null;
  projectName?: string;
  walletBalance?: number;
  onBalanceUpdate?: (newBalance: number) => void;
}

interface NavItem {
  name: string;
  icon: LucideIcon;
  href: string;
  badge?: string;
}

export default function PanelLayout({
  children,
  user,
  projectName,
  walletBalance,
  onBalanceUpdate,
}: PanelLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isSidebarOpen = !useSidebarCollapsed();
  const cachedUser = useCachedUser();
  const cachedBalance = useCachedWalletBalance();
  const effectiveUser = user ?? cachedUser;
  const hasEffectiveUser = Boolean(effectiveUser);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [isTopUpOpen, setIsTopUpOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (user) {
      setCachedUser(user);
    }
  }, [user]);

  useEffect(() => {
    if (walletBalance !== undefined) {
      setCachedWalletBalance(walletBalance);
    }
  }, [walletBalance]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsProfileMenuOpen(false);
      }
    };
    if (isProfileMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isProfileMenuOpen]);

  const displayBalance: number | null = walletBalance !== undefined ? walletBalance : (balance ?? cachedBalance);

  useEffect(() => {
    if (hasEffectiveUser && walletBalance === undefined) {
      fetchApi('/billing/wallet')
        .then((data) => {
          if (data?.wallet?.balance !== undefined) {
            setBalance(data.wallet.balance);
            setCachedWalletBalance(data.wallet.balance);
          }
        })
        .catch(() => {});
    }
  }, [hasEffectiveUser, walletBalance]);

  const handleTopUpSuccess = (newBalance: number) => {
    setBalance(newBalance);
    setCachedWalletBalance(newBalance);
    onBalanceUpdate?.(newBalance);
  };

  const handleLogout = async () => {
    const token = localStorage.getItem('token');
    const refreshToken = localStorage.getItem('refreshToken');
    if (token && refreshToken) {
      await fetchApi('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      }).catch(() => {});
    }
    clearClientAuth();
    router.push('/');
  };

  const workspaceNavItems: NavItem[] = [
    { name: 'Servers', icon: Server, href: '/dashboard' },
    { name: 'New Server', icon: Plus, href: '/dashboard/new' },
  ];

  const accountNavItems: NavItem[] = [
    { name: 'Billing', icon: CreditCard, href: '/dashboard/billing' },
    { name: 'Refer & Earn', icon: Gift, href: '/dashboard/referrals', badge: '+50' },
    { name: 'Docs & MCP', icon: BookOpen, href: '/docs' },
  ];

  const isNavActive = (href: string) => {
    if (href === '/dashboard') {
      return pathname === '/dashboard' || Boolean(pathname?.startsWith('/dashboard/project/'));
    }
    if (href === '/dashboard/billing') {
      return Boolean(pathname?.startsWith('/dashboard/billing'));
    }
    return pathname === href;
  };

  const renderNavLink = (item: NavItem) => {
    const isActive = isNavActive(item.href);
    const Icon = item.icon;

    return (
      <Link
        key={item.name}
        href={item.href}
        title={!isSidebarOpen ? item.name : undefined}
        onClick={() => setIsMobileOpen(false)}
        className={`relative flex items-center px-3 py-2 rounded-lg text-[13px] transition-colors group ${
          isSidebarOpen ? 'space-x-2.5' : 'md:justify-center md:space-x-0 space-x-2.5'
        } ${
          isActive
            ? 'bg-blue-50/80 text-slate-900 font-semibold border border-blue-200/60'
            : 'text-slate-600 font-medium hover:bg-slate-100/75 hover:text-slate-900 border border-transparent'
        }`}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#0052FF]"
          />
        )}
        <Icon
          size={16}
          className={`shrink-0 transition-colors ${
            isActive ? 'text-[#0052FF]' : 'text-slate-400 group-hover:text-slate-600'
          }`}
        />
        <span className={`truncate ${!isSidebarOpen && 'md:hidden'}`}>{item.name}</span>
        {item.badge && isSidebarOpen && (
          <span
            className={`ml-auto text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md ${
              isActive ? 'bg-blue-100 text-[#0052FF]' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {item.badge}
          </span>
        )}
      </Link>
    );
  };

  const tierLabel = effectiveUser ? (effectiveUser.tier || 'FREE').toUpperCase() : null;

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex font-sans text-[#0A0B0F] selection:bg-blue-100 selection:text-blue-900 relative overflow-x-hidden">
      {/* Mobile Drawer Backdrop */}
      {isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-40 md:hidden transition-opacity"
        />
      )}

      {/* Sidebar Drawer */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 bg-white text-slate-600 transition-all duration-200 ease-in-out border-r border-slate-200/80 flex flex-col h-full
          ${isMobileOpen ? 'translate-x-0 w-64' : '-translate-x-full md:translate-x-0'}
          ${isSidebarOpen ? 'md:w-[240px]' : 'md:w-[68px]'}
        `}
      >
        {/* Top Brand Row */}
        <div
          className={`h-14 border-b border-slate-200/75 flex items-center shrink-0 ${
            isSidebarOpen ? 'px-4 justify-between' : 'px-4 md:px-0 md:justify-center justify-between'
          }`}
        >
          <Link
            href="/dashboard"
            className="flex items-center space-x-2.5 cursor-pointer hover:opacity-90 transition-opacity"
          >
            <Logo className="w-7 h-7 shrink-0" />
            <span className={`text-lg font-extrabold tracking-tight text-[#0A0B0F] ${!isSidebarOpen && 'md:hidden'}`}>
              Code<span className="text-[#0052FF]">Host</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label="Close menu"
          >
            <X size={17} />
          </button>
        </div>

        {/* Navigation Sections */}
        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          <div>
            <p
              className={`px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 ${
                !isSidebarOpen && 'md:hidden'
              }`}
            >
              Workspace
            </p>
            <div className="space-y-1">{workspaceNavItems.map(renderNavLink)}</div>
          </div>

          <div>
            <p
              className={`px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 ${
                !isSidebarOpen && 'md:hidden'
              }`}
            >
              Account
            </p>
            <div className="space-y-1">{accountNavItems.map(renderNavLink)}</div>
          </div>
        </nav>

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-slate-200/75 mt-auto space-y-2.5">
          {/* Credits & Tier Hairline Card */}
          {isSidebarOpen ? (
            <div className="p-3 bg-slate-50/80 rounded-xl border border-slate-200/80">
              <div className="flex items-center justify-between">
                {tierLabel ? (
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 bg-white border border-slate-200/90 px-1.5 py-0.5 rounded-md">
                    {tierLabel}
                  </span>
                ) : (
                  <span className="h-5 w-11 rounded-md bg-slate-200/80 animate-pulse" aria-hidden="true" />
                )}
                {displayBalance !== null ? (
                  <div className="flex items-center space-x-1 text-slate-900 font-mono font-bold text-xs tabular-nums">
                    <Coins size={12} className="text-amber-500 fill-amber-500 shrink-0" />
                    <span>{displayBalance}</span>
                    <span className="text-[10px] font-medium text-slate-400">cr</span>
                  </div>
                ) : (
                  <span className="h-4 w-12 rounded bg-slate-200/80 animate-pulse" aria-hidden="true" />
                )}
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[11px]">
                {displayBalance !== null ? (
                  <span className="text-slate-500 truncate">
                    {displayBalance === 0 ? 'Free tier active' : 'Prepaid wallet'}
                  </span>
                ) : (
                  <span className="h-3.5 w-20 rounded bg-slate-200/80 animate-pulse" aria-hidden="true" />
                )}
                <button
                  type="button"
                  onClick={() => setIsTopUpOpen(true)}
                  className="font-semibold text-[#0052FF] hover:text-blue-700 transition-colors cursor-pointer shrink-0 ml-2"
                >
                  Top up
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsTopUpOpen(true)}
              title={displayBalance !== null ? `${displayBalance} credits — Top up` : 'Top up credits'}
              className="hidden md:flex w-full py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-700 items-center justify-center transition-colors cursor-pointer"
            >
              <Coins size={16} className="text-amber-500 fill-amber-500" />
            </button>
          )}

          {/* Account Trigger & Popover */}
          <div className="relative" ref={profileMenuRef}>
            <button
              type="button"
              aria-expanded={isProfileMenuOpen}
              onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
              className={`w-full p-2 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 flex items-center text-left transition-colors cursor-pointer group ${
                isSidebarOpen ? 'justify-between' : 'md:justify-center justify-between'
              } ${isProfileMenuOpen ? 'ring-2 ring-blue-500/20 border-blue-500/40' : ''}`}
            >
              <div className="flex items-center space-x-2.5 min-w-0">
                {effectiveUser ? (
                  <>
                    <UserAvatar user={effectiveUser} size="sm" />
                    <div className={`flex flex-col min-w-0 ${!isSidebarOpen && 'md:hidden'}`}>
                      <span className="text-xs font-semibold text-slate-900 truncate group-hover:text-[#0052FF] transition-colors">
                        {effectiveUser.name || effectiveUser.username}
                      </span>
                      <span className="text-[11px] text-slate-400 truncate">
                        {effectiveUser.email}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="w-8 h-8 rounded-full bg-slate-200/80 animate-pulse shrink-0" aria-hidden="true" />
                    <div className={`flex flex-col gap-1.5 min-w-0 ${!isSidebarOpen && 'md:hidden'}`}>
                      <span className="h-3.5 w-24 rounded bg-slate-200/80 animate-pulse" aria-hidden="true" />
                      <span className="h-2.5 w-32 rounded bg-slate-200/70 animate-pulse" aria-hidden="true" />
                    </div>
                  </>
                )}
              </div>
              <div className={`text-slate-400 group-hover:text-slate-600 transition-colors ${!isSidebarOpen && 'md:hidden'}`}>
                <ChevronRight
                  size={13}
                  className={`transition-transform duration-200 ${isProfileMenuOpen ? '-rotate-90' : 'rotate-90'}`}
                />
              </div>
            </button>

            {isProfileMenuOpen && (
              <div className="absolute bottom-full left-0 mb-2 w-64 bg-white rounded-xl border border-slate-200/90 shadow-lg p-3 z-50 animate-fadeIn">
                <div className="flex items-center space-x-2.5 pb-2.5 mb-2 border-b border-slate-100">
                  {effectiveUser ? (
                    <>
                      <UserAvatar user={effectiveUser} size="sm" />
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {effectiveUser.name || effectiveUser.username}
                        </span>
                        <span className="text-[11px] text-slate-400 truncate">
                          {effectiveUser.email}
                        </span>
                        {tierLabel && (
                          <span className="inline-block mt-1 text-[9px] font-mono font-bold uppercase tracking-wider text-[#0052FF] bg-blue-50 px-1.5 py-0.5 rounded w-fit">
                            {tierLabel} PLAN
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="w-8 h-8 rounded-full bg-slate-200/80 animate-pulse shrink-0" aria-hidden="true" />
                      <div className="flex flex-col gap-1.5 min-w-0">
                        <span className="h-3.5 w-28 rounded bg-slate-200/80 animate-pulse" aria-hidden="true" />
                        <span className="h-2.5 w-36 rounded bg-slate-200/70 animate-pulse" aria-hidden="true" />
                      </div>
                    </>
                  )}
                </div>

                <div className="space-y-0.5">
                  <Link
                    href="/dashboard/profile"
                    onClick={() => setIsProfileMenuOpen(false)}
                    className="flex items-center space-x-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#0052FF] transition-colors group cursor-pointer"
                  >
                    <Settings size={14} className="text-slate-400 group-hover:text-[#0052FF]" />
                    <span>Profile &amp; Settings</span>
                  </Link>

                  <Link
                    href="/docs"
                    onClick={() => setIsProfileMenuOpen(false)}
                    className="flex items-center space-x-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#0052FF] transition-colors group cursor-pointer"
                  >
                    <Compass size={14} className="text-slate-400 group-hover:text-[#0052FF]" />
                    <span>Docs &amp; MCP Agent</span>
                  </Link>

                  <Link
                    href="https://discord.gg/gsh2qpEXT4"
                    target="_blank"
                    onClick={() => setIsProfileMenuOpen(false)}
                    className="flex items-center space-x-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#5865F2] transition-colors group cursor-pointer"
                  >
                    <LifeBuoy size={14} className="text-slate-400 group-hover:text-[#5865F2]" />
                    <span>Support &amp; Community</span>
                    <ExternalLink size={11} className="ml-auto text-slate-300" />
                  </Link>

                  <div className="pt-1.5 mt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        void handleLogout();
                      }}
                      className="w-full flex items-center space-x-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <LogOut size={14} className="text-rose-500" />
                      <span>Log Out</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div
            className={`pt-2 border-t border-slate-100 flex items-center justify-center space-x-1.5 text-[10px] font-medium text-slate-400 ${
              !isSidebarOpen && 'md:hidden'
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/csky-logo.png" alt="CSky" className="h-3 w-auto object-contain opacity-75" />
            <span>Infrastructure by CSky</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main
        className={`flex-1 w-full min-w-0 transition-all duration-200 ease-in-out flex flex-col pb-20 md:pb-0 ${
          isSidebarOpen ? 'md:ml-[240px]' : 'md:ml-[68px]'
        }`}
      >
        {/* Top Bar */}
        <header className="bg-white/85 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-20 h-14 flex items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center space-x-2 sm:space-x-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileOpen(true)}
              className="md:hidden p-1.5 -ml-1.5 text-slate-500 hover:text-[#0A0B0F] hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              aria-label="Open mobile menu"
            >
              <Menu size={18} />
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed(isSidebarOpen)}
              className="hidden md:flex p-1.5 -ml-1.5 text-slate-400 hover:text-[#0A0B0F] hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              aria-label="Toggle sidebar"
              title={isSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            >
              <PanelLeft size={17} />
            </button>

            <div className="h-4 w-px bg-slate-200 mx-0.5 shrink-0" />

            <div className="flex items-center space-x-1.5 text-xs truncate">
              <Link href="/dashboard" className="text-slate-400 hover:text-[#0052FF] font-medium transition shrink-0">
                Console
              </Link>
              <ChevronRight size={12} className="text-slate-300 shrink-0" />
              <span className="text-[#0A0B0F] font-semibold tracking-tight truncate max-w-[160px] sm:max-w-none">
                {!projectName || projectName.toLowerCase() === 'console' ? 'Servers' : projectName}
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2 sm:space-x-2.5 shrink-0">
            {/* Split Credits Pill */}
            <div className="inline-flex items-center bg-white border border-slate-200/90 rounded-lg overflow-hidden shadow-2xs">
              <div className="flex items-center space-x-1.5 px-2.5 py-1.5">
                <Coins size={13} className="text-amber-500 fill-amber-500 shrink-0" />
                {displayBalance !== null ? (
                  <>
                    <span className="text-xs font-mono font-bold text-slate-900 tabular-nums">
                      {displayBalance}
                    </span>
                    <span className="text-[11px] font-medium text-slate-400 hidden sm:inline">cr</span>
                  </>
                ) : (
                  <span className="h-3.5 w-10 rounded bg-slate-200/80 animate-pulse" aria-hidden="true" />
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsTopUpOpen(true)}
                className="px-2.5 py-1.5 bg-slate-50 hover:bg-[#0052FF] text-slate-700 hover:text-white border-l border-slate-200/90 text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center space-x-1"
              >
                <Plus size={11} />
                <span>Buy</span>
              </button>
            </div>

            {effectiveUser?.role === 'ADMIN' && (
              <Link
                href="/admin"
                className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0052FF] bg-blue-50 px-2.5 py-1.5 rounded-lg hover:bg-blue-100 transition-colors border border-blue-200/80 cursor-pointer"
              >
                Admin
              </Link>
            )}

            <Link
              href="/dashboard/profile"
              title="View Profile"
              className="hover:opacity-90 transition-opacity inline-flex items-center justify-center rounded-full"
            >
              {effectiveUser ? (
                <UserAvatar user={effectiveUser} size="sm" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-slate-200/80 animate-pulse border border-slate-200/80" aria-hidden="true" />
              )}
            </Link>
          </div>
        </header>

        <div className="px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 md:pb-10 max-w-[1280px] w-full mx-auto flex-1">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-2 py-1.5 flex items-center justify-around pb-[max(0.6rem,env(safe-area-inset-bottom))]">
        {[
          { name: 'Servers', icon: Server, href: '/dashboard' },
          { name: 'New', icon: Plus, href: '/dashboard/new' },
          { name: 'Billing', icon: CreditCard, href: '/dashboard/billing' },
          { name: 'Refer', icon: Gift, href: '/dashboard/referrals', badge: '+50' },
        ].map((tab) => {
          const isActive = isNavActive(tab.href);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.name}
              href={tab.href}
              className={`flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-lg transition-colors relative ${
                isActive ? 'text-[#0052FF] font-semibold' : 'text-slate-400 hover:text-slate-700'
              }`}
            >
              <div className="relative">
                <Icon size={18} className={isActive ? 'text-[#0052FF]' : 'text-slate-400'} />
                {tab.badge && (
                  <span className="absolute -top-1.5 -right-3 text-[8px] font-mono font-bold bg-[#0052FF] text-white px-1 rounded-full leading-tight">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] mt-0.5 tracking-tight truncate max-w-[70px]">{tab.name}</span>
            </Link>
          );
        })}
      </nav>

      {/* Global Credit Top-Up Modal */}
      <CreditTopUpModal
        isOpen={isTopUpOpen}
        onClose={() => setIsTopUpOpen(false)}
        onSuccess={handleTopUpSuccess}
      />

      {/* Once-per-user Bottom Corner Trustpilot Rating Prompt */}
      <TrustpilotReviewPrompt
        userKey={
          (effectiveUser as { id?: string } | null)?.id ||
          effectiveUser?.username ||
          effectiveUser?.email
        }
      />
    </div>
  );
}
