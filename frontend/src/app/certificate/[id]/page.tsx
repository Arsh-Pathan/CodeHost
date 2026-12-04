"use client";

import { useEffect, useState, use } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Copy,
  Check,
  Printer,
  ShieldCheck,
  Globe,
  ArrowRight,
  Sparkles,
  Linkedin,
  Award,
} from 'lucide-react';
import { Logo, LogoWithText } from '@/components/Logo';
import { fetchApi } from '@/lib/api';

function WhatsAppIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.886-9.888 9.886m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.746.953 3.71 1.456 5.711 1.457h.004c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

function XIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 24.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function CornerFlourish({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M4 34V8C4 5.79086 5.79086 4 8 4H34" stroke="#C59B38" strokeWidth="1.5" />
      <path d="M10 26V12C10 10.8954 10.8954 10 12 10H26" stroke="#0B1F4B" strokeOpacity="0.35" strokeWidth="1" />
      <circle cx="10" cy="10" r="2" fill="#C59B38" />
    </svg>
  );
}

function GuillocheWatermark() {
  const rings = [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165];
  return (
    <svg viewBox="0 0 400 400" className="w-full h-full" fill="none" aria-hidden="true">
      <circle cx="200" cy="200" r="180" stroke="#0B1F4B" strokeWidth="0.8" strokeDasharray="4 4" />
      <circle cx="200" cy="200" r="150" stroke="#C59B38" strokeWidth="0.9" />
      <circle cx="200" cy="200" r="115" stroke="#0B1F4B" strokeWidth="0.7" />
      {rings.map((deg) => (
        <ellipse
          key={deg}
          cx="200"
          cy="200"
          rx="165"
          ry="58"
          stroke="#C59B38"
          strokeWidth="0.75"
          transform={`rotate(${deg} 200 200)`}
        />
      ))}
    </svg>
  );
}

