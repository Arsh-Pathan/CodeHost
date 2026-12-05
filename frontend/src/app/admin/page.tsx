"use client";

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fetchApi, getErrorMessage, getErrorStatus } from '@/lib/api';
import { useIsMounted } from '@/lib/client-hooks';
import UserAvatar from '@/components/UserAvatar';
import { Logo } from '@/components/Logo';
import {
  Users,
  Activity,
  Database,
  ArrowLeft,
  ShieldAlert,
  Trash2,
  Power,
  Loader2,
  CheckCircle2,
  RefreshCw,
  Search,
  Settings,
  Terminal,
  Cpu,
  HardDrive,
  Server,
  Box,
  X,
  DollarSign,
  TrendingUp,
  CreditCard,
  Layers,
  Play,
  RotateCw,
  Sliders,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Zap,
  Radio,
  Plus,
  Mail,
  Send
} from 'lucide-react';
import Link from 'next/link';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

// Type definitions
interface SystemMetrics {
  cpu: {
    percent: number;
    cores: number;
    model: string;
    loadAvg: number[];
  };
  memory: {
    percent: number;
    totalBytes: number;
    usedBytes: number;
    freeBytes: number;
    totalGb: string;
    usedGb: string;
    freeGb: string;
  };
  disk: {
    totalBytes: number;
    freeBytes: number;
    usedBytes: number;
    percent: number;
    totalGb: string;
    freeGb: string;
    usedGb: string;
  };
  docker: {
    containersTotal: number;
    containersRunning: number;
    containersStopped: number;
    imagesTotal: number;
    serverVersion: string;
    memTotalGb: string;
  };
  host: {
    platform: string;
    release: string;
    arch: string;
    hostname: string;
    uptimeSeconds: number;
    nodeVersion: string;
  };
  history: Array<{
    timestamp: string;
    cpu: number;
    memory: number;
    disk: number;
  }>;
}

interface RevenueAnalytics {
  summary: {
    totalRevenueInr: number;
    totalRevenueCredits: number;
    estimatedMrr: number;
    arpu: number;
    paidUsers: number;
    totalUsers: number;
    conversionRate: number;
    totalWalletFloatInr: number;
    totalWalletFloatCredits: number;
    totalReferrals?: number;
    totalReferralCreditsAwarded?: number;
  };
  revenueTrend: Array<{
    date: string;
    revenue: number;
    orders: number;
  }>;
  tierBreakdown: Record<string, { users: number; projects: number; revenueInr: number }>;
  recentTransactions: TransactionItem[];
}

interface AdminStats {
  activeContainers?: number;
  projects?: number;
  users?: number;
  maintenanceMode?: boolean;
}

interface AdminHealth {
  database?: { status?: string; message?: string };
  redis?: { status?: string; message?: string };
  docker?: { status?: string; message?: string };
}

interface AdminUser {
  id: string;
  email: string;
  username: string;
  role: string;
  tier?: string;
  tierExpiresAt?: string | null;
  serverLimit: number;
  emailVerified: boolean;
  provider: string | null;
  referralCode?: string | null;
  createdAt: string;
  riskFlags?: string[];
  wallet: { balance: number } | null;
  _count: { projects: number; referralsMade?: number };
}

interface AdminProject {
  id: string;
  name: string;
  framework: string;
  status: string;
  port: number;
  customDomain: string | null;
  tier: string;
  createdAt: string;
  user: {
    email: string;
    username: string;
  };
  _count: {
    deployments: number;
  };
}

interface TransactionItem {
  id: string;
  amount: number;
  type: string;
  description: string | null;
  razorpayPaymentId: string | null;
  razorpayOrderId: string | null;
  createdAt: string;
  wallet?: {
    user?: {
      id: string;
      email: string;
      username: string;
      tier?: string;
    };
  };
}

