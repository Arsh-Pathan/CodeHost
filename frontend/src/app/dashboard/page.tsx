"use client";

import { useEffect, useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { fetchApi, getErrorMessage, getErrorStatus, clearClientAuth } from '@/lib/api';
import { useHasAuthToken, useIsMounted } from '@/lib/client-hooks';
import { STARTER_TEMPLATES_MAP } from '@/lib/starter-templates';
import {
  Plus,
  Code,
  Globe,
  Activity,
  Terminal,
  Cpu,
  Layers,
  Server,
  Database,
  Box,
  Workflow,
  Cloud,
  Compass,
  Sparkles,
  Zap,
  Binary,
  Bot,
  Orbit,
  Radio,
  Rocket,
  Search,
  RefreshCw,
  ExternalLink,
  Copy,
  Check,
  Play,
  Square,
  GitBranch,
  FileCode2,
  ArrowRight,
  Loader2,
  X,
  type LucideIcon
} from 'lucide-react';

import PanelLayout from '@/components/PanelLayout';
import CreditTopUpModal from '@/components/CreditTopUpModal';

interface IconLabItem {
  icon: LucideIcon;
  bg: string;
}

const ICON_LAB: IconLabItem[] = [
  { icon: Code, bg: 'bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white' },
  { icon: Terminal, bg: 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white' },
  { icon: Cpu, bg: 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white' },
  { icon: Layers, bg: 'bg-sky-50 text-sky-600 group-hover:bg-sky-600 group-hover:text-white' },
  { icon: Server, bg: 'bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white' },
  { icon: Database, bg: 'bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white' },
  { icon: Box, bg: 'bg-teal-50 text-teal-600 group-hover:bg-teal-600 group-hover:text-white' },
  { icon: Workflow, bg: 'bg-rose-50 text-rose-600 group-hover:bg-rose-600 group-hover:text-white' },
  { icon: Cloud, bg: 'bg-cyan-50 text-cyan-600 group-hover:bg-cyan-600 group-hover:text-white' },
  { icon: Zap, bg: 'bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white' },
  { icon: Rocket, bg: 'bg-orange-50 text-orange-600 group-hover:bg-orange-600 group-hover:text-white' },
  { icon: Bot, bg: 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white' },
  { icon: Sparkles, bg: 'bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white' },
  { icon: Orbit, bg: 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white' },
  { icon: Binary, bg: 'bg-sky-50 text-sky-600 group-hover:bg-sky-600 group-hover:text-white' },
  { icon: Radio, bg: 'bg-rose-50 text-rose-600 group-hover:bg-rose-600 group-hover:text-white' },
  { icon: Compass, bg: 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white' },
];

function getProjectIconConfig(key: string): IconLabItem {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash << 5) - hash + key.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % ICON_LAB.length;
  return ICON_LAB[index];
}

function formatRelativeTime(iso?: string): string {
  if (!iso) return 'recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

interface DashboardUser {
  email: string;
  username: string;
  role: string;
  serverLimit: number;
  emailVerified?: boolean;
  name?: string | null;
  avatarUrl?: string | null;
  provider?: string | null;
  tier?: string;
}

interface Project {
  id: string;
  name: string;
  status: string;
  tier?: string;
  customDomain?: string | null;
  repoUrl?: string | null;
  createdAt: string;
  updatedAt?: string;
}

type StatusFilter = 'all' | 'running' | 'sleeping' | 'building' | 'failed';
type SortOption = 'updated' | 'newest' | 'name';

const FEATURED_TEMPLATE_IDS = ['nextjs', 'fastapi', 'express', 'portfolio'] as const;

export default function Dashboard() {
  const router = useRouter();
  const isMounted = useIsMounted();
  const hasAuthToken = useHasAuthToken();

  const [user, setUser] = useState<DashboardUser | null>(null);
  const [resending, setResending] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [isTopUpOpen, setIsTopUpOpen] = useState(false);
  const [topUpInitialCredits, setTopUpInitialCredits] = useState<number | undefined>(undefined);
  const [topUpInitialPlanType, setTopUpInitialPlanType] = useState<'hackathon' | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('updated');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cardActionLoading, setCardActionLoading] = useState<Record<string, boolean>>({});
  const [bannerError, setBannerError] = useState('');
  const [unlockingSlot, setUnlockingSlot] = useState(false);

  const fetchDashboardData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [meData, projData, walletData] = await Promise.all([
        fetchApi('/auth/me'),
        fetchApi('/projects'),
        fetchApi('/billing/wallet').catch(() => null),
      ]);

      setUser(meData.user);
      setProjects(projData.projects);
      if (walletData?.wallet?.balance !== undefined) {
        setWalletBalance(walletData.wallet.balance);
      }

      if (typeof window !== 'undefined') {
        localStorage.setItem('codehost_user_cache', JSON.stringify(meData.user));
        localStorage.setItem('codehost_projects_cache', JSON.stringify(projData.projects));
        if (walletData?.wallet) {
          localStorage.setItem('codehost_wallet_cache', JSON.stringify(walletData.wallet));
        }
      }
    } catch (err: unknown) {
      const status = getErrorStatus(err);
      if (status === 401 || status === 403 || status === 404) {
        clearClientAuth();
        router.replace('/login');
      } else if (isManual) {
        setBannerError(getErrorMessage(err));
      }
    } finally {
      setLoading(false);
      if (isManual) setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    if (isMounted && !hasAuthToken) {
      router.replace('/login');
      return;
    }

    const cacheTimer = setTimeout(() => {
      if (typeof window !== 'undefined' && localStorage.getItem('token')) {
        try {
          const cachedUser = localStorage.getItem('codehost_user_cache');
          const cachedProjects = localStorage.getItem('codehost_projects_cache');
          const cachedWallet = localStorage.getItem('codehost_wallet_cache');
          if (cachedUser) {
            setUser(JSON.parse(cachedUser));
            setLoading(false);
          }
          if (cachedProjects) {
            setProjects(JSON.parse(cachedProjects));
          }
          if (cachedWallet) {
            setWalletBalance(JSON.parse(cachedWallet)?.balance ?? 0);
          }
        } catch {
          // Ignore JSON parse errors
        }
      }
      if (hasAuthToken) {
        void fetchDashboardData(false);
      }
    }, 0);

    return () => clearTimeout(cacheTimer);
  }, [isMounted, hasAuthToken, router, fetchDashboardData]);

  // Auto-poll every 5s only while at least one project is actively building
  const hasBuildingProject = useMemo(
    () => projects.some((p) => p.status === 'building' || p.status === 'queued'),
    [projects]
  );

  useEffect(() => {
    if (!hasBuildingProject || !hasAuthToken) return;
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        void fetchDashboardData(false);
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [hasBuildingProject, hasAuthToken, fetchDashboardData]);

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'running':
        return { color: 'text-emerald-700', dot: 'bg-emerald-500', bg: 'bg-emerald-50', border: 'border-emerald-200', label: 'Online' };
      case 'idle':
        return { color: 'text-slate-600', dot: 'bg-slate-400', bg: 'bg-slate-100', border: 'border-slate-200', label: 'Sleeping' };
      case 'building':
      case 'queued':
        return { color: 'text-blue-700', dot: 'bg-blue-500', bg: 'bg-blue-50', border: 'border-blue-200', label: 'Building' };
      case 'failed':
        return { color: 'text-rose-700', dot: 'bg-rose-500', bg: 'bg-rose-50', border: 'border-rose-200', label: 'Failed' };
      case 'stopped':
        return { color: 'text-amber-700', dot: 'bg-amber-500', bg: 'bg-amber-50', border: 'border-amber-200', label: 'Offline' };
      default:
        return { color: 'text-slate-600', dot: 'bg-slate-400', bg: 'bg-slate-100', border: 'border-slate-200', label: status };
    }
  };

  const handleResendVerification = async () => {
    setResending(true);
    setBannerError('');
    try {
      await fetchApi('/auth/resend-verification', { method: 'POST' });
      setVerificationSent(true);
    } catch (err: unknown) {
      setBannerError(getErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  const handleUnlockSlot = async () => {
    setBannerError('');
    if (walletBalance < 25) {
      setTopUpInitialPlanType(null);
      setTopUpInitialCredits(50);
      setIsTopUpOpen(true);
      return;
    }

    setUnlockingSlot(true);
    try {
      const data = await fetchApi('/billing/unlock-slot', { method: 'POST' });
      if (typeof data?.balance === 'number') {
        setWalletBalance(data.balance);
      }
      if (typeof data?.serverLimit === 'number' && user) {
        setUser({ ...user, serverLimit: data.serverLimit });
      }
    } catch (err: unknown) {
      const status = getErrorStatus(err);
      if (status === 402) {
        setTopUpInitialPlanType(null);
        setTopUpInitialCredits(50);
        setIsTopUpOpen(true);
      } else {
        setBannerError(getErrorMessage(err));
      }
    } finally {
      setUnlockingSlot(false);
    }
  };

  const handleCardQuickAction = async (projectId: string, action: 'restart' | 'stop') => {
    setBannerError('');
    setCardActionLoading((prev) => ({ ...prev, [projectId]: true }));
    try {
      await fetchApi(`/projects/${projectId}/${action}`, { method: 'POST' });
      await fetchDashboardData(false);
    } catch (err: unknown) {
      setBannerError(getErrorMessage(err));
    } finally {
      setCardActionLoading((prev) => ({ ...prev, [projectId]: false }));
    }
  };

  const handleCopyUrl = (projectId: string, domain: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(`https://${domain}`).then(() => {
      setCopiedId(projectId);
      setTimeout(() => {
        setCopiedId((prev) => (prev === projectId ? null : prev));
      }, 2000);
    }).catch(() => {});
  };

  const statusCounts = useMemo(() => {
    let running = 0;
    let sleeping = 0;
    let building = 0;
    let failed = 0;
    for (const p of projects) {
      if (p.status === 'running') running++;
      else if (p.status === 'idle' || p.status === 'stopped') sleeping++;
      else if (p.status === 'building' || p.status === 'queued') building++;
      else if (p.status === 'failed') failed++;
    }
    return { all: projects.length, running, sleeping, building, failed };
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (statusFilter === 'running' && p.status !== 'running') return false;
      if (statusFilter === 'sleeping' && p.status !== 'idle' && p.status !== 'stopped') return false;
      if (statusFilter === 'building' && p.status !== 'building' && p.status !== 'queued') return false;
      if (statusFilter === 'failed' && p.status !== 'failed') return false;
      if (q) {
        const domain = (p.customDomain || `${p.name}.code-host.online`).toLowerCase();
        if (!p.name.toLowerCase().includes(q) && !domain.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'newest') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      const aTime = new Date(a.updatedAt || a.createdAt).getTime();
      const bTime = new Date(b.updatedAt || b.createdAt).getTime();
      return bTime - aTime;
    });

    return list;
  }, [projects, searchQuery, statusFilter, sortBy]);

  // Prevent flashing full unauthenticated chrome while redirecting to /login
  if (!isMounted || !hasAuthToken) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center space-y-3 text-slate-500">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        <p className="text-xs font-semibold tracking-wide">Loading workspace...</p>
      </div>
    );
  }

  const isUnverified = user && user.emailVerified === false;
  const serverLimit = user?.serverLimit || 1;
  const isLimitReached = projects.length >= serverLimit;
  const capacityPercent = Math.min(100, Math.round((projects.length / serverLimit) * 100));

  return (
    <PanelLayout
      user={user}
      projectName="Projects"
      walletBalance={walletBalance}
      onBalanceUpdate={(newBal) => setWalletBalance(newBal)}
    >
      <div className="flex flex-col space-y-6">
        {/* Email Verification Banner */}
        {isUnverified && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center space-x-3">
              <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center text-amber-700 text-sm font-black shrink-0">
                !
              </div>
              <div>
                <p className="text-sm font-bold text-amber-900">Please verify your email address</p>
                <p className="text-xs text-amber-700 mt-0.5">
                  {verificationSent ? (
                    <span className="font-bold text-emerald-700">Verification email sent! Check your inbox and spam folder.</span>
                  ) : (
                    <>
                      Check your inbox or{' '}
                      <button
                        type="button"
                        onClick={handleResendVerification}
                        disabled={resending}
                        className="underline hover:no-underline font-bold cursor-pointer"
                      >
                        {resending ? 'sending...' : 'resend verification email'}
                      </button>
                      . Deployments unlock immediately after verification.
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Action / Unlock Error Banner */}
        {bannerError && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-700 flex items-center justify-between gap-3">
            <span>{bannerError}</span>
            <button type="button" onClick={() => setBannerError('')} className="text-rose-400 hover:text-rose-700 cursor-pointer">
              <X size={16} />
            </button>
          </div>
        )}

        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Projects</h1>
            <p className="text-sm text-slate-500 mt-1">Manage, monitor, and deploy your student cloud apps.</p>
          </div>

          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              onClick={() => void fetchDashboardData(true)}
              disabled={refreshing}
              title="Refresh projects"
              className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={16} className={refreshing ? 'animate-spin text-blue-600' : ''} />
            </button>

            {isLimitReached || isUnverified ? (
              <span
                title={isUnverified ? 'Verify your email to create projects' : 'Project limit reached — unlock a slot below'}
                className="inline-flex items-center rounded-xl bg-slate-200 px-5 py-2.5 text-sm font-bold text-slate-500 cursor-not-allowed select-none"
              >
                <Plus className="-ml-1 mr-2 h-4 w-4" />
                New Project
              </span>
            ) : (
              <Link
                href="/dashboard/new"
                className="inline-flex items-center rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 transition-all hover:-translate-y-0.5 cursor-pointer"
              >
                <Plus className="-ml-1 mr-2 h-4 w-4" />
                New Project
              </Link>
            )}
          </div>
        </div>

        {/* Dynamic Content */}
        {loading && !user ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-24 bg-white rounded-2xl border border-slate-200 p-6 flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <div className="w-11 h-11 rounded-xl bg-slate-100" />
                <div className="space-y-2">
                  <div className="h-4 w-40 bg-slate-100 rounded" />
                  <div className="h-3 w-56 bg-slate-100 rounded" />
                </div>
              </div>
              <div className="h-9 w-28 bg-slate-100 rounded-xl" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div key={n} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <div className="w-11 h-11 rounded-xl bg-slate-100" />
                    <div className="h-6 w-16 rounded-full bg-slate-100" />
                  </div>
                  <div className="space-y-2">
                    <div className="h-5 w-36 bg-slate-100 rounded" />
                    <div className="h-3.5 w-48 bg-slate-100 rounded" />
                  </div>
                  <div className="pt-4 border-t border-slate-100 flex justify-between">
                    <div className="h-4 w-20 bg-slate-100 rounded" />
                    <div className="h-4 w-24 bg-slate-100 rounded" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Clean White/Slate Capacity Strip */}
            <div className="rounded-2xl p-5 sm:p-6 bg-white border border-slate-200/90 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center space-x-4 min-w-0 flex-1">
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                  isLimitReached ? 'bg-amber-50 text-amber-600 border border-amber-200' : 'bg-blue-50 text-blue-600 border border-blue-100'
                }`}>
                  <Activity size={22} />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-base sm:text-lg text-slate-900">
                      {projects.length} / {serverLimit} {serverLimit === 1 ? 'Project Slot' : 'Project Slots'} Used
                    </h3>
                    {isLimitReached ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-black uppercase tracking-wider">
                        Limit Reached
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-black uppercase tracking-wider">
                        {serverLimit - projects.length} Available
                      </span>
                    )}
                  </div>
                  <div className="flex items-center space-x-3 max-w-md">
                    <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${isLimitReached ? 'bg-amber-500' : 'bg-blue-600'}`}
                        style={{ width: `${capacityPercent}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-mono font-bold text-slate-400 tabular-nums">
                      {capacityPercent}%
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isLimitReached && (
                  <button
                    type="button"
                    onClick={handleUnlockSlot}
                    disabled={unlockingSlot}
                    className="px-4 py-2.5 font-bold text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer whitespace-nowrap shadow-xs bg-[#2563EB] text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {unlockingSlot ? 'Unlocking...' : 'Unlock +1 Slot (25 cr)'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setTopUpInitialPlanType(null);
                    setTopUpInitialCredits(100);
                    setIsTopUpOpen(true);
                  }}
                  className="px-4 py-2.5 font-bold text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer whitespace-nowrap bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200"
                >
                  + Buy Credits
                </button>
              </div>
            </div>

            {/* Search, Filter & Sort Bar */}
            {projects.length > 0 && (
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {([
                    { id: 'all' as const, label: 'All', count: statusCounts.all },
                    { id: 'running' as const, label: 'Online', count: statusCounts.running },
                    { id: 'sleeping' as const, label: 'Sleeping', count: statusCounts.sleeping },
                    ...(statusCounts.building > 0 ? [{ id: 'building' as const, label: 'Building', count: statusCounts.building }] : []),
                    ...(statusCounts.failed > 0 ? [{ id: 'failed' as const, label: 'Failed', count: statusCounts.failed }] : []),
                  ]).map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setStatusFilter(chip.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center space-x-1.5 border ${
                        statusFilter === chip.id
                          ? 'bg-blue-50 text-[#2563EB] border-blue-200 shadow-2xs'
                          : 'bg-white text-slate-600 border-slate-200/90 hover:bg-slate-50'
                      }`}
                    >
                      <span>{chip.label}</span>
                      <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono ${
                        statusFilter === chip.id ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {chip.count}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:w-56">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search projects..."
                      className="w-full pl-9 pr-7 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    aria-label="Sort projects"
                    className="py-2 px-3 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="updated">Recently Updated</option>
                    <option value="newest">Newest</option>
                    <option value="name">Name (A-Z)</option>
                  </select>
                </div>
              </div>
            )}

            {/* Project Grid / Empty State */}
            {projects.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-8 sm:p-12 shadow-xs">
                <div className="max-w-xl mx-auto text-center">
                  <div className="w-16 h-16 bg-blue-50 border border-blue-100 rounded-2xl flex items-center justify-center text-blue-600 mx-auto mb-5">
                    <Rocket size={30} />
                  </div>
                  <h3 className="text-2xl font-black text-slate-900 tracking-tight">Deploy your first project</h3>
                  <p className="text-sm text-slate-500 mt-2 font-medium">
                    Upload a ZIP, connect GitHub, or launch a pre-configured starter template in under 30 seconds.
                  </p>
                  {!isUnverified && (
                    <Link
                      href="/dashboard/new"
                      className="mt-6 inline-flex items-center space-x-2 bg-[#2563EB] hover:bg-blue-700 text-white px-7 py-3 rounded-xl text-sm font-bold shadow-sm transition-all hover:-translate-y-0.5"
                    >
                      <Plus size={18} />
                      <span>Create Blank Project</span>
                    </Link>
                  )}
                </div>

                {/* Quick-Start Student Templates */}
                <div className="mt-10 pt-8 border-t border-slate-100">
                  <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 text-center mb-4">
                    Or 1-Click Start From a Template
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {FEATURED_TEMPLATE_IDS.map((tplId) => {
                      const tpl = STARTER_TEMPLATES_MAP[tplId];
                      if (!tpl) return null;
                      return (
                        <Link
                          key={tpl.id}
                          href={isUnverified ? '#' : `/dashboard/new?template=${tpl.id}`}
                          className={`p-4 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-blue-300 hover:shadow-md transition-all flex flex-col justify-between ${
                            isUnverified ? 'pointer-events-none opacity-50' : ''
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100">
                                {tpl.tag}
                              </span>
                              <ArrowRight size={13} className="text-slate-400" />
                            </div>
                            <h4 className="text-sm font-black text-slate-900">{tpl.name}</h4>
                            <p className="text-xs text-slate-500 mt-1 line-clamp-2">{tpl.description}</p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : filteredProjects.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
                <p className="text-sm font-bold text-slate-700">No projects match your current search or filter.</p>
                <button
                  type="button"
                  onClick={() => { setSearchQuery(''); setStatusFilter('all'); }}
                  className="mt-3 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredProjects.map((project) => {
                  const status = getStatusConfig(project.status);
                  const iconItem = getProjectIconConfig(project.name || project.id);
                  const ProjectIcon = iconItem.icon;
                  const domain = project.customDomain || `${project.name.toLowerCase()}.code-host.online`;
                  const isRunning = project.status === 'running';
                  const isBuilding = project.status === 'building' || project.status === 'queued';
                  const busy = Boolean(cardActionLoading[project.id]);

                  return (
                    <div
                      key={project.id}
                      className="group h-full flex flex-col justify-between bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs hover:shadow-lg hover:border-blue-500/30 transition-all duration-200"
                    >
                      <div>
                        <div className="flex items-start justify-between mb-4">
                          <Link href={`/dashboard/project/${project.id}`} className={`p-3 rounded-xl transition-all duration-200 ${iconItem.bg}`}>
                            <ProjectIcon size={22} />
                          </Link>
                          <div className="flex items-center space-x-2">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-black uppercase tracking-wider">
                              {project.tier?.toUpperCase() || 'FREE'}
                            </span>
                            <div className={`flex items-center px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${status.bg} ${status.color} ${status.border}`}>
                              <div className={`w-1.5 h-1.5 rounded-full mr-1.5 ${status.dot} ${isRunning || isBuilding ? 'animate-pulse' : ''}`} />
                              {status.label}
                            </div>
                          </div>
                        </div>

                        <Link href={`/dashboard/project/${project.id}`} className="block">
                          <h3 className="text-lg font-extrabold text-slate-900 group-hover:text-[#2563EB] transition-colors truncate">
                            {project.name}
                          </h3>
                        </Link>

                        <div className="flex items-center justify-between gap-2 mt-1.5">
                          <div className={`flex items-center text-xs font-mono truncate ${isRunning ? 'text-slate-600' : 'text-slate-400'}`}>
                            <Globe size={13} className="mr-1.5 shrink-0" />
                            <span className="truncate">{domain}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyUrl(project.id, domain)}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
                            title="Copy project URL"
                          >
                            {copiedId === project.id ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                          </button>
                        </div>

                        {/* Metadata badges */}
                        <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200/70 font-semibold">
                            {project.repoUrl ? <GitBranch size={11} className="text-blue-600" /> : <FileCode2 size={11} className="text-slate-400" />}
                            <span>{project.repoUrl ? 'GitHub' : 'Files / ZIP'}</span>
                          </span>
                          <span className="text-slate-400 font-medium">
                            Updated {formatRelativeTime(project.updatedAt || project.createdAt)}
                          </span>
                        </div>
                      </div>

                      {/* Quick Actions Footer */}
                      <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                        <div className="flex items-center space-x-1.5">
                          {isRunning && (
                            <a
                              href={`https://${domain}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#2563EB] text-[11px] font-bold transition-colors"
                            >
                              <ExternalLink size={12} />
                              <span>Open</span>
                            </a>
                          )}

                          {!isBuilding && (
                            <button
                              type="button"
                              onClick={() => handleCardQuickAction(project.id, isRunning ? 'stop' : 'restart')}
                              disabled={busy}
                              className={`inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                                isRunning
                                  ? 'bg-white border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-200'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              {busy ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : isRunning ? (
                                <Square size={11} />
                              ) : (
                                <Play size={11} />
                              )}
                              <span>{isRunning ? 'Stop' : 'Wake'}</span>
                            </button>
                          )}
                        </div>

                        <Link
                          href={`/dashboard/project/${project.id}`}
                          className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-900 text-slate-700 hover:text-white text-[11px] font-bold transition-colors"
                        >
                          <span>Console</span>
                          <ArrowRight size={12} />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      <CreditTopUpModal
        isOpen={isTopUpOpen}
        onClose={() => setIsTopUpOpen(false)}
        onSuccess={(newBal) => setWalletBalance(newBal)}
        initialCredits={topUpInitialCredits}
        initialPlanType={topUpInitialPlanType}
      />
    </PanelLayout>
  );
}
