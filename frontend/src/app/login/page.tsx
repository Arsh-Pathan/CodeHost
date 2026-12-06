"use client";

import { Suspense, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { fetchApi, getErrorMessage, notifyAuthStateChanged } from '@/lib/api';
import { sanitizeRedirectPath } from '@/lib/utils';
import OAuthButtons from '@/components/oauth-buttons';
import { LogoWithText } from '@/components/Logo';
import { Loader2, ArrowLeft, Eye, EyeOff, CheckCircle2 } from 'lucide-react';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const verified = searchParams.get('verified') === 'true';
  const oauthError = searchParams.get('error');
  const templateParam = searchParams.get('template') || '';
  const refParam = searchParams.get('ref') || '';
  const safeRedirectParam = sanitizeRedirectPath(searchParams.get('redirect'));
  const resetTokenParam = searchParams.get('reset') || '';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(oauthError ? 'OAuth sign-in failed. Please try again.' : '');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<'login' | 'forgot' | 'reset'>(resetTokenParam ? 'reset' : 'login');
  const [forgotEmail, setForgotEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const nextDestination = templateParam
    ? `/dashboard/new?template=${encodeURIComponent(templateParam)}`
    : safeRedirectParam || '/dashboard';

  useEffect(() => {
    if (resetTokenParam) return;
    if (typeof window !== 'undefined' && localStorage.getItem('token')) {
      router.replace(nextDestination);
    }
  }, [router, nextDestination, resetTokenParam]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');

    try {
      const data = await fetchApi('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });

      localStorage.setItem('token', data.accessToken);
      localStorage.setItem('refreshToken', data.refreshToken);
      notifyAuthStateChanged();
      router.replace(nextDestination);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await fetchApi('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      setNotice(res.message || 'If an account exists for that email address, a password reset link has been sent.');
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await fetchApi('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetTokenParam, newPassword }),
      });
      setNotice(res.message || 'Password reset successfully. Please sign in.');
      setNewPassword('');
      setConfirmPassword('');
      setMode('login');
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/login');
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const signupQuery = new URLSearchParams();
  if (templateParam) signupQuery.set('template', templateParam);
  if (safeRedirectParam) signupQuery.set('redirect', safeRedirectParam);
  if (refParam) signupQuery.set('ref', refParam);
  const signupHref = signupQuery.toString() ? `/signup?${signupQuery.toString()}` : '/signup';

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] px-4 pt-24 pb-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-4xl bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="hidden lg:flex lg:col-span-5 bg-slate-50/80 border-r border-slate-200/80 p-8 flex-col justify-between">
          <div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[10px] font-mono font-bold uppercase tracking-wider text-[#0052FF]">
              CodeHost Cloud
            </span>
            <h3 className="text-xl font-black text-[#0A0B0F] tracking-tight mt-4">
              Ship code without server setup.
            </h3>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              Push GitHub repos, upload ZIPs, or deploy directly using Claude, Cursor, and Antigravity MCP.
            </p>
          </div>

          <div className="my-4 flex items-center justify-center">
            <Image
              src="/illustrations/launch-first-server.png"
              alt="Deploy applications cleanly on CodeHost"
              width={420}
              height={315}
              className="w-full max-w-[270px] h-auto object-contain mix-blend-multiply"
            />
          </div>

          <ul className="space-y-2 text-xs font-medium text-slate-600">
            <li className="flex items-center space-x-2">
              <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
              <span>Automatic Let&apos;s Encrypt HTTPS</span>
            </li>
            <li className="flex items-center space-x-2">
              <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
              <span>7-day renewable free hosting</span>
            </li>
            <li className="flex items-center space-x-2">
              <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
              <span>20+ auto-detected runtimes</span>
            </li>
          </ul>
        </div>

        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 space-y-7">
        <div>
          <div className="flex justify-center mb-5">
            <LogoWithText />
          </div>
          <h2 className="text-center text-3xl font-black tracking-tight text-slate-900">
            {mode === 'forgot'
              ? 'Reset your password'
              : mode === 'reset'
                ? 'Choose a new password'
                : 'Sign in to your account'}
          </h2>
          {mode === 'login' && (
            <p className="mt-2 text-center text-sm text-slate-500 font-medium">
              Or{' '}
              <Link
                href={signupHref}
                className="font-bold text-[#0052FF] hover:text-blue-500"
              >
                create a new account
              </Link>
            </p>
          )}
        </div>

        {safeRedirectParam?.includes('mcpPrompt=1') && (
          <div className="p-3.5 bg-blue-50 text-blue-800 rounded-xl text-xs text-center border border-blue-200 font-semibold">
            Sign in or create a free account &mdash; your configured AI prompt and 90-day MCP token will open right away on the dashboard.
          </div>
        )}

        {verified && (
          <div className="p-3 bg-emerald-50 text-emerald-700 rounded-xl text-sm text-center border border-emerald-200 font-medium">
            Email verified! You can now access all features.
          </div>
        )}

        {notice && (
          <div className="p-3 bg-emerald-50 text-emerald-700 rounded-xl text-sm text-center border border-emerald-200 font-medium">
            {notice}
          </div>
        )}

        {error && (
          <div className="p-3.5 bg-red-50 text-red-600 rounded-xl text-sm text-center border border-red-200 font-medium">
            {error}
          </div>
        )}

        {mode === 'login' && (
          <>
            <OAuthButtons referralCode={refParam || undefined} />

            <form className="space-y-5" onSubmit={handleSubmit}>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Email or Username</label>
                <input
                  type="text"
                  required
                  className="block w-full rounded-xl border border-slate-200 py-2.5 px-3.5 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 sm:text-sm"
                  placeholder="you@example.com or username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError('');
                      setNotice('');
                    }}
                    className="text-xs font-semibold text-[#0052FF] hover:text-blue-500 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    className="block w-full rounded-xl border border-slate-200 py-2.5 pl-3.5 pr-10 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 sm:text-sm"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <button
                  type="submit"
                  disabled={loading}
                  className="group relative flex w-full items-center justify-center gap-2 rounded-xl bg-[#0052FF] hover:bg-blue-700 px-4 py-3 text-sm font-bold text-white shadow-xs disabled:opacity-50 transition cursor-pointer"
                >
                  {loading && <Loader2 size={16} className="animate-spin" />}
                  <span>{loading ? 'Signing in...' : 'Sign in'}</span>
                </button>
              </div>
            </form>
          </>
        )}

        {mode === 'forgot' && (
          <form className="space-y-5" onSubmit={handleForgotSubmit}>
            <p className="text-sm text-slate-600">
              Enter your registered email address and we will send you a 1-hour password reset link.
            </p>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Email address</label>
              <input
                type="email"
                required
                className="block w-full rounded-xl border border-slate-200 py-2.5 px-3.5 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 sm:text-sm"
                placeholder="you@example.com"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0052FF] hover:bg-blue-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50 transition cursor-pointer"
            >
              {loading && <Loader2 size={16} className="animate-spin" />}
              <span>{loading ? 'Sending reset link...' : 'Send reset link'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setNotice('');
              }}
              className="flex items-center justify-center gap-1.5 w-full text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Back to sign in</span>
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form className="space-y-5" onSubmit={handleResetSubmit}>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">New Password</label>
              <div className="relative">
                <input
                  type={showNewPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={128}
                  className="block w-full rounded-xl border border-slate-200 py-2.5 pl-3.5 pr-10 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 sm:text-sm"
                  placeholder="Min. 6 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                >
                  {showNewPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Confirm New Password</label>
              <div className="relative">
                <input
                  type={showConfirmPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={128}
                  className="block w-full rounded-xl border border-slate-200 py-2.5 pl-3.5 pr-10 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 sm:text-sm"
                  placeholder="Repeat new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                >
                  {showConfirmPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0052FF] hover:bg-blue-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50 transition cursor-pointer"
            >
              {loading && <Loader2 size={16} className="animate-spin" />}
              <span>{loading ? 'Resetting password...' : 'Update Password'}</span>
            </button>
          </form>
        )}
        </div>
      </div>
    </div>
  );
}

export default function Login() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="h-10 w-10 animate-spin text-blue-600" />
      </div>
    }>
      <LoginForm />
    </Suspense>
  );
}