export default function AdminPage() {
  const router = useRouter();

  // Authentication & Access Control States
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(false);

  // Tab & Loading States
  const [activeTab, setActiveTab] = useState<'overview' | 'fleet' | 'revenue' | 'users' | 'host'>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const isMounted = useIsMounted();

  // Data states
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [systemMetrics, setSystemMetrics] = useState<SystemMetrics | null>(null);
  const [revenueData, setRevenueData] = useState<RevenueAnalytics | null>(null);
  const [health, setHealth] = useState<AdminHealth | null>(null);
  const [projects, setProjects] = useState<AdminProject[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);

  // Feedback notifications
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Fleet filters & modal
  const [projectSearch, setProjectSearch] = useState('');
  const [projectStatusFilter, setProjectStatusFilter] = useState('all');
  const [projectTierFilter, setProjectTierFilter] = useState('all');
  
  // Log viewer modal
  const [logModalProject, setLogModalProject] = useState<AdminProject | null>(null);
  const [projectLogs, setProjectLogs] = useState<string>('');
  const [logsLoading, setLogsLoading] = useState(false);
  const [logTail, setLogTail] = useState<number>(100);

  // User management modals
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userTierFilter, setUserTierFilter] = useState('all');
  const [userRiskFilter, setUserRiskFilter] = useState<'all' | 'flagged'>('all');
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [newUser, setNewUser] = useState({ email: '', username: '', password: '', serverLimit: 1, role: 'USER' });

  // Tier modal
  const [tierModalUser, setTierModalUser] = useState<AdminUser | null>(null);
  const [selectedUserTier, setSelectedUserTier] = useState('free');
  const [tierDurationDays, setTierDurationDays] = useState(30);

  // Credit adjustment modal
  const [creditModalUser, setCreditModalUser] = useState<AdminUser | null>(null);
  const [creditAmount, setCreditAmount] = useState<number>(100);
  const [creditReason, setCreditReason] = useState<string>('Admin bonus');

  // Admin Email Composer Modal state
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [smtpStatus, setSmtpStatus] = useState<{ configured: boolean; from?: string } | null>(null);
  const [emailTarget, setEmailTarget] = useState<'user' | 'all' | 'marketing'>('user');
  const [emailRecipient, setEmailRecipient] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailTitle, setEmailTitle] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [emailCtaLabel, setEmailCtaLabel] = useState('');
  const [emailCtaUrl, setEmailCtaUrl] = useState('');

  // Transactions ledger state
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [txSearch, setTxSearch] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState('');
  const [txPage, setTxPage] = useState(1);
  const [txTotalPages, setTxTotalPages] = useState(1);
  const [txLoading, setTxLoading] = useState(false);

  // Show temporary toast
  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification((curr) => (curr?.message === message ? null : curr));
    }, 4000);
  }, []);

  // Main data fetch
  const fetchAllData = useCallback(async (isBackground = false) => {
    if (!isBackground) setRefreshing(true);
    try {
      // Must succeed; if non-admin or unauthorized, will throw 401/403
      const statsRes = await fetchApi('/admin/stats');

      const [healthRes, projectsRes, usersRes, metricsRes, revenueRes, smtpRes] = await Promise.all([
        fetchApi('/admin/health').catch(() => null),
        fetchApi('/admin/projects').catch(() => ({ projects: [] })),
        fetchApi('/admin/users').catch(() => ({ users: [] })),
        fetchApi('/admin/system/metrics').catch(() => null),
        fetchApi('/admin/revenue/analytics').catch(() => null),
        fetchApi('/admin/emails/status').catch(() => null),
      ]);

      if (statsRes) {
        setStats(statsRes);
        if (typeof statsRes.maintenanceMode === 'boolean') {
          setMaintenanceMode(statsRes.maintenanceMode);
        }
      }
      if (healthRes?.health) setHealth(healthRes.health);
      if (projectsRes?.projects) setProjects(projectsRes.projects);
      if (usersRes?.users) setUsers(usersRes.users);
      if (metricsRes) setSystemMetrics(metricsRes);
      if (revenueRes) setRevenueData(revenueRes);
      if (smtpRes) setSmtpStatus(smtpRes);
    } catch (err: unknown) {
      const status = getErrorStatus(err);
      if (status === 403 || status === 401) {
        setIsAuthorized(false);
        router.replace('/dashboard');
        return;
      }
      if (!isBackground) {
        showToast('error', 'Failed to refresh admin data');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router, showToast]);

  // Strict Admin Authorization Verification
  useEffect(() => {
    let isCancelled = false;

    const verifyAdminAccess = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
        if (!token) {
          router.replace('/login');
          return;
        }

        const authData = await fetchApi('/auth/me');
        if (isCancelled) return;

        if (!authData?.user || authData.user.role !== 'ADMIN') {
          // Reject normal users immediately
          setIsAuthorized(false);
          setIsCheckingAuth(false);
          router.replace('/dashboard');
          return;
        }

        // Verified ADMIN
        setIsAuthorized(true);
        setIsCheckingAuth(false);
        void fetchAllData();
      } catch {
        if (!isCancelled) {
          setIsAuthorized(false);
          setIsCheckingAuth(false);
          router.replace('/dashboard');
        }
      }
    };

    void verifyAdminAccess();

    return () => {
      isCancelled = true;
    };
  }, [fetchAllData, router]);

  // Fetch transactions ledger
  const fetchTransactions = useCallback(async (page = 1) => {
    setTxLoading(true);
    try {
      const query = new URLSearchParams();
      query.set('page', page.toString());
      query.set('limit', '15');
      if (txSearch) query.set('search', txSearch);
      if (txTypeFilter) query.set('type', txTypeFilter);

      const res = await fetchApi(`/admin/revenue/transactions?${query.toString()}`);
      if (res?.transactions) {
        setTransactions(res.transactions);
        setTxPage(res.pagination?.page || 1);
        setTxTotalPages(res.pagination?.totalPages || 1);
      }
    } catch {
      showToast('error', 'Failed to load transactions');
    } finally {
      setTxLoading(false);
    }
  }, [txSearch, txTypeFilter, showToast]);

  // Auto-refresh interval (10s)
  useEffect(() => {
    if (!autoRefresh || !isAuthorized) return;
    const interval = setInterval(() => {
      void fetchAllData(true);
      if (activeTab === 'revenue') {
        void fetchTransactions(txPage);
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [autoRefresh, activeTab, txPage, isAuthorized, fetchAllData, fetchTransactions]);

  // Load transactions when revenue tab opens
  useEffect(() => {
    if (activeTab === 'revenue' && isAuthorized) {
      const timer = setTimeout(() => {
        void fetchTransactions(1);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [activeTab, txTypeFilter, isAuthorized, fetchTransactions]);

  // Open Log Viewer
  const handleOpenLogs = async (project: AdminProject) => {
    setLogModalProject(project);
    setLogsLoading(true);
    setProjectLogs('');
    try {
      const data = await fetchApi(`/admin/projects/${project.id}/logs?tail=${logTail}`);
      setProjectLogs(data.logs || 'No log output captured.');
    } catch (err: unknown) {
      setProjectLogs(`Failed to fetch container logs: ${getErrorMessage(err, 'Unknown error')}`);
    } finally {
      setLogsLoading(false);
    }
  };

  // Refresh logs in modal
  const handleRefreshLogs = async () => {
    if (!logModalProject) return;
    setLogsLoading(true);
    try {
      const data = await fetchApi(`/admin/projects/${logModalProject.id}/logs?tail=${logTail}`);
      setProjectLogs(data.logs || 'No log output captured.');
    } catch (err: unknown) {
      setProjectLogs(`Error: ${getErrorMessage(err)}`);
    } finally {
      setLogsLoading(false);
    }
  };

  // Project Actions
  const handleRestartProject = async (id: string, name: string) => {
    setActionLoading(`restart-${id}`);
    try {
      await fetchApi(`/admin/projects/${id}/restart`, { method: 'POST' });
      showToast('success', `Restarted container for ${name}`);
      fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to restart container'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleStartProject = async (id: string, name: string) => {
    setActionLoading(`start-${id}`);
    try {
      await fetchApi(`/admin/projects/${id}/start`, { method: 'POST' });
      showToast('success', `Started container for ${name}`);
      fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to start container'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleStartAllServers = async () => {
    if (!confirm('Start all eligible stopped/idle servers across the platform?')) return;
    setActionLoading('start-all');
    try {
      const res = await fetchApi('/admin/projects/start-all', {
        method: 'POST',
        body: JSON.stringify({ notifyUsers: false }),
      });
      showToast('success', res.message || `Started ${res.started ?? 0} server(s)`);
      void fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to start all servers'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleSendTrustpilotCampaign = async () => {
    if (!confirm('Send the Trustpilot 1-minute review invitation email to all verified users on CodeHost?')) return;
    setActionLoading('trustpilot-campaign');
    try {
      const res = await fetchApi('/admin/emails/trustpilot-campaign', { method: 'POST' });
      const note = res.configured === false
        ? `Prepared Trustpilot email(s) (${res.total}) — SMTP not configured in env`
        : `Sent Trustpilot review email to ${res.sent}/${res.total} user(s)`;
      showToast('success', note);
    } catch (err: unknown) {
      showToast('error', getErrorMessage(err, 'Failed to send Trustpilot campaign'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleSendAdminEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading('send-email');
    try {
      const res = await fetchApi('/admin/emails/send', {
        method: 'POST',
        body: JSON.stringify({
          target: emailTarget,
          ...(emailTarget === 'user' ? { email: emailRecipient.trim() } : {}),
          subject: emailSubject.trim(),
          title: emailTitle.trim(),
          message: emailMessage.trim(),
          ...(emailCtaLabel.trim() && emailCtaUrl.trim()
            ? { ctaLabel: emailCtaLabel.trim(), ctaUrl: emailCtaUrl.trim() }
            : {}),
        }),
      });
      const note = res.configured === false
        ? `Prepared email(s) (${res.total}) — SMTP not configured in env`
        : `Sent ${res.sent}/${res.total} email(s)`;
      showToast('success', note);
      setIsEmailModalOpen(false);
      setEmailRecipient('');
      setEmailSubject('');
      setEmailTitle('');
      setEmailMessage('');
      setEmailCtaLabel('');
      setEmailCtaUrl('');
    } catch (err: unknown) {
      showToast('error', getErrorMessage(err, 'Failed to send email'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleKillProject = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to stop container ${name}?`)) return;
    setActionLoading(`kill-${id}`);
    try {
      await fetchApi(`/admin/projects/${id}/kill`, { method: 'POST' });
      showToast('success', `Stopped container for ${name}`);
      fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to stop container'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteProject = async (id: string, name: string) => {
    if (!confirm(`DANGER: Permanently delete project "${name}" and all associated files/deployments?`)) return;
    setActionLoading(`delete-proj-${id}`);
    try {
      await fetchApi(`/admin/projects/${id}`, { method: 'DELETE' });
      showToast('success', `Project ${name} deleted`);
      fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to delete project'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleUpdateProjectTier = async (id: string, tier: string) => {
    setActionLoading(`tier-${id}`);
    try {
      await fetchApi(`/admin/projects/${id}/tier`, {
        method: 'PUT',
        body: JSON.stringify({ tier }),
      });
      showToast('success', `Project tier updated to ${tier.toUpperCase()}`);
      fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to update project tier'));
    } finally {
      setActionLoading(null);
    }
  };

  // User Actions
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading('create-user');
    try {
      await fetchApi('/admin/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      showToast('success', `User ${newUser.email} created successfully`);
      setShowAddUserModal(false);
      setNewUser({ email: '', username: '', password: '', serverLimit: 1, role: 'USER' });
      fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to create user'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteUser = async (id: string, email: string) => {
    if (!confirm(`DANGER: Are you sure you want to delete user "${email}"? This will permanently remove all their projects and data.`)) return;
    setActionLoading(`delete-user-${id}`);
    try {
      await fetchApi(`/admin/users/${id}`, { method: 'DELETE' });
      showToast('success', `User ${email} removed`);
      fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to delete user'));
    } finally {
      setActionLoading(null);
    }
  };

  const handlePurgeFlaggedUsers = async () => {
    const targets = users.filter((u) => (u.riskFlags?.length ?? 0) > 0 && u.role !== 'ADMIN');
    if (targets.length === 0) return;
    if (
      !confirm(
        `Delete ${targets.length} flagged disposable/bot account(s) and all of their projects/containers? Admin accounts are never deleted.`
      )
    ) {
      return;
    }
    setActionLoading('purge-flagged-users');
    try {
      const res = await fetchApi('/admin/users/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ userIds: targets.map((u) => u.id) }),
      });
      showToast('success', `Removed ${res.deletedCount ?? targets.length} flagged account(s)`);
      fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to purge flagged users'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleSaveUserTier = async () => {
    if (!tierModalUser) return;
    setActionLoading('save-tier');
    try {
      await fetchApi(`/admin/users/${tierModalUser.id}/tier`, {
        method: 'PUT',
        body: JSON.stringify({ tier: selectedUserTier, durationDays: tierDurationDays }),
      });
      showToast('success', `Updated ${tierModalUser.email} tier to ${selectedUserTier.toUpperCase()}`);
      setTierModalUser(null);
      fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to update tier'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleGrantCredits = async () => {
    if (!creditModalUser) return;
    setActionLoading('grant-credits');
    try {
      await fetchApi(`/admin/users/${creditModalUser.id}/credits`, {
        method: 'POST',
        body: JSON.stringify({ amount: creditAmount, description: creditReason }),
      });
      showToast('success', `Adjusted ${creditAmount > 0 ? '+' : ''}${creditAmount} credits for ${creditModalUser.email}`);
      setCreditModalUser(null);
      fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to adjust credits'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleUpdateLimit = async (userId: string, currentLimit: number) => {
    const val = prompt('Enter new server/container quota limit:', currentLimit.toString());
    if (val === null) return;
    const num = parseInt(val);
    if (isNaN(num) || num < 0) {
      alert('Please enter a valid positive number');
      return;
    }
    setActionLoading(`limit-${userId}`);
    try {
      await fetchApi(`/admin/users/${userId}/limit`, {
        method: 'PUT',
        body: JSON.stringify({ serverLimit: num }),
      });
      showToast('success', 'Server limit updated');
      fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to update limit'));
    } finally {
      setActionLoading(null);
    }
  };

  // System & Maintenance Ops
  const handlePruneSystem = async () => {
    if (!confirm('Run Docker prune? This removes stopped containers older than 24h, dangling images, and unused networks.')) return;
    setActionLoading('prune');
    try {
      await fetchApi('/admin/system/prune', { method: 'POST' });
      showToast('success', 'Docker system prune executed successfully');
      fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'System prune failed'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleFlushRedis = async () => {
    if (!confirm('Are you sure you want to flush the Redis cache? Active sessions and temporary metrics will be reset.')) return;
    setActionLoading('flush-redis');
    try {
      await fetchApi('/admin/system/flush-redis', { method: 'POST' });
      showToast('success', 'Redis cache flushed successfully');
      fetchAllData(true);
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to flush Redis'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleClearSessions = async () => {
    setActionLoading('clear-sessions');
    try {
      const res = await fetchApi('/admin/system/clear-sessions', { method: 'POST' });
      showToast('success', res.message || 'Expired sessions cleared');
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to clear sessions'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleMaintenance = async () => {
    const nextState = !maintenanceMode;
    if (nextState && !confirm('Enable Maintenance Mode? Non-admin API write operations and deployments will be temporarily paused.')) return;
    setActionLoading('maintenance');
    try {
      await fetchApi('/admin/system/maintenance', {
        method: 'POST',
        body: JSON.stringify({ enabled: nextState }),
      });
      setMaintenanceMode(nextState);
      showToast('success', nextState ? 'Maintenance mode enabled' : 'Maintenance mode disabled');
    } catch (e: unknown) {
      showToast('error', getErrorMessage(e, 'Failed to toggle maintenance mode'));
    } finally {
      setActionLoading(null);
    }
  };

  // Filtered lists
  const filteredProjects = projects.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(projectSearch.toLowerCase()) ||
      p.user?.email.toLowerCase().includes(projectSearch.toLowerCase()) ||
      p.user?.username.toLowerCase().includes(projectSearch.toLowerCase());
    const matchesStatus = projectStatusFilter === 'all' || p.status.toLowerCase() === projectStatusFilter;
    const matchesTier = projectTierFilter === 'all' || (p.tier || 'free').toLowerCase() === projectTierFilter;
    return matchesSearch && matchesStatus && matchesTier;
  });

  const flaggedUsers = users.filter((u) => (u.riskFlags?.length ?? 0) > 0 && u.role !== 'ADMIN');

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.email.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.username.toLowerCase().includes(userSearch.toLowerCase());
    const matchesRole = userRoleFilter === 'all' || u.role === userRoleFilter;
    const matchesTier = userTierFilter === 'all' || (u.tier || 'free').toLowerCase() === userTierFilter;
    const matchesRisk = userRiskFilter === 'all' || (u.riskFlags?.length ?? 0) > 0;
    return matchesSearch && matchesRole && matchesTier && matchesRisk;
  });

  // Helpers
  const formatUptime = (sec: number) => {
    if (!sec) return '0m';
    const days = Math.floor(sec / 86400);
    const hours = Math.floor((sec % 86400) / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    if (days > 0) return `${days}d ${hours}h ${mins}m`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m`;
  };

  // 1. Initial Authentication Check Gate
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center text-slate-800">
        <Loader2 className="w-10 h-10 text-blue-600 animate-spin mb-4" />
        <p className="text-xs font-bold tracking-wider uppercase text-slate-400">Verifying administrative access...</p>
      </div>
    );
  }

  // 2. Unauthorized Barrier (Block Normal Users)
  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center text-slate-800 p-4">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 mb-4 shadow-sm">
          <ShieldAlert size={32} />
        </div>
        <h1 className="text-xl font-extrabold text-[#0F172A] mb-2">Access Denied</h1>
        <p className="text-sm text-slate-500 max-w-sm text-center mb-6">
          This control center is strictly restricted to platform administrators. Redirecting to user console...
        </p>
        <Link
          href="/dashboard"
          className="px-5 py-2.5 bg-blue-600 text-white font-bold text-xs rounded-xl hover:bg-blue-500 transition-all shadow-md shadow-blue-500/20"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  // 3. Admin Data Loading State
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center text-slate-800">
        <Loader2 className="w-10 h-10 text-blue-600 animate-spin mb-4" />
        <p className="text-xs font-bold tracking-wider uppercase text-slate-400">Loading CodeHost Control Center...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] selection:bg-blue-100 selection:text-blue-900 pb-20 font-sans">
      
      {/* Toast Notification */}
      {notification && (
        <div className="fixed bottom-6 right-6 z-50 animate-bounce">
          <div className={`flex items-center space-x-3 px-4 py-3 rounded-2xl shadow-xl border backdrop-blur-md ${
            notification.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 shadow-emerald-500/10'
              : 'bg-rose-50 border-rose-200 text-rose-800 shadow-rose-500/10'
          }`}>
            {notification.type === 'success' ? <CheckCircle2 size={18} className="text-emerald-600" /> : <AlertTriangle size={18} className="text-rose-600" />}
            <span className="text-xs font-bold">{notification.message}</span>
            <button onClick={() => setNotification(null)} className="opacity-60 hover:opacity-100 ml-2">
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Top Navigation Bar (Moved Tabs to the Right Side) */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-slate-200/80 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            
            {/* Left: Brand & Exit Console */}
            <div className="flex items-center space-x-4 shrink-0">
              <Link
                href="/dashboard"
                className="flex items-center space-x-2 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/70 px-3 py-1.5 rounded-xl border border-slate-200 transition-all"
              >
                <ArrowLeft size={14} />
                <span>Exit Console</span>
              </Link>
              <div className="h-5 w-px bg-slate-200" />
              
              <Link href="/dashboard" className="flex items-center space-x-3 cursor-pointer hover:opacity-90 transition-opacity">
                <Logo className="w-8 h-8 shrink-0" />
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="text-base font-black tracking-tight text-[#0F172A]">
                      Code<span className="text-brand-gradient">Host</span>
                    </span>
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                      Fleet Admin
                    </span>
                  </div>
                  <div className="flex items-center space-x-1.5 text-[10px] text-slate-500 font-medium">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    <span>Node Online</span>
                  </div>
                </div>
              </Link>
            </div>

            {/* Right Side: Navigation Bar Grouped on the Right + Controls */}
            <div className="flex items-center space-x-3 ml-auto">
              
              {/* Main Navigation Bar */}
              <nav className="hidden md:flex items-center space-x-1 bg-slate-100/80 p-1 rounded-2xl border border-slate-200/80">
                <button
                  onClick={() => setActiveTab('overview')}
                  className={`flex items-center space-x-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    activeTab === 'overview'
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  <Activity size={14} />
                  <span>Overview</span>
                </button>
                <button
                  onClick={() => setActiveTab('fleet')}
                  className={`flex items-center space-x-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    activeTab === 'fleet'
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  <Box size={14} />
                  <span>Fleet</span>
                  <span className="ml-1 text-[10px] px-1.5 py-0.2 bg-slate-200 rounded-md text-slate-700 font-semibold">
                    {projects.length}
                  </span>
                </button>
                <button
                  onClick={() => setActiveTab('revenue')}
                  className={`flex items-center space-x-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    activeTab === 'revenue'
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  <DollarSign size={14} />
                  <span>Revenue</span>
                </button>
                <button
                  onClick={() => setActiveTab('users')}
                  className={`flex items-center space-x-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    activeTab === 'users'
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  <Users size={14} />
                  <span>Users</span>
                  <span className="ml-1 text-[10px] px-1.5 py-0.2 bg-slate-200 rounded-md text-slate-700 font-semibold">
                    {users.length}
                  </span>
                </button>
                <button
                  onClick={() => setActiveTab('host')}
                  className={`flex items-center space-x-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    activeTab === 'host'
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  <Server size={14} />
                  <span>Host Node</span>
                </button>
              </nav>

              <div className="h-5 w-px bg-slate-200 hidden md:block" />

              {/* Action Buttons */}
              <button
                onClick={() => setAutoRefresh(!autoRefresh)}
                className={`flex items-center space-x-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-xl border transition-all ${
                  autoRefresh
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-slate-100 border-slate-200 text-slate-500'
                }`}
                title="Toggle 10s auto-refresh"
              >
                <Radio size={12} className={autoRefresh ? 'animate-pulse text-emerald-600' : ''} />
                <span className="hidden sm:inline">{autoRefresh ? 'Auto 10s' : 'Paused'}</span>
              </button>

              <button
                onClick={() => fetchAllData()}
                disabled={refreshing}
                className="flex items-center space-x-1.5 text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 px-3 py-1.5 rounded-xl border border-slate-200 shadow-xs transition-all disabled:opacity-50"
              >
                <RefreshCw size={12} className={refreshing ? 'animate-spin text-blue-600' : ''} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Tab Bar */}
        <div className="flex md:hidden overflow-x-auto px-4 py-2 border-t border-slate-200 bg-white space-x-2">
          {(['overview', 'fleet', 'revenue', 'users', 'host'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1 rounded-lg text-xs font-bold capitalize whitespace-nowrap ${
                activeTab === tab ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        
        {/* ============================================================ */}
        {/* TAB 1: OVERVIEW & TELEMETRY */}
        {/* ============================================================ */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            
            {/* KPI Ribbons */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              
              <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase tracking-wider mb-2">
                  <span>Gross Revenue</span>
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100">
                    <DollarSign size={16} />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
                  ₹{(revenueData?.summary?.totalRevenueInr || 0).toLocaleString()}
                </div>
                <div className="flex items-center space-x-1 text-[11px] text-emerald-600 font-semibold mt-2">
                  <TrendingUp size={12} />
                  <span>MRR: ₹{(revenueData?.summary?.estimatedMrr || 0).toLocaleString()}/mo</span>
                </div>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase tracking-wider mb-2">
                  <span>Containers Running</span>
                  <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-100">
                    <Box size={16} />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
                  {stats?.activeContainers || 0}
                  <span className="text-sm font-normal text-slate-400 ml-1.5">/ {stats?.projects || 0} total</span>
                </div>
                <div className="flex items-center space-x-1 text-[11px] text-blue-600 font-semibold mt-2">
                  <Zap size={12} />
                  <span>{systemMetrics?.docker?.imagesTotal || 0} Docker images</span>
                </div>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase tracking-wider mb-2">
                  <span>Host CPU Usage</span>
                  <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100">
                    <Cpu size={16} />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
                  {systemMetrics?.cpu?.percent ?? 0}%
                </div>
                <div className="flex items-center space-x-1 text-[11px] text-slate-500 font-semibold mt-2">
                  <span>{systemMetrics?.cpu?.cores || 1} Cores</span>
                  <span>•</span>
                  <span>Load: {(systemMetrics?.cpu?.loadAvg?.[0] ?? 0).toFixed(2)}</span>
                </div>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase tracking-wider mb-2">
                  <span>Host Memory (RAM)</span>
                  <div className="p-1.5 rounded-lg bg-purple-50 text-purple-600 border border-purple-100">
                    <HardDrive size={16} />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
                  {systemMetrics?.memory?.percent ?? 0}%
                </div>
                <div className="flex items-center space-x-1 text-[11px] text-purple-600 font-semibold mt-2">
                  <span>{systemMetrics?.memory?.usedGb || '0'} / {systemMetrics?.memory?.totalGb || '0'} GB</span>
                </div>
              </div>

            </div>

            {/* Telemetry Charts Row (Flat Clean Fills - No Gradients) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Live CPU Utilization Area Chart */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A] tracking-tight flex items-center space-x-2">
                      <Cpu size={16} className="text-blue-600" />
                      <span>CPU Utilization Real-Time Trend</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {systemMetrics?.cpu?.model || 'Host Processor'} • {systemMetrics?.cpu?.cores || 1} Virtual Cores
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-black text-blue-600">
                      {systemMetrics?.cpu?.percent ?? 0}%
                    </span>
                  </div>
                </div>

                <div className="h-64 w-full">
                  {isMounted && systemMetrics?.history && (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={systemMetrics.history}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="timestamp" stroke="#94a3b8" tick={{ fontSize: 10 }} />
                        <YAxis stroke="#94a3b8" domain={[0, 100]} tick={{ fontSize: 10 }} unit="%" />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12, fontSize: 12, color: '#fff' }}
                          formatter={(value) => [`${value ?? 0}%`, 'CPU Usage']}
                        />
                        <Area
                          type="monotone"
                          dataKey="cpu"
                          stroke="#2563EB"
                          strokeWidth={2}
                          fill="#dbeafe"
                          fillOpacity={0.4}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Live RAM Utilization Area Chart */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A] tracking-tight flex items-center space-x-2">
                      <HardDrive size={16} className="text-purple-600" />
                      <span>Host Memory (RAM) History</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {systemMetrics?.memory?.usedGb || '0'} GB Used of {systemMetrics?.memory?.totalGb || '0'} GB Total
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-black text-purple-600">
                      {systemMetrics?.memory?.percent ?? 0}%
                    </span>
                  </div>
                </div>

                <div className="h-64 w-full">
                  {isMounted && systemMetrics?.history && (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={systemMetrics.history}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="timestamp" stroke="#94a3b8" tick={{ fontSize: 10 }} />
                        <YAxis stroke="#94a3b8" domain={[0, 100]} tick={{ fontSize: 10 }} unit="%" />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12, fontSize: 12, color: '#fff' }}
                          formatter={(value) => [`${value ?? 0}%`, 'Memory Usage']}
                        />
                        <Area
                          type="monotone"
                          dataKey="memory"
                          stroke="#7c3aed"
                          strokeWidth={2}
                          fill="#f3e8ff"
                          fillOpacity={0.4}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

            </div>

            {/* Storage Gauge & Quick Ops (Solid Color Progress Bar - No Gradient) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Storage Breakdown Card */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center space-x-2">
                    <Database size={16} className="text-blue-600" />
                    <span>Disk & Storage Footprint</span>
                  </h3>
                  <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-md border border-blue-200">
                    {systemMetrics?.disk?.percent ?? 0}% Used
                  </span>
                </div>

                {/* Clean Solid Progress Bar */}
                <div className="w-full bg-slate-100 rounded-full h-3 mb-4 overflow-hidden">
                  <div
                    className="bg-blue-600 h-3 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, systemMetrics?.disk?.percent ?? 0)}%` }}
                  />
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-slate-500">
                    <span>Used Storage:</span>
                    <span className="font-bold text-slate-900">{systemMetrics?.disk?.usedGb || '0'} GB</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Free Space Available:</span>
                    <span className="font-bold text-emerald-600">{systemMetrics?.disk?.freeGb || '0'} GB</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Total Volume Capacity:</span>
                    <span className="font-bold text-slate-900">{systemMetrics?.disk?.totalGb || '0'} GB</span>
                  </div>
                  <div className="flex justify-between text-slate-500 pt-2 border-t border-slate-100">
                    <span>Docker Daemon Footprint:</span>
                    <span className="font-bold text-blue-600">{systemMetrics?.docker?.imagesTotal || 0} Images</span>
                  </div>
                </div>
              </div>

              {/* Fleet Capacity Status */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs">
                <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center space-x-2 mb-4">
                  <Sliders size={16} className="text-emerald-600" />
                  <span>Platform Health Checks</span>
                </h3>
                
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="flex items-center space-x-2.5">
                      <div className={`w-2.5 h-2.5 rounded-full ${health?.database?.status === 'healthy' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                      <span className="text-xs font-bold text-slate-700">PostgreSQL DB</span>
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-slate-500">{health?.database?.message || 'Nominal'}</span>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="flex items-center space-x-2.5">
                      <div className={`w-2.5 h-2.5 rounded-full ${health?.redis?.status === 'healthy' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                      <span className="text-xs font-bold text-slate-700">Redis In-Memory Cache</span>
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-slate-500">{health?.redis?.message || 'Nominal'}</span>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="flex items-center space-x-2.5">
                      <div className={`w-2.5 h-2.5 rounded-full ${health?.docker?.status === 'healthy' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                      <span className="text-xs font-bold text-slate-700">Docker Daemon</span>
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-slate-500">v{systemMetrics?.docker?.serverVersion || '27.0'}</span>
                  </div>
                </div>
              </div>

              {/* Fast Operations Bar */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center space-x-2 mb-1.5">
                    <Zap size={16} className="text-amber-500" />
                    <span>Quick Fleet Operations</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mb-4">
                    Instantly trigger cluster sanitation and cache purges without SSH.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  <button
                    onClick={handleStartAllServers}
                    disabled={actionLoading === 'start-all'}
                    className="flex items-center justify-center space-x-2 py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-200 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {actionLoading === 'start-all' ? <Loader2 size={14} className="animate-spin text-emerald-600" /> : <Play size={14} className="text-emerald-600" />}
                    <span>Start All Eligible Servers</span>
                  </button>

                  <button
                    onClick={() => setIsEmailModalOpen(true)}
                    className="flex items-center justify-center space-x-2 py-2.5 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold border border-blue-200 transition-all cursor-pointer"
                  >
                    <Mail size={14} className="text-blue-600" />
                    <span>Send User / Fleet Email</span>
                  </button>

                  <button
                    onClick={handleSendTrustpilotCampaign}
                    disabled={actionLoading === 'trustpilot-campaign'}
                    className="flex items-center justify-center space-x-2 py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-200 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {actionLoading === 'trustpilot-campaign' ? (
                      <Loader2 size={14} className="animate-spin text-emerald-600" />
                    ) : (
                      <Mail size={14} className="text-[#00B67A]" />
                    )}
                    <span>Send Trustpilot Review Email</span>
                  </button>

                  <button
                    onClick={handlePruneSystem}
                    disabled={actionLoading === 'prune'}
                    className="flex items-center justify-center space-x-2 py-2.5 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold border border-slate-200 transition-all disabled:opacity-50"
                  >
                    {actionLoading === 'prune' ? <Loader2 size={14} className="animate-spin text-rose-500" /> : <Trash2 size={14} className="text-rose-500" />}
                    <span>Run Docker System Prune</span>
                  </button>

                  <button
                    onClick={handleFlushRedis}
                    disabled={actionLoading === 'flush-redis'}
                    className="flex items-center justify-center space-x-2 py-2.5 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold border border-slate-200 transition-all disabled:opacity-50"
                  >
                    {actionLoading === 'flush-redis' ? <Loader2 size={14} className="animate-spin text-amber-500" /> : <RotateCw size={14} className="text-amber-500" />}
                    <span>Flush Redis Cache</span>
                  </button>

                  <button
                    onClick={handleClearSessions}
                    disabled={actionLoading === 'clear-sessions'}
                    className="flex items-center justify-center space-x-2 py-2.5 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold border border-slate-200 transition-all disabled:opacity-50"
                  >
                    {actionLoading === 'clear-sessions' ? <Loader2 size={14} className="animate-spin text-blue-500" /> : <ShieldAlert size={14} className="text-blue-500" />}
                    <span>Purge Expired Sessions</span>
                  </button>

                  <button
                    onClick={handleToggleMaintenance}
                    disabled={actionLoading === 'maintenance'}
                    className={`flex items-center justify-center space-x-2 py-2.5 px-3 rounded-xl text-xs font-bold border transition-all disabled:opacity-50 ${
                      maintenanceMode
                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {actionLoading === 'maintenance' ? <Loader2 size={14} className="animate-spin text-amber-600" /> : <Power size={14} className={maintenanceMode ? 'text-amber-600' : 'text-slate-500'} />}
                    <span>{maintenanceMode ? 'Disable Maintenance Mode' : 'Enable Maintenance Mode'}</span>
                  </button>
                </div>
              </div>

            </div>

          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 2: COMPUTE FLEET (PROJECTS & CONTAINERS) */}
        {/* ============================================================ */}
        {activeTab === 'fleet' && (
          <div className="space-y-6">
            
            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
              
              {/* Search */}
              <div className="relative w-full sm:w-80">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter by project or owner email..."
                  value={projectSearch}
                  onChange={(e) => setProjectSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white transition-all"
                />
              </div>

              {/* Status & Tier Filters */}
              <div className="flex items-center space-x-3 w-full sm:w-auto">
                <select
                  value={projectStatusFilter}
                  onChange={(e) => setProjectStatusFilter(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500"
                >
                  <option value="all">All Statuses</option>
                  <option value="running">Running</option>
                  <option value="stopped">Stopped</option>
                  <option value="building">Building</option>
                </select>

                <select
                  value={projectTierFilter}
                  onChange={(e) => setProjectTierFilter(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500"
                >
                  <option value="all">All Tiers</option>
                  <option value="free">Free Tier</option>
                  <option value="basic">Starter (₹80)</option>
                  <option value="pro">Pro (₹240)</option>
                  <option value="business">Business (₹640)</option>
                </select>

                <button
                  type="button"
                  onClick={handleStartAllServers}
                  disabled={actionLoading === 'start-all'}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center space-x-1.5 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {actionLoading === 'start-all' ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
                  <span>Start All Servers</span>
                </button>
              </div>

            </div>

            {/* Fleet Projects Table */}
            <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-5 py-3.5">Container / App</th>
                      <th className="px-5 py-3.5">Owner</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5">Tier & Specs</th>
                      <th className="px-5 py-3.5">Network & Port</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProjects.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-12 text-center text-slate-400 font-semibold">
                          No matching projects in compute fleet.
                        </td>
                      </tr>
                    ) : (
                      filteredProjects.map((p) => {
                        const isRunning = p.status.toLowerCase() === 'running';
                        const currentTier = (p.tier || 'free').toLowerCase();
                        const liveDomain = p.customDomain || `${p.name.toLowerCase()}.code-host.online`;

                        return (
                          <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="px-5 py-4">
                              <div className="flex items-center space-x-3">
                                <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center font-mono font-bold text-blue-600 text-xs">
                                  {p.framework?.slice(0, 2).toUpperCase() || 'CH'}
                                </div>
                                <div>
                                  <div className="font-bold text-[#0F172A] flex items-center space-x-1.5">
                                    <Link href={`/dashboard/project/${p.id}`} className="hover:text-blue-600 transition-colors">
                                      {p.name}
                                    </Link>
                                    <a
                                      href={`https://${liveDomain}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title={`Open https://${liveDomain}`}
                                      className="text-blue-600 hover:text-blue-500"
                                    >
                                      <ExternalLink size={12} />
                                    </a>
                                  </div>
                                  <span className="text-[10px] text-slate-400 font-mono">
                                    {liveDomain} · ID: {p.id.slice(0, 8)}...
                                  </span>
                                </div>
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex items-center space-x-2">
                                <UserAvatar user={p.user} size="xs" />
                                <div>
                                  <div className="font-semibold text-slate-800">{p.user?.username || 'Unknown'}</div>
                                  <div className="text-[10px] text-slate-400">{p.user?.email}</div>
                                </div>
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex items-center space-x-2">
                                <span className="relative flex h-2 w-2">
                                  {isRunning && (
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                  )}
                                  <span className={`relative inline-flex rounded-full h-2 w-2 ${
                                    isRunning ? 'bg-emerald-500' : 'bg-slate-400'
                                  }`}></span>
                                </span>
                                <span className={`font-mono font-bold capitalize text-[11px] ${
                                  isRunning ? 'text-emerald-700' : 'text-slate-500'
                                }`}>
                                  {p.status}
                                </span>
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <select
                                value={currentTier}
                                onChange={(e) => handleUpdateProjectTier(p.id, e.target.value)}
                                disabled={actionLoading === `tier-${p.id}`}
                                className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg font-bold text-[10px] uppercase text-blue-600 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                              >
                                <option value="free">Free (0.5 CPU / 128MB)</option>
                                <option value="basic">Starter (1 CPU / 256MB)</option>
                                <option value="pro">Pro (2 CPU / 512MB)</option>
                                <option value="business">Business (4 CPU / 1GB)</option>
                              </select>
                            </td>

                            <td className="px-5 py-4 font-mono text-[11px] text-slate-600">
                              Port {p.port || 'Auto'}
                            </td>

                            <td className="px-5 py-4 text-right">
                              <div className="flex items-center justify-end space-x-2">

                                {/* Open Live App in Browser */}
                                <a
                                  href={`https://${liveDomain}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`Open Live App (${liveDomain})`}
                                  className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-600 border border-indigo-200 transition-all"
                                >
                                  <ExternalLink size={14} />
                                </a>

                                {/* Open Full Project Dashboard Console */}
                                <Link
                                  href={`/dashboard/project/${p.id}`}
                                  title="Manage in Dashboard Console"
                                  className="p-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-600 border border-slate-200 transition-all"
                                >
                                  <Sliders size={14} />
                                </Link>

                                {/* Start Container */}
                                {!isRunning && (
                                  <button
                                    onClick={() => handleStartProject(p.id, p.name)}
                                    disabled={actionLoading === `start-${p.id}`}
                                    title="Start Container"
                                    className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200 transition-all disabled:opacity-50"
                                  >
                                    {actionLoading === `start-${p.id}` ? (
                                      <Loader2 size={14} className="animate-spin" />
                                    ) : (
                                      <Play size={14} />
                                    )}
                                  </button>
                                )}

                                {/* Restart Container */}
                                {isRunning && (
                                  <button
                                    onClick={() => handleRestartProject(p.id, p.name)}
                                    disabled={actionLoading === `restart-${p.id}`}
                                    title="Restart Container"
                                    className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200 transition-all disabled:opacity-50"
                                  >
                                    {actionLoading === `restart-${p.id}` ? (
                                      <Loader2 size={14} className="animate-spin" />
                                    ) : (
                                      <RotateCw size={14} />
                                    )}
                                  </button>
                                )}

                                {/* View Logs */}
                                <button
                                  onClick={() => handleOpenLogs(p)}
                                  title="View Container Logs"
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-all"
                                >
                                  <Terminal size={14} />
                                </button>

                                {/* Kill Container */}
                                {isRunning && (
                                  <button
                                    onClick={() => handleKillProject(p.id, p.name)}
                                    disabled={actionLoading === `kill-${p.id}`}
                                    title="Stop / Kill Container"
                                    className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-600 border border-amber-200 transition-all disabled:opacity-50"
                                  >
                                    {actionLoading === `kill-${p.id}` ? (
                                      <Loader2 size={14} className="animate-spin" />
                                    ) : (
                                      <Power size={14} />
                                    )}
                                  </button>
                                )}

                                {/* Delete Project */}
                                <button
                                  onClick={() => handleDeleteProject(p.id, p.name)}
                                  disabled={actionLoading === `delete-proj-${p.id}`}
                                  title="Permanently Delete Project"
                                  className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-all disabled:opacity-50"
                                >
                                  {actionLoading === `delete-proj-${p.id}` ? (
                                    <Loader2 size={14} className="animate-spin" />
                                  ) : (
                                    <Trash2 size={14} />
                                  )}
                                </button>

                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 3: REVENUE & FINANCIALS */}
        {/* ============================================================ */}
        {activeTab === 'revenue' && (
          <div className="space-y-8">
            
            {/* Revenue Analytics Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              
              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Gross Collections</div>
                <div className="text-2xl font-black text-emerald-600">
                  ₹{(revenueData?.summary?.totalRevenueInr || 0).toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-500 mt-1">
                  {(revenueData?.summary?.totalRevenueCredits || 0).toLocaleString()} platform credits
                </div>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Estimated MRR</div>
                <div className="text-2xl font-black text-blue-600">
                  ₹{(revenueData?.summary?.estimatedMrr || 0).toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-500 mt-1">Monthly run-rate</div>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">ARPU (Per User)</div>
                <div className="text-2xl font-black text-purple-600">
                  ₹{(revenueData?.summary?.arpu || 0).toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-500 mt-1">Average revenue / user</div>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Paid Conversion</div>
                <div className="text-2xl font-black text-indigo-600">
                  {revenueData?.summary?.conversionRate ?? 0}%
                </div>
                <div className="text-[10px] text-slate-500 mt-1">
                  {revenueData?.summary?.paidUsers || 0} of {revenueData?.summary?.totalUsers || 1} users
                </div>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Total Wallet Float</div>
                <div className="text-2xl font-black text-amber-600">
                  ₹{(revenueData?.summary?.totalWalletFloatInr || 0).toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-500 mt-1">
                  {(revenueData?.summary?.totalWalletFloatCredits || 0).toLocaleString()} credits held
                </div>
              </div>

            </div>

            {/* 30-Day Revenue Trend Chart (Flat Clean Fill - No Gradient) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center space-x-2">
                      <TrendingUp size={16} className="text-emerald-600" />
                      <span>30-Day Revenue Trajectory (₹ INR)</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">Aggregated daily purchase and subscription volume</p>
                  </div>
                </div>

                <div className="h-64 w-full">
                  {isMounted && revenueData?.revenueTrend && (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={revenueData.revenueTrend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="date" stroke="#94a3b8" tick={{ fontSize: 10 }} />
                        <YAxis stroke="#94a3b8" tick={{ fontSize: 10 }} />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12, fontSize: 12, color: '#fff' }}
                          formatter={(val) => [`₹${val ?? 0}`, 'Revenue']}
                        />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke="#059669"
                          strokeWidth={2}
                          fill="#d1fae5"
                          fillOpacity={0.4}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Tier Distribution Breakdown */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs">
                <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center space-x-2 mb-4">
                  <Layers size={16} className="text-purple-600" />
                  <span>Tier Distribution</span>
                </h3>

                <div className="space-y-3">
                  {[
                    { key: 'free', label: 'Free Tier (128MB)', price: '₹0', color: 'text-slate-600 bg-slate-50' },
                    { key: 'basic', label: 'Basic Plan (256MB)', price: '₹80/mo', color: 'text-blue-700 bg-blue-50' },
                    { key: 'pro', label: 'Pro Plan (512MB)', price: '₹240/mo', color: 'text-purple-700 bg-purple-50' },
                    { key: 'business', label: 'Business Plan (1GB)', price: '₹640/mo', color: 'text-emerald-700 bg-emerald-50' },
                  ].map((t) => {
                    const data = revenueData?.tierBreakdown?.[t.key] || { users: 0, projects: 0, revenueInr: 0 };
                    return (
                      <div key={t.key} className="p-3 bg-slate-50 border border-slate-200/70 rounded-xl">
                        <div className="flex items-center justify-between text-xs font-bold mb-1">
                          <span className="font-extrabold text-[#0F172A]">{t.label}</span>
                          <span className="text-slate-500 font-semibold">{t.price}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>{data.users} users • {data.projects} projects</span>
                          <span className="font-bold text-slate-800">₹{data.revenueInr.toLocaleString()}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>

            {/* Transactions Ledger */}
            <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
              
              {/* Ledger Header & Search */}
              <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center space-x-2">
                    <CreditCard size={16} className="text-blue-600" />
                    <span>Transactions Ledger</span>
                  </h3>
                  <p className="text-[11px] text-slate-500">Search customer orders, credits, and Razorpay payment records</p>
                </div>

                <div className="flex items-center space-x-3 w-full sm:w-auto">
                  <div className="relative w-full sm:w-64">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search email, ID, razorpay..."
                      value={txSearch}
                      onChange={(e) => setTxSearch(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && fetchTransactions(1)}
                      className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <select
                    value={txTypeFilter}
                    onChange={(e) => setTxTypeFilter(e.target.value)}
                    className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-blue-500"
                  >
                    <option value="">All Types</option>
                    <option value="purchase">Purchase</option>
                    <option value="tier_charge">Tier Charge</option>
                    <option value="slot_unlock">Slot Unlock</option>
                    <option value="referral_bonus">Referral Bonus</option>
                    <option value="admin_grant">Admin Grant</option>
                  </select>
                </div>
              </div>

              {/* Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-5 py-3">Customer</th>
                      <th className="px-5 py-3">Type</th>
                      <th className="px-5 py-3">Amount</th>
                      <th className="px-5 py-3">Payment Reference</th>
                      <th className="px-5 py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {txLoading ? (
                      <tr>
                        <td colSpan={5} className="px-5 py-8 text-center text-slate-400 font-bold">
                          <Loader2 size={18} className="animate-spin inline mr-2 text-blue-600" />
                          Loading ledger...
                        </td>
                      </tr>
                    ) : transactions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-5 py-8 text-center text-slate-400 font-bold">
                          No transactions found.
                        </td>
                      </tr>
                    ) : (
                      transactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-5 py-3 font-semibold text-slate-800">
                            <div>{tx.wallet?.user?.username || 'Unknown'}</div>
                            <div className="text-[10px] text-slate-400">{tx.wallet?.user?.email || 'N/A'}</div>
                          </td>
                          <td className="px-5 py-3">
                            <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] uppercase ${
                              tx.type === 'purchase'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : tx.type === 'referral_bonus'
                                ? 'bg-blue-50 text-[#2563EB] border border-blue-200'
                                : tx.type === 'admin_grant'
                                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                : 'bg-slate-100 text-slate-600'
                            }`}>
                              {tx.type}
                            </span>
                          </td>
                          <td className="px-5 py-3 font-mono font-bold text-slate-900">
                            {tx.amount > 0 ? `+${tx.amount}` : tx.amount} credits
                          </td>
                          <td className="px-5 py-3 font-mono text-[10px] text-slate-500">
                            {tx.razorpayPaymentId || tx.razorpayOrderId || tx.description || 'System auto'}
                          </td>
                          <td className="px-5 py-3 text-slate-500 text-[11px]">
                            {new Date(tx.createdAt).toLocaleString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="p-3 bg-slate-50/80 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
                <span>Page {txPage} of {txTotalPages}</span>
                <div className="flex items-center space-x-2">
                  <button
                    disabled={txPage <= 1 || txLoading}
                    onClick={() => fetchTransactions(txPage - 1)}
                    className="p-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    disabled={txPage >= txTotalPages || txLoading}
                    onClick={() => fetchTransactions(txPage + 1)}
                    className="p-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

            </div>

          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 4: USERS & IAM */}
        {/* ============================================================ */}
        {activeTab === 'users' && (
          <div className="space-y-6">
            
            {/* Filter & Action Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
              
              <div className="relative w-full sm:w-80">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by email or username..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white transition-all"
                />
              </div>

              <div className="flex items-center space-x-3 w-full sm:w-auto">
                <select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500"
                >
                  <option value="all">All Roles</option>
                  <option value="USER">User</option>
                  <option value="ADMIN">Admin</option>
                </select>

                <select
                  value={userTierFilter}
                  onChange={(e) => setUserTierFilter(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500"
                >
                  <option value="all">All Tiers</option>
                  <option value="free">Free</option>
                  <option value="basic">Basic</option>
                  <option value="pro">Pro</option>
                  <option value="business">Business</option>
                </select>

                {flaggedUsers.length > 0 && (
                  <>
                    <button
                      onClick={() => setUserRiskFilter((prev) => (prev === 'flagged' ? 'all' : 'flagged'))}
                      className={`flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
                        userRiskFilter === 'flagged'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      <AlertTriangle size={13} />
                      <span>Suspect ({flaggedUsers.length})</span>
                    </button>

                    <button
                      onClick={handlePurgeFlaggedUsers}
                      disabled={actionLoading === 'purge-flagged-users'}
                      className="flex items-center space-x-1.5 px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition-all whitespace-nowrap disabled:opacity-50"
                      title="Delete all accounts flagged with disposable emails or bot username patterns"
                    >
                      {actionLoading === 'purge-flagged-users' ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Trash2 size={13} />
                      )}
                      <span>Purge Flagged</span>
                    </button>
                  </>
                )}

                <button
                  onClick={() => setShowAddUserModal(true)}
                  className="flex items-center space-x-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 whitespace-nowrap"
                >
                  <Plus size={14} />
                  <span>Add User</span>
                </button>
              </div>

            </div>

            {/* Users Directory Table */}
            <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-5 py-3.5">User Profile</th>
                      <th className="px-5 py-3.5">Role</th>
                      <th className="px-5 py-3.5">Subscription Tier</th>
                      <th className="px-5 py-3.5">Containers / Limit</th>
                      <th className="px-5 py-3.5">Wallet Balance</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-12 text-center text-slate-400 font-semibold">
                          No matching users found.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => {
                        const tierKey = (u.tier || 'free').toLowerCase();
                        return (
                          <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="px-5 py-4">
                              <div className="flex items-center space-x-3">
                                <UserAvatar user={u} size="sm" />
                                <div>
                                  <div className="font-bold text-[#0F172A] flex flex-wrap items-center gap-1.5">
                                    <span>{u.username}</span>
                                    {u.emailVerified && (
                                      <CheckCircle2 size={12} className="text-blue-600" />
                                    )}
                                    {u.riskFlags?.includes('disposable-email') && (
                                      <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[9px] font-extrabold uppercase tracking-wider">
                                        Temp Email
                                      </span>
                                    )}
                                    {u.riskFlags?.includes('bot-username') && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-extrabold uppercase tracking-wider">
                                        Bot Pattern
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-400">{u.email}</div>
                                  {u.referralCode && (
                                    <div className="text-[10px] font-mono text-slate-500 flex items-center gap-1 mt-0.5">
                                      <span className="text-slate-400">Ref:</span>
                                      <span className="font-bold text-[#2563EB]">{u.referralCode}</span>
                                      {(u._count?.referralsMade ?? 0) > 0 && (
                                        <span className="bg-emerald-50 text-emerald-700 px-1 rounded font-sans font-bold text-[9px]">
                                          {u._count?.referralsMade} invited
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                                u.role === 'ADMIN'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-slate-100 text-slate-600'
                              }`}>
                                {u.role}
                              </span>
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex items-center space-x-2">
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                                  tierKey === 'business'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : tierKey === 'pro'
                                    ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                    : tierKey === 'basic'
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-slate-100 text-slate-600'
                                }`}>
                                  {u.tier || 'FREE'}
                                </span>
                                <button
                                  onClick={() => {
                                    setTierModalUser(u);
                                    setSelectedUserTier(u.tier || 'free');
                                  }}
                                  className="text-[10px] text-blue-600 hover:text-blue-500 underline font-semibold"
                                >
                                  Change
                                </button>
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex items-center space-x-2">
                                <span className="font-semibold text-slate-800">
                                  {u._count?.projects || 0} / {u.serverLimit}
                                </span>
                                <button
                                  onClick={() => handleUpdateLimit(u.id, u.serverLimit)}
                                  className="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700"
                                  title="Edit quota"
                                >
                                  <Settings size={12} />
                                </button>
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex items-center space-x-2">
                                <span className="font-mono font-bold text-slate-900">
                                  {u.wallet?.balance ?? 0} cr
                                </span>
                                <button
                                  onClick={() => {
                                    setCreditModalUser(u);
                                    setCreditAmount(100);
                                  }}
                                  className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[10px] font-bold border border-emerald-200"
                                >
                                  + Credits
                                </button>
                              </div>
                            </td>

                            <td className="px-5 py-4 text-right">
                              <div className="inline-flex items-center justify-end space-x-1.5">
                                <button
                                  onClick={() => {
                                    setEmailTarget('user');
                                    setEmailRecipient(u.email);
                                    setIsEmailModalOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200 transition-all cursor-pointer"
                                  title={`Email ${u.email}`}
                                >
                                  <Mail size={14} />
                                </button>
                                <button
                                  onClick={() => handleDeleteUser(u.id, u.email)}
                                  disabled={actionLoading === `delete-user-${u.id}`}
                                  className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-all disabled:opacity-50"
                                  title="Delete user"
                                >
                                  {actionLoading === `delete-user-${u.id}` ? (
                                    <Loader2 size={14} className="animate-spin" />
                                  ) : (
                                    <Trash2 size={14} />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 5: HOST NODE & MAINTENANCE */}
        {/* ============================================================ */}
        {activeTab === 'host' && (
          <div className="space-y-8">
            
            {/* Host Node Specs */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              
              <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Node Architecture</span>
                <div className="text-lg font-black text-[#0F172A] mt-1">
                  {systemMetrics?.host?.arch?.toUpperCase() || 'X64'}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {systemMetrics?.host?.platform} • {systemMetrics?.host?.release}
                </div>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Server Hostname</span>
                <div className="text-lg font-black text-[#0F172A] mt-1 truncate">
                  {systemMetrics?.host?.hostname || 'codehost-vps'}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Node.js {systemMetrics?.host?.nodeVersion || 'v20'}</div>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">System Uptime</span>
                <div className="text-lg font-black text-emerald-600 mt-1">
                  {formatUptime(systemMetrics?.host?.uptimeSeconds || 0)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Continuous host uptime</div>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Docker Daemon</span>
                <div className="text-lg font-black text-blue-600 mt-1">
                  {systemMetrics?.docker?.containersRunning || 0} Containers
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  v{systemMetrics?.docker?.serverVersion || '27.0'} Active
                </div>
              </div>

            </div>

            {/* Health & Infrastructure Status */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs">
                <div className="flex items-center space-x-3 mb-4">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                    <Database size={18} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#0F172A]">PostgreSQL Storage</h4>
                    <span className="text-[10px] text-emerald-600 font-semibold">Healthy & Connected</span>
                  </div>
                </div>
                <p className="text-xs text-slate-500">
                  Prisma ORM connected to primary cluster with connection pooling.
                </p>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs">
                <div className="flex items-center space-x-3 mb-4">
                  <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600">
                    <Zap size={18} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#0F172A]">Redis Cache Store</h4>
                    <span className="text-[10px] text-emerald-600 font-semibold">Ping Latency: ~1ms</span>
                  </div>
                </div>
                <p className="text-xs text-slate-500 mb-4">
                  Used for real-time telemetry buffering, rate limiting, and session caching.
                </p>
                <button
                  onClick={handleFlushRedis}
                  disabled={actionLoading === 'flush-redis'}
                  className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition-all disabled:opacity-50"
                >
                  Flush Redis In-Memory Keys
                </button>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs">
                <div className="flex items-center space-x-3 mb-4">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
                    <Box size={18} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#0F172A]">Docker Fleet Pruning</h4>
                    <span className="text-[10px] text-amber-600 font-semibold">{systemMetrics?.docker?.imagesTotal || 0} images stored</span>
                  </div>
                </div>
                <p className="text-xs text-slate-500 mb-4">
                  Purge dangling builder images and stopped dead containers to free disk space.
                </p>
                <button
                  onClick={handlePruneSystem}
                  disabled={actionLoading === 'prune'}
                  className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition-all disabled:opacity-50"
                >
                  Run Full Docker Prune
                </button>
              </div>

            </div>

          </div>
        )}

      </main>

      {/* ============================================================ */}
      {/* MODAL: CONTAINER LIVE LOG INSPECTOR */}
      {/* ============================================================ */}
      {logModalProject && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-3">
                <div className="p-2 rounded-xl bg-slate-900 text-emerald-400">
                  <Terminal size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center space-x-2">
                    <span>Logs: {logModalProject.name}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-mono">
                      ID: {logModalProject.id.slice(0, 8)}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-500">Streaming raw container stdout / stderr output</p>
                </div>
              </div>

              <div className="flex items-center space-x-3">
                <select
                  value={logTail}
                  onChange={(e) => setLogTail(parseInt(e.target.value))}
                  className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none"
                >
                  <option value={50}>Tail 50</option>
                  <option value={100}>Tail 100</option>
                  <option value={250}>Tail 250</option>
                  <option value={500}>Tail 500</option>
                </select>

                <button
                  onClick={handleRefreshLogs}
                  disabled={logsLoading}
                  className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 transition-all disabled:opacity-50"
                  title="Refresh logs"
                >
                  <RefreshCw size={14} className={logsLoading ? 'animate-spin text-blue-600' : ''} />
                </button>

                <button
                  onClick={() => setLogModalProject(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-400 hover:text-slate-700 transition-all"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Terminal Body */}
            <div className="p-4 bg-slate-950 flex-1 overflow-y-auto font-mono text-xs text-emerald-400 leading-relaxed whitespace-pre-wrap select-all">
              {logsLoading ? (
                <div className="flex items-center justify-center py-16 text-slate-500 font-sans">
                  <Loader2 size={20} className="animate-spin mr-2 text-blue-400" />
                  Streaming logs from Docker...
                </div>
              ) : projectLogs ? (
                projectLogs
              ) : (
                <span className="text-slate-600">No output lines recorded yet.</span>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
              <span className="font-mono text-[11px]">Container Status: {logModalProject.status}</span>
              <button
                onClick={() => setLogModalProject(null)}
                className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold transition-all"
              >
                Close Inspector
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: ADD NEW USER */}
      {/* ============================================================ */}
      {showAddUserModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-extrabold text-[#0F172A]">Create New User</h3>
              <button onClick={() => setShowAddUserModal(false)} className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={newUser.username}
                  onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Role</label>
                  <select
                    value={newUser.role}
                    onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500"
                  >
                    <option value="USER">User</option>
                    <option value="ADMIN">Admin</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Container Quota</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={newUser.serverLimit}
                    onChange={(e) => setNewUser({ ...newUser, serverLimit: parseInt(e.target.value) || 1 })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddUserModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === 'create-user'}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {actionLoading === 'create-user' ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: USER TIER OVERRIDE */}
      {/* ============================================================ */}
      {tierModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">Override Subscription Tier</h3>
                <p className="text-[11px] text-slate-500">{tierModalUser.email}</p>
              </div>
              <button onClick={() => setTierModalUser(null)} className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Target Tier</label>
                <select
                  value={selectedUserTier}
                  onChange={(e) => setSelectedUserTier(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-500"
                >
                  <option value="free">Free Tier</option>
                  <option value="basic">Basic (₹80/mo)</option>
                  <option value="pro">Pro (₹240/mo)</option>
                  <option value="business">Business (₹640/mo)</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Duration (Days)</label>
                <input
                  type="number"
                  min={1}
                  value={tierDurationDays}
                  onChange={(e) => setTierDurationDays(parseInt(e.target.value) || 30)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTierModalUser(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveUserTier}
                  disabled={actionLoading === 'save-tier'}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {actionLoading === 'save-tier' ? 'Updating...' : 'Save Tier'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: SEND PLATFORM / USER EMAIL */}
      {/* ============================================================ */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center">
                  <Mail size={18} />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-base font-extrabold text-[#0F172A]">Send Platform Email</h3>
                    {smtpStatus && (
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                          smtpStatus.configured
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {smtpStatus.configured ? 'SMTP Active' : 'SMTP Not Configured'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Uses CodeHost branded HTML email service{smtpStatus?.from ? ` (${smtpStatus.from})` : ''}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setIsEmailModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSendAdminEmail} className="space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Audience</label>
                <select
                  value={emailTarget}
                  onChange={(e) => setEmailTarget(e.target.value as 'user' | 'all' | 'marketing')}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-500"
                >
                  <option value="user">Specific User Email</option>
                  <option value="all">All Verified Users</option>
                  <option value="marketing">Marketing Opt-in Users Only</option>
                </select>
              </div>

              {emailTarget === 'user' && (
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Recipient Email</label>
                  <input
                    type="email"
                    required
                    value={emailRecipient}
                    onChange={(e) => setEmailRecipient(e.target.value)}
                    placeholder="student@example.com"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Email Subject</label>
                  <input
                    type="text"
                    required
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    placeholder="Important CodeHost Update"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Card Heading</label>
                  <input
                    type="text"
                    required
                    value={emailTitle}
                    onChange={(e) => setEmailTitle(e.target.value)}
                    placeholder="Platform Update"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Message Body</label>
                <textarea
                  required
                  rows={4}
                  value={emailMessage}
                  onChange={(e) => setEmailMessage(e.target.value)}
                  placeholder="Write your announcement or notice..."
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Optional Button Label</label>
                  <input
                    type="text"
                    value={emailCtaLabel}
                    onChange={(e) => setEmailCtaLabel(e.target.value)}
                    placeholder="Open Dashboard"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Optional Button URL</label>
                  <input
                    type="url"
                    value={emailCtaUrl}
                    onChange={(e) => setEmailCtaUrl(e.target.value)}
                    placeholder="https://code-host.online/dashboard"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEmailModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === 'send-email'}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all inline-flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {actionLoading === 'send-email' ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                  <span>{actionLoading === 'send-email' ? 'Sending...' : 'Send Email'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: GRANT / ADJUST USER CREDITS */}
      {/* ============================================================ */}
      {creditModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">Adjust Wallet Credits</h3>
                <p className="text-[11px] text-slate-500">{creditModalUser.email} (Current: {creditModalUser.wallet?.balance ?? 0} cr)</p>
              </div>
              <button onClick={() => setCreditModalUser(null)} className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">
                  Credits Amount (Use negative to deduct)
                </label>
                <input
                  type="number"
                  value={creditAmount}
                  onChange={(e) => setCreditAmount(parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Reason / Description</label>
                <input
                  type="text"
                  value={creditReason}
                  onChange={(e) => setCreditReason(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreditModalUser(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  onClick={handleGrantCredits}
                  disabled={actionLoading === 'grant-credits'}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-500/20 disabled:opacity-50"
                >
                  {actionLoading === 'grant-credits' ? 'Adjusting...' : 'Apply Credits'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