function OfficialGoldSeal() {
  // 24-point scalloped gold seal
  const pts: string[] = [];
  for (let i = 0; i < 48; i++) {
    const angle = (i * Math.PI) / 24;
    const r = i % 2 === 0 ? 54 : 47;
    const x = 64 + r * Math.cos(angle);
    const y = 60 + r * Math.sin(angle);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return (
    <svg viewBox="0 0 128 148" className="w-28 h-32 sm:w-32 sm:h-36 drop-shadow-sm" aria-label="Official CodeHost Verified Seal">
      <defs>
        <linearGradient id="seal-gold-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F3DC99" />
          <stop offset="45%" stopColor="#C59B38" />
          <stop offset="100%" stopColor="#8F6A1A" />
        </linearGradient>
        <linearGradient id="seal-navy-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#14326E" />
          <stop offset="100%" stopColor="#08173A" />
        </linearGradient>
      </defs>

      {/* Ceremonial Navy & Gold Ribbon Tails */}
      <polygon points="44,98 62,98 56,142 46,133 34,142" fill="#0B1F4B" />
      <polygon points="66,98 84,98 94,142 82,133 72,142" fill="#0B1F4B" />
      <polyline points="47,102 40,136" stroke="#C59B38" strokeWidth="1.5" fill="none" />
      <polyline points="81,102 88,136" stroke="#C59B38" strokeWidth="1.5" fill="none" />

      {/* Outer Scalloped Gold Starburst */}
      <polygon points={pts.join(' ')} fill="url(#seal-gold-grad)" stroke="#8F6A1A" strokeWidth="1" />
      <circle cx="64" cy="60" r="42" fill="#FFFEFA" fillOpacity="0.16" stroke="#8F6A1A" strokeWidth="0.9" />

      {/* Inner Deep Navy Medallion */}
      <circle cx="64" cy="60" r="36" fill="url(#seal-navy-grad)" stroke="#F3DC99" strokeWidth="1.5" />
      <circle cx="64" cy="60" r="31" fill="none" stroke="#C59B38" strokeWidth="0.8" strokeDasharray="2 2" />

      {/* CodeHost Layered Stack Emblem inside Seal */}
      <g transform="translate(46, 36) scale(0.035)">
        <polygon points="512,520 820,730 512,920 204,730" fill="#60A5FA" />
        <polygon points="512,320 820,530 512,720 204,530" fill="#93C5FD" />
        <polygon points="512,120 820,320 512,520 204,320" fill="#F3DC99" />
      </g>

      <text x="64" y="81" textAnchor="middle" fill="#F3DC99" fontSize="8" fontWeight="800" letterSpacing="1.8">
        VERIFIED
      </text>
      <text x="64" y="21" textAnchor="middle" fill="#0B1F4B" fontSize="5.2" fontWeight="900" letterSpacing="1.1">
        OFFICIAL SEAL
      </text>
    </svg>
  );
}

interface CertificateData {
  id: string;
  certNumber: string;
  recipientName: string;
  projectName?: string;
  title: string;
  userId?: string;
  description: string;
  framework?: string;
  liveUrl?: string;
  issuedAt: string;
  authorUsername: string;
  authorAvatar?: string;
  authorReferralCode?: string;
  certUrl: string;
}

export default function CertificatePage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const [data, setData] = useState<CertificateData | null>(null);
  const [currentUser, setCurrentUser] = useState<{ id?: string; username?: string; name?: string | null; referralCode?: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function loadCertificate() {
      try {
        setLoading(true);
        const hasToken = typeof window !== 'undefined' && Boolean(localStorage.getItem('token'));
        const [res, authRes] = await Promise.all([
          fetchApi(`/certificates/verify/${encodeURIComponent(params.id)}`),
          hasToken ? fetchApi('/auth/me').catch(() => null) : Promise.resolve(null),
        ]);
        if (res.valid && res.certificate) {
          setData(res.certificate);
        } else {
          setError(res.error || 'Certificate not found or invalid.');
        }
        if (authRes?.user) {
          setCurrentUser(authRes.user);
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to verify certificate.');
      } finally {
        setLoading(false);
      }
    }
    loadCertificate();
  }, [params.id]);

  const handleCopyLink = () => {
    if (!data?.certUrl) return;
    navigator.clipboard.writeText(data.certUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#EEF2F6] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <Logo className="w-12 h-12 animate-pulse" />
          <p className="text-sm font-bold text-slate-500">Verifying credential on CodeHost registry...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#EEF2F6] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white p-8 rounded-2xl border border-slate-200 text-center shadow-xs">
          <div className="w-14 h-14 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <ShieldCheck size={28} />
          </div>
          <h1 className="text-xl font-bold text-slate-900 mb-2">Certificate Not Found</h1>
          <p className="text-sm text-slate-500 mb-6">
            The requested certificate ID could not be found or has not been issued yet.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#0B1F4B] hover:bg-[#14326E] text-white font-bold text-sm rounded-xl transition cursor-pointer"
          >
            Go to CodeHost Homepage
          </Link>
        </div>
      </div>
    );
  }

  const issueDateFormatted = new Date(data.issuedAt).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const isOwner = Boolean(
    currentUser && (
      (data.userId && currentUser.id === data.userId) ||
      (data.authorUsername && currentUser.username === data.authorUsername) ||
      (data.authorReferralCode && currentUser.referralCode === data.authorReferralCode)
    )
  );

  const referralSignupUrl = data.authorReferralCode
    ? `https://code-host.online/signup?ref=${encodeURIComponent(data.authorReferralCode)}`
    : 'https://code-host.online/signup';

  const linkedInCertUrl = `https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=${encodeURIComponent(
    'Certified Cloud Deployer - CodeHost'
  )}&organizationName=${encodeURIComponent('CodeHost')}&issueYear=${new Date(data.issuedAt).getFullYear()}&issueMonth=${
    new Date(data.issuedAt).getMonth() + 1
  }&certUrl=${encodeURIComponent(data.certUrl)}&certId=${encodeURIComponent(data.certNumber)}`;

  const linkedInShareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(data.certUrl)}`;

  const twitterShareText = encodeURIComponent(
    'Proud to share my Certified Cloud Deployer credential on @CodeHost!\n\nVerify certificate: '
  );
  const twitterShareUrl = `https://twitter.com/intent/tweet?text=${twitterShareText}&url=${encodeURIComponent(data.certUrl)}`;

  const whatsappShareUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(
    `Check out my verified Cloud Deployment Certificate on CodeHost:\n${data.certUrl}`
  )}`;

  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
    data.certUrl
  )}&color=0B1F4B&bgcolor=FFFEFA`;

  return (
    <div className="min-h-screen bg-[#E9EEF5] text-[#0B1F4B] pt-24 pb-10 print:py-0 px-4 sm:px-6 lg:px-8 selection:bg-amber-100">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 6mm;
          }
          body {
            background: #FFFEFA !important;
            color: #0B1F4B !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #certificate-print-area {
            box-shadow: none !important;
            margin: 0 auto !important;
            max-width: 100% !important;
            width: 100% !important;
            border-radius: 4px !important;
            page-break-inside: avoid;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      <div className="max-w-[1060px] mx-auto space-y-6">
        {/* Official Registry Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
          <div className="self-start">
            <LogoWithText />
          </div>

          <div className="flex items-center gap-2 px-3.5 py-1.5 bg-white border border-slate-300/90 text-slate-800 rounded-full text-xs font-bold self-start sm:self-auto shadow-xs">
            <CheckCircle2 size={15} className="text-emerald-600" />
            <span>Official Credential Registry · Verified Active</span>
          </div>
        </div>

        {/* Share & Download Toolbar */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-4 shadow-xs flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1 hidden sm:inline">
              Share:
            </span>

            <div className="relative group">
              <a
                href={linkedInShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center bg-[#0A66C2] hover:bg-[#004182] text-white rounded-xl shadow-xs transition transform active:scale-95 cursor-pointer"
                title="Share on LinkedIn"
                aria-label="Share on LinkedIn"
              >
                <Linkedin size={18} />
              </a>
              <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-slate-900 text-white text-[10px] font-bold rounded shadow-md pointer-events-none opacity-0 group-hover:opacity-100 transition whitespace-nowrap z-30">
                Share on LinkedIn
              </span>
            </div>

            <div className="relative group">
              <a
                href={linkedInCertUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center bg-blue-50 hover:bg-blue-100 text-[#0A66C2] border border-blue-200 rounded-xl shadow-xs transition transform active:scale-95 cursor-pointer"
                title="Add to LinkedIn Profile"
                aria-label="Add to LinkedIn Profile"
              >
                <Award size={18} />
              </a>
              <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-slate-900 text-white text-[10px] font-bold rounded shadow-md pointer-events-none opacity-0 group-hover:opacity-100 transition whitespace-nowrap z-30">
                Add to LinkedIn Profile
              </span>
            </div>

            <div className="relative group">
              <a
                href={twitterShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center bg-slate-900 hover:bg-black text-white rounded-xl shadow-xs transition transform active:scale-95 cursor-pointer"
                title="Share on X"
                aria-label="Share on X"
              >
                <XIcon className="w-4 h-4 fill-white" />
              </a>
              <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-slate-900 text-white text-[10px] font-bold rounded shadow-md pointer-events-none opacity-0 group-hover:opacity-100 transition whitespace-nowrap z-30">
                Share on X
              </span>
            </div>

            <div className="relative group">
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center bg-[#25D366] hover:bg-[#1EBE5D] text-white rounded-xl shadow-xs transition transform active:scale-95 cursor-pointer"
                title="Share on WhatsApp"
                aria-label="Share on WhatsApp"
              >
                <WhatsAppIcon className="w-4.5 h-4.5 fill-white" />
              </a>
              <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-slate-900 text-white text-[10px] font-bold rounded shadow-md pointer-events-none opacity-0 group-hover:opacity-100 transition whitespace-nowrap z-30">
                WhatsApp
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative group">
              <button
                onClick={handleCopyLink}
                className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl transition transform active:scale-95 cursor-pointer"
                title={copied ? 'Link Copied!' : 'Copy Link'}
                aria-label="Copy Link"
              >
                {copied ? <Check size={18} className="text-emerald-600" /> : <Copy size={18} />}
              </button>
              <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-slate-900 text-white text-[10px] font-bold rounded shadow-md pointer-events-none opacity-0 group-hover:opacity-100 transition whitespace-nowrap z-30">
                {copied ? 'Link Copied!' : 'Copy Link'}
              </span>
            </div>

            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#0B1F4B] hover:bg-[#14326E] text-white rounded-xl text-xs font-bold transition transform active:scale-95 cursor-pointer shadow-xs"
              title="Download PDF / Print Certificate"
              aria-label="Download PDF or Print Certificate"
            >
              <Printer size={15} />
              <span className="hidden sm:inline">Download PDF / Print</span>
            </button>
          </div>
        </div>

        {/* ─── CEREMONIAL ARCHIVAL IVORY, NAVY & GOLD CLOUD CERTIFICATE ─── */}
        <div
          id="certificate-print-area"
          className="relative bg-[#FFFEFA] rounded-lg border border-slate-300/90 shadow-[0_24px_70px_-15px_rgba(11,31,75,0.22)] p-9 sm:p-14 md:px-16 md:py-12 overflow-hidden flex flex-col justify-between md:aspect-[1.414/1] print:aspect-[1.414/1] print:p-12"
        >
          {/* Top-Left & Bottom-Right Ceremonial Navy & Gold Corner Ribbons */}
          <svg
            viewBox="0 0 220 220"
            className="absolute top-0 left-0 w-36 h-36 sm:w-48 sm:h-48 pointer-events-none select-none"
            aria-hidden="true"
          >
            <polygon points="0,0 205,0 0,205" fill="#0B1F4B" />
            <polygon points="0,0 165,0 0,165" fill="#14326E" />
            <polygon points="182,0 208,0 0,208 0,182" fill="#C59B38" />
            <polygon points="145,0 155,0 0,155 0,145" fill="#DFBD69" fillOpacity="0.85" />
          </svg>

          <svg
            viewBox="0 0 220 220"
            className="absolute bottom-0 right-0 w-36 h-36 sm:w-48 sm:h-48 pointer-events-none select-none"
            aria-hidden="true"
          >
            <polygon points="220,220 15,220 220,15" fill="#0B1F4B" />
            <polygon points="220,220 55,220 220,55" fill="#14326E" />
            <polygon points="38,220 12,220 220,12 220,38" fill="#C59B38" />
            <polygon points="75,220 65,220 220,65 220,75" fill="#DFBD69" fillOpacity="0.85" />
          </svg>

          {/* Subtle Central Guilloché Security Watermark */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none">
            <div className="w-[360px] h-[360px] sm:w-[460px] sm:h-[460px] opacity-[0.045]">
              <GuillocheWatermark />
            </div>
            <div className="absolute opacity-[0.03]">
              <Logo className="w-56 h-56 sm:w-72 sm:h-72" />
            </div>
          </div>

          {/* Double Gold & Navy Engraved Framing */}
          <div className="absolute inset-3.5 sm:inset-5 border-[1.5px] border-[#C59B38]/80 pointer-events-none" />
          <div className="absolute inset-5 sm:inset-6.5 border border-[#0B1F4B]/20 pointer-events-none" />

          {/* Corner Ornamental Gold Flourishes */}
          <CornerFlourish className="absolute top-6 right-6 sm:top-8 sm:right-8 w-10 h-10 rotate-90 pointer-events-none" />
          <CornerFlourish className="absolute bottom-6 left-6 sm:bottom-8 sm:left-8 w-10 h-10 -rotate-90 pointer-events-none" />

          {/* ─── HEADER: ISSUING AUTHORITY & FORMAL DISPLAY TITLE ─── */}
          <div className="relative z-10 text-center space-y-2 pt-2">
            <div className="flex flex-col items-center justify-center gap-1.5">
              <Logo className="w-10 h-10 sm:w-12 sm:h-12" />
              <div className="space-y-0.5">
                <p className="text-xs font-black tracking-[0.34em] text-[#0B1F4B] uppercase">
                  CodeHost
                </p>
                <p className="text-[9px] font-bold tracking-[0.26em] text-slate-500 uppercase">
                  Cloud Infrastructure Authority
                </p>
              </div>
            </div>

            <div className="pt-2">
              <h1 className="font-[family-name:var(--font-cert-serif)] text-4xl sm:text-5xl md:text-[54px] font-bold tracking-[0.16em] text-[#0B1F4B] uppercase leading-none">
                Certificate
              </h1>
              <div className="flex items-center justify-center gap-3 mt-1.5">
                <span className="w-10 sm:w-16 h-px bg-[#C59B38]" />
                <p className="text-[11px] sm:text-xs font-extrabold tracking-[0.3em] text-[#9A7420] uppercase">
                  Of Cloud Deployment
                </p>
                <span className="w-10 sm:w-16 h-px bg-[#C59B38]" />
              </div>
            </div>
          </div>

          {/* ─── CENTERPIECE: RECIPIENT CONFERRAL ─── */}
          <div className="relative z-10 text-center my-5 sm:my-4 max-w-2xl mx-auto space-y-3">
            <p className="font-[family-name:var(--font-cert-serif)] italic text-base sm:text-xl text-slate-600">
              This is to certify that
            </p>

            <div>
              <h2 className="font-[family-name:var(--font-cert-serif)] text-4xl sm:text-5xl md:text-[56px] font-bold text-[#0B1F4B] capitalize tracking-tight leading-tight">
                {data.recipientName}
              </h2>
              <div className="flex items-center justify-center gap-2.5 mt-2">
                <div className="w-28 sm:w-44 h-[1.5px] bg-gradient-to-r from-transparent via-[#C59B38] to-[#C59B38]" />
                <div className="w-2 h-2 rotate-45 bg-[#C59B38]" />
                <div className="w-28 sm:w-44 h-[1.5px] bg-gradient-to-l from-transparent via-[#C59B38] to-[#C59B38]" />
              </div>
            </div>

            <div className="pt-1">
              <span className="inline-block px-5 py-1.5 rounded-full border border-[#C59B38]/75 bg-[#FAF5E6] text-[10px] sm:text-xs font-extrabold tracking-[0.22em] text-[#0B1F4B] uppercase shadow-2xs">
                Certified Cloud Deployer
              </span>
            </div>

            <p className="text-xs sm:text-[13.5px] text-slate-600 leading-relaxed max-w-xl mx-auto font-medium pt-0.5">
              has demonstrated practical proficiency in cloud application deployment by successfully building, configuring, and launching a live HTTPS-secured web application on the CodeHost Cloud Platform.
            </p>

            {data.projectName && (
              <div className="pt-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-slate-100/90 border border-slate-200/80 text-[11px] font-mono font-semibold text-[#0B1F4B]">
                  <Globe size={12} className="text-[#1D4ED8]" />
                  <span>Verified Deployment: {data.projectName.toLowerCase()}.code-host.online</span>
                </span>
              </div>
            )}
          </div>

          {/* ─── CEREMONIAL 3-COLUMN BOTTOM BAR ─── */}
          <div className="relative z-10 pt-4 border-t border-[#C59B38]/35 grid grid-cols-1 sm:grid-cols-3 items-end gap-6">
            {/* Left: Authorized Signature */}
            <div className="flex flex-col items-center sm:items-start text-center sm:text-left order-2 sm:order-1">
              <svg viewBox="0 0 210 56" className="w-40 h-11 text-[#0B1F4B] -mb-1" fill="none" aria-label="Authorized Signature of Arsh Pathan">
                <path
                  d="M14 44 C20 22, 32 8, 37 12 C40 16, 27 37, 25 42 C24 44, 34 31, 44 30 C49 30, 46 39, 51 39 C57 39, 63 26, 69 27 C73 28, 69 39, 75 39 C82 39, 91 20, 96 14 C100 10, 91 39, 97 41 C102 42, 114 29, 124 28 C131 28, 128 38, 134 38 C142 38, 151 28, 160 29 C167 30, 164 37, 173 36 C183 35, 193 32, 200 33"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <div className="w-48 h-px bg-[#0B1F4B]/60 mb-1.5" />
              <p className="text-xs font-bold text-[#0B1F4B] tracking-wide">Arsh Pathan</p>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
                Founder &amp; Cloud Architect, CodeHost
              </p>
            </div>

            {/* Center: Embossed Gold & Navy Official Seal */}
            <div className="flex flex-col items-center justify-center order-1 sm:order-2 -my-3 sm:-my-4">
              <OfficialGoldSeal />
            </div>

            {/* Right: Credential Ledger & Scannable QR Code */}
            <div className="flex items-end justify-center sm:justify-end gap-4 order-3">
              <div className="text-right space-y-1.5">
                <div>
                  <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Certificate ID</p>
                  <p className="font-mono font-bold text-[11px] sm:text-xs text-[#0B1F4B]">{data.certNumber}</p>
                </div>
                <div>
                  <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Issued</p>
                  <p className="font-semibold text-[11px] sm:text-xs text-[#0B1F4B]">{issueDateFormatted}</p>
                </div>
                <div>
                  <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Status</p>
                  <p className="font-bold text-[11px] text-emerald-700">Verified</p>
                </div>
              </div>

              <div className="flex flex-col items-center shrink-0">
                <div className="p-1.5 bg-[#FFFEFA] rounded-lg border border-[#C59B38]/60 shadow-2xs mb-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrCodeUrl}
                    alt={`QR Code verification for ${data.certNumber}`}
                    width={68}
                    height={68}
                    className="rounded-sm"
                  />
                </div>
                <p className="text-[7.5px] font-black text-slate-500 uppercase tracking-widest">
                  Scan to Verify
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Viral Invitation Callout for Visitors */}
        {!isOwner && (
          <div className="bg-[#0B1F4B] text-white rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6 print:hidden border border-[#1E3A8A]">
            <div className="space-y-2 text-center md:text-left">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/10 rounded-full text-xs font-bold text-amber-200 border border-amber-300/20">
                <Sparkles size={14} className="text-amber-300" />
                <span>Free Student &amp; Developer Cloud Hosting</span>
              </div>
              <h3 className="text-2xl font-black tracking-tight leading-tight">
                Want your own verified Cloud Deployment Certificate?
              </h3>
              <p className="text-sm text-slate-300 max-w-xl">
                Deploy your Node.js, Python, or Docker app in 60 seconds with instant HTTPS. Join with{' '}
                <strong className="text-white">{data.recipientName}</strong>&apos;s invite and get{' '}
                <strong className="text-amber-200">+25 free credits</strong> immediately!
              </p>
            </div>

            <Link
              href={referralSignupUrl}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-white hover:bg-amber-50 text-[#0B1F4B] font-black text-sm rounded-xl shadow-sm transition transform active:scale-[0.98] shrink-0 cursor-pointer"
            >
              <span>Deploy Free &amp; Claim 25 Credits</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        )}

        {/* Footer */}
        <div className="text-center text-xs text-slate-500 pt-2 print:hidden flex flex-col sm:flex-row items-center justify-between gap-2 max-w-[1060px] mx-auto">
          <p>© {new Date().getFullYear()} CodeHost Cloud Services. All rights reserved.</p>
          <p className="font-mono font-medium text-slate-500">code-host.online</p>
        </div>
      </div>
    </div>
  );
}
