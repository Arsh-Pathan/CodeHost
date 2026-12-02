"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Logo } from './Logo';
import { 
  LayoutDashboard, 
  Settings, 
  LogOut, 
  ChevronRight,
  Menu,
  X,
  Compass,
  CreditCard,
  LifeBuoy,
  Gift,
  Coins,
  Plus,
  ExternalLink,
  type LucideIcon
} from 'lucide-react';
import UserAvatar from './UserAvatar';
import CreditTopUpModal from './CreditTopUpModal';
import { fetchApi, clearClientAuth } from '@/lib/api';
import { useSidebarCollapsed, setSidebarCollapsed } from '@/lib/client-hooks';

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

export default function PanelLayout({ 
  children, 
  user, 
  projectName, 
  walletBalance, 
  onBalanceUpdate 
}: PanelLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isSidebarOpen = !useSidebarCollapsed();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [balance, setBalance] = useState<number>(walletBalance ?? 0);
  const [isTopUpOpen, setIsTopUpOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = React.useRef<HTMLDivElement>(null);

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

  const displayBalance = walletBalance !== undefined ? walletBalance : balance;

  useEffect(() => {
    if (user && walletBalance === undefined) {
      fetchApi('/billing/wallet')
        .then((data) => {
          if (data?.wallet?.balance !== undefined) {
            setBalance(data.wallet.balance);
          }
        })
        .catch(() => {});
    }
  }, [user, walletBalance]);

  const handleTopUpSuccess = (newBalance: number) => {
    setBalance(newBalance);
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

  const navItems: Array<{ name: string; icon: LucideIcon; href: string; badge?: string; disabled?: boolean }> = [
    { name: 'Projects', icon: LayoutDashboard, href: '/dashboard' },
    { name: 'New Project', icon: Plus, href: '/dashboard/new' },
    { name: 'Billing', icon: CreditCard, href: '/dashboard/billing' },
    { name: 'Refer & Earn', icon: Gift, href: '/dashboard/referrals', badge: 'Bonus' },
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

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex font-sans text-[#0F172A] selection:bg-blue-100 selection:text-blue-900 relative overflow-x-hidden">
      {/* Mobile Drawer Backdrop */}
      {isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-40 md:hidden transition-opacity"
        />
      )}

      {/* Sidebar Drawer */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 bg-white text-slate-600 transition-all duration-300 ease-in-out border-r border-slate-200 flex flex-col h-full shadow-[4px_0_24px_rgba(0,0,0,0.04)]
          ${isMobileOpen ? 'translate-x-0 w-72' : '-translate-x-full md:translate-x-0'}
          ${isSidebarOpen ? 'md:w-64' : 'md:w-20'}
        `}
      >
        <div className="p-5 sm:p-6 flex items-center justify-between mb-2">
          <Link href="/dashboard" className="flex items-center space-x-3 cursor-pointer hover:opacity-90 transition-opacity">
            <Logo className="w-8 h-8 shrink-0" />
            <span className={`text-xl font-black tracking-tight text-[#0F172A] ${!isSidebarOpen && 'md:hidden'}`}>
              Code<span className="text-brand-gradient">Host</span>
            </span>
          </Link>
          {/* Mobile Close Button */}
          <button
            onClick={() => setIsMobileOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = isNavActive(item.href);
            const Icon = item.icon;
            
            return (
              <Link
                key={item.name}
                href={item.disabled ? '#' : item.href}
                title={!isSidebarOpen ? item.name : undefined}
                onClick={() => setIsMobileOpen(false)}
                className={`
                  flex items-center px-3 py-2.5 rounded-xl transition-all group
                  ${isSidebarOpen ? 'space-x-3' : 'md:justify-center md:space-x-0 space-x-3'}
                  ${isActive 
                    ? 'bg-blue-50 text-[#2563EB] font-bold shadow-xs' 
                    : 'hover:bg-slate-50 hover:text-[#0F172A]'}
                  ${item.disabled ? 'opacity-40 cursor-not-allowed' : ''}
                `}
              >
                <Icon size={18} className={`${isActive ? 'text-[#2563EB]' : 'text-slate-400 group-hover:text-slate-600'} transition-colors shrink-0`} />
                <span className={`text-sm ${!isSidebarOpen && 'md:hidden'}`}>{item.name}</span>
                {item.badge && isSidebarOpen && (
                  <span className={`ml-auto text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md ${isActive ? 'bg-blue-200 text-blue-800' : 'bg-blue-50 text-blue-600'}`}>
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 mt-auto">
          <div className="flex flex-col space-y-3">
            {/* Plan & Credits Status Card */}
            {isSidebarOpen ? (
              <div className="p-3 bg-gradient-to-br from-blue-50/60 to-slate-50 rounded-2xl border border-blue-100/80 shadow-2xs">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-blue-600 bg-blue-100/70 px-2 py-0.5 rounded-md">
                    {user?.tier ? `${user.tier.toUpperCase()} TIER` : 'FREE TIER'}
                  </span>
                  <div className="flex items-center space-x-1 text-slate-700 font-black text-xs">
                    <Coins size={12} className="text-amber-500 fill-amber-500 shrink-0" />
                    <span>{displayBalance ?? 0}</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                  {displayBalance === 0
                    ? 'Free tier active · Top up anytime for 24/7 uptime.'
                    : `${displayBalance} compute credits available.`}
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsTopUpOpen(true)}
                title={`${displayBalance ?? 0} credits — Top up`}
                className="hidden md:flex w-full py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-600 items-center justify-center transition-colors cursor-pointer"
              >
                <Coins size={18} className="text-amber-500" />
              </button>
            )}

            {/* Clickable Profile Card & Popover Menu */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                aria-expanded={isProfileMenuOpen}
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className={`w-full p-2.5 sm:p-3 bg-slate-50/80 hover:bg-slate-100 rounded-2xl border border-slate-200/80 flex items-center text-left transition-all cursor-pointer group active:scale-[0.98] ${
                  isSidebarOpen ? 'justify-between' : 'md:justify-center justify-between'
                } ${
                  isProfileMenuOpen ? 'ring-2 ring-blue-500/30 border-blue-500/50 bg-blue-50/40' : ''
                }`}
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <UserAvatar user={user} size="md" />
                  <div className={`flex flex-col min-w-0 ${!isSidebarOpen && 'md:hidden'}`}>
                    <span className="text-xs font-black text-[#0F172A] truncate group-hover:text-blue-600 transition-colors">
                      {user?.name || user?.username || 'Developer'}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400 truncate tracking-tight">
                      {user?.email}
                    </span>
                  </div>
                </div>
                <div className={`text-slate-400 group-hover:text-slate-600 transition-colors ${!isSidebarOpen && 'md:hidden'}`}>
                  <ChevronRight size={14} className={`transition-transform duration-200 ${isProfileMenuOpen ? '-rotate-90' : 'rotate-90'}`} />
                </div>
              </button>

              {/* Profile Popup Menu */}
              {isProfileMenuOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-72 bg-white rounded-3xl border border-slate-200 shadow-2xl p-4 z-50 animate-in fade-in slide-in-from-bottom-2 duration-200">
                  <div className="flex items-center space-x-3 pb-3 mb-3 border-b border-slate-100">
                    <UserAvatar user={user} size="md" />
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-black text-slate-900 truncate">
                        {user?.name || user?.username || 'Developer'}
                      </span>
                      <span className="text-[10px] text-slate-400 truncate font-medium">
                        {user?.email}
                      </span>
                      <span className="inline-block mt-1 text-[9px] font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-0.5 rounded w-fit">
                        {user?.tier ? `${user.tier.toUpperCase()} PLAN` : 'FREE PLAN'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Link
                      href="/dashboard/profile"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center space-x-2.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors group cursor-pointer"
                    >
                      <Settings size={15} className="text-slate-400 group-hover:text-blue-600 transition-colors" />
                      <span>Profile &amp; Settings</span>
                    </Link>

                    <Link
                      href="/docs"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center space-x-2.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors group cursor-pointer"
                    >
                      <Compass size={15} className="text-slate-400 group-hover:text-blue-600 transition-colors" />
                      <span>Docs &amp; MCP Agent</span>
                    </Link>

                    <Link
                      href="https://discord.gg/gsh2qpEXT4"
                      target="_blank"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center space-x-2.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 hover:text-[#5865F2] transition-colors group cursor-pointer"
                    >
                      <LifeBuoy size={15} className="text-slate-400 group-hover:text-[#5865F2] transition-colors" />
                      <span>Support &amp; Community</span>
                      <ExternalLink size={11} className="ml-auto text-slate-300" />
                    </Link>

                    <div className="pt-2 mt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          handleLogout();
                        }}
                        className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <LogOut size={15} className="text-red-500" />
                        <span>Log Out</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className={`mt-4 pt-3 border-t border-slate-100 flex flex-col items-center justify-center space-y-1.5 opacity-60 hover:opacity-100 transition-opacity ${!isSidebarOpen && 'md:hidden'}`}>
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest text-center">Core infrastructure by</span>
            <div className="flex items-center space-x-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/csky-logo.png" alt="CSky Developments" className="h-3.5 w-auto object-contain" />
              <span className="text-[10px] font-black text-slate-500 tracking-tight">CSky Developments</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className={`flex-1 w-full min-w-0 transition-all duration-300 ease-in-out flex flex-col pb-20 md:pb-0 ${isSidebarOpen ? 'md:ml-64' : 'md:ml-20'}`}>
        {/* Header / Top bar */}
        <header className="bg-white/80 backdrop-blur-xl border-b border-slate-200 sticky top-0 z-20 h-14 sm:h-16 flex items-center justify-between px-4 sm:px-8">
          <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
             {/* Mobile Hamburger */}
             <button 
                onClick={() => setIsMobileOpen(true)} 
                className="md:hidden p-2 -ml-2 text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 rounded-lg active:scale-95 transition-all cursor-pointer"
                aria-label="Open mobile menu"
              >
                <Menu size={20} />
              </button>

             {/* Desktop Collapse Toggle */}
             <button 
                onClick={() => setSidebarCollapsed(isSidebarOpen)} 
                className="hidden md:flex p-2 -ml-2 text-slate-400 hover:text-[#0F172A] transition-all hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Toggle sidebar"
              >
                <Menu size={20} />
              </button>
              <div className="h-5 w-px bg-slate-200 mx-1 sm:mx-2 shrink-0" />
              <div className="flex items-center space-x-1.5 sm:space-x-2 text-xs font-bold truncate">
                 <Link href="/dashboard" className="text-slate-400 hover:text-[#2563EB] transition shrink-0">Console</Link>
                 <ChevronRight size={12} className="text-slate-300 shrink-0" />
                 <span className="text-[#0F172A] font-bold tracking-tight truncate max-w-[140px] sm:max-w-none">
                   {!projectName || projectName.toLowerCase() === 'console' ? 'Projects' : projectName}
                 </span>
              </div>
          </div>
          
          <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
            {/* Header Credit Balance Pill */}
            <div className="flex items-center space-x-1.5 bg-slate-50 border border-slate-200/90 hover:border-slate-300 px-2.5 sm:px-3 py-1.5 rounded-xl transition-all shadow-2xs">
              <Coins size={14} className="text-amber-500 fill-amber-500 shrink-0" />
              <span className="text-xs font-black text-slate-800 tabular-nums">
                {displayBalance ?? 0}
              </span>
              <span className="text-[10px] font-bold text-slate-400 hidden sm:inline">credits</span>
              <button
                type="button"
                onClick={() => setIsTopUpOpen(true)}
                className="ml-1 sm:ml-1.5 inline-flex items-center space-x-0.5 bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-lg shadow-xs transition-all cursor-pointer hover:scale-105 active:scale-95"
              >
                <Plus size={10} />
                <span>Buy</span>
              </button>
            </div>

            {user?.role === 'ADMIN' && (
              <Link
                href="/admin"
                className="text-[10px] font-black uppercase tracking-widest text-[#2563EB] bg-blue-50 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl hover:bg-blue-100 transition border border-blue-200 shadow-xs cursor-pointer"
              >
                Admin
              </Link>
            )}
            <Link
              href="/dashboard/profile"
              title="View Profile"
              className="hover:scale-105 transition-all inline-flex items-center justify-center"
            >
              <UserAvatar user={user} size="sm" />
            </Link>
          </div>
        </header>

        <div className="p-3 sm:p-6 md:p-10 pb-24 md:pb-10 max-w-[1400px] w-full mx-auto flex-1">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (Native App Feel) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-xl border-t border-slate-200/90 px-2 py-1.5 flex items-center justify-around shadow-[0_-4px_24px_rgba(0,0,0,0.06)] pb-[max(0.6rem,env(safe-area-inset-bottom))]">
        {[
          { name: 'Projects', icon: LayoutDashboard, href: '/dashboard' },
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
              className={`flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-xl transition-all relative ${
                isActive ? 'text-[#2563EB] font-bold' : 'text-slate-400 hover:text-slate-700'
              }`}
            >
              <div className="relative">
                <Icon size={19} className={isActive ? 'text-[#2563EB]' : 'text-slate-400'} />
                {tab.badge && (
                  <span className="absolute -top-1.5 -right-3 text-[8px] font-black bg-blue-600 text-white px-1 rounded-full leading-tight">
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
    </div>
  );
}
