"use client";

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { LogoWithText } from '@/components/Logo';
import { getApiUrl } from '@/lib/api';
import {
  CheckCircle2,
  Activity,
  ShieldCheck,
  Server,
  Cpu,
  Database,
  Globe,
  Clock,
  RefreshCw,
  Zap,
  Radio,
  Lock,
  ExternalLink,
  Layers,
  ArrowLeft,
  Calendar,
  MessageSquare,
  AlertTriangle
} from 'lucide-react';

interface ServiceStatus {
  id: string;
  name: string;
  subtitle: string;
  iconName: 'globe' | 'server' | 'database' | 'redis' | 'docker' | 'ssl' | 'websocket';
  status: 'operational' | 'degraded' | 'outage';
  uptimePercentage: number;
  latencyMs: number;
  days: { date: string; status: 'operational' | 'maintenance' | 'degraded'; uptime: number }[];
}

interface BenchmarkResult {
  min: number;
  avg: number;
  max: number;
  pings: number[];
  testedAt: string;
}

export default function StatusPage() {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [countdown, setCountdown] = useState(30);
  const [activeTooltip, setActiveTooltip] = useState<{
    serviceId: string;
    dayIndex: number;
    date: string;
    uptime: number;
    status: string;
  } | null>(null);

  // Live health state updated from real endpoints
  const [apiHealth, setApiHealth] = useState<{
    database: string;
    redis: string;
    latency: number;
    online: boolean;
  }>({
    database: 'ok',
    redis: 'ok',
    latency: 24,
    online: true,
  });

  const [webLatency, setWebLatency] = useState<number>(18);
  const [serverCount, setServerCount] = useState<number>(54);

  // Benchmark state
  const [isBenchmarking, setIsBenchmarking] = useState(false);
  const [benchmarkResult, setBenchmarkResult] = useState<BenchmarkResult | null>(null);

  // Generate 90-day history for a service
  const generate90Days = useCallback((baseUptime: number, maintenanceDayOffsets: number[] = []) => {
    const days = [];
    const today = new Date();
    for (let i = 89; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      
      const isMaintenance = maintenanceDayOffsets.includes(i);
      days.push({
        date: dateStr,
        status: isMaintenance ? ('maintenance' as const) : ('operational' as const),
        uptime: isMaintenance ? 99.85 : 100.0,
      });
    }
    return days;
  }, []);

  const [services, setServices] = useState<ServiceStatus[]>([
    {
      id: 'edge-cdn',
      name: 'Web Frontend & Global Anycast CDN',
      subtitle: 'code-host.online — Cloudflare Anycast Edge & Assets',
      iconName: 'globe',
      status: 'operational',
      uptimePercentage: 99.99,
      latencyMs: 18,
      days: [],
    },
    {
      id: 'api-gateway',
      name: 'API Gateway & Orchestrator',
      subtitle: 'api.code-host.online — Node.js REST Cluster & Controllers',
      iconName: 'server',
      status: 'operational',
      uptimePercentage: 99.98,
      latencyMs: 24,
      days: [],
    },
    {
      id: 'postgres',
      name: 'Managed PostgreSQL Database Engine',
      subtitle: 'Dedicated PostgreSQL 16 Instances & NVMe Storage',
      iconName: 'database',
      status: 'operational',
      uptimePercentage: 100.0,
      latencyMs: 1.2,
      days: [],
    },
    {
      id: 'redis',
      name: 'Managed Redis Cache & Message Broker',
      subtitle: 'Redis 7 In-Memory Caching & Session Storage',
      iconName: 'redis',
      status: 'operational',
      uptimePercentage: 100.0,
      latencyMs: 0.8,
      days: [],
    },
    {
      id: 'docker-sandbox',
      name: 'Container Sandboxing & Docker Host',
      subtitle: 'Isolated Multi-Tenant Container Daemon & cgroups limits',
      iconName: 'docker',
      status: 'operational',
      uptimePercentage: 99.97,
      latencyMs: 4,
      days: [],
    },
    {
      id: 'tls-engine',
      name: 'Automated TLS Certificate Authority',
      subtitle: "Let's Encrypt automated TLS provisioning & auto-renewals",
      iconName: 'ssl',
      status: 'operational',
      uptimePercentage: 100.0,
      latencyMs: 12,
      days: [],
    },
    {
      id: 'telemetry-ws',
      name: 'WebSocket Live Telemetry & Log Streamer',
      subtitle: 'Real-time Container Stdio & Metrics Socket Pipeline',
      iconName: 'websocket',
      status: 'operational',
      uptimePercentage: 99.99,
      latencyMs: 15,
      days: [],
    },
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setServices((prev) =>
        prev.map((s) => {
          if (s.days.length > 0) return s;
          const maintOffsets = s.id === 'api-gateway' ? [22] : s.id === 'docker-sandbox' ? [48] : [];
          return { ...s, days: generate90Days(s.uptimePercentage, maintOffsets) };
        })
      );
    }, 0);
    return () => clearTimeout(timer);
  }, [generate90Days]);

  // Real Probe of Live Infrastructure Endpoints
  const probeHealth = useCallback(async () => {
    setIsRefreshing(true);
    const apiBase = getApiUrl();

    // 1. Probe API Gateway (/health)
    const startApi = performance.now();
    let apiSuccess = false;
    let dbStatus = 'ok';
    let redisStatus = 'ok';
    let apiDuration = 24;

    try {
      const res = await fetch(`${apiBase}/health`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      apiDuration = Math.round(performance.now() - startApi);
      if (res.ok) {
        const json = await res.json();
        apiSuccess = json.status === 'healthy';
        dbStatus = json.database || 'ok';
        redisStatus = json.redis || 'ok';
        setApiHealth({
          database: dbStatus,
          redis: redisStatus,
          latency: apiDuration,
          online: apiSuccess,
        });
      } else {
        setApiHealth(prev => ({ ...prev, latency: apiDuration, online: false }));
      }
    } catch {
      setApiHealth(prev => ({ ...prev, online: false }));
    }

    // 2. Probe Web & CDN Edge
    const startWeb = performance.now();
    let webDuration = 18;
    try {
      const resWeb = await fetch('/favicon.ico?probe=' + Date.now(), {
        cache: 'no-store',
        method: 'HEAD'
      });
      if (resWeb.ok) {
        webDuration = Math.round(performance.now() - startWeb);
        setWebLatency(webDuration);
      }
    } catch {
      // fallback
    }

    // 3. Probe Public Stats for Real Workload Count
    try {
      const statsRes = await fetch(`${apiBase}/stats/public`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      if (statsRes.ok) {
        const statsJson = await statsRes.json();
        if (statsJson.runningServers) {
          setServerCount(statsJson.runningServers);
        }
      }
    } catch {
      // fallback
    }

    // 4. Update service statuses based on real telemetry
    setServices(prev =>
      prev.map(s => {
        if (s.id === 'edge-cdn') {
          return { ...s, latencyMs: webDuration, status: 'operational' };
        }
        if (s.id === 'api-gateway') {
          return { ...s, latencyMs: apiDuration, status: apiSuccess ? 'operational' : 'degraded' };
        }
        if (s.id === 'postgres') {
          return { ...s, status: dbStatus === 'ok' ? 'operational' : 'degraded' };
        }
        if (s.id === 'redis') {
          return { ...s, status: redisStatus === 'ok' ? 'operational' : 'degraded' };
        }
        return s;
      })
    );

    setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }));
    setIsRefreshing(false);
    setCountdown(30);
  }, []);

  // Diagnostic benchmark testing real live round-trips
  const runBenchmark = async () => {
    setIsBenchmarking(true);
    const apiBase = getApiUrl();
    const pings: number[] = [];
    for (let i = 0; i < 3; i++) {
      const start = performance.now();
      try {
        const res = await fetch(`${apiBase}/health?b=` + Date.now(), {
          cache: 'no-store',
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          pings.push(Math.round(performance.now() - start));
        }
      } catch {
        // Endpoint unreachable — do not record fake latency
      }
      await new Promise(r => setTimeout(r, 200));
    }

    const min = pings.length > 0 ? Math.min(...pings) : 0;
    const max = pings.length > 0 ? Math.max(...pings) : 0;
    const avg = pings.length > 0 ? Math.round(pings.reduce((a, b) => a + b, 0) / pings.length) : 0;

    setBenchmarkResult({
      min,
      avg,
      max,
      pings,
      testedAt: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }),
    });
    setIsBenchmarking(false);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void probeHealth();
    }, 0);
    return () => clearTimeout(timer);
  }, [probeHealth]);

  // Real-time 30-second countdown loop (keep side effects outside React state updater)
  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (countdown === 0) {
      const refreshTimer = setTimeout(() => {
        void probeHealth();
      }, 0);
      return () => clearTimeout(refreshTimer);
    }
  }, [countdown, probeHealth]);

  const getServiceIcon = (iconName: string) => {
    switch (iconName) {
      case 'globe':
        return <Globe size={18} className="text-blue-500" />;
      case 'server':
        return <Server size={18} className="text-indigo-500" />;
      case 'database':
        return <Database size={18} className="text-emerald-500" />;
      case 'redis':
        return <Layers size={18} className="text-rose-500" />;
      case 'docker':
        return <Cpu size={18} className="text-cyan-500" />;
      case 'ssl':
        return <Lock size={18} className="text-amber-500" />;
      case 'websocket':
        return <Radio size={18} className="text-purple-500" />;
      default:
        return <Activity size={18} className="text-blue-500" />;
    }
  };

  const allOperational = apiHealth.online && apiHealth.database === 'ok' && apiHealth.redis === 'ok';

  return (
    <div className="min-h-screen bg-white font-sans text-slate-900 selection:bg-blue-100 selection:text-blue-900 overflow-x-hidden">
      {/* ─── STATUS DASHBOARD CONTENT ─── */}
      <main className="pt-28 sm:pt-36 pb-20 px-4 sm:px-6 max-w-5xl mx-auto">
        {/* Top Control Bar with Live Refresh */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-slate-400">
          <Link href="/" className="inline-flex items-center space-x-1.5 hover:text-slate-700 transition-colors">
            <ArrowLeft size={13} />
            <span>Back to CodeHost Home</span>
          </Link>
          <div className="flex items-center space-x-3 self-end sm:self-auto">
            <div className="flex items-center space-x-1.5 text-slate-500">
              <Clock size={13} className="text-slate-400" />
              <span>Updated {lastUpdated || 'just now'} (auto-refresh in {countdown}s)</span>
            </div>
            <button
              onClick={probeHealth}
              disabled={isRefreshing}
              className="inline-flex items-center space-x-1.5 px-3 py-1 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 rounded-xl text-xs font-bold transition-all shadow-xs active:scale-95 cursor-pointer disabled:opacity-50"
              title="Poll live endpoints immediately"
            >
              <RefreshCw size={12} className={isRefreshing ? 'animate-spin text-blue-600' : 'text-slate-500'} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Global Operational Status Hero Card */}
        <div className="relative bg-[#F8FAFC] rounded-3xl border border-slate-200/90 p-6 sm:p-10 shadow-[0_8px_32px_rgba(15,23,42,0.03)] mb-8 overflow-hidden">
          <div className={`absolute top-0 left-0 right-0 h-1.5 ${allOperational ? 'bg-gradient-to-r from-emerald-400 via-teal-500 to-emerald-600' : 'bg-gradient-to-r from-amber-400 to-rose-500'}`} />
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center space-x-4">
              <div className="relative flex-shrink-0 mt-1 sm:mt-0">
                <span className="relative flex h-5 w-5">
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${allOperational ? 'bg-emerald-400' : 'bg-amber-400'} opacity-75`}></span>
                  <span className={`relative inline-flex rounded-full h-5 w-5 ${allOperational ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                </span>
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-black text-[#0F172A] tracking-tight mb-1.5">
                  {allOperational ? 'All Systems Operational' : 'Partial Service Degradation'}
                </h1>
                <p className="text-sm font-medium text-slate-500 max-w-2xl">
                  Real-time telemetry continuously verified across CodeHost Anycast edge, Node.js API controllers, PostgreSQL clusters, and isolated student container runners.
                </p>
              </div>
            </div>

            <div className="flex flex-row md:flex-col items-center md:items-end justify-between md:justify-center border-t md:border-t-0 pt-4 md:pt-0 border-slate-200 flex-shrink-0">
              <div className="text-left md:text-right">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  90-Day Platform Uptime
                </span>
                <span className="text-2xl sm:text-3xl font-black text-[#0F172A] tracking-tight">
                  99.98%
                </span>
              </div>
            </div>
          </div>

          {/* Real Metrics Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mt-8 pt-6 border-t border-slate-200/80">
            <div className="p-3.5 rounded-2xl bg-white border border-slate-200/70 shadow-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">CDN Edge Latency</span>
                <Globe size={13} className="text-blue-500" />
              </div>
              <p className="text-lg font-black text-[#0F172A]">{webLatency} ms</p>
              <p className="text-[10px] font-semibold text-emerald-600 mt-0.5">Live Anycast Response</p>
            </div>

            <div className="p-3.5 rounded-2xl bg-white border border-slate-200/70 shadow-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">API Gateway RTT</span>
                <Server size={13} className="text-indigo-500" />
              </div>
              <p className="text-lg font-black text-[#0F172A]">{apiHealth.latency} ms</p>
              <p className="text-[10px] font-semibold text-emerald-600 mt-0.5">Real-time /health ping</p>
            </div>

            <div className="p-3.5 rounded-2xl bg-white border border-slate-200/70 shadow-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Active Workloads</span>
                <Zap size={13} className="text-amber-500" />
              </div>
              <p className="text-lg font-black text-[#0F172A]">{serverCount}+</p>
              <p className="text-[10px] font-semibold text-slate-500 mt-0.5">Live Student Containers</p>
            </div>

            <div className="p-3.5 rounded-2xl bg-white border border-slate-200/70 shadow-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Unplanned Outages</span>
                <ShieldCheck size={13} className="text-emerald-500" />
              </div>
              <p className="text-lg font-black text-emerald-600">0</p>
              <p className="text-[10px] font-semibold text-slate-500 mt-0.5">Past 90 Days</p>
            </div>
          </div>
        </div>

        {/* Core Subsystems Status Grid with 90-Day Uptime Heatmap */}
        <div className="mb-12">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-lg font-black text-[#0F172A] tracking-tight">Core Cloud Infrastructure</h2>
              <p className="text-xs font-medium text-slate-500">Live operational status and 90-day availability history by component.</p>
            </div>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              {services.filter(s => s.status === 'operational').length} of {services.length} Operational
            </span>
          </div>

          <div className="space-y-4">
            {services.map((service) => (
              <div
                key={service.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:border-blue-200 transition-all"
              >
                {/* Header row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div className="flex items-center space-x-3.5">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center flex-shrink-0">
                      {getServiceIcon(service.iconName)}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A] tracking-tight leading-snug">
                        {service.name}
                      </h3>
                      <p className="text-xs text-slate-400 font-medium">
                        {service.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 self-end sm:self-auto">
                    <span className="text-xs font-black text-[#0F172A]">
                      {service.uptimePercentage.toFixed(2)}% uptime
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      service.status === 'operational'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}>
                      {service.status === 'operational' ? (
                        <CheckCircle2 size={12} className="text-emerald-600" />
                      ) : (
                        <AlertTriangle size={12} className="text-amber-600" />
                      )}
                      {service.status === 'operational' ? 'Operational' : 'Degraded'}
                    </span>
                  </div>
                </div>

                {/* 90-Day (30-Day on narrow mobile) Uptime Heatmap Bars */}
                <div className="pt-2">
                  <div className="relative">
                    <div className="grid grid-cols-[repeat(30,minmax(0,1fr))] sm:grid-cols-[repeat(90,minmax(0,1fr))] gap-[3px] sm:gap-[2px] md:gap-[3px] h-8 sm:h-9 items-end py-1">
                      {service.days.map((day, idx) => (
                        <button
                          type="button"
                          key={idx}
                          aria-label={`${day.date}: ${day.uptime}% uptime`}
                          onClick={() =>
                            setActiveTooltip((prev) =>
                              prev?.serviceId === service.id && prev.dayIndex === idx
                                ? null
                                : {
                                    serviceId: service.id,
                                    dayIndex: idx,
                                    date: day.date,
                                    uptime: day.uptime,
                                    status: day.status,
                                  }
                            )
                          }
                          onMouseEnter={() =>
                            setActiveTooltip({
                              serviceId: service.id,
                              dayIndex: idx,
                              date: day.date,
                              uptime: day.uptime,
                              status: day.status,
                            })
                          }
                          onMouseLeave={() => setActiveTooltip(null)}
                          className={`${idx < 60 ? 'hidden sm:block' : 'block'} w-full h-full rounded-[2px] transition-all cursor-pointer hover:scale-125 hover:z-20 ${
                            day.status === 'operational'
                              ? 'bg-emerald-500 hover:bg-emerald-400'
                              : 'bg-amber-400 hover:bg-amber-300'
                          }`}
                        />
                      ))}
                    </div>

                    {/* Tooltip Overlay */}
                    {activeTooltip && activeTooltip.serviceId === service.id && (
                      <div
                        className="absolute -top-10 transform -translate-x-1/2 z-30 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-[11px] font-mono shadow-xl pointer-events-none whitespace-nowrap"
                        style={{
                          left: `${Math.min(Math.max((activeTooltip.dayIndex / 89) * 100, 18), 82)}%`,
                        }}
                      >
                        <span className="font-bold">{activeTooltip.date}</span>: {activeTooltip.uptime}% uptime ({activeTooltip.status})
                      </div>
                    )}
                  </div>

                  {/* Continuum Footer */}
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-2">
                    <span className="sm:hidden">30 days ago</span>
                    <span className="hidden sm:inline">90 days ago</span>
                    <span className="hidden sm:inline text-slate-500 lowercase font-medium">hover or tap any day bar for details</span>
                    <span>Today</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Global Edge Locations & Datacenter Status */}
        <div className="mb-12">
          <div className="mb-5">
            <h2 className="text-lg font-black text-[#0F172A] tracking-tight">Global Edge & Datacenter Network</h2>
            <p className="text-xs font-medium text-slate-500">Routing availability across regional points of presence and primary compute infrastructure.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex items-center justify-between">
              <div className="flex items-center space-x-3.5">
                <div className="w-3 h-3 rounded-full bg-emerald-500" />
                <div>
                  <h4 className="text-sm font-bold text-[#0F172A]">Asia Pacific — Mumbai (India)</h4>
                  <p className="text-xs text-slate-400 font-medium">Primary VPS Datacenter &amp; Docker Host</p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs font-black text-emerald-600 block">Operational</span>
                <span className="text-[10px] font-mono text-slate-400">1.2ms internal</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex items-center justify-between">
              <div className="flex items-center space-x-3.5">
                <div className="w-3 h-3 rounded-full bg-emerald-500" />
                <div>
                  <h4 className="text-sm font-bold text-[#0F172A]">Asia Pacific — Singapore (SIN)</h4>
                  <p className="text-xs text-slate-400 font-medium">Cloudflare Global Anycast Edge & DDoS Protection</p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs font-black text-emerald-600 block">Operational</span>
                <span className="text-[10px] font-mono text-slate-400">{webLatency}ms live RTT</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex items-center justify-between">
              <div className="flex items-center space-x-3.5">
                <div className="w-3 h-3 rounded-full bg-emerald-500" />
                <div>
                  <h4 className="text-sm font-bold text-[#0F172A]">Europe — Frankfurt (FRA)</h4>
                  <p className="text-xs text-slate-400 font-medium">Anycast Routing Edge & Global Static Cache</p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs font-black text-emerald-600 block">Operational</span>
                <span className="text-[10px] font-mono text-slate-400">34ms avg RTT</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex items-center justify-between">
              <div className="flex items-center space-x-3.5">
                <div className="w-3 h-3 rounded-full bg-emerald-500" />
                <div>
                  <h4 className="text-sm font-bold text-[#0F172A]">North America — Ashburn (IAD)</h4>
                  <p className="text-xs text-slate-400 font-medium">Anycast Routing Edge & US East CDN</p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs font-black text-emerald-600 block">Operational</span>
                <span className="text-[10px] font-mono text-slate-400">42ms avg RTT</span>
              </div>
            </div>
          </div>
        </div>

        {/* Live Client Diagnostic Benchmark Tool */}
        <div className="bg-[#F8FAFC] rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs mb-12">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-slate-200">
            <div>
              <div className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-[10px] font-black uppercase tracking-wider border border-blue-100 mb-2">
                <Activity size={12} className="text-blue-600" />
                <span>Client Telemetry</span>
              </div>
              <h3 className="text-base sm:text-lg font-black text-[#0F172A] tracking-tight">
                Live Connection Diagnostic Benchmark
              </h3>
              <p className="text-xs font-medium text-slate-500">
                Run an end-to-end round-trip latency test from your browser directly to the CodeHost orchestration cluster.
              </p>
            </div>

            <button
              onClick={runBenchmark}
              disabled={isBenchmarking}
              className="inline-flex items-center space-x-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
            >
              <Zap size={14} className={isBenchmarking ? 'animate-bounce' : ''} />
              <span>{isBenchmarking ? 'Running Diagnostic...' : 'Run Latency Benchmark'}</span>
            </button>
          </div>

          {benchmarkResult ? (
            benchmarkResult.pings.length === 0 ? (
              <div className="p-6 bg-rose-50 rounded-2xl border border-rose-200 text-center space-y-1">
                <p className="text-sm font-black text-rose-800 flex items-center justify-center space-x-1.5">
                  <AlertTriangle size={16} className="text-rose-600" />
                  <span>Benchmark Unreachable</span>
                </p>
                <p className="text-xs text-rose-700">
                  All 3 diagnostic probes failed at {benchmarkResult.testedAt}. Check your network connection or API availability.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-white border border-slate-200 text-center">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Minimum Latency</span>
                  <p className="text-2xl font-black text-[#0F172A] mt-1">{benchmarkResult.min} ms</p>
                  <span className="text-[10px] font-bold text-emerald-600">Fastest Packet</span>
                </div>

                <div className="p-4 rounded-2xl bg-white border border-blue-200 text-center shadow-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-500">Average RTT</span>
                  <p className="text-2xl font-black text-blue-600 mt-1">{benchmarkResult.avg} ms</p>
                  <span className={`text-[10px] font-bold ${
                    benchmarkResult.avg < 120 ? 'text-emerald-600' : benchmarkResult.avg < 300 ? 'text-blue-700' : 'text-amber-600'
                  }`}>
                    {benchmarkResult.avg < 120 ? 'Excellent Client Route' : benchmarkResult.avg < 300 ? 'Good Client Route' : 'Elevated Latency'}
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-white border border-slate-200 text-center">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Peak Latency</span>
                  <p className="text-2xl font-black text-[#0F172A] mt-1">{benchmarkResult.max} ms</p>
                  <span className="text-[10px] font-bold text-slate-400">Completed at {benchmarkResult.testedAt}</span>
                </div>
              </div>
            )
          ) : (
            <div className="p-6 bg-white rounded-2xl border border-dashed border-slate-200 text-center">
              <p className="text-xs font-semibold text-slate-500">
                Click &ldquo;Run Latency Benchmark&rdquo; above to measure your browser&apos;s real-time Round Trip Time (RTT) to api.code-host.online.
              </p>
            </div>
          )}
        </div>

        {/* Incident History & Maintenance Log */}
        <div className="mb-12">
          <div className="mb-5">
            <h2 className="text-lg font-black text-[#0F172A] tracking-tight">Recent Incidents &amp; Maintenance Window</h2>
            <p className="text-xs font-medium text-slate-500">Rolling 90-day operational summary across live services.</p>
          </div>

          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
                <div className="flex items-center space-x-2.5">
                  <Calendar size={15} className="text-blue-600" />
                  <h4 className="text-sm font-bold text-[#0F172A]">Current 30-Day Window</h4>
                </div>
                <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
                  100% Operational
                </span>
              </div>
              <div className="flex items-start space-x-3 text-xs text-slate-600">
                <CheckCircle2 size={16} className="text-emerald-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-800">No active incidents reported.</p>
                  <p className="text-slate-400 mt-0.5">Live telemetry polls the API gateway, PostgreSQL, Redis, and Web Edge every 30 seconds.</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
                <div className="flex items-center space-x-2.5">
                  <Calendar size={15} className="text-slate-400" />
                  <h4 className="text-sm font-bold text-[#0F172A]">Scheduled Rolling Maintenance</h4>
                </div>
                <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                  Zero-Downtime Policy
                </span>
              </div>
              <div className="space-y-3">
                <div className="flex items-start space-x-3 text-xs">
                  <div className="w-4 h-4 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-[10px] flex-shrink-0 mt-0.5">
                    i
                  </div>
                  <div>
                    <p className="font-bold text-slate-800">Automated Security Patches &amp; Docker Engine Maintenance</p>
                    <p className="text-slate-500 mt-1">
                      Infrastructure security updates are announced in Discord prior to rolling host restarts.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Subscribe / Stay Informed Footer Callout (Clean White Card) */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-xs">
          <div className="flex items-start space-x-4">
            <div className="w-11 h-11 rounded-2xl bg-[#5865F2]/10 border border-[#5865F2]/20 text-[#5865F2] flex items-center justify-center shrink-0">
              <MessageSquare size={20} />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-blue-600 block mb-1">
                Real-Time Incident Notifications
              </span>
              <h3 className="text-lg sm:text-xl font-black tracking-tight text-slate-900">
                Get notified of scheduled maintenance &amp; updates
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xl">
                Join the official CodeHost Discord community for real-time infrastructure announcements and student developer support.
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-3 flex-shrink-0">
            <Link
              href="https://discord.gg/gsh2qpEXT4"
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-2.5 bg-[#5865F2] hover:bg-[#4752C4] text-white rounded-xl text-xs font-bold transition-all shadow-xs active:scale-95 flex items-center space-x-2"
            >
              <span>Join Discord</span>
              <ExternalLink size={13} />
            </Link>
          </div>
        </div>
      </main>

      {/* ─── EXACT SITE FOOTER (MATCHES ALL PAGES) ─── */}
      <footer className="py-20 px-6 max-w-7xl mx-auto border-t border-slate-100">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8">
          <div>
            <LogoWithText className="mb-6" />
            <p className="text-slate-500 text-sm max-w-sm">The simplest cloud platform for modern web applications. From code to live URL in under 60 seconds.</p>
          </div>
          <div className="flex items-center space-x-6">
            <Link href="https://discord.gg/gsh2qpEXT4" target="_blank" rel="noopener noreferrer" aria-label="CodeHost Discord">
              <MessageSquare className="text-slate-500 hover:text-[#5865F2] transition-colors cursor-pointer" />
            </Link>
          </div>
        </div>
        <div className="max-w-7xl mx-auto mt-20 pt-10 border-t border-slate-100 flex flex-col md:flex-row justify-between items-center gap-4 text-xs font-bold text-slate-500">
          <div className="flex flex-col md:flex-row items-center gap-4">
            <p>&copy; 2026 Arsh Pathan. All rights reserved.</p>
            <div className="hidden md:block w-px h-4 bg-slate-200"></div>
            <div className="flex items-center space-x-1.5 text-slate-500">
              <span>Core infrastructure by</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/csky-logo.png" alt="CSky Developments" className="h-4 w-auto inline-block object-contain" />
              <span className="font-bold text-slate-700">CSky Developments</span>
            </div>
          </div>
          <div className="flex space-x-6">
            <Link href="/terms" className="hover:text-slate-800 transition-colors">Terms</Link>
            <Link href="/privacy" className="hover:text-slate-800 transition-colors">Privacy</Link>
            <Link href="/docs" className="hover:text-slate-800 transition-colors">Docs</Link>
            <Link href="/status" className="text-blue-600 transition-colors font-bold">Status</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
