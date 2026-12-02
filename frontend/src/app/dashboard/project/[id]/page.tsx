"use client";

import { useCallback, useEffect, useState, useRef, useMemo, use } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { fetchApi, getApiUrl, getErrorMessage, getErrorStatus, clearClientAuth } from '@/lib/api';
import {
  Box,
  Upload,
  Activity,
  RefreshCw,
  Terminal,
  ExternalLink,
  Globe,
  Loader2,
  FileCode,
  Network,
  Settings,
  Trash2,
  Square,
  ChevronRight,
  ChevronDown,
  HardDrive,
  Cpu,
  Clock,
  History,
  Save,
  GitBranch,
  RotateCcw,
  X,
  Check,
  Zap,
  Sparkles,
  Copy,
  Download,
  Search,
  WrapText,
  ArrowDown,
  Eye,
  EyeOff,
  Plus,
  AlertTriangle
} from 'lucide-react';
import { io } from 'socket.io-client';
import PanelLayout from '@/components/PanelLayout';
import FileManager from '@/components/FileManager';
import McpSetupCard from '@/components/McpSetupCard';
import { ResourceGraph, ResourceSample } from '@/components/ResourceGraph';


function cleanLog(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';

  // 1. Strip ANSI escape sequences and non-printable control characters & docker multiplex headers
  let clean = raw
    .replace(/\u001b\[[0-9;]*[a-zA-Z]/g, '')
    .replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '')
    .replace(/[\x00-\x1f\x7f-\x9f\uFFFD]/g, '')
    .trim();

  if (!clean) return '';

  // 2. Simplify Nginx / Apache file-not-found & open() error logs
  const nginxOpenErrMatch = clean.match(
    /(?:\[error\]|\[warn\]|\[crit\])\s+\d+#\d+:\s+\*\d+\s+open\(\)\s+"([^"]+)"\s+failed\s+\(2:\s+No such file or directory\)/i
  );
  if (nginxOpenErrMatch) {
    const fullPath = nginxOpenErrMatch[1];
    const displayPath = fullPath.replace(/^\/usr\/share\/nginx\/html/, '') || fullPath;
    return `Missing file: ${displayPath}`;
  }

  const nginxErrMatch = clean.match(/(?:\[error\]|\[warn\]|\[crit\])\s+\d+#\d+:\s+\*\d+\s+"([^"]+)"\s+is not found/i);
  if (nginxErrMatch) {
    const fullPath = nginxErrMatch[1];
    const displayPath = fullPath.replace(/^\/usr\/share\/nginx\/html/, '') || fullPath;
    return `Missing file: ${displayPath}`;
  }

  // 3. Simplify other [error] log lines by stripping leading timestamps and trailing proxy metadata
  if (clean.includes('[error]')) {
    let errClean = clean.replace(/^(?:\d{4}[/-]\d{2}[/-]\d{2}[\sT]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\s+)?/, '');
    errClean = errClean.replace(/,\s+client:.*$/, '');
    return errClean.trim();
  }

  // 4. Check for Nginx / Apache Combined or Common HTTP access log format
  const nginxAccessMatch = clean.match(/"([A-Z]+)\s+([^"\s]+)(?:\s+HTTP\/[0-9\.]+)?"\s+(\d{3})\s+(\d+|-)/);
  if (nginxAccessMatch) {
    const [, method, rawPath, status, bytes] = nginxAccessMatch;
    let decodedPath = rawPath;
    try {
      decodedPath = decodeURIComponent(rawPath);
    } catch {
      decodedPath = rawPath;
    }
    decodedPath = decodedPath.replace(/^\/\/+/, '/');

    let sizeStr = '';
    if (bytes && bytes !== '-' && bytes !== '0') {
      const num = parseInt(bytes, 10);
      if (!isNaN(num)) {
        sizeStr = num < 1024 ? ` (${num} B)` : num < 1024 * 1024 ? ` (${(num / 1024).toFixed(1)} KB)` : ` (${(num / (1024 * 1024)).toFixed(1)} MB)`;
      }
    }

    return `${method} ${decodedPath} [${status}]${sizeStr}`;
  }

  // 5. Strip leading big Docker ISO or slashed timestamps
  clean = clean.replace(/^\d{4}[/-]\d{2}[/-]\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\s+/, '');

  return clean.trim();
}

function getLogColor(line: string): string {
  if (line.startsWith('Missing file:')) {
    return 'text-amber-400';
  }
  if (
    line.includes('[ERROR]') ||
    line.includes('[error]') ||
    line.includes('Error:') ||
    line.includes('[404]') ||
    line.includes('[500]') ||
    line.includes('[502]') ||
    line.includes('[503]') ||
    line.includes('[400]') ||
    line.includes('[401]') ||
    line.includes('[403]')
  ) {
    return 'text-rose-400';
  }
  if (line.includes('[301]') || line.includes('[302]') || line.includes('[304]') || line.includes('[notice]')) {
    return 'text-sky-400';
  }
  if (line.includes('[200]') || line.includes('[201]') || line.includes('[204]') || line.includes('Success!') || line.includes('> Your app is now live!')) {
    return 'text-emerald-400';
  }
  if (line.startsWith('>') || line.includes('Ready in') || line.includes('listening on')) {
    return 'text-cyan-400';
  }
  return 'text-slate-300';
}

interface Project {
  id: string;
  name: string;
  status: string;
  tier?: string;
  port?: number;
  containerId?: string;
  user?: { email: string; username: string };
  buildCommand?: string;
  startCommand?: string;
  dockerfileOverride?: string;
  envVars?: Record<string, string>;
  repoUrl?: string;
  repoBranch?: string;
  repoSubdir?: string;
  customDomain?: string;
}

interface TierInfo {
  id: string;
  label: string;
  memory: number;
  cpus: number;
  storage: number;
  creditsPerMonth: number;
  maxProjects: number;
  priceInr: number;
}

function extractDockerTimestamp(raw: string): string {
  const m = raw.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)\s+/);
  if (m) {
    const parsed = Date.parse(m[1]);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  }
  return new Date().toISOString();
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function envObjectToKvRows(obj: Record<string, string>): { id: number; key: string; value: string }[] {
  return Object.entries(obj).map(([key, value], idx) => ({ id: idx + 1, key, value }));
}

function isErrorLogLine(msg: string): boolean {
  return (
    msg.startsWith('Missing file:') ||
    msg.includes('[ERROR]') ||
    msg.includes('[error]') ||
    msg.includes('Error:') ||
    /\[(4\d\d|5\d\d)\]/.test(msg)
  );
}

function isHttpLogLine(msg: string): boolean {
  return /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+/.test(msg) || /\[(1\d\d|2\d\d|3\d\d|4\d\d|5\d\d)\]/.test(msg);
}

interface Deployment {
  id: string;
  status: string;
  source?: string;
  logs?: string | null;
  createdAt: string;
}

interface LogEntry {
  id: number;
  message: string;
  timestamp: string;
  type: string;
}

type TabType = 'console' | 'files' | 'network' | 'settings' | 'history';
type DeployMode = 'zip' | 'github' | 'mcp';
type LogLevelFilter = 'all' | 'errors' | 'build' | 'http';

