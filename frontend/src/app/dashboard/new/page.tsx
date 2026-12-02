"use client";

import { Suspense, useState, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { fetchApi, getErrorMessage, getErrorStatus, clearClientAuth } from '@/lib/api';
import { STARTER_TEMPLATES_MAP } from '@/lib/starter-templates';
import PanelLayout from '@/components/PanelLayout';
import CreditTopUpModal from '@/components/CreditTopUpModal';
import {
  Check,
  Code,
  Settings,
  Loader2,
  Cpu,
  HardDrive,
  Database,
  Layers,
  Zap,
  ArrowRight,
  Plus,
  Sparkles,
  AlertTriangle,
  Globe,
  FileCode2
} from 'lucide-react';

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

interface WizardUser {
  email: string;
  username: string;
  role: string;
  emailVerified?: boolean;
  serverLimit?: number;
  name?: string | null;
  avatarUrl?: string | null;
  provider?: string | null;
  tier?: string;
}

const RESERVED_SUBDOMAINS = new Set([
  'api', 'app', 'www', 'admin', 'dev', 'test', 'docs', 'mail', 'smtp', 'cdn',
  'static', 'assets', 'status', 'billing', 'dashboard', 'console', 'auth', 'login', 'signup'
]);

const PROJECT_NAME_REGEX = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

function getNameValidationError(raw: string): string | null {
  if (!raw) return null;
  if (raw.length < 3) return 'Must be at least 3 characters.';
  if (raw.length > 50) return 'Must be 50 characters or fewer.';
  if (!PROJECT_NAME_REGEX.test(raw)) {
    return 'Use lowercase letters, numbers, and hyphens (cannot start or end with "-").';
  }
  if (RESERVED_SUBDOMAINS.has(raw)) {
    return `"${raw}" is a reserved platform subdomain.`;
  }
  return null;
}

function NewProjectContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTemplateParam = searchParams.get('template') || '';
  const validInitialTemplate = STARTER_TEMPLATES_MAP[initialTemplateParam] ? initialTemplateParam : null;

  const [step, setStep] = useState(1);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(() => validInitialTemplate);
  const [name, setName] = useState(() => (validInitialTemplate ? `${validInitialTemplate}-starter` : ''));
  const [tier, setTier] = useState('free');
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');
  const [user, setUser] = useState<WizardUser | null>(null);
  const [tiers, setTiers] = useState<TierInfo[]>([]);
  const [tiersLoading, setTiersLoading] = useState(true);
  const [projectCount, setProjectCount] = useState<number>(0);
  const [walletBalance, setWalletBalance] = useState(0);
  const [unlockingSlot, setUnlockingSlot] = useState(false);
  const [isTopUpOpen, setIsTopUpOpen] = useState(false);
  const [topUpCredits, setTopUpCredits] = useState<number | undefined>(undefined);

  const selectedTemplate = selectedTemplateId ? STARTER_TEMPLATES_MAP[selectedTemplateId] ?? null : null;

  useEffect(() => {
    Promise.all([
      fetchApi('/auth/me'),
      fetchApi('/billing/tiers'),
      fetchApi('/billing/wallet'),
      fetchApi('/projects').catch(() => ({ projects: [] })),
    ])
      .then(([authRes, tierRes, walletRes, projRes]) => {
        setUser(authRes.user);
        setTiers(tierRes.tiers || []);
        setWalletBalance(walletRes.wallet?.balance ?? 0);
        setProjectCount(Array.isArray(projRes?.projects) ? projRes.projects.length : 0);
      })
      .catch((err: unknown) => {
        const status = getErrorStatus(err);
        if (status === 401 || status === 403 || status === 404) {
          clearClientAuth();
          router.replace('/login');
        }
      })
      .finally(() => {
        setTiersLoading(false);
      });
  }, [router]);

  const formatBytes = (bytes: number) => {
    if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(0)}GB`;
    return `${(bytes / (1024 * 1024)).toFixed(0)}MB`;
  };

  const nameError = useMemo(() => getNameValidationError(name), [name]);
  const isNameValid = name.length >= 3 && nameError === null;
  const serverLimit = user?.serverLimit || 1;
  const isLimitReached = Boolean(user && projectCount >= serverLimit);
  const selectedTier = tiers.find(t => t.id === tier);

  const handleUnlockSlot = async () => {
    setError('');
    if (walletBalance < 25) {
      setTopUpCredits(50);
      setIsTopUpOpen(true);
      return;
    }
    setUnlockingSlot(true);
    try {
      const data = await fetchApi('/billing/unlock-slot', { method: 'POST' });
      if (typeof data?.balance === 'number') setWalletBalance(data.balance);
      if (typeof data?.serverLimit === 'number' && user) {
        setUser({ ...user, serverLimit: data.serverLimit });
      }
    } catch (err: unknown) {
      if (getErrorStatus(err) === 402) {
        setTopUpCredits(50);
        setIsTopUpOpen(true);
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      setUnlockingSlot(false);
    }
  };

  const handleCreate = async (overrideTier?: string | React.MouseEvent) => {
    if (user && user.emailVerified === false) {
      setError('Please verify your email address before creating and deploying a project.');
      return;
    }
    if (!isNameValid || isLimitReached) {
      setError(nameError || 'Please resolve the project name or server limit first.');
      return;
    }

    setLoading(true);
    setError('');
    setStatusMessage('Creating project...');

    const targetTier = typeof overrideTier === 'string' ? overrideTier : (tier || 'free');

    try {
      const data = await fetchApi('/projects', {
        method: 'POST',
        body: JSON.stringify({ name: name.toLowerCase(), tier: targetTier }),
      });

      const projectId = data.project.id as string;
      let deployFailed = false;

      if (selectedTemplate) {
        setStatusMessage(`Provisioning ${selectedTemplate.name} files...`);
        await Promise.all(
          selectedTemplate.files.map((file) =>
            fetchApi(`/files/${projectId}`, {
              method: 'POST',
              body: JSON.stringify({ filePath: file.path, content: file.content }),
            })
          )
        );
        setStatusMessage('Queueing initial deployment...');
        try {
          await fetchApi(`/files/${projectId}/deploy`, { method: 'POST' });
        } catch {
          deployFailed = true;
        }
      }

      router.push(deployFailed ? `/dashboard/project/${projectId}?deployWarning=1` : `/dashboard/project/${projectId}`);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
      setLoading(false);
      setStatusMessage('');
    }
  };

  const selectTemplate = (tplId: string | null) => {
    setSelectedTemplateId(tplId);
    if (!name.trim() || Object.keys(STARTER_TEMPLATES_MAP).some((id) => name === `${id}-starter` || name.startsWith(`${id}-app-`))) {
      if (tplId) {
        const suffix = Math.floor(100 + Math.random() * 900);
        setName(`${tplId}-app-${suffix}`);
      } else {
        setName('');
      }
    }
  };

  return (
    <PanelLayout
      user={user}
      projectName="New Project"
      walletBalance={walletBalance}
      onBalanceUpdate={(newBal) => setWalletBalance(newBal)}
    >
      <div className="max-w-4xl mx-auto py-4 sm:py-6 space-y-6">
        {user && user.emailVerified === false && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-amber-900">Email verification required</p>
              <p className="text-xs text-amber-700 mt-0.5">
                Please verify your email address before deploying your server. Check your inbox or return to the dashboard to resend the link.
              </p>
            </div>
          </div>
        )}

        {isLimitReached && (
          <div className="rounded-2xl bg-white border border-amber-300 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start space-x-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={18} />
              </div>
              <div>
                <p className="text-sm font-black text-slate-900">
                  Project slot limit reached ({projectCount} / {serverLimit})
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Unlock an extra permanent project slot for 25 credits, or delete an unused app from your dashboard.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleUnlockSlot}
                disabled={unlockingSlot}
                className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                {unlockingSlot ? 'Unlocking...' : 'Unlock +1 Slot (25 cr)'}
              </button>
              <button
                type="button"
                onClick={() => { setTopUpCredits(50); setIsTopUpOpen(true); }}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Buy Credits
              </button>
            </div>
          </div>
        )}

        {/* Honest 2-Step Stepper */}
        <nav aria-label="Progress" className="pb-2">
          <ol role="list" className="flex items-center justify-center gap-4 sm:gap-8">
            {[
              { id: 1, label: 'Project & Starter', icon: Settings },
              { id: 2, label: 'Plan & Resources', icon: Layers },
            ].map((s, idx) => {
              const clickable = s.id === 1 && step === 2 && !loading;
              return (
                <li key={s.id} className="flex items-center">
                  <button
                    type="button"
                    disabled={!clickable}
                    onClick={() => clickable && setStep(1)}
                    className={`flex items-center space-x-2.5 transition-all ${
                      step >= s.id ? 'opacity-100' : 'opacity-45'
                    } ${clickable ? 'cursor-pointer hover:opacity-80' : 'cursor-default'}`}
                  >
                    <span className={`flex h-9 w-9 items-center justify-center rounded-xl shadow-xs transition-all ${
                      step === s.id ? 'bg-[#2563EB] text-white' :
                      step > s.id ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-500'
                    }`}>
                      {step > s.id ? <Check size={18} /> : <s.icon size={17} />}
                    </span>
                    <span className={`text-xs sm:text-sm font-black tracking-tight ${step >= s.id ? 'text-slate-900' : 'text-slate-400'}`}>
                      {s.label}
                    </span>
                  </button>
                  {idx === 0 && <div className="ml-4 sm:ml-8 w-8 sm:w-16 h-px bg-slate-200" />}
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Step 1: Name & Starter */}
        {step === 1 && (
          <div className="bg-white rounded-3xl shadow-xs border border-slate-200/90 p-5 sm:p-8 lg:p-10 space-y-8">
            <div className="text-center max-w-lg mx-auto">
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Create a New Project</h2>
              <p className="mt-2 text-sm text-slate-500 font-medium">
                Pick a subdomain and optionally start from a pre-configured student starter template.
              </p>
            </div>

            {error && (
              <div className="p-4 bg-rose-50 text-rose-700 rounded-2xl text-xs font-bold border border-rose-200 max-w-2xl mx-auto">
                {error}
              </div>
            )}

            {/* Project Name Input */}
            <div className="max-w-2xl mx-auto space-y-2.5">
              <label htmlFor="project-name-input" className="block text-xs font-black uppercase tracking-widest text-slate-500 px-1">
                Project Name / Subdomain
              </label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-[#2563EB] transition-colors">
                  <Code size={18} />
                </div>
                <input
                  id="project-name-input"
                  type="text"
                  maxLength={50}
                  value={name}
                  onChange={(e) => setName(e.target.value.replace(/[^a-zA-Z0-9-]/g, '').toLowerCase())}
                  className={`block w-full rounded-2xl border-2 py-3.5 pl-11 pr-4 text-slate-900 font-bold focus:ring-0 transition-all outline-none bg-slate-50/70 focus:bg-white text-base sm:text-lg ${
                    nameError
                      ? 'border-rose-300 focus:border-rose-500'
                      : isNameValid
                        ? 'border-emerald-300 focus:border-[#2563EB]'
                        : 'border-slate-200 focus:border-[#2563EB]'
                  }`}
                  placeholder="my-cool-app"
                />
              </div>
              {nameError ? (
                <p className="text-xs font-semibold text-rose-600 px-1">{nameError}</p>
              ) : isNameValid ? (
                <div className="px-3.5 py-2.5 bg-blue-50/60 rounded-xl border border-blue-100 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center space-x-1.5 text-slate-600 font-medium truncate">
                    <Globe size={13} className="text-[#2563EB] shrink-0" />
                    <span className="font-mono font-bold text-slate-900 truncate">https://{name}.code-host.online</span>
                  </span>
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full shrink-0">
                    Valid
                  </span>
                </div>
              ) : (
                <p className="text-xs text-slate-400 px-1">
                  3–50 lowercase letters, numbers, or hyphens. Free automatic HTTPS included.
                </p>
              )}
            </div>

            {/* Starter Picker Grid */}
            <div className="max-w-2xl mx-auto space-y-3">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-black uppercase tracking-widest text-slate-500">
                  Choose Starting Point
                </span>
                <span className="text-[11px] font-medium text-slate-400">
                  {selectedTemplate ? `${selectedTemplate.files.length} starter files` : 'Upload ZIP / GitHub after'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Blank Project Card */}
                <button
                  type="button"
                  onClick={() => selectTemplate(null)}
                  className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between ${
                    selectedTemplateId === null
                      ? 'border-[#2563EB] bg-blue-50/40 shadow-xs'
                      : 'border-slate-200/80 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                        Empty Workspace
                      </span>
                      {selectedTemplateId === null && (
                        <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center">
                          <Check size={12} />
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-black text-slate-900">Blank Project</h3>
                    <p className="text-xs text-slate-500 mt-1">Upload a ZIP, connect GitHub, or push via MCP after creation.</p>
                  </div>
                </button>

                {/* Starter Templates */}
                {Object.values(STARTER_TEMPLATES_MAP).map((tpl) => {
                  const active = selectedTemplateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => selectTemplate(tpl.id)}
                      className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between ${
                        active
                          ? 'border-[#2563EB] bg-blue-50/40 shadow-xs'
                          : 'border-slate-200/80 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100 inline-flex items-center space-x-1">
                            <Sparkles size={10} />
                            <span>{tpl.tag}</span>
                          </span>
                          <span className="flex items-center space-x-1.5">
                            <span className="text-[10px] font-mono text-slate-400 inline-flex items-center space-x-0.5">
                              <FileCode2 size={10} />
                              <span>{tpl.files.length}</span>
                            </span>
                            {active && (
                              <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center">
                                <Check size={12} />
                              </span>
                            )}
                          </span>
                        </div>
                        <h3 className="text-sm font-black text-slate-900">{tpl.name}</h3>
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{tpl.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="max-w-md mx-auto space-y-3 pt-2">
              <button
                type="button"
                onClick={() => handleCreate('free')}
                disabled={loading || !isNameValid || isLimitReached}
                className="w-full rounded-2xl bg-[#2563EB] hover:bg-blue-700 text-white px-6 py-4 text-sm font-black uppercase tracking-wider shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center space-x-2 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="animate-spin" size={18} />
                    <span>{statusMessage || 'Deploying Project...'}</span>
                  </>
                ) : (
                  <>
                    <Zap size={17} className="fill-current text-white" />
                    <span>{selectedTemplate ? `Deploy ${selectedTemplate.tag} (Free)` : 'Create Free Project'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => { setError(''); setStep(2); }}
                disabled={loading || !isNameValid || isLimitReached}
                className="w-full rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-6 py-3.5 text-xs font-black uppercase tracking-wider disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center space-x-2 cursor-pointer"
              >
                <span>Customize Plan &amp; 24/7 Uptime</span>
                <ArrowRight size={14} />
              </button>

              <p className="text-[11px] text-center text-slate-400 font-medium">
                Free tier includes 128MB RAM, 0.5 vCPU, and free HTTPS (sleeps after 30m idle).
              </p>
            </div>
          </div>
        )}

        {/* Step 2: Tier Selection */}
        {step === 2 && (
          <div className="bg-white rounded-3xl shadow-xs border border-slate-200/90 p-5 sm:p-8 lg:p-10">
            <div className="text-center mb-6">
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Choose a Plan</h2>
              <p className="mt-2 text-sm text-slate-500 font-medium">
                Wallet balance: <span className="font-black text-slate-900">{walletBalance} credits</span>
              </p>
            </div>

            {/* Project Summary Bar */}
            <div className="max-w-2xl mx-auto mb-8 px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center space-x-2 font-mono font-bold text-slate-800">
                <Globe size={14} className="text-[#2563EB]" />
                <span>{name}.code-host.online</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 font-bold text-slate-600">
                {selectedTemplate ? selectedTemplate.name : 'Blank Project'}
              </span>
            </div>

            {error && (
              <div className="p-4 bg-rose-50 text-rose-700 rounded-2xl text-xs font-bold border border-rose-200 mb-6">
                {error}
              </div>
            )}

            {tiersLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8 animate-pulse">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-56 rounded-2xl bg-slate-100 border border-slate-200" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                {tiers.map((t) => {
                  const isSelected = tier === t.id;
                  const canAfford = t.creditsPerMonth === 0 || walletBalance >= t.creditsPerMonth;
                  return (
                    <div
                      key={t.id}
                      className={`relative rounded-2xl border-2 text-left transition-all flex flex-col justify-between ${
                        isSelected
                          ? 'border-[#2563EB] bg-blue-50/40 shadow-md shadow-blue-500/10'
                          : 'border-slate-200/80 hover:border-slate-300 bg-white'
                      } ${!canAfford ? 'opacity-80' : ''}`}
                    >
                      <button
                        type="button"
                        onClick={() => setTier(t.id)}
                        className="w-full p-5 text-left cursor-pointer rounded-2xl focus:outline-none"
                      >
                        {isSelected && (
                          <div className="absolute top-3 right-3 w-6 h-6 bg-[#2563EB] rounded-full flex items-center justify-center">
                            <Check size={14} className="text-white" />
                          </div>
                        )}
                        <h3 className="text-lg font-black text-slate-900 mb-0.5">{t.label}</h3>
                        <p className="text-[11px] font-medium text-slate-500 mb-3">
                          {t.creditsPerMonth === 0 ? 'Sleeps after 30m idle' : '24/7 always-on + custom domain'}
                        </p>
                        <div className="text-2xl font-black text-slate-900 mb-4">
                          {t.creditsPerMonth === 0 ? (
                            <span className="text-emerald-600">Free</span>
                          ) : (
                            <>
                              {t.creditsPerMonth} <span className="text-xs font-bold text-slate-400">cr/mo</span>
                            </>
                          )}
                        </div>
                        <div className="space-y-2 text-xs text-slate-600">
                          <div className="flex items-center space-x-2">
                            <HardDrive size={12} className="text-blue-500 shrink-0" />
                            <span>{formatBytes(t.memory)} RAM</span>
                          </div>
                          <div className="flex items-center space-x-2">
                            <Cpu size={12} className="text-indigo-500 shrink-0" />
                            <span>{t.cpus} {t.cpus === 1 ? 'vCPU' : 'vCPUs'}</span>
                          </div>
                          <div className="flex items-center space-x-2">
                            <Database size={12} className="text-emerald-500 shrink-0" />
                            <span>{formatBytes(t.storage)} NVMe</span>
                          </div>
                          <div className="flex items-center space-x-2">
                            <Layers size={12} className="text-amber-500 shrink-0" />
                            <span>Up to {t.maxProjects} project{t.maxProjects > 1 ? 's' : ''}</span>
                          </div>
                        </div>
                        {t.priceInr > 0 && (
                          <p className="mt-3 text-[10px] font-bold text-slate-400">≈ ₹{t.priceInr}/month</p>
                        )}
                      </button>
                      {!canAfford && t.creditsPerMonth > 0 && (
                        <div className="mx-5 mb-4 pt-2 border-t border-slate-100 flex items-center justify-between">
                          <span className="text-[10px] font-bold text-rose-600">Low balance</span>
                          <button
                            type="button"
                            onClick={() => {
                              setTopUpCredits(t.creditsPerMonth - walletBalance);
                              setIsTopUpOpen(true);
                            }}
                            className="inline-flex items-center space-x-1 text-[10px] font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-0.5 rounded-lg hover:bg-blue-100 transition-colors cursor-pointer"
                          >
                            <Plus size={10} />
                            <span>Top Up</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {selectedTier && selectedTier.creditsPerMonth > 0 && walletBalance < selectedTier.creditsPerMonth && (
              <div className="max-w-lg mx-auto mb-6 p-4 bg-amber-50 rounded-2xl border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-amber-900">Insufficient credits for {selectedTier.label} tier</p>
                  <p className="text-amber-700 font-medium mt-0.5">
                    Requires {selectedTier.creditsPerMonth} credits/mo. You need {selectedTier.creditsPerMonth - walletBalance} more credits.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTopUpCredits(selectedTier.creditsPerMonth - walletBalance);
                    setIsTopUpOpen(true);
                  }}
                  className="px-3.5 py-2 bg-[#2563EB] hover:bg-blue-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  Top Up Credits
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex-1 rounded-2xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-bold text-slate-600 hover:bg-slate-50 transition-all cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => handleCreate()}
                disabled={loading || isLimitReached || (selectedTier && selectedTier.creditsPerMonth > 0 && walletBalance < selectedTier.creditsPerMonth)}
                className="flex-1 rounded-2xl bg-[#2563EB] px-6 py-3.5 text-sm font-black uppercase tracking-wider text-white shadow-sm hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center space-x-2 cursor-pointer"
              >
                {loading ? <Loader2 className="animate-spin" size={18} /> : <span>Create Project</span>}
              </button>
            </div>
          </div>
        )}
      </div>

      <CreditTopUpModal
        isOpen={isTopUpOpen}
        onClose={() => setIsTopUpOpen(false)}
        onSuccess={(newBal) => setWalletBalance(newBal)}
        initialCredits={topUpCredits}
      />
    </PanelLayout>
  );
}

export default function NewProject() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        </div>
      }
    >
      <NewProjectContent />
    </Suspense>
  );
}
