"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { fetchApi, getErrorMessage, getErrorStatus, clearClientAuth } from '@/lib/api';
import PanelLayout from '@/components/PanelLayout';
import { 
  User, 
  Mail, 
  Server, 
  Shield, 
  Key, 
  Github, 
  Award,
  ExternalLink,
  Copy,
  Check,
  Sparkles,
  Calendar,
  Eye,
  EyeOff,
  AlertCircle,
  X
} from 'lucide-react';
import UserAvatar, { GoogleIcon } from '@/components/UserAvatar';
import McpSetupCard from '@/components/McpSetupCard';

interface ProfileUser {
  id: string;
  email: string;
  username: string;
  name?: string | null;
  avatarUrl?: string | null;
  provider?: string | null;
  role: string;
  tier?: string;
  serverLimit?: number;
  emailVerified?: boolean;
  createdAt?: string;
}

interface CertificateSummary {
  id: string;
  certNumber?: string;
  certUrl?: string;
  issuedAt?: string;
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<ProfileUser | null>(null);
  const [loading, setLoading] = useState(true);

  const [certStatus, setCertStatus] = useState<{
    claimed: boolean;
    eligible: boolean;
    certificate: CertificateSummary | null;
    qualifyingProject?: string | null;
  } | null>(null);
  const [claimingCert, setClaimingCert] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);
  const [copiedCertLink, setCopiedCertLink] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);
  const [verifySent, setVerifySent] = useState(false);

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    Promise.all([
      fetchApi('/auth/me'),
      fetchApi('/certificates/my-status').catch(() => null),
    ])
      .then(([authRes, certRes]) => {
        setUser(authRes.user);
        if (certRes) {
          setCertStatus(certRes);
        }
      })
      .catch((err: unknown) => {
        const status = getErrorStatus(err);
        if (status === 401 || status === 403 || status === 404) {
          clearClientAuth();
          router.replace('/login');
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMessage(null);
    if (newPassword.length < 6) {
      setPasswordMessage({ type: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    setPasswordLoading(true);
    try {
      const res = await fetchApi('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.accessToken && res.refreshToken) {
        localStorage.setItem('token', res.accessToken);
        localStorage.setItem('refreshToken', res.refreshToken);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage({ type: 'success', text: res.message || 'Password updated successfully.' });
    } catch (err: unknown) {
      setPasswordMessage({ type: 'error', text: getErrorMessage(err, 'Failed to change password.') });
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleClaimCertificate = async () => {
    setClaimingCert(true);
    setCertError(null);
    try {
      const res = await fetchApi('/certificates/claim', { method: 'POST' });
      if (res.success && res.certificate) {
        setCertStatus({
          claimed: true,
          eligible: true,
          certificate: res.certificate,
        });
        window.open(res.certificate.certUrl || `/certificate/${res.certificate.id}`, '_blank');
      }
    } catch (err: unknown) {
      setCertError(getErrorMessage(err, 'Failed to claim certificate'));
    } finally {
      setClaimingCert(false);
    }
  };

  const handleResendVerify = async () => {
    setResendingVerify(true);
    setCertError(null);
    try {
      await fetchApi('/auth/resend-verification', { method: 'POST' });
      setVerifySent(true);
    } catch (err: unknown) {
      setCertError(getErrorMessage(err, 'Failed to resend verification email.'));
    } finally {
      setResendingVerify(false);
    }
  };

  const handleCopyCertLink = () => {
    if (!certStatus?.certificate) return;
    const url = certStatus.certificate.certUrl || `https://code-host.online/certificate/${certStatus.certificate.id}`;
    navigator.clipboard.writeText(url);
    setCopiedCertLink(true);
    setTimeout(() => setCopiedCertLink(false), 2000);
  };

  if (loading) {
    return (
      <PanelLayout user={user} projectName="Profile">
        <div className="max-w-4xl mx-auto space-y-6 animate-pulse">
          <div className="h-40 bg-white rounded-3xl border border-slate-200" />
          <div className="h-44 bg-white rounded-3xl border border-slate-200" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="h-72 bg-white rounded-3xl border border-slate-200" />
            <div className="h-72 bg-white rounded-3xl border border-slate-200" />
          </div>
        </div>
      </PanelLayout>
    );
  }

  const isGoogleConnected = user?.provider === 'google' || user?.avatarUrl?.includes('googleusercontent.com');
  const isGithubConnected = user?.provider === 'github';

  return (
    <PanelLayout user={user} projectName="Profile">
      <div className="max-w-4xl mx-auto space-y-8">
        {certError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-bold flex items-center justify-between gap-3">
            <span className="flex items-center space-x-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{certError}</span>
            </span>
            <button type="button" onClick={() => setCertError(null)} className="text-rose-400 hover:text-rose-700 cursor-pointer">
              <X size={16} />
            </button>
          </div>
        )}
        
        {/* Profile Header & Avatar */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs flex flex-col md:flex-row items-center md:items-start gap-6 sm:gap-8 relative overflow-hidden">
          {/* Avatar Display Frame */}
          <div className="flex flex-col items-center shrink-0">
            <UserAvatar user={user} size="xl" />
          </div>

          <div className="flex-1 text-center md:text-left space-y-2 w-full">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900">{user?.name || user?.username}</h1>
            <p className="text-slate-500 font-medium text-sm">@{user?.username}</p>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 pt-1">
              <span className="px-3 py-1 bg-slate-100 text-slate-600 text-[10px] font-black uppercase tracking-widest rounded-full flex items-center">
                <Shield size={12} className="mr-1.5" />
                {user?.role}
              </span>
              {user?.emailVerified ? (
                <span className="px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black uppercase tracking-widest rounded-full flex items-center">
                  Email Verified
                </span>
              ) : (
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-black uppercase tracking-widest rounded-full">
                  <span>Email Unverified</span>
                  <button
                    type="button"
                    onClick={handleResendVerify}
                    disabled={resendingVerify || verifySent}
                    className="underline hover:no-underline text-blue-700 cursor-pointer disabled:opacity-60"
                  >
                    {verifySent ? 'Sent!' : resendingVerify ? 'Sending...' : 'Resend'}
                  </button>
                </div>
              )}
              {user?.tier && (
                <span className="px-3 py-1 bg-blue-50 text-blue-600 text-[10px] font-black uppercase tracking-widest rounded-full border border-blue-100">
                  {user.tier} Tier
                </span>
              )}
              {isGoogleConnected && (
                <span className="px-3 py-1 bg-white border border-slate-200 text-slate-700 text-[10px] font-black uppercase tracking-widest rounded-full flex items-center gap-1.5 shadow-2xs">
                  <GoogleIcon className="w-3 h-3" />
                  <span>Google Account</span>
                </span>
              )}
              {isGithubConnected && (
                <span className="px-3 py-1 bg-white border border-slate-200 text-slate-700 text-[10px] font-black uppercase tracking-widest rounded-full flex items-center gap-1.5 shadow-2xs">
                  <Github size={12} />
                  <span>GitHub Account</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Official Student Cloud Deployment Certificate Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
                <Award size={24} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-black text-slate-900">Student Cloud Deployment Certificate</h2>
                  {certStatus?.claimed && (
                    <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black uppercase tracking-wider rounded-full">
                      Issued &amp; Verified
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Official tamper-proof credential for your student developer portfolio &amp; LinkedIn.
                </p>
              </div>
            </div>

            {certStatus?.claimed && certStatus?.certificate?.certNumber && (
              <span className="font-mono text-xs font-black px-3 py-1 bg-slate-100 text-slate-800 rounded-xl border border-slate-200 self-start sm:self-auto">
                {certStatus.certificate.certNumber}
              </span>
            )}
          </div>

          <div className="pt-6">
            {certStatus?.claimed ? (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-slate-50 p-5 rounded-2xl border border-slate-200">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-700">
                    Credential: <span className="text-[#0052FF]">Certified Cloud Deployer</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Issued to <strong>{user?.name || user?.username}</strong> • Verified on CodeHost Cloud Infrastructure.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={handleCopyCertLink}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition cursor-pointer"
                  >
                    {copiedCertLink ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                    <span>{copiedCertLink ? 'Copied Link' : 'Copy Link'}</span>
                  </button>

                  <Link
                    href={`/certificate/${certStatus.certificate?.id || ''}`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#0052FF] hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition shadow-xs cursor-pointer active:scale-[0.98]"
                  >
                    <span>View Certificate</span>
                    <ExternalLink size={14} />
                  </Link>
                </div>
              </div>
            ) : certStatus?.eligible ? (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-emerald-50/60 p-5 rounded-2xl border border-emerald-200">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                    <Sparkles size={14} className="text-emerald-600" />
                    <span>Certificate Unlocked &amp; Ready to Claim!</span>
                  </div>
                  <p className="text-xs text-emerald-800/80">
                    You deployed on CodeHost! Claim your official verified certificate with a scannable QR code and add it to your LinkedIn profile.
                  </p>
                </div>

                <button
                  onClick={handleClaimCertificate}
                  disabled={claimingCert}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#0052FF] hover:bg-blue-700 text-white text-xs font-black uppercase tracking-wider rounded-xl transition shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Award size={16} />
                  <span>{claimingCert ? 'Generating...' : 'Claim My Certificate'}</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-slate-50 p-5 rounded-2xl border border-slate-200">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-700">How to earn your certificate</p>
                  <p className="text-xs text-slate-500">
                    Deploy any project on CodeHost (Node.js, Python, or Docker) to unlock your verified credential with an immutable serial number and QR verification.
                  </p>
                </div>

                <Link
                  href="/dashboard/new"
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 bg-[#0052FF] hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition shrink-0"
                >
                  <span>Deploy a Project →</span>
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Account Details & Authentication */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs">
            <h2 className="text-sm font-black uppercase tracking-widest text-slate-900 mb-6 flex items-center">
              <User size={16} className="mr-2 text-blue-600" />
              Account Details
            </h2>
            <div className="space-y-6">
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Email Address</label>
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center space-x-3">
                  <Mail size={16} className="text-slate-400 shrink-0" />
                  <span className="text-sm font-bold text-slate-900 truncate">{user?.email}</span>
                </div>
              </div>
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Server Limit</label>
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center space-x-3">
                  <Server size={16} className="text-slate-400 shrink-0" />
                  <span className="text-sm font-bold text-slate-900">{user?.serverLimit || 1} Projects Max</span>
                </div>
              </div>
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Member Since</label>
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center space-x-3">
                  <Calendar size={16} className="text-slate-400 shrink-0" />
                  <span className="text-sm font-bold text-slate-900">
                    {user?.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-black uppercase tracking-widest text-slate-900 mb-6 flex items-center">
                <Key size={16} className="mr-2 text-blue-600" />
                Authentication
              </h2>
              <div className="space-y-4">
                {/* Google Account Card */}
                <div className={`p-4 rounded-2xl border flex items-center justify-between transition-all ${
                  isGoogleConnected ? 'bg-slate-50 border-slate-200' : 'bg-slate-50/50 border-slate-100 opacity-75'
                }`}>
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center border border-slate-200 shadow-xs shrink-0">
                      <GoogleIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-sm font-bold text-slate-900 block">Google Account</span>
                      <span className="text-xs font-medium text-slate-500">
                        {isGoogleConnected ? 'Connected sign-in method' : 'Not linked'}
                      </span>
                    </div>
                  </div>
                  {isGoogleConnected && (
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50"></span>
                  )}
                </div>

                {/* GitHub Account Card */}
                <div className={`p-4 rounded-2xl border flex items-center justify-between transition-all ${
                  isGithubConnected ? 'bg-slate-50 border-slate-200' : 'bg-slate-50/50 border-slate-100 opacity-75'
                }`}>
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center border border-slate-200 shadow-xs shrink-0">
                      <Github size={20} className="text-slate-900" />
                    </div>
                    <div>
                      <span className="text-sm font-bold text-slate-900 block">GitHub Account</span>
                      <span className="text-xs font-medium text-slate-500">
                        {isGithubConnected ? 'Connected sign-in method' : 'Not linked'}
                      </span>
                    </div>
                  </div>
                  {isGithubConnected && (
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50"></span>
                  )}
                </div>
              </div>
            </div>

            {showPasswordModal ? (
              <form onSubmit={handleChangePassword} className="mt-6 space-y-3 pt-5 border-t border-slate-100">
                {passwordMessage && (
                  <div
                    className={`p-3 rounded-xl text-xs font-bold border ${
                      passwordMessage.type === 'success'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-red-50 text-red-600 border-red-200'
                    }`}
                  >
                    {passwordMessage.text}
                  </div>
                )}
                {!user?.provider && (
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Current Password</label>
                    <div className="relative">
                      <input
                        type={showCurrentPw ? 'text' : 'password'}
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Enter current password"
                        className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:border-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPw((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                      >
                        {showCurrentPw ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>
                )}
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">New Password</label>
                  <div className="relative">
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                    >
                      {showNewPw ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">Confirm Password</label>
                  <div className="relative">
                    <input
                      type={showConfirmPw ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPw((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPw ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowPasswordModal(false);
                      setPasswordMessage(null);
                    }}
                    className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={passwordLoading}
                    className="flex-1 py-2.5 bg-[#0052FF] hover:bg-blue-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition disabled:opacity-50 cursor-pointer"
                  >
                    {passwordLoading ? 'Saving...' : 'Update Password'}
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPasswordMessage(null);
                  setShowPasswordModal(true);
                }}
                className="mt-8 w-full py-3.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-900 rounded-2xl text-xs font-black uppercase tracking-widest transition-all cursor-pointer shadow-2xs"
              >
                {user?.provider ? 'Set / Change Password' : 'Change Password'}
              </button>
            )}
          </div>
        </div>

        {/* AI Coding Agent & MCP Setup */}
        <McpSetupCard />

      </div>
    </PanelLayout>
  );
}