export default function ProjectDetail({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const searchParams = useSearchParams();
  const deployWarningParam = searchParams.get('deployWarning') === '1';

  const fileInputRef = useRef<HTMLInputElement>(null);
  const terminalBodyRef = useRef<HTMLDivElement>(null);
  const isAtBottomRef = useRef(true);
  const logSeqRef = useRef(1);
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const envRowSeqRef = useRef(100);

  const [user, setUser] = useState<{ email: string; username: string; role: string; name?: string | null; avatarUrl?: string | null; provider?: string | null; tier?: string } | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('console');

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [dismissedDeployWarn, setDismissedDeployWarn] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // GitHub deploy state
  const [deployMode, setDeployMode] = useState<DeployMode>('zip');
  const [githubUrl, setGithubUrl] = useState('');
  const [githubBranch, setGithubBranch] = useState('main');
  const [githubSubdir, setGithubSubdir] = useState('');
  const [githubDeploying, setGithubDeploying] = useState(false);

  const [settings, setSettings] = useState<{
    buildCommand: string;
    startCommand: string;
    dockerfileOverride: string;
    envVars: string;
    customDomain: string;
  }>({
    buildCommand: '',
    startCommand: '',
    dockerfileOverride: '',
    envVars: '',
    customDomain: ''
  });

  // Console & Telemetry state
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [logSearch, setLogSearch] = useState('');
  const [logFilter, setLogFilter] = useState<LogLevelFilter>('all');
  const [wrapLines, setWrapLines] = useState(true);
  const [unseenCount, setUnseenCount] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [stats, setStats] = useState<{cpu: number; memory: {usage: number; limit: number; percent: number}} | null>(null);
  const [statsHistory, setStatsHistory] = useState<ResourceSample[]>([]);
  const [socketStatus, setSocketStatus] = useState<'connected' | 'reconnecting' | 'offline'>('offline');

  // History tab state
  const [historyFilter, setHistoryFilter] = useState<'all' | 'success' | 'failed'>('all');
  const [expandedBuildId, setExpandedBuildId] = useState<string | null>(null);

  // Settings Env KV editor + Danger Zone state
  const [envMode, setEnvMode] = useState<'kv' | 'raw'>('kv');
  const [envRows, setEnvRows] = useState<{ id: number; key: string; value: string }[]>([]);
  const [revealedEnvIds, setRevealedEnvIds] = useState<Set<number>>(new Set());
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');

  // Tier state
  const [tiers, setTiers] = useState<TierInfo[]>([]);
  const [selectedTier, setSelectedTier] = useState('');
  const [tierLoading, setTierLoading] = useState(false);

  // Subdomain change state
  const [newName, setNewName] = useState('');
  const [nameAvailable, setNameAvailable] = useState<boolean | null>(null);
  const [checkingName, setCheckingName] = useState(false);


  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (newName.length >= 3 && newName !== project?.name) {
        setCheckingName(true);
        fetchApi(`/projects/check-name/${newName}`)
          .then(res => { if (!cancelled) setNameAvailable(res.available); })
          .catch(() => { if (!cancelled) setNameAvailable(false); })
          .finally(() => { if (!cancelled) setCheckingName(false); });
      } else {
        setNameAvailable(null);
      }
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [newName, project?.name]);

  const fetchInitialData = useCallback(async () => {
    try {
      const [meRes, projRes, depRes, tierRes, logsRes] = await Promise.all([
        fetchApi('/auth/me'),
        fetchApi(`/projects/${params.id}`),
        fetchApi(`/deployments/${params.id}`),
        fetchApi('/billing/tiers'),
        fetchApi(`/projects/${params.id}/logs`).catch(() => null),
      ]);

      setUser(meRes.user);
      setProject(projRes.project);
      setDeployments(depRes.deployments);
      setTiers(tierRes.tiers);
      setSelectedTier((prev) => prev || projRes.project.tier || 'free');

      if (
        logsRes?.logs &&
        typeof logsRes.logs === 'string' &&
        logsRes.logs !== 'Container not running.' &&
        logsRes.logs !== 'No active container.'
      ) {
        const parsedLines: LogEntry[] = logsRes.logs
          .split('\n')
          .map((line: string) => line.trim())
          .filter(Boolean)
          .slice(-200)
          .map((rawLine: string) => {
            const timestamp = extractDockerTimestamp(rawLine);
            const cleaned = cleanLog(rawLine);
            return {
              id: logSeqRef.current++,
              message: cleaned,
              timestamp,
              type: 'run',
            };
          })
          .filter((l: LogEntry) => Boolean(l.message));
        if (parsedLines.length > 0) {
          setLogs((prev) => (prev.length === 0 ? parsedLines : prev));
        }
      }

      const rawEnv = projRes.project.envVars || {};
      const formattedEnv = Object.keys(rawEnv).length > 0 ? JSON.stringify(rawEnv, null, 2) : '';
      setSettings({
        buildCommand: projRes.project.buildCommand || '',
        startCommand: projRes.project.startCommand || '',
        dockerfileOverride: projRes.project.dockerfileOverride || '',
        envVars: formattedEnv,
        customDomain: projRes.project.customDomain || ''
      });
      setEnvRows(envObjectToKvRows(rawEnv));

      // Pre-fill GitHub fields if project has repo info
      if (projRes.project.repoUrl) {
        setGithubUrl(projRes.project.repoUrl);
        setGithubBranch(projRes.project.repoBranch || 'main');
        setGithubSubdir(projRes.project.repoSubdir || '');
        setDeployMode('github');
      }
    } catch (err: unknown) {
      const status = getErrorStatus(err);
      if (status === 401 || status === 403) {
        clearClientAuth();
        router.replace('/login');
        return;
      }
      router.push('/dashboard');
    } finally {
      setLoading(false);
    }
  }, [params.id, router]);

  const pollStatus = useCallback(async () => {
    // Skip polling if tab is backgrounded
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      const [projRes, depRes] = await Promise.all([
        fetchApi(`/projects/${params.id}`),
        fetchApi(`/deployments/${params.id}`),
      ]);
      setProject(projRes.project);
      setDeployments(depRes.deployments);
    } catch {}
  }, [params.id]);

  const fetchProjectData = pollStatus;

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchInitialData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchInitialData]);

  useEffect(() => {
    const isBuilding = project?.status === 'building' || project?.status === 'queued';
    const pollInterval = isBuilding ? 3000 : 10000;
    const interval = setInterval(pollStatus, pollInterval);
    return () => clearInterval(interval);
  }, [pollStatus, project?.status]);

  useEffect(() => {
    const socket = io(getApiUrl(), {
      auth: (cb) => {
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
        cb({ token });
      },
    });

    socket.on('connect', () => {
      setSocketStatus('connected');
      socket.emit('join-project-logs', params.id);
    });

    socket.on('disconnect', () => {
      setSocketStatus('reconnecting');
    });

    socket.on('connect_error', () => {
      setSocketStatus('reconnecting');
    });

    socket.on('log', (log: {message: string; timestamp: string; type: string}) => {
      const cleaned = cleanLog(log.message);
      if (cleaned) {
        const entry: LogEntry = {
          id: logSeqRef.current++,
          message: cleaned,
          timestamp: log.timestamp || new Date().toISOString(),
          type: log.type || 'run',
        };
        setLogs((prev) => [...prev, entry].slice(-500));
        if (!isAtBottomRef.current) {
          setUnseenCount((c) => c + 1);
        }
      }
    });

    socket.on('stats', (data: { cpu: number; memory: { usage: number; limit: number; percent: number } }) => {
      setStats(data);
      const memUsageMB = Math.round(data.memory.usage / 1024 / 1024);
      const memLimitMB = Math.max(1, Math.round(data.memory.limit / 1024 / 1024));
      setStatsHistory((prev) =>
        [
          ...prev,
          {
            ts: Date.now(),
            cpu: Number(data.cpu.toFixed(2)),
            memUsageMB,
            memLimitMB,
            memPercent: Number(data.memory.percent.toFixed(2)),
          },
        ].slice(-60)
      );
    });

    return () => {
      setSocketStatus('offline');
      socket.emit('leave-project-logs', params.id);
      socket.disconnect();
    };
  }, [params.id]);

  // Keep terminal scrolled to bottom only inside the terminal container when already at bottom
  useEffect(() => {
    if (activeTab === 'console' && isAtBottomRef.current && terminalBodyRef.current) {
      terminalBodyRef.current.scrollTop = terminalBodyRef.current.scrollHeight;
    }
  }, [logs, activeTab]);

  useEffect(() => {
    return () => {
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
    };
  }, []);

  const handleAction = async (action: 'restart' | 'stop' | 'delete' | 'redeploy', bypassConfirm = false) => {
    if (action === 'delete' && !bypassConfirm) {
      setShowDeleteConfirm(true);
      return;
    }

    setActionLoading(action);
    setError('');

    try {
      if (action === 'delete') {
        await fetchApi(`/projects/${params.id}`, { method: 'DELETE' });
        router.push('/dashboard');
      } else {
        await fetchApi(`/projects/${params.id}/${action}`, { method: 'POST' });
        if (action === 'redeploy') {
          setActiveTab('console');
        }
        await fetchProjectData();
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setActionLoading(null);
    }
  };

  const parseEnvVarsInput = (raw: string): Record<string, string> | null => {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
        const normalized: Record<string, string> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (k.trim()) normalized[k.trim()] = v == null ? '' : String(v);
        }
        return normalized;
      } catch {
        return null;
      }
    }
    const result: Record<string, string> = {};
    for (const line of trimmed.split(/\r?\n/)) {
      const clean = line.trim();
      if (!clean || clean.startsWith('#')) continue;
      const eqIdx = clean.indexOf('=');
      if (eqIdx <= 0) return null;
      const key = clean.slice(0, eqIdx).trim().replace(/^export\s+/, '');
      let val = clean.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!key) return null;
      result[key] = val;
    }
    return result;
  };

  const showSuccess = (msg: string) => {
    if (successTimerRef.current) clearTimeout(successTimerRef.current);
    setSuccessMessage(msg);
    successTimerRef.current = setTimeout(() => {
      setSuccessMessage((prev) => (prev === msg ? '' : prev));
    }, 4000);
  };

  const copyText = (key: string, text: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    }).catch(() => {});
  };

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((entry) => {
      if (logFilter === 'errors' && !isErrorLogLine(entry.message) && entry.type !== 'error') return false;
      if (logFilter === 'build' && entry.type !== 'build') return false;
      if (logFilter === 'http' && !isHttpLogLine(entry.message)) return false;
      if (q && !entry.message.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [logs, logSearch, logFilter]);

  const filteredDeployments = useMemo(() => {
    if (historyFilter === 'all') return deployments;
    if (historyFilter === 'success') return deployments.filter((d) => d.status === 'success');
    return deployments.filter((d) => d.status === 'failed');
  }, [deployments, historyFilter]);

  const downloadLogs = () => {
    if (typeof window === 'undefined' || filteredLogs.length === 0) return;
    const text = filteredLogs
      .map((l) => `[${new Date(l.timestamp).toISOString()}] ${l.message}`)
      .join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project?.name || 'project'}-logs-${new Date().toISOString().slice(0, 10)}.log`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSaveSettings = async (overrideEnvVars?: Record<string, string>) => {
    setActionLoading('save-settings');
    setError('');
    setSuccessMessage('');
    let parsedEnvVars: Record<string, string> = {};

    if (overrideEnvVars) {
      parsedEnvVars = overrideEnvVars;
    } else if (envMode === 'kv') {
      for (const row of envRows) {
        const k = row.key.trim();
        if (k) parsedEnvVars[k] = row.value;
      }
    } else {
      const parsed = parseEnvVarsInput(settings.envVars);
      if (parsed === null) {
        setError('Invalid Environment Variables format. Enter valid JSON (e.g. {"PORT": "3000"}) or KEY=VALUE lines.');
        setActionLoading(null);
        return;
      }
      parsedEnvVars = parsed;
    }

    const finalSettings = { ...settings, envVars: parsedEnvVars };

    try {
      await fetchApi(`/projects/${params.id}`, {
        method: 'PUT',
        body: JSON.stringify(finalSettings)
      });
      await fetchProjectData();
      showSuccess('Settings saved. Redeploy or restart to apply updated environment variables.');
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setActionLoading(null);
    }
  };

  const uploadZipFile = (file: File) => {
    if (!file.name.toLowerCase().endsWith('.zip')) {
      setError('Please upload a .zip archive.');
      return;
    }

    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) {
      clearClientAuth();
      router.replace('/login');
      return;
    }
    setUploading(true);
    setError('');
    const formData = new FormData();
    formData.append('code', file);

    try {
      const xhr = new XMLHttpRequest();
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          setUploadProgress(Math.round((event.loaded * 100) / event.total));
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status === 401) {
          clearClientAuth();
          router.replace('/login');
          return;
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          fetchProjectData();
          setUploadProgress(0);
          setUploading(false);
          setActiveTab('console');
          if (fileInputRef.current) fileInputRef.current.value = '';
        } else {
          try {
            const res = JSON.parse(xhr.responseText);
            setError(res.error || 'Upload failed');
          } catch {
            setError('Upload failed');
          }
          setUploading(false);
          setUploadProgress(0);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      });
      xhr.addEventListener('error', () => {
        setError('Network error during ZIP upload. Please check your connection and retry.');
        setUploading(false);
        setUploadProgress(0);
        if (fileInputRef.current) fileInputRef.current.value = '';
      });
      xhr.addEventListener('abort', () => {
        setError('ZIP upload was cancelled.');
        setUploading(false);
        setUploadProgress(0);
        if (fileInputRef.current) fileInputRef.current.value = '';
      });
      xhr.open('POST', `${getApiUrl()}/deployments/${params.id}`);
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.send(formData);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
      setUploading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadZipFile(file);
  };

  const handleGithubDeploy = async () => {
    if (!githubUrl) {
      setError('Please enter a GitHub repository URL.');
      return;
    }

    setGithubDeploying(true);
    setError('');

    try {
      await fetchApi(`/deployments/${params.id}/github`, {
        method: 'POST',
        body: JSON.stringify({
          repoUrl: githubUrl,
          branch: githubBranch || 'main',
          subdir: githubSubdir || undefined,
        }),
      });
      setActiveTab('console');
      await fetchProjectData();
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setGithubDeploying(false);
    }
  };

  const getStatusConfig = (status: string) => {
    switch(status) {
      case 'running': return { color: 'text-emerald-500', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', label: 'Online' };
      case 'idle': return { color: 'text-slate-400', bg: 'bg-slate-400/10', border: 'border-slate-400/20', label: 'Sleeping' };
      case 'building': return { color: 'text-blue-500', bg: 'bg-blue-500/10', border: 'border-blue-500/20', label: 'Building' };
      case 'failed': return { color: 'text-red-500', bg: 'bg-red-500/10', border: 'border-red-500/20', label: 'Failed' };
      case 'stopped': return { color: 'text-amber-500', bg: 'bg-amber-500/10', border: 'border-amber-500/20', label: 'Offline' };
      default: return { color: 'text-slate-400', bg: 'bg-slate-400/10', border: 'border-slate-400/20', label: status };
    }
  };

  if (loading && !project) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#f6f8fa] space-y-4 font-sans text-slate-900">
        <Loader2 className="h-10 w-10 animate-spin text-blue-600" />
        <p className="font-semibold tracking-tight animate-pulse">Connecting to project...</p>
      </div>
    );
  }

  if (!project) return null;
  const statusConfig = getStatusConfig(project.status);
  const tierMemLimitMB = project.tier === 'business' ? 1024 : project.tier === 'pro' ? 512 : project.tier === 'basic' ? 256 : 128;
  const projectDomain = `${project.name.toLowerCase()}.code-host.online`;
  const isRunning = project.status === 'running';
  const liveCpu = isRunning ? (stats?.cpu ?? 0) : 0;
  const liveMemUsageMB = isRunning && stats ? Math.round(stats.memory.usage / 1024 / 1024) : 0;
  const liveMemLimitMB = stats ? Math.round(stats.memory.limit / 1024 / 1024) : tierMemLimitMB;
  const liveMemPercent = isRunning ? (stats?.memory.percent ?? 0) : 0;
  const parsedEnvCount = (() => {
    if (envMode === 'kv') return envRows.filter((r) => r.key.trim()).length;
    const p = parseEnvVarsInput(settings.envVars);
    return p ? Object.keys(p).length : 0;
  })();

  return (
    <PanelLayout user={user} projectName={project.name}>
      <div className="flex flex-col space-y-8">

        {/* Project Header + Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center space-x-4">
             <div className="w-16 h-16 bg-white rounded-2xl border border-slate-200 flex items-center justify-center text-blue-600 shadow-sm shrink-0">
                <Box size={32} />
             </div>
             <div>
               <div className="flex flex-wrap items-center gap-2.5">
                 <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">{project.name}</h1>
                 <div className={`flex items-center px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${statusConfig.bg} ${statusConfig.color} ${statusConfig.border}`}>
                    <div className={`w-1.5 h-1.5 rounded-full mr-2 ${isRunning ? 'bg-emerald-500 animate-pulse' : statusConfig.color.replace('text-', 'bg-')}`} />
                    {statusConfig.label}
                 </div>
                 <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-black uppercase tracking-wider">
                   {(project.tier || 'free').toUpperCase()}
                 </span>
               </div>
               <div className="text-slate-500 font-medium mt-1 flex items-center space-x-2 text-sm">
                 <Globe size={14} className="shrink-0 text-slate-400" />
                 <span className="font-mono text-xs sm:text-sm truncate">{projectDomain}</span>
                 <button
                   type="button"
                   onClick={() => copyText('header-url', `https://${projectDomain}`)}
                   className="p-1 rounded-md hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                   title="Copy URL"
                 >
                   {copiedKey === 'header-url' ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                 </button>
               </div>
             </div>
          </div>

          <div className="flex items-center space-x-2 flex-wrap gap-y-2">
             <button
                onClick={() => handleAction('redeploy')}
                disabled={actionLoading !== null || project.status === 'building'}
                className="flex items-center px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all hover:-translate-y-0.5 shadow-sm disabled:opacity-50 cursor-pointer"
             >
                {actionLoading === 'redeploy' ? <Loader2 size={16} className="animate-spin mr-2" /> : <RotateCcw size={16} className="mr-2 text-blue-600" />}
                Redeploy
             </button>
             <button
                onClick={() => handleAction('restart')}
                disabled={actionLoading !== null || project.status === 'building'}
                className="flex items-center px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all hover:-translate-y-0.5 shadow-sm disabled:opacity-50 cursor-pointer"
             >
                {actionLoading === 'restart' ? <Loader2 size={16} className="animate-spin mr-2" /> : <RefreshCw size={16} className="mr-2 text-blue-500" />}
                {isRunning ? 'Restart' : 'Start'}
             </button>
             <button
                onClick={() => handleAction('stop')}
                disabled={actionLoading !== null || project.status === 'stopped' || project.status === 'idle' || project.status === 'building'}
                className="flex items-center px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all hover:-translate-y-0.5 shadow-sm disabled:opacity-50 cursor-pointer"
             >
                {actionLoading === 'stop' ? <Loader2 size={16} className="animate-spin mr-2" /> : <Square size={16} className="mr-2 text-red-500" />}
                Stop
             </button>
             <a
                href={`https://${projectDomain}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center px-5 py-2.5 bg-blue-600 rounded-xl text-sm font-bold text-white hover:bg-blue-500 transition-all hover:-translate-y-0.5 shadow-lg shadow-blue-500/20"
             >
                <ExternalLink size={16} className="mr-2" />
                Open App
             </a>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="w-full max-w-full overflow-x-auto scrollbar-none py-1 -mx-1 px-1">
           <div className="inline-flex items-center space-x-1.5 p-1.5 bg-slate-200/60 rounded-2xl min-w-max border border-slate-200/50">
              {[
                { id: 'console', label: 'Console', icon: Terminal },
                { id: 'files', label: 'File Manager', icon: FileCode },
                { id: 'network', label: 'Network', icon: Network },
                { id: 'history', label: 'History', icon: History },
                { id: 'settings', label: 'Settings', icon: Settings },
              ].map((tab) => (
                <button
                   key={tab.id}
                   onClick={() => setActiveTab(tab.id as TabType)}
                   className={`
                     flex items-center space-x-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer shrink-0
                     ${activeTab === tab.id
                       ? 'bg-white text-blue-600 shadow-xs'
                       : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'}
                   `}
                >
                   <tab.icon size={16} />
                   <span>{tab.label}</span>
                </button>
              ))}
           </div>
        </div>

        {/* Free-Tier Hibernation Banner */}
        {(!project.tier || project.tier === 'free') && project.status === 'stopped' && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start space-x-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
                <Zap size={18} />
              </div>
              <div>
                <p className="text-sm font-bold text-amber-900">Server Offline / Auto-Hibernated (Free Tier)</p>
                <p className="text-xs text-amber-700 mt-0.5">
                  Free-tier containers automatically sleep after 30 minutes of inactivity. Upgrade to Basic (50 cr/mo) for 24/7 uptime, 256MB RAM, and custom domains.
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-2 shrink-0">
              <button
                type="button"
                onClick={() => handleAction('restart')}
                disabled={actionLoading !== null}
                className="px-3.5 py-2 bg-white border border-amber-300 text-amber-900 rounded-xl text-xs font-bold hover:bg-amber-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                Wake Server
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="px-3.5 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-500 transition-colors cursor-pointer shadow-sm"
              >
                Upgrade to 24/7
              </button>
            </div>
          </div>
        )}

        {/* Error & Success Alerts */}
        {deployWarningParam && !dismissedDeployWarn && (
          <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl text-sm font-semibold flex items-center justify-between gap-4">
            <div className="flex items-center space-x-2.5">
              <AlertTriangle size={16} className="text-amber-600 shrink-0" />
              <span>Project created and starter files uploaded, but auto-deploy could not be queued. Click <strong>Redeploy</strong> above to start the build.</span>
            </div>
            <button type="button" onClick={() => setDismissedDeployWarn(true)} className="text-amber-500 hover:text-amber-800 cursor-pointer">
              <X size={16} />
            </button>
          </div>
        )}
        {error && (
          <div className="p-4 bg-red-50 border border-red-100 text-red-600 rounded-2xl text-sm font-bold flex items-center justify-between">
             <div className="flex items-center">
               <div className="w-2 h-2 rounded-full bg-red-500 mr-3 animate-pulse" />
               {error}
             </div>
             <button onClick={() => setError('')} className="text-red-400 hover:text-red-600">
               <X size={16} />
             </button>
          </div>
        )}
        {successMessage && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-2xl text-sm font-bold flex items-center justify-between">
             <div className="flex items-center">
               <Check size={16} className="mr-3 text-emerald-600 shrink-0" />
               {successMessage}
             </div>
             <button onClick={() => setSuccessMessage('')} className="text-emerald-500 hover:text-emerald-700">
               <X size={16} />
             </button>
          </div>
        )}

        {/* Tab Content */}
        <div className="min-h-[500px]">
          {activeTab === 'console' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
              {/* Console */}
              <div className="lg:col-span-2 flex flex-col h-[560px] lg:h-[740px]">
                <div className="bg-[#0d1117] rounded-3xl shadow-2xl border border-[#30363d] overflow-hidden flex flex-col flex-1 relative">
                  {/* Terminal Title Bar */}
                  <div className="px-5 py-3.5 bg-[#161b22] border-b border-[#30363d] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center space-x-3">
                       <Terminal className="w-4 h-4 text-slate-400" />
                       <span className="text-xs font-black text-slate-200 uppercase tracking-widest">Live Terminal</span>
                       <span className="text-[10px] font-mono text-slate-500">
                         {filteredLogs.length === logs.length
                           ? `${logs.length} lines`
                           : `${filteredLogs.length} / ${logs.length}`}
                       </span>
                    </div>
                    <div className="flex items-center space-x-2">
                       <button
                         type="button"
                         onClick={() => setWrapLines((w) => !w)}
                         className={`inline-flex items-center space-x-1 text-[10px] font-bold px-2 py-1 rounded border transition-colors cursor-pointer ${
                           wrapLines
                             ? 'border-blue-500/40 bg-blue-500/10 text-blue-300'
                             : 'border-[#30363d] text-slate-400 hover:text-slate-200'
                         }`}
                         title="Toggle line wrap"
                       >
                         <WrapText size={11} />
                         <span className="hidden sm:inline">Wrap</span>
                       </button>
                       <button
                         type="button"
                         onClick={() => copyText('term-logs', filteredLogs.map((l) => l.message).join('\n'))}
                         disabled={filteredLogs.length === 0}
                         className="inline-flex items-center space-x-1 text-[10px] font-bold text-slate-400 hover:text-slate-200 border border-[#30363d] px-2 py-1 rounded hover:border-slate-500 transition-colors cursor-pointer disabled:opacity-40"
                         title="Copy visible logs"
                       >
                         {copiedKey === 'term-logs' ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                         <span className="hidden sm:inline">{copiedKey === 'term-logs' ? 'Copied' : 'Copy'}</span>
                       </button>
                       <button
                         type="button"
                         onClick={downloadLogs}
                         disabled={filteredLogs.length === 0}
                         className="inline-flex items-center space-x-1 text-[10px] font-bold text-slate-400 hover:text-slate-200 border border-[#30363d] px-2 py-1 rounded hover:border-slate-500 transition-colors cursor-pointer disabled:opacity-40"
                         title="Download .log file"
                       >
                         <Download size={11} />
                         <span className="hidden sm:inline">.log</span>
                       </button>
                       <button
                         type="button"
                         onClick={() => { setLogs([]); setUnseenCount(0); }}
                         className="text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-200 border border-[#30363d] px-2 py-1 rounded hover:border-slate-500 transition-colors cursor-pointer"
                       >
                         Clear
                       </button>
                       <div className={`px-2 py-1 rounded text-[9px] font-black uppercase tracking-wider border ${
                         isRunning && socketStatus === 'connected'
                           ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                           : socketStatus === 'reconnecting'
                             ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                             : 'bg-slate-800 text-slate-400 border-slate-700'
                       }`}>
                          {isRunning && socketStatus === 'connected'
                            ? 'Streaming'
                            : socketStatus === 'reconnecting'
                              ? 'Reconnecting'
                              : 'Offline'}
                       </div>
                    </div>
                  </div>

                  {/* Terminal Search & Level Filter Bar */}
                  <div className="px-4 py-2.5 bg-[#0f141b] border-b border-[#21262d] flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[160px]">
                      <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                      <input
                        type="text"
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                        placeholder="Filter logs (e.g. GET, error, port)..."
                        className="w-full pl-8 pr-7 py-1 bg-[#0d1117] border border-[#30363d] rounded-lg text-[11px] font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                      />
                      {logSearch && (
                        <button
                          type="button"
                          onClick={() => setLogSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center space-x-1">
                      {([
                        { id: 'all', label: 'All' },
                        { id: 'errors', label: 'Errors' },
                        { id: 'build', label: 'Build' },
                        { id: 'http', label: 'HTTP' },
                      ] as const).map((lvl) => (
                        <button
                          key={lvl.id}
                          type="button"
                          onClick={() => setLogFilter(lvl.id)}
                          className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                            logFilter === lvl.id
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                          }`}
                        >
                          {lvl.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Terminal Body */}
                  <div
                    ref={terminalBodyRef}
                    onScroll={() => {
                      const el = terminalBodyRef.current;
                      if (!el) return;
                      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 40;
                      isAtBottomRef.current = nearBottom;
                      if (nearBottom && unseenCount > 0) {
                        setUnseenCount(0);
                      }
                    }}
                    className={`p-5 flex-1 overflow-y-auto font-mono text-[11px] leading-relaxed text-slate-300 scrollbar-thin scrollbar-thumb-slate-700 ${
                      wrapLines ? '' : 'overflow-x-auto'
                    }`}
                  >
                    {filteredLogs.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full space-y-4 opacity-50">
                        <Terminal size={38} className="text-slate-600" />
                        <p className="italic font-medium text-center max-w-xs text-slate-400">
                          {logs.length === 0
                            ? 'Initializing console session. Logs will appear once your application is active.'
                            : 'No log lines match the current filter.'}
                        </p>
                      </div>
                    ) : (
                      filteredLogs.map((log) => (
                        <div key={log.id} className="flex space-x-3.5 mb-0.5 hover:bg-white/5 px-2 py-0.5 rounded transition group">
                          <span className="text-slate-600 shrink-0 select-none opacity-50 group-hover:opacity-100 transition-opacity tabular-nums">
                            {new Date(log.timestamp).toLocaleTimeString([], { hour12: false })}
                          </span>
                          <span className={`${wrapLines ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'} ${getLogColor(log.message)}`}>
                            {log.message}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Floating Resume Live Tail Pill */}
                  {unseenCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        isAtBottomRef.current = true;
                        setUnseenCount(0);
                        if (terminalBodyRef.current) {
                          terminalBodyRef.current.scrollTop = terminalBodyRef.current.scrollHeight;
                        }
                      }}
                      className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold shadow-lg flex items-center space-x-1.5 cursor-pointer transition-all"
                    >
                      <ArrowDown size={12} />
                      <span>Resume live tail ({unseenCount} new)</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Side Panels */}
              <div className="flex flex-col space-y-6">
                {/* Deploy Panel */}
                <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-black uppercase tracking-widest text-slate-900">Deploy</h3>
                    <Upload size={18} className="text-blue-600" />
                  </div>

                  {/* Deploy Mode Toggle */}
                  <div className="flex items-center space-x-1 p-1 bg-slate-100 rounded-xl mb-4">
                    <button
                      type="button"
                      onClick={() => setDeployMode('zip')}
                      className={`flex-1 flex items-center justify-center space-x-1.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        deployMode === 'zip' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      <Upload size={12} />
                      <span>ZIP Upload</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeployMode('github')}
                      className={`flex-1 flex items-center justify-center space-x-1.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        deployMode === 'github' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      <GitBranch size={12} />
                      <span>GitHub</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeployMode('mcp')}
                      className={`flex-1 flex items-center justify-center space-x-1.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        deployMode === 'mcp' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      <Sparkles size={12} />
                      <span>AI / MCP</span>
                    </button>
                  </div>

                  {deployMode === 'zip' ? (
                    <div
                      onClick={() => !uploading && project.status !== 'building' && fileInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (!uploading && project.status !== 'building') setIsDragOver(true);
                      }}
                      onDragLeave={() => setIsDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDragOver(false);
                        if (uploading || project.status === 'building') return;
                        const file = e.dataTransfer.files?.[0];
                        if (file) uploadZipFile(file);
                      }}
                      className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all cursor-pointer ${
                        isDragOver || uploading || project.status === 'building'
                          ? 'border-blue-500 bg-blue-50/60'
                          : 'border-slate-200 hover:border-blue-500 hover:bg-blue-50/30'
                      }`}
                    >
                      <input type="file" accept=".zip" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />

                      {uploading ? (
                        <div className="flex flex-col items-center">
                          <Loader2 className="h-8 w-8 text-blue-600 animate-spin mb-3" />
                          <h4 className="text-sm font-bold text-slate-900">Uploading {uploadProgress}%</h4>
                          <div className="w-full mt-3 bg-slate-100 rounded-full h-2 overflow-hidden">
                            <div className="bg-blue-600 h-full transition-all duration-500" style={{ width: `${uploadProgress}%` }}></div>
                          </div>
                        </div>
                      ) : project.status === 'building' ? (
                        <div className="flex flex-col items-center">
                          <RefreshCw className="h-8 w-8 text-blue-600 animate-spin mb-3" />
                          <h4 className="text-sm font-bold text-slate-900 italic">Building...</h4>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center">
                          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mb-3">
                            <Upload size={20} />
                          </div>
                          <h4 className="text-sm font-bold text-slate-900">Drop ZIP here</h4>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Node.js / Python / Static</p>
                        </div>
                      )}
                    </div>
                  ) : deployMode === 'mcp' ? (
                    <McpSetupCard projectId={project.id} projectName={project.name} compact />
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1.5">Repository URL</label>
                        <input
                          type="url"
                          placeholder="https://github.com/user/repo"
                          className="w-full p-3 bg-slate-50 rounded-xl border border-slate-100 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                          value={githubUrl}
                          onChange={(e) => setGithubUrl(e.target.value)}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1.5">Branch</label>
                          <input
                            type="text"
                            placeholder="main"
                            className="w-full p-3 bg-slate-50 rounded-xl border border-slate-100 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                            value={githubBranch}
                            onChange={(e) => setGithubBranch(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1.5">Subdirectory</label>
                          <input
                            type="text"
                            placeholder="(optional)"
                            className="w-full p-3 bg-slate-50 rounded-xl border border-slate-100 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                            value={githubSubdir}
                            onChange={(e) => setGithubSubdir(e.target.value)}
                          />
                        </div>
                      </div>
                      <button
                        onClick={handleGithubDeploy}
                        disabled={githubDeploying || !githubUrl || project.status === 'building'}
                        className="w-full py-3 bg-slate-900 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-slate-800 disabled:opacity-50 transition-all flex items-center justify-center space-x-2"
                      >
                        {githubDeploying ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <>
                            <GitBranch size={14} />
                            <span>Deploy from GitHub</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* Status Stats + Live Resource Graph */}
                <div className="bg-white rounded-3xl border border-slate-200/90 p-6 text-slate-900 shadow-xs flex flex-col space-y-4">
                   <div className="flex items-center justify-between">
                     <span className="text-xs font-black uppercase tracking-widest text-slate-900">Live Resources</span>
                     <span className={`inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                       isRunning && socketStatus === 'connected'
                         ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                         : socketStatus === 'reconnecting'
                           ? 'bg-amber-50 border-amber-200 text-amber-700'
                           : 'bg-slate-100 border-slate-200 text-slate-500'
                     }`}>
                       <Activity size={11} className={isRunning && socketStatus === 'connected' ? 'text-emerald-500 animate-pulse' : ''} />
                       <span>{isRunning && socketStatus === 'connected' ? 'Live · 5s' : socketStatus === 'reconnecting' ? 'Reconnecting' : 'Offline'}</span>
                     </span>
                   </div>

                   <div className="space-y-2">
                      <div className="flex justify-between items-end">
                         <span className="text-xs font-bold text-slate-500 flex items-center"><Cpu size={12} className="mr-1.5 text-emerald-600" />CPU</span>
                         <span className="text-xs font-black font-mono tabular-nums text-slate-900">{liveCpu}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                         <div className="h-full bg-emerald-500 transition-all duration-700 rounded-full" style={{ width: `${Math.min(liveCpu, 100)}%` }} />
                      </div>
                   </div>

                   <div className="space-y-2">
                      <div className="flex justify-between items-end">
                         <span className="text-xs font-bold text-slate-500 flex items-center"><HardDrive size={12} className="mr-1.5 text-blue-600" />Memory</span>
                         <span className="text-xs font-black font-mono tabular-nums text-slate-900">
                           {liveMemUsageMB}MB / {liveMemLimitMB}MB
                         </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                         <div className="h-full bg-blue-600 transition-all duration-700 rounded-full" style={{ width: `${Math.min(liveMemPercent, 100)}%` }} />
                      </div>
                   </div>

                   <ResourceGraph
                     key={params.id}
                     samples={statsHistory}
                     isRunning={isRunning}
                     socketStatus={socketStatus}
                     tierMemLimitMB={tierMemLimitMB}
                   />

                   <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Status</span>
                        <span className={`font-black uppercase ${isRunning ? 'text-emerald-600' : 'text-slate-500'}`}>
                          {statusConfig.label}
                        </span>
                      </div>
                      {project.port && (
                        <div className="flex items-center space-x-2">
                          <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Port</span>
                          <span className="font-mono font-black text-slate-800">{project.port}</span>
                        </div>
                      )}
                   </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'files' && (
            <FileManager projectId={params.id} />
          )}

          {activeTab === 'network' && (
             <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
               <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm">
                  <h3 className="text-sm font-black uppercase tracking-widest text-slate-900 mb-8 flex items-center">
                    <ExternalLink size={16} className="mr-3 text-blue-600" />
                    Public Access
                  </h3>
                  <div className="space-y-5">
                    <div className="p-5 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-between gap-3 hover:border-blue-200 transition-all">
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center space-x-2 mb-1">
                          <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Project URL</span>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-bold">TLS 1.3</span>
                        </div>
                        <a
                          href={`https://${projectDomain}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-sm font-bold text-slate-900 hover:text-blue-600 truncate"
                        >
                           {projectDomain}
                        </a>
                      </div>
                      <div className="flex items-center space-x-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyText('net-url', `https://${projectDomain}`)}
                          className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-blue-600 cursor-pointer"
                          title="Copy Project URL"
                        >
                          {copiedKey === 'net-url' ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                        </button>
                        <a
                          href={`https://${projectDomain}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-blue-600"
                          title="Open in new tab"
                        >
                          <ChevronRight size={14} />
                        </a>
                      </div>
                    </div>

                    {project.repoUrl && (
                      <div className="p-5 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-between gap-3">
                        <div className="flex flex-col min-w-0">
                          <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">GitHub Repository</span>
                          <span className="font-mono text-sm font-bold text-slate-900 break-all">{project.repoUrl}</span>
                          <span className="text-[10px] text-slate-400 mt-1">Branch: {project.repoBranch || 'main'}</span>
                        </div>
                        <GitBranch size={18} className="text-slate-300 shrink-0 ml-2" />
                      </div>
                    )}

                    {project.customDomain ? (
                      <div className="p-5 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-between gap-3 hover:border-blue-200 transition-all">
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center space-x-2 mb-1">
                            <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Custom Domain</span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-bold">Auto SSL</span>
                          </div>
                          <a href={`https://${project.customDomain}`} target="_blank" rel="noopener noreferrer" className="font-mono text-sm font-bold text-slate-900 hover:underline truncate">
                            {project.customDomain}
                          </a>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText('net-custom', `https://${project.customDomain}`)}
                          className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-blue-600 cursor-pointer shrink-0"
                          title="Copy Custom Domain"
                        >
                          {copiedKey === 'net-custom' ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                        </button>
                      </div>
                    ) : (!project.tier || project.tier === 'free') ? (
                      <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-between gap-3">
                        <div className="flex flex-col">
                          <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">Custom Domain</span>
                          <span className="text-sm font-bold text-slate-700">Available on Basic, Pro &amp; Business</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('settings')}
                          className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer shrink-0"
                        >
                          Upgrade Plan
                        </button>
                      </div>
                    ) : (
                      <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-between gap-3">
                        <div className="flex flex-col">
                          <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">Custom Domain</span>
                          <span className="text-sm font-bold text-slate-700">Not configured yet</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('settings')}
                          className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-500 transition-colors cursor-pointer shrink-0"
                        >
                          Configure in Settings
                        </button>
                      </div>
                    )}
                  </div>
               </div>

               <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm">
                  <h3 className="text-sm font-black uppercase tracking-widest text-slate-900 mb-8 flex items-center">
                    <Network size={16} className="mr-3 text-emerald-500" />
                    Technical Routing
                  </h3>
                  <div className="space-y-6">
                    <div className="flex justify-between items-center py-2 border-b border-slate-100">
                       <span className="text-xs font-bold text-slate-500">Internal IP</span>
                       <span className="font-mono text-xs font-black text-slate-900">Container Mesh</span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b border-slate-100">
                       <span className="text-xs font-bold text-slate-500">Protocol</span>
                       <span className="font-mono text-xs font-black text-slate-900 uppercase">HTTPS / TLS 1.3</span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b border-slate-100">
                       <span className="text-xs font-bold text-slate-500">Gateway Port</span>
                       <span className="font-mono text-xs font-black text-blue-600">{project.port || 'Auto'}</span>
                    </div>
                    <div className="flex justify-between items-center py-2">
                       <span className="text-xs font-bold text-slate-500">Container ID</span>
                       <div className="flex items-center space-x-2">
                         <span className="font-mono text-xs font-black text-slate-500 truncate max-w-[150px]">{project.containerId || 'N/A'}</span>
                         {project.containerId && (
                           <button
                             type="button"
                             onClick={() => copyText('net-cid', project.containerId!)}
                             className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                             title="Copy Container ID"
                           >
                             {copiedKey === 'net-cid' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                           </button>
                         )}
                       </div>
                    </div>
                  </div>
               </div>
             </div>
          )}

          {activeTab === 'history' && (
            <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
               <div className="px-6 sm:px-8 py-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center space-x-3">
                    <h3 className="text-sm font-black uppercase tracking-widest text-slate-900">Deployment History</h3>
                    <span className="px-3 py-1 bg-slate-100 rounded-full text-[10px] font-black text-slate-500 uppercase tracking-widest">
                      {filteredDeployments.length} Builds
                    </span>
                  </div>
                  <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl">
                    {([
                      { id: 'all', label: 'All' },
                      { id: 'success', label: 'Success' },
                      { id: 'failed', label: 'Failed' },
                    ] as const).map((hf) => (
                      <button
                        key={hf.id}
                        type="button"
                        onClick={() => setHistoryFilter(hf.id)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          historyFilter === hf.id ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {hf.label}
                      </button>
                    ))}
                  </div>
               </div>
               <div className="divide-y divide-slate-100">
                 {filteredDeployments.map((dep) => {
                   const isExpanded = expandedBuildId === dep.id;
                   const hasLogs = Boolean(dep.logs && dep.logs.trim());
                   return (
                     <div key={dep.id} className="transition-colors">
                       <div className="px-6 sm:px-8 py-5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/60">
                         <div className="flex items-center space-x-4">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              dep.status === 'success' ? 'bg-emerald-50 text-emerald-600' :
                              dep.status === 'failed' ? 'bg-red-50 text-red-600' :
                              dep.status === 'building' ? 'bg-blue-50 text-blue-600' : 'bg-slate-50 text-slate-600'
                            }`}>
                               {dep.source === 'github' ? <GitBranch size={18} /> : <History size={18} />}
                            </div>
                            <div>
                               <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-bold text-slate-900">Build #{dep.id.slice(0, 8)}</span>
                                  <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-widest ${
                                    dep.status === 'success' ? 'bg-emerald-100 text-emerald-700' :
                                    dep.status === 'failed' ? 'bg-red-100 text-red-700' :
                                    dep.status === 'building' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-700'
                                  }`}>{dep.status}</span>
                                  {dep.source && dep.source !== 'zip' && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-500 uppercase tracking-widest">
                                      {dep.source}
                                    </span>
                                  )}
                               </div>
                               <p className="text-xs text-slate-500 font-medium mt-0.5 flex items-center">
                                  <Clock size={12} className="mr-1.5 shrink-0" />
                                  <span>{formatRelativeTime(dep.createdAt)}</span>
                                  <span className="mx-1.5 text-slate-300">&middot;</span>
                                  <span className="text-slate-400">{new Date(dep.createdAt).toLocaleString()}</span>
                               </p>
                            </div>
                         </div>

                         {hasLogs && (
                           <button
                             type="button"
                             onClick={() => setExpandedBuildId(isExpanded ? null : dep.id)}
                             className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                           >
                             <Terminal size={12} className="text-slate-500" />
                             <span>{isExpanded ? 'Hide Logs' : 'View Build Logs'}</span>
                             <ChevronDown size={13} className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                           </button>
                         )}
                       </div>

                       {isExpanded && hasLogs && (
                         <div className="px-6 sm:px-8 pb-5">
                           <div className="bg-[#0d1117] border border-[#30363d] rounded-2xl overflow-hidden">
                             <div className="px-4 py-2 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between">
                               <span className="text-[10px] font-mono font-bold text-slate-400">Build Output</span>
                               <button
                                 type="button"
                                 onClick={() => copyText(`build-${dep.id}`, dep.logs || '')}
                                 className="inline-flex items-center space-x-1 text-[10px] font-bold text-slate-400 hover:text-white cursor-pointer"
                               >
                                 {copiedKey === `build-${dep.id}` ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                                 <span>{copiedKey === `build-${dep.id}` ? 'Copied' : 'Copy'}</span>
                               </button>
                             </div>
                             <pre className="p-4 max-h-64 overflow-y-auto font-mono text-[11px] leading-relaxed text-slate-300 whitespace-pre-wrap break-words">
                               {dep.logs}
                             </pre>
                           </div>
                         </div>
                       )}
                     </div>
                   );
                 })}
                 {filteredDeployments.length === 0 && (
                   <div className="p-20 text-center flex flex-col items-center">
                      <History size={40} className="text-slate-200 mb-4" />
                      <p className="text-slate-400 font-medium italic">No deployment history found.</p>
                   </div>
                 )}
               </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="max-w-4xl space-y-8">
              {/* Subdomain Change */}
              <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm">
                <h3 className="text-sm font-black uppercase tracking-widest text-slate-900 mb-8 flex items-center">
                  <Globe size={18} className="mr-3 text-blue-600" />
                  Subdomain Settings
                </h3>
                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 px-1">Project Subdomain</label>
                    <div className="flex flex-col md:flex-row gap-4">
                      <div className="relative flex-1 group">
                        <input
                          type="text"
                          placeholder={project.name}
                          className={`w-full p-4 bg-slate-50 rounded-2xl border-2 transition-all font-bold text-slate-900 focus:outline-none focus:ring-0 ${
                            nameAvailable === true ? 'border-emerald-500 bg-emerald-50/10' :
                            nameAvailable === false ? 'border-red-500 bg-red-50/10' :
                            'border-slate-100 focus:border-blue-600'
                          }`}
                          value={newName}
                          onChange={(e) => {
                            const val = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '');
                            setNewName(val);
                          }}
                        />
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center space-x-2">
                          {checkingName && <Loader2 size={16} className="animate-spin text-blue-600" />}
                          {nameAvailable === true && <Check size={16} className="text-emerald-500" />}
                          {nameAvailable === false && <X size={16} className="text-red-500" />}
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          if (!nameAvailable) return;
                          setActionLoading('rename');
                          setError('');
                          try {
                            const result = await fetchApi(`/projects/${params.id}`, {
                              method: 'PUT',
                              body: JSON.stringify({ name: newName })
                            });
                            await fetchProjectData();
                            setNewName('');
                            setNameAvailable(null);
                            showSuccess(
                              result.restarting
                                ? 'Subdomain updated! Restarting container on new URL...'
                                : 'Subdomain updated successfully.'
                            );
                          } catch (err: unknown) {
                            setError(getErrorMessage(err));
                          } finally {
                            setActionLoading(null);
                          }
                        }}
                        disabled={!nameAvailable || actionLoading !== null}
                        className="px-8 py-4 bg-slate-900 text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-slate-800 disabled:opacity-30 transition-all flex items-center justify-center space-x-2 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {actionLoading === 'rename' ? <Loader2 size={16} className="animate-spin" /> : <Save size={14} />}
                        <span>Change Subdomain</span>
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400 font-medium px-1">
                      Current: <span className="text-slate-900 font-black">{project.name}.code-host.online</span>.
                      If the app is running, it will be <span className="text-blue-600 font-black">automatically restarted</span> on the new subdomain.
                    </p>
                  </div>
                  
                  <div className="space-y-2 mt-8 pt-8 border-t border-slate-100">
                    <div className="flex items-center justify-between px-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Custom Domain</label>
                      {(!project.tier || project.tier === 'free') && (
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                          Paid Plan Required (Basic+)
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col md:flex-row gap-4">
                      <input
                        type="text"
                        placeholder={(!project.tier || project.tier === 'free') ? 'Upgrade to Basic, Pro, or Business to attach a custom domain' : 'e.g., app.mywebsite.com'}
                        disabled={!project.tier || project.tier === 'free'}
                        className="flex-1 p-4 bg-slate-50 rounded-2xl border border-slate-100 font-bold text-slate-900 focus:outline-none focus:ring-0 focus:border-blue-600 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                        value={settings.customDomain}
                        onChange={(e) => setSettings({ ...settings, customDomain: e.target.value.toLowerCase().replace(/[^a-z0-9.-]/g, '') })}
                      />
                      <button
                        onClick={() => handleSaveSettings()}
                        disabled={actionLoading !== null || !project.tier || project.tier === 'free'}
                        className="px-8 py-4 bg-slate-900 text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-slate-800 disabled:opacity-30 transition-all flex items-center justify-center space-x-2 shrink-0 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {actionLoading === 'save-settings' ? <Loader2 size={16} className="animate-spin" /> : <Globe size={14} />}
                        <span>Save Domain</span>
                      </button>
                    </div>
                    <div className="px-1 mt-2 space-y-1">
                      {(!project.tier || project.tier === 'free') ? (
                        <p className="text-[11px] text-amber-700 font-medium">
                          Custom domains are available on Basic, Pro, and Business tiers. Upgrade your Resource Tier below to attach your own domain with automated Let&apos;s Encrypt SSL.
                        </p>
                      ) : (
                        <>
                          <p className="text-[10px] text-slate-400 font-medium">
                            Point your domain to the VPS IP using an <span className="text-slate-900 font-black">A Record</span> to enable this custom domain.
                          </p>
                          <p className="text-[10px] text-slate-400 font-medium">
                            A free Let&apos;s Encrypt SSL certificate will automatically be generated for your custom domain by the proxy.
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Resource Tier */}
              <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm">
                <h3 className="text-sm font-black uppercase tracking-widest text-slate-900 mb-4 flex items-center">
                  <Cpu size={18} className="mr-3 text-purple-600" />
                  Resource Tier
                </h3>
                <p className="text-xs text-slate-500 mb-6">Current: <span className="font-black text-slate-900">{tiers.find(t => t.id === project.tier)?.label || 'Free'}</span></p>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
                  {tiers.map((t) => {
                    const isCurrent = t.id === project.tier;
                    const isSelected = t.id === selectedTier;
                    return (
                      <button
                        key={t.id}
                        onClick={() => setSelectedTier(t.id)}
                        className={`p-4 rounded-2xl border-2 text-left transition-all ${
                          isSelected ? 'border-blue-600 bg-blue-50/50' : 'border-slate-100 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-black text-slate-900">{t.label}</span>
                          {isCurrent && <span className="text-[8px] font-black uppercase tracking-widest text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">Current</span>}
                        </div>
                        <p className="text-[10px] text-slate-400 font-medium">
                          {(t.memory / (1024 * 1024)).toFixed(0)}MB RAM · {t.cpus} {t.cpus === 1 ? 'core' : 'cores'}
                          {t.storage ? ` · ${t.storage >= 1024 * 1024 * 1024 ? `${(t.storage / (1024 * 1024 * 1024)).toFixed(0)}GB` : `${(t.storage / (1024 * 1024)).toFixed(0)}MB`} NVMe` : ''}
                        </p>
                        <p className="text-[10px] font-bold text-slate-500 mt-1">
                          {t.creditsPerMonth > 0 ? `${t.creditsPerMonth} credits/mo` : 'Free Forever'}
                        </p>
                      </button>
                    );
                  })}
                </div>
                {selectedTier !== project.tier && (
                  <button
                    onClick={async () => {
                      setTierLoading(true);
                      setError('');
                      try {
                        await fetchApi(`/projects/${params.id}`, {
                          method: 'PUT',
                          body: JSON.stringify({ tier: selectedTier }),
                        });
                        await fetchProjectData();
                        const newLabel = tiers.find((t) => t.id === selectedTier)?.label || selectedTier;
                        showSuccess(`Resource tier updated to ${newLabel}.`);
                      } catch (err: unknown) {
                        setError(getErrorMessage(err));
                      } finally {
                        setTierLoading(false);
                      }
                    }}
                    disabled={tierLoading}
                    className="px-6 py-3 bg-blue-600 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-blue-500 disabled:opacity-50 transition-all flex items-center space-x-2 cursor-pointer"
                  >
                    {tierLoading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                    <span>Apply Tier Change</span>
                  </button>
                )}
              </div>

              <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                  <div className="flex items-center space-x-3">
                    <h3 className="text-sm font-black uppercase tracking-widest text-slate-900 flex items-center">
                      <Terminal size={18} className="mr-3 text-slate-900" />
                      Environment Variables
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                      {parsedEnvCount} {parsedEnvCount === 1 ? 'variable' : 'variables'}
                    </span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200/70">
                      <button
                        type="button"
                        onClick={() => {
                          if (envMode === 'raw') {
                            const parsed = parseEnvVarsInput(settings.envVars);
                            if (parsed === null) {
                              setError('Cannot switch to Table: fix raw JSON / KEY=VALUE syntax first.');
                              return;
                            }
                            setError('');
                            setEnvRows(envObjectToKvRows(parsed));
                          }
                          setEnvMode('kv');
                        }}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          envMode === 'kv' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-500'
                        }`}
                      >
                        Table
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (envMode === 'kv') {
                            const obj: Record<string, string> = {};
                            for (const row of envRows) {
                              if (row.key.trim()) obj[row.key.trim()] = row.value;
                            }
                            setSettings({
                              ...settings,
                              envVars: Object.keys(obj).length > 0 ? JSON.stringify(obj, null, 2) : '',
                            });
                          }
                          setEnvMode('raw');
                        }}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          envMode === 'raw' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-500'
                        }`}
                      >
                        Raw JSON / .env
                      </button>
                    </div>
                    <button
                      onClick={() => handleSaveSettings()}
                      disabled={actionLoading === 'save-settings'}
                      className="px-5 py-2 bg-blue-600 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-blue-500 disabled:opacity-50 transition-all flex items-center space-x-2 cursor-pointer"
                    >
                      {actionLoading === 'save-settings' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                      <span>Save Variables</span>
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-500 mb-4">
                  Add key-value secrets or switch to Raw JSON / <span className="font-mono font-bold text-slate-700">.env</span> paste mode. Redeploy or restart to apply changes.
                </p>

                {envMode === 'kv' ? (
                  <div className="space-y-2.5">
                    {envRows.length === 0 ? (
                      <div className="p-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 text-center">
                        <p className="text-xs text-slate-500 font-medium mb-3">No environment variables configured yet.</p>
                        <button
                          type="button"
                          onClick={() => setEnvRows([{ id: envRowSeqRef.current++, key: '', value: '' }])}
                          className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Plus size={14} className="text-blue-600" />
                          <span>Add Variable</span>
                        </button>
                      </div>
                    ) : (
                      <>
                        {envRows.map((row) => {
                          const isRevealed = revealedEnvIds.has(row.id);
                          return (
                            <div key={row.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                              <input
                                type="text"
                                placeholder="KEY (e.g. DATABASE_URL)"
                                value={row.key}
                                onChange={(e) =>
                                  setEnvRows((prev) =>
                                    prev.map((r) => (r.id === row.id ? { ...r, key: e.target.value } : r))
                                  )
                                }
                                className="sm:col-span-5 p-3 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                              />
                              <div className="sm:col-span-6 relative">
                                <input
                                  type={isRevealed ? 'text' : 'password'}
                                  placeholder="Value"
                                  value={row.value}
                                  onChange={(e) =>
                                    setEnvRows((prev) =>
                                      prev.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r))
                                    )
                                  }
                                  className="w-full p-3 pr-9 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRevealedEnvIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(row.id)) next.delete(row.id);
                                      else next.add(row.id);
                                      return next;
                                    });
                                  }}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                                  title={isRevealed ? 'Hide value' : 'Reveal value'}
                                >
                                  {isRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => setEnvRows((prev) => prev.filter((r) => r.id !== row.id))}
                                className="sm:col-span-1 p-3 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 flex items-center justify-center cursor-pointer"
                                title="Remove variable"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setEnvRows((prev) => [...prev, { id: envRowSeqRef.current++, key: '', value: '' }])}
                          className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer mt-1"
                        >
                          <Plus size={14} />
                          <span>Add Variable</span>
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="relative">
                    <textarea
                      value={settings.envVars}
                      onChange={(e) => setSettings({ ...settings, envVars: e.target.value })}
                      placeholder={'PORT=3000\nNODE_ENV=production'}
                      className="w-full h-48 p-4 bg-slate-900 text-slate-100 font-mono text-xs rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y border border-slate-800"
                      spellCheck={false}
                    />
                  </div>
                )}
              </div>

              <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm">
                <h3 className="text-sm font-black uppercase tracking-widest text-slate-900 mb-8">General Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                   <div className="space-y-2">
                     <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 px-1">Project Identifier</label>
                     <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 font-mono text-xs font-bold text-slate-400 select-all">
                        {project.id}
                     </div>
                   </div>
                   <div className="space-y-2">
                     <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 px-1">Created By</label>
                     <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center space-x-3">
                        <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-black text-[10px]">
                           {project.user?.username?.[0] || 'U'}
                        </div>
                        <span className="text-xs font-bold text-slate-900">{project.user?.username || project.user?.email}</span>
                     </div>
                   </div>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm">
                 <h3 className="text-sm font-black uppercase tracking-widest text-slate-900 mb-8 flex items-center">
                    <HardDrive size={16} className="mr-3 text-blue-600" />
                    Endpoints &amp; MCP Integration
                 </h3>
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100">
                       <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-2">Live HTTPS Endpoint</span>
                       <p className="text-xs font-mono font-bold text-slate-900 mb-1 break-all">https://{project.name.toLowerCase()}.code-host.online</p>
                       <p className="text-[10px] text-slate-400">Automated Let&apos;s Encrypt TLS termination.</p>
                    </div>
                    <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100">
                       <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-2">AI Agent MCP Endpoint</span>
                       <p className="text-xs font-mono font-bold text-slate-900 mb-1 break-all">https://api.code-host.online/mcp</p>
                       <p className="text-[10px] text-slate-400">Deploy files or inspect logs directly from Claude, Cursor, or Windsurf.</p>
                    </div>
                 </div>
              </div>

              <McpSetupCard projectId={project.id} projectName={project.name} />

              <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm">
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-widest text-slate-900">Custom Run Configuration</h3>
                    <p className="text-xs font-medium text-slate-500 mt-1">Control how your app builds and starts.</p>
                  </div>
                  <button
                    onClick={() => handleSaveSettings()}
                    disabled={actionLoading !== null}
                    className="px-6 py-2 bg-blue-600 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-blue-500 disabled:opacity-50 transition-all flex items-center space-x-2 cursor-pointer"
                  >
                    {actionLoading === 'save-settings' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>Save Settings</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-6">
                   <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 px-1">Build Command</label>
                      <input
                         type="text"
                         placeholder="npm install"
                         className="w-full p-4 bg-slate-50 rounded-2xl border border-slate-100 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                         value={settings.buildCommand}
                         onChange={(e) => setSettings({ ...settings, buildCommand: e.target.value })}
                      />
                      <p className="text-[10px] text-slate-400 italic px-1">Defaults to &apos;npm install&apos; or &apos;pip install&apos; based on detection.</p>
                   </div>

                   <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 px-1">Start Command</label>
                      <input
                         type="text"
                         placeholder="npm start"
                         className="w-full p-4 bg-slate-50 rounded-2xl border border-slate-100 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                         value={settings.startCommand}
                         onChange={(e) => setSettings({ ...settings, startCommand: e.target.value })}
                      />
                      <p className="text-[10px] text-slate-400 italic px-1">Command to launch your app. Must listen on PORT.</p>
                   </div>

                   <div className="pt-4 border-t border-slate-100">
                     <label className="text-[10px] font-black uppercase tracking-widest text-slate-900 px-1 block mb-3">Power User: Dockerfile Override</label>
                     <textarea
                       rows={6}
                       placeholder="FROM node:18-alpine ..."
                       className="w-full p-6 bg-[#0d1117] text-slate-300 rounded-2xl border border-[#30363d] font-mono text-xs focus:outline-none scrollbar-thin scrollbar-thumb-slate-800"
                       value={settings.dockerfileOverride}
                       onChange={(e) => setSettings({ ...settings, dockerfileOverride: e.target.value })}
                     />
                     <p className="text-[10px] text-slate-500 italic px-1 mt-2">Entering anything here will bypass all automatic detections.</p>
                   </div>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-red-200 p-8 shadow-sm">
                 <h3 className="text-sm font-black uppercase tracking-widest text-red-600 mb-2">Danger Zone</h3>
                 <p className="text-xs font-medium text-slate-500 mb-6">Irreversible actions that will permanently affect your app.</p>

                 <div className="p-6 bg-red-50 rounded-2xl border border-red-100 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                        <h4 className="text-sm font-black text-red-900">Delete Project</h4>
                        <p className="text-xs font-medium text-red-700/80 mt-1">Stop the app, remove the container, and delete all deployment history.</p>
                      </div>
                      {!showDeleteConfirm && (
                        <button
                          type="button"
                          onClick={() => { setShowDeleteConfirm(true); setDeleteConfirmName(''); }}
                          disabled={actionLoading !== null}
                          className="px-6 py-3 bg-red-600 text-white rounded-xl text-xs font-black uppercase tracking-widest shadow-sm hover:bg-red-500 transition-all flex items-center justify-center space-x-2 shrink-0 cursor-pointer"
                        >
                          <Trash2 size={16} />
                          <span>Purge Server</span>
                        </button>
                      )}
                    </div>

                    {showDeleteConfirm && (
                      <div className="pt-4 border-t border-red-200/80 space-y-3">
                        <p className="text-xs font-bold text-red-900">
                          Type <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-red-200 select-all">{project.name}</span> to confirm permanent deletion:
                        </p>
                        <div className="flex flex-col sm:flex-row gap-3">
                          <input
                            type="text"
                            value={deleteConfirmName}
                            onChange={(e) => setDeleteConfirmName(e.target.value)}
                            placeholder={project.name}
                            className="flex-1 p-3 bg-white border border-red-200 rounded-xl font-mono text-xs text-slate-900 focus:outline-none focus:border-red-500"
                          />
                          <div className="flex items-center space-x-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => { setShowDeleteConfirm(false); setDeleteConfirmName(''); }}
                              className="px-4 py-3 bg-white border border-red-200 text-red-900 rounded-xl text-xs font-bold hover:bg-red-100/50 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAction('delete', true)}
                              disabled={actionLoading !== null || deleteConfirmName.trim() !== project.name}
                              className="px-5 py-3 bg-red-600 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed flex items-center space-x-2 cursor-pointer"
                            >
                              {actionLoading === 'delete' ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                              <span>Confirm Delete</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                 </div>
              </div>
            </div>
          )}
        </div>

      </div>
    </PanelLayout>
  );
}
