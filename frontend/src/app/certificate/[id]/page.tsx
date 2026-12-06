"use client";

import { useEffect, useId, useRef, useState, use } from 'react';
import Link from 'next/link';
import {
  Copy,
  Check,
  Printer,
  ShieldCheck,
  Globe,
  ArrowRight,
  Sparkles,
  Linkedin,
  Award,
  Moon,
  Sun,
  Terminal,
  Calendar,
  Hash,
} from 'lucide-react';
import { Logo, LogoSvg } from '@/components/Logo';
import { FounderSignature } from '@/components/FounderSignature';
import { fetchApi } from '@/lib/api';

function WhatsAppIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.886-9.888 9.886m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.746.953 3.71 1.456 5.711 1.457h.004c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

function XIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 24.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function CodeHostCornerBracket({
  position,
  dark,
}: {
  position: 'tl' | 'tr' | 'bl' | 'br';
  dark: boolean;
}) {
  const rotMap = {
    tl: 'rotate-0 top-3.5 left-3.5 sm:top-5 sm:left-5',
    tr: 'rotate-90 top-3.5 right-3.5 sm:top-5 sm:right-5',
    bl: '-rotate-90 bottom-3.5 left-3.5 sm:bottom-5 sm:left-5',
    br: 'rotate-180 bottom-3.5 right-3.5 sm:bottom-5 sm:right-5',
  };
  return (
    <svg
      viewBox="0 0 56 56"
      fill="none"
      className={`absolute w-10 h-10 sm:w-12 sm:h-12 pointer-events-none select-none z-10 ${rotMap[position]}`}
      aria-hidden="true"
    >
      <path
        d="M3 38V7C3 4.79086 4.79086 3 7 3H38"
        stroke="#0052FF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M11 28V12.5C11 11.6716 11.6716 11 12.5 11H28"
        stroke={dark ? '#93C5FD' : '#0A0B0F'}
        strokeOpacity={dark ? '0.65' : '0.35'}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <rect x="7" y="7" width="5" height="5" rx="1" fill={dark ? '#FFFFFF' : '#0052FF'} />
    </svg>
  );
}

function CodeHostGuilloche({ dark }: { dark: boolean }) {
  const angles = [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165];
  const primaryStroke = dark ? '#4D88FF' : '#0052FF';
  const secondaryStroke = dark ? '#FFFFFF' : '#0A0B0F';
  return (
    <svg viewBox="0 0 420 420" className="w-full h-full" fill="none" aria-hidden="true">
      <circle cx="210" cy="210" r="192" stroke={primaryStroke} strokeWidth="0.9" strokeDasharray="3 5" />
      <circle cx="210" cy="210" r="158" stroke={secondaryStroke} strokeWidth="0.8" />
      <circle cx="210" cy="210" r="118" stroke={primaryStroke} strokeWidth="0.85" />
      {angles.map((deg) => (
        <ellipse
          key={deg}
          cx="210"
          cy="210"
          rx="174"
          ry="62"
          stroke={primaryStroke}
          strokeWidth="0.7"
          transform={`rotate(${deg} 210 210)`}
        />
      ))}
    </svg>
  );
}

function CodeHostHolographicSeal({ dark }: { dark: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const cx = 72;
  const cy = 68;
  const pts: string[] = [];
  for (let i = 0; i < 56; i++) {
    const angle = (i * Math.PI) / 28;
    const r = i % 2 === 0 ? 58 : 52;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }

  return (
    <div data-testid="cert-seal-badge" className="relative inline-flex items-center justify-center">
      {/* Subtle cobalt ambient halo behind the badge */}
      <div
        className={`absolute inset-3 rounded-full blur-xl pointer-events-none ${
          dark ? 'bg-[#0052FF]/35' : 'bg-[#0052FF]/15'
        }`}
        aria-hidden="true"
      />
      <svg
        viewBox="0 0 144 160"
        className="relative w-28 h-[124px] sm:w-[122px] sm:h-[136px] drop-shadow-[0_12px_24px_rgba(0,82,255,0.24)]"
        aria-label="Official CodeHost Verified Seal"
      >
        <defs>
          <linearGradient id={`ch-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#DCE8FF" />
            <stop offset="32%" stopColor="#4D88FF" />
            <stop offset="68%" stopColor="#0052FF" />
            <stop offset="100%" stopColor="#93C5FD" />
          </linearGradient>
          <linearGradient id={`ch-ring-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#02050D" />
          </linearGradient>
          <linearGradient id={`ch-core-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#08142E" />
            <stop offset="60%" stopColor="#02050D" />
            <stop offset="100%" stopColor="#001D66" />
          </linearGradient>
          <linearGradient id={`ch-rib-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0052FF" />
            <stop offset="100%" stopColor="#00237A" />
          </linearGradient>

          {/* Circular inscription paths inside dedicated dark ring r=41.5 */}
          <path id={`ch-arc-top-${uid}`} d={`M ${cx - 41.5},${cy} A 41.5,41.5 0 0,1 ${cx + 41.5},${cy}`} />
          <path id={`ch-arc-bot-${uid}`} d={`M ${cx - 41.5},${cy} A 41.5,41.5 0 0,0 ${cx + 41.5},${cy}`} />
        </defs>

        {/* Short Ceremonial Cobalt & Silver Ribbon Tails */}
        <polygon points="51,110 69,110 63,152 52,143 41,152" fill={`url(#ch-rib-${uid})`} />
        <polygon points="75,110 93,110 103,152 92,143 81,152" fill={`url(#ch-rib-${uid})`} />
        <polyline points="54,115 47,145" stroke="#93C5FD" strokeWidth="1.2" fill="none" />
        <polyline points="90,115 97,145" stroke="#93C5FD" strokeWidth="1.2" fill="none" />

        {/* Outer Scalloped Metallic Starburst */}
        <polygon points={pts.join(' ')} fill={`url(#ch-rim-${uid})`} stroke="#0031A8" strokeWidth="0.9" />

        {/* Rotating Holographic Specular Accent Ring on r=50.5 */}
        <g className="cert-holo-spin" style={{ transformOrigin: `${cx}px ${cy}px` }}>
          <circle
            cx={cx}
            cy={cy}
            r="50.5"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.72"
            strokeWidth="1.2"
            strokeDasharray="16 24 6 24"
          />
        </g>

        {/* Dedicated Dark Inscription Track Band */}
        <circle cx={cx} cy={cy} r="49" fill={`url(#ch-ring-${uid})`} stroke="#DCE8FF" strokeWidth="1.1" />

        {/* Curved Top & Bottom Inscriptions */}
        <text
          fill="#FFFFFF"
          fontSize="6.1"
          fontWeight="800"
          letterSpacing="1.65"
          dominantBaseline="central"
        >
          <textPath href={`#ch-arc-top-${uid}`} startOffset="50%" textAnchor="middle">
            CODEHOST OFFICIAL
          </textPath>
        </text>
        <text
          fill="#93C5FD"
          fontSize="6.1"
          fontWeight="800"
          letterSpacing="1.75"
          dominantBaseline="central"
        >
          <textPath href={`#ch-arc-bot-${uid}`} startOffset="50%" textAnchor="middle">
            VERIFIED CLOUD
          </textPath>
        </text>

        {/* Crisp 9 & 3 O'Clock Diamond Separators */}
        <polygon points={`${cx - 41.5},${cy - 2.2} ${cx - 39.3},${cy} ${cx - 41.5},${cy + 2.2} ${cx - 43.7},${cy}`} fill="#4D88FF" />
        <polygon points={`${cx + 41.5},${cy - 2.2} ${cx + 43.7},${cy} ${cx + 41.5},${cy + 2.2} ${cx + 39.3},${cy}`} fill="#4D88FF" />

        {/* Inner Pitch-Black Core Medallion */}
        <circle cx={cx} cy={cy} r="33" fill={`url(#ch-core-${uid})`} stroke="#60A5FA" strokeWidth="1.3" />
        <circle cx={cx} cy={cy} r="29" fill="none" stroke="#4D88FF" strokeOpacity="0.65" strokeWidth="0.75" strokeDasharray="2 2.5" />

        {/* Centered Layered CodeHost Stack Emblem */}
        <g transform={`translate(${cx - 21}, ${cy - 21}) scale(0.041)`}>
          <polygon points="512,520 820,730 512,920 204,730" fill="#1D4ED8" />
          <polygon points="512,320 820,530 512,720 204,530" fill="#4D88FF" />
          <polygon points="512,120 820,320 512,520 204,320" fill="#FFFFFF" />
        </g>
      </svg>
    </div>
  );
}

const GLITTER_STARS: Array<{
  top: string;
  left: string;
  size: number;
  delay: string;
  duration: string;
  tone: 'bright' | 'mid' | 'deep';
  desktopOnly?: boolean;
}> = [
  { top: '14%', left: '5.5%', size: 15, delay: '0s', duration: '2.9s', tone: 'bright' },
  { top: '18%', left: '11.5%', size: 10, delay: '1.1s', duration: '2.4s', tone: 'mid', desktopOnly: true },
  { top: '13%', left: '92.5%', size: 16, delay: '0.5s', duration: '3.2s', tone: 'deep' },
  { top: '19%', left: '86.5%', size: 10, delay: '1.7s', duration: '2.6s', tone: 'bright', desktopOnly: true },
  { top: '31%', left: '5%', size: 12, delay: '0.8s', duration: '3.4s', tone: 'mid' },
  { top: '30%', left: '94%', size: 13, delay: '2.0s', duration: '3.0s', tone: 'bright' },
  { top: '43%', left: '16%', size: 12, delay: '1.3s', duration: '2.8s', tone: 'deep', desktopOnly: true },
  { top: '42%', left: '83%', size: 13, delay: '0.3s', duration: '3.3s', tone: 'bright', desktopOnly: true },
  { top: '58%', left: '6.5%', size: 11, delay: '2.3s', duration: '2.9s', tone: 'deep' },
  { top: '61%', left: '92.5%', size: 11, delay: '1.6s', duration: '3.7s', tone: 'mid' },
  { top: '77%', left: '39%', size: 13, delay: '0.7s', duration: '2.6s', tone: 'bright', desktopOnly: true },
  { top: '75%', left: '59.5%', size: 14, delay: '1.9s', duration: '3.1s', tone: 'mid', desktopOnly: true },
  { top: '87%', left: '29%', size: 12, delay: '0.4s', duration: '3.4s', tone: 'deep', desktopOnly: true },
  { top: '90%', left: '57%', size: 11, delay: '1.4s', duration: '2.8s', tone: 'bright', desktopOnly: true },
  { top: '76%', left: '6%', size: 11, delay: '0.7s', duration: '2.8s', tone: 'deep' },
  { top: '78%', left: '94%', size: 11, delay: '1.8s', duration: '3.0s', tone: 'mid' },
];

const GLITTER_DUST: Array<{
  top: string;
  left: string;
  size: number;
  delay: string;
  duration: string;
  desktopOnly?: boolean;
}> = [
  { top: '9%', left: '36%', size: 3.5, delay: '0.2s', duration: '2.2s', desktopOnly: true },
  { top: '11%', left: '64%', size: 3.5, delay: '1.2s', duration: '2.6s', desktopOnly: true },
  { top: '24%', left: '9%', size: 3, delay: '0.7s', duration: '2.4s' },
  { top: '26%', left: '90%', size: 3.5, delay: '1.6s', duration: '2.9s' },
  { top: '50%', left: '4%', size: 3, delay: '0.4s', duration: '2.1s' },
  { top: '52%', left: '95.5%', size: 3, delay: '1.8s', duration: '2.7s' },
  { top: '79%', left: '43%', size: 3.5, delay: '0.9s', duration: '2.3s', desktopOnly: true },
  { top: '82%', left: '57%', size: 3.5, delay: '1.5s', duration: '2.5s', desktopOnly: true },
  { top: '91%', left: '41.5%', size: 3, delay: '0.3s', duration: '2.8s', desktopOnly: true },
  { top: '93%', left: '58.5%', size: 3, delay: '1.1s', duration: '2.4s', desktopOnly: true },
];

function ShineUnderlay({ dark }: { dark: boolean }) {
  return (
    <div className="cert-fx-layer absolute inset-0 overflow-hidden pointer-events-none select-none z-[4] print:hidden" aria-hidden="true">
      <div
        className={`absolute inset-0 ${
          dark ? 'cert-static-sheen-dark' : 'cert-static-sheen-light'
        }`}
      />
      <div
        className={`absolute inset-y-0 -left-1/2 w-[200%] ${
          dark ? 'cert-foil-sweep-dark' : 'cert-foil-sweep-light'
        }`}
      />
      <div
        className={`absolute inset-0 ${
          dark ? 'cert-pointer-glare-dark' : 'cert-pointer-glare-light'
        }`}
      />
    </div>
  );
}

function GlitterOverlay({ dark }: { dark: boolean }) {
  const colorMap = dark
    ? { bright: '#FFFFFF', mid: '#BFDBFE', deep: '#4D88FF' }
    : { bright: '#0052FF', mid: '#4D88FF', deep: '#1E40AF' };

  return (
    <div className="cert-fx-layer absolute inset-0 overflow-hidden pointer-events-none select-none z-20 print:hidden" aria-hidden="true">
      {GLITTER_DUST.map((dot, idx) => (
        <span
          key={`dot-${idx}`}
          className={`cert-glitter-dot absolute ${dot.desktopOnly ? 'hidden sm:block' : ''}`}
          style={{
            top: dot.top,
            left: dot.left,
            width: `${dot.size}px`,
            height: `${dot.size}px`,
            backgroundColor: dark ? '#E0EDFF' : '#0052FF',
            boxShadow: dark
              ? '0 0 8px 1px rgba(147, 197, 253, 0.85)'
              : '0 0 6px 1px rgba(0, 82, 255, 0.45)',
            animationDelay: dot.delay,
            animationDuration: dot.duration,
          }}
        />
      ))}

      {GLITTER_STARS.map((star, idx) => (
        <svg
          key={idx}
          viewBox="0 0 24 24"
          className={`cert-glitter-star absolute ${star.desktopOnly ? 'hidden sm:block' : ''}`}
          style={{
            top: star.top,
            left: star.left,
            width: `${star.size}px`,
            height: `${star.size}px`,
            animationDelay: star.delay,
            animationDuration: star.duration,
            filter: dark
              ? `drop-shadow(0 0 7px ${colorMap[star.tone]})`
              : 'drop-shadow(0 0 5px rgba(0, 82, 255, 0.42))',
          }}
        >
          <path
            d="M12 0 L14.5 9.5 L24 12 L14.5 14.5 L12 24 L9.5 14.5 L0 12 L9.5 9.5 Z"
            fill={colorMap[star.tone]}
          />
        </svg>
      ))}
    </div>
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
  const [cardTheme, setCardTheme] = useState<'obsidian' | 'light'>('obsidian');
  const cardRef = useRef<HTMLDivElement | null>(null);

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

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const rx = ((0.5 - py) * 7).toFixed(2);
    const ry = ((px - 0.5) * 7).toFixed(2);
    el.style.setProperty('--rx', `${rx}deg`);
    el.style.setProperty('--ry', `${ry}deg`);
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--glare-opacity', '1');
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--glare-opacity', '0');
  };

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
      <div className="min-h-screen cert-page-bg flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 bg-white border border-slate-200 px-8 py-7 rounded-2xl shadow-xs">
          <Logo className="w-11 h-11 animate-pulse" />
          <p className="text-sm font-bold text-[#0A0B0F]">Verifying credential on CodeHost registry...</p>
          <span className="text-[11px] font-mono text-[#0052FF] font-semibold">code-host.online</span>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen cert-page-bg flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white p-8 rounded-2xl border border-slate-200 text-center shadow-xs">
          <div className="w-14 h-14 bg-red-50 text-red-600 border border-red-200 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <ShieldCheck size={28} />
          </div>
          <h1 className="text-xl font-black text-[#0A0B0F] mb-2">Certificate Not Found</h1>
          <p className="text-sm text-slate-600 mb-6">
            The requested certificate ID could not be verified or has not been issued yet.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#000000] hover:bg-slate-800 text-white font-bold text-sm rounded-xl transition cursor-pointer"
          >
            <span>Go to CodeHost Homepage</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    );
  }

  const isDarkCard = cardTheme === 'obsidian';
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
  )}&color=0A0B0F&bgcolor=FFFFFF`;

  const resolvedDeploymentUrl = data.liveUrl
    ? data.liveUrl.replace(/^https?:\/\//, '')
    : data.projectName
    ? `${data.projectName.toLowerCase()}.code-host.online`
    : null;

  return (
    <div className="min-h-screen cert-page-bg text-[#0A0B0F] pt-24 pb-12 print:py-0 px-4 sm:px-6 lg:px-8 selection:bg-blue-100">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 6mm;
          }
          body {
            background: ${isDarkCard ? '#02050D' : '#FFFFFF'} !important;
            color: ${isDarkCard ? '#FFFFFF' : '#0A0B0F'} !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #certificate-print-area {
            box-shadow: none !important;
            margin: 0 auto !important;
            max-width: 100% !important;
            width: 100% !important;
            border-radius: 8px !important;
            page-break-inside: avoid;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      <div className="max-w-[1060px] mx-auto space-y-5">
        {/* Official Registry Verification Header Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 print:hidden">
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 bg-white border border-slate-200/90 rounded-full text-xs font-extrabold text-[#0A0B0F] self-start shadow-xs">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00A86B] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00875A]" />
            </span>
            <span className="tracking-wider uppercase text-[11px]">
              CodeHost Credential Registry · Verified Active
            </span>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200/90 rounded-full text-[11px] font-mono font-bold text-[#0A0B0F] shadow-xs">
              <Hash size={12} className="text-[#0052FF]" />
              <span>{data.certNumber}</span>
            </div>

            {/* Obsidian / Light Foil Finish Switcher */}
            <div
              className="inline-flex items-center p-1 bg-white border border-slate-200/90 rounded-full shadow-xs"
              role="group"
              aria-label="Certificate surface finish"
            >
              <button
                type="button"
                onClick={() => setCardTheme('obsidian')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                  isDarkCard
                    ? 'bg-[#000000] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0A0B0F]'
                }`}
              >
                <Moon size={12} className={isDarkCard ? 'text-[#4D88FF]' : ''} />
                <span>Obsidian</span>
              </button>
              <button
                type="button"
                onClick={() => setCardTheme('light')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                  !isDarkCard
                    ? 'bg-[#0052FF] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0A0B0F]'
                }`}
              >
                <Sun size={12} />
                <span>Light</span>
              </button>
            </div>
          </div>
        </div>

        {/* Share & Download Toolbar */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mr-1 hidden sm:inline">
              Share
            </span>

            <a
              href={linkedInShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-9 h-9 flex items-center justify-center bg-[#0A66C2] hover:bg-[#004182] text-white rounded-xl shadow-xs transition transform active:scale-95 cursor-pointer"
              title="Share on LinkedIn"
              aria-label="Share on LinkedIn"
            >
              <Linkedin size={17} />
            </a>

            <a
              href={linkedInCertUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-9 px-3 bg-[#EEF4FF] hover:bg-[#DCE8FF] text-[#0052FF] border border-[#C2D6FF] rounded-xl text-xs font-extrabold transition transform active:scale-95 cursor-pointer"
              title="Add to LinkedIn Licenses & Certifications"
              aria-label="Add to LinkedIn Profile"
            >
              <Award size={15} />
              <span>Add to LinkedIn</span>
            </a>

            <a
              href={twitterShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-9 h-9 flex items-center justify-center bg-[#000000] hover:bg-slate-800 text-white rounded-xl shadow-xs transition transform active:scale-95 cursor-pointer"
              title="Share on X"
              aria-label="Share on X"
            >
              <XIcon className="w-4 h-4 fill-white" />
            </a>

            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-9 h-9 flex items-center justify-center bg-[#25D366] hover:bg-[#1EBE5D] text-white rounded-xl shadow-xs transition transform active:scale-95 cursor-pointer"
              title="Share on WhatsApp"
              aria-label="Share on WhatsApp"
            >
              <WhatsAppIcon className="w-4 h-4 fill-white" />
            </a>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border transition transform active:scale-95 cursor-pointer ${
                copied
                  ? 'bg-[#E8F8F2] text-[#006B47] border-[#A3E3CB]'
                  : 'bg-slate-50 hover:bg-slate-100 text-[#0A0B0F] border-slate-200'
              }`}
              title={copied ? 'Verification link copied' : 'Copy verification link'}
              aria-label="Copy verification link"
            >
              {copied ? <Check size={15} className="text-[#00875A]" /> : <Copy size={15} />}
              <span>{copied ? 'Copied' : 'Copy Link'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 h-9 px-4 bg-[#0052FF] hover:bg-[#0040D6] text-white rounded-xl text-xs font-extrabold transition transform active:scale-95 cursor-pointer shadow-xs"
              title="Download PDF / Print Certificate"
              aria-label="Download PDF or Print Certificate"
            >
              <Printer size={15} />
              <span>Download PDF / Print</span>
            </button>
          </div>
        </div>

        {/* ─── CODEHOST FOIL & GLITTER CERTIFICATE ─── */}
        <div className="relative [perspective:1400px]">
          {isDarkCard && (
            <div
              className="hidden sm:block absolute -inset-2 rounded-3xl bg-[radial-gradient(ellipse_at_top,rgba(0,82,255,0.28),transparent_65%)] blur-xl pointer-events-none print:hidden"
              aria-hidden="true"
            />
          )}

          <div
            ref={cardRef}
            id="certificate-print-area"
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            className={`cert-card-3d relative rounded-2xl overflow-hidden flex flex-col justify-between gap-5 sm:gap-6 p-6 sm:p-10 md:px-12 md:py-9 lg:px-14 lg:py-10 md:min-h-[700px] lg:min-h-[730px] print:min-h-[680px] print:p-9 print:rounded-lg ${
              isDarkCard
                ? 'bg-[#02050D] text-white border border-[#0052FF]/55 shadow-[0_32px_90px_-18px_rgba(0,22,80,0.68)] cert-card-grid-dark'
                : 'bg-[#FFFFFF] text-[#0A0B0F] border border-[#CBD2DF] shadow-[0_28px_80px_-18px_rgba(10,11,15,0.16)] cert-card-grid-light'
            }`}
          >
            {/* Radial Cobalt Spotlight inside card */}
            <div
              className="absolute inset-0 pointer-events-none select-none print:hidden"
              style={{
                background: isDarkCard
                  ? 'radial-gradient(75% 58% at 50% 0%, rgba(0, 82, 255, 0.24) 0%, rgba(0, 82, 255, 0.05) 55%, transparent 100%)'
                  : 'radial-gradient(75% 50% at 50% 0%, rgba(0, 82, 255, 0.065) 0%, transparent 100%)',
              }}
              aria-hidden="true"
            />

            {/* Outer Engraved Foil Framing & Corner Brackets */}
            <div
              className={`cert-rim-pulse absolute inset-3 sm:inset-4 rounded-xl border pointer-events-none ${
                isDarkCard ? 'border-[#0052FF]/45' : 'border-[#0052FF]/35'
              }`}
              aria-hidden="true"
            />
            <div
              className={`absolute inset-4.5 sm:inset-5.5 rounded-lg border pointer-events-none ${
                isDarkCard ? 'border-white/12' : 'border-slate-200/90'
              }`}
              aria-hidden="true"
            />

            <CodeHostCornerBracket position="tl" dark={isDarkCard} />
            <CodeHostCornerBracket position="tr" dark={isDarkCard} />
            <CodeHostCornerBracket position="bl" dark={isDarkCard} />
            <CodeHostCornerBracket position="br" dark={isDarkCard} />

            {/* Central Guilloché Security Pattern & Faint CodeHost Stack Watermark */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true">
              <div className={`w-[340px] h-[340px] sm:w-[440px] sm:h-[440px] ${isDarkCard ? 'opacity-[0.09]' : 'opacity-[0.06]'}`}>
                <CodeHostGuilloche dark={isDarkCard} />
              </div>
              <div className={`absolute ${isDarkCard ? 'opacity-[0.05]' : 'opacity-[0.032]'}`}>
                <LogoSvg className="w-52 h-52 sm:w-68 sm:h-68" />
              </div>
            </div>

            {/* Foil Shine & Pointer Glare Underlay (keeps ink crisp above at z-10) */}
            <ShineUnderlay dark={isDarkCard} />

            {/* Perimeter Diamond Glitter Sparkles */}
            <GlitterOverlay dark={isDarkCard} />

            {/* ─── HEADER: CODEHOST AUTHORITY & DISPLAY TITLE ─── */}
            <div className="relative z-10 text-center space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2 text-[8.5px] sm:text-[9.5px] font-mono uppercase tracking-[0.12em] sm:tracking-[0.22em] px-3 sm:px-4">
                <span className={`truncate font-bold ${isDarkCard ? 'text-[#85ADFF]' : 'text-[#0052FF]'}`}>
                  CH-AUTH // CLOUD CREDENTIAL
                </span>
                <span className={`shrink-0 font-semibold ${isDarkCard ? 'text-slate-400' : 'text-slate-500'}`}>
                  REGISTRY ACTIVE
                </span>
              </div>

              <div className="flex flex-col items-center justify-center gap-1.5 pt-1">
                <div
                  className={`inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full border shadow-2xs ${
                    isDarkCard
                      ? 'bg-white/[0.04] border-white/15'
                      : 'bg-[#F8F9FB] border-slate-200'
                  }`}
                >
                  <LogoSvg className="w-6 h-6 sm:w-7 sm:h-7" />
                  <span className={`text-sm sm:text-base font-black tracking-tight ${isDarkCard ? 'text-white' : 'text-[#0A0B0F]'}`}>
                    Code<span className={isDarkCard ? 'text-[#4D88FF]' : 'text-[#0052FF]'}>Host</span>
                  </span>
                  <span
                    className={`hidden sm:inline-block w-px h-3.5 ${
                      isDarkCard ? 'bg-white/20' : 'bg-slate-300'
                    }`}
                  />
                  <span
                    className={`hidden sm:inline-block text-[9.5px] font-bold tracking-[0.2em] uppercase ${
                      isDarkCard ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    Cloud Authority
                  </span>
                </div>
              </div>

              <div className="pt-1">
                <h1
                  className={`font-[family-name:var(--font-cert-serif)] text-[26px] sm:text-5xl md:text-[54px] font-bold tracking-[0.11em] sm:tracking-[0.18em] uppercase leading-none ${
                    isDarkCard ? 'cert-metallic-title-dark' : 'text-[#0A0B0F]'
                  }`}
                >
                  Certificate
                </h1>
                <div className="flex items-center justify-center gap-2.5 sm:gap-3 mt-2">
                  <span className="w-7 sm:w-20 h-px bg-gradient-to-r from-transparent via-[#0052FF] to-[#85ADFF]" />
                  <p
                    className={`text-[9.5px] sm:text-xs font-extrabold tracking-[0.22em] sm:tracking-[0.32em] uppercase ${
                      isDarkCard ? 'text-[#85ADFF]' : 'text-[#0052FF]'
                    }`}
                  >
                    Of Cloud Deployment
                  </p>
                  <span className="w-7 sm:w-20 h-px bg-gradient-to-l from-transparent via-[#0052FF] to-[#85ADFF]" />
                </div>
              </div>
            </div>

            {/* ─── CENTERPIECE: RECIPIENT & DEPLOYMENT CONFERRAL ─── */}
            <div className="relative z-10 text-center my-4 sm:my-auto max-w-2xl mx-auto space-y-2.5 py-1">
              <p
                className={`font-[family-name:var(--font-cert-serif)] italic text-lg sm:text-xl ${
                  isDarkCard ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                This is proudly presented to
              </p>

              <div>
                <h2
                  className={`font-[family-name:var(--font-cert-serif)] text-4xl sm:text-5xl md:text-[56px] font-bold capitalize tracking-tight leading-tight ${
                    isDarkCard ? 'cert-metallic-name-dark' : 'text-[#0A0B0F]'
                  }`}
                >
                  {data.recipientName}
                </h2>
                <div className="flex items-center justify-center gap-2.5 mt-2">
                  <div
                    className={`w-28 sm:w-44 h-[1.5px] ${
                      isDarkCard
                        ? 'bg-gradient-to-r from-transparent to-[#4D88FF]'
                        : 'bg-gradient-to-r from-transparent to-[#0052FF]'
                    }`}
                  />
                  <div className="w-2 h-2 rotate-45 bg-[#0052FF] ring-2 ring-[#85ADFF]/40" />
                  <div
                    className={`w-28 sm:w-44 h-[1.5px] ${
                      isDarkCard
                        ? 'bg-gradient-to-l from-transparent to-[#4D88FF]'
                        : 'bg-gradient-to-l from-transparent to-[#0052FF]'
                    }`}
                  />
                </div>
              </div>

              <div className="pt-0.5">
                <span
                  className={`inline-flex items-center gap-2 px-5 py-1.5 rounded-full border text-[10.5px] sm:text-xs font-extrabold tracking-[0.22em] uppercase ${
                    isDarkCard
                      ? 'border-[#0052FF]/70 bg-[#0052FF]/15 text-[#DCE8FF]'
                      : 'border-[#C2D6FF] bg-[#EEF4FF] text-[#0052FF]'
                  }`}
                >
                  <ShieldCheck size={14} className={isDarkCard ? 'text-[#60A5FA]' : 'text-[#0052FF]'} />
                  <span>Certified Cloud Deployer</span>
                </span>
              </div>

              <p
                className={`text-xs sm:text-[13.5px] leading-relaxed max-w-xl mx-auto font-medium ${
                  isDarkCard ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                has demonstrated practical engineering proficiency in production cloud deployment by building, configuring, and launching a live HTTPS-secured web application on CodeHost Cloud Infrastructure.
              </p>

              {(resolvedDeploymentUrl || data.framework) && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                  {resolvedDeploymentUrl && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-[11px] font-mono font-semibold ${
                        isDarkCard
                          ? 'bg-white/[0.05] border-white/15 text-[#BFDBFE]'
                          : 'bg-[#F8F9FB] border-slate-200 text-[#0A0B0F]'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                      <Globe size={12} className={isDarkCard ? 'text-[#4D88FF]' : 'text-[#0052FF]'} />
                      <span>{resolvedDeploymentUrl}</span>
                    </span>
                  )}
                  {data.framework && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold ${
                        isDarkCard
                          ? 'bg-[#0052FF]/15 border-[#0052FF]/40 text-[#93C5FD]'
                          : 'bg-[#EEF4FF] border-[#C2D6FF] text-[#0052FF]'
                      }`}
                    >
                      <Terminal size={11} />
                      <span>{data.framework}</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* ─── 3-COLUMN AUTHORITY FOOTER (ZERO OVERLAP OR CLIPPING) ─── */}
            <div
              className={`relative z-10 pt-5 pb-3 sm:pb-4 border-t grid grid-cols-1 sm:grid-cols-3 items-end gap-6 ${
                isDarkCard ? 'border-white/14' : 'border-slate-200'
              }`}
            >
              {/* Left: Real Authorized Digital Signature */}
              <div
                data-testid="cert-signature-block"
                className="flex flex-col items-center sm:items-start text-center sm:text-left order-2 sm:order-1 pl-1 sm:pl-2"
              >
                <FounderSignature className={`h-14 sm:h-16 w-auto mb-1 ${isDarkCard ? 'text-white' : 'text-[#0A0B0F]'}`} />
                <div className={`w-44 sm:w-48 h-px mb-1.5 ${isDarkCard ? 'bg-white/35' : 'bg-slate-400'}`} />
                <p className={`text-xs font-extrabold tracking-wide ${isDarkCard ? 'text-white' : 'text-[#0A0B0F]'}`}>
                  Arsh Pathan
                </p>
                <p
                  className={`text-[10px] uppercase tracking-wider font-semibold ${
                    isDarkCard ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Founder &amp; Cloud Architect, CodeHost
                </p>
              </div>

              {/* Center: Bespoke CodeHost Curved Seal Badge */}
              <div className="flex flex-col items-center justify-center order-1 sm:order-2 -my-1">
                <CodeHostHolographicSeal dark={isDarkCard} />
              </div>

              {/* Right: Registry Ledger & Quiet-Zone QR Code */}
              <div className="flex items-end justify-center sm:justify-end gap-3.5 order-3 pr-1 sm:pr-2">
                <div className="text-right space-y-1.5">
                  <div>
                    <p
                      className={`text-[8px] font-bold uppercase tracking-widest ${
                        isDarkCard ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      Certificate ID
                    </p>
                    <p
                      className={`font-mono font-bold text-[11px] sm:text-xs ${
                        isDarkCard ? 'text-white' : 'text-[#0A0B0F]'
                      }`}
                    >
                      {data.certNumber}
                    </p>
                  </div>
                  <div>
                    <p
                      className={`text-[8px] font-bold uppercase tracking-widest ${
                        isDarkCard ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      Issued
                    </p>
                    <p
                      className={`font-semibold text-[11px] sm:text-xs ${
                        isDarkCard ? 'text-slate-200' : 'text-[#0A0B0F]'
                      }`}
                    >
                      {issueDateFormatted}
                    </p>
                  </div>
                  <div>
                    <p
                      className={`text-[8px] font-bold uppercase tracking-widest ${
                        isDarkCard ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      Status
                    </p>
                    <p
                      className={`font-extrabold text-[11px] ${
                        isDarkCard ? 'text-[#34D399]' : 'text-[#00875A]'
                      }`}
                    >
                      Verified Active
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-center shrink-0">
                  <div className="p-1.5 bg-white rounded-xl border border-[#0052FF]/45 shadow-xs mb-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrCodeUrl}
                      alt={`QR Code verification for ${data.certNumber}`}
                      width={66}
                      height={66}
                      className="rounded-sm block"
                    />
                  </div>
                  <p
                    className={`text-[7.5px] font-black uppercase tracking-widest ${
                      isDarkCard ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    Scan to Verify
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Credential Metadata Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 print:hidden">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#EEF4FF] text-[#0052FF] flex items-center justify-center shrink-0">
              <ShieldCheck size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Issued To</p>
              <p className="text-sm font-black text-[#0A0B0F] truncate capitalize">{data.recipientName}</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#EEF4FF] text-[#0052FF] flex items-center justify-center shrink-0">
              <Calendar size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Issue Date</p>
              <p className="text-sm font-black text-[#0A0B0F] truncate">{issueDateFormatted}</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#E8F8F2] text-[#00875A] flex items-center justify-center shrink-0">
              <Globe size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Verified Deployment</p>
              <p className="text-xs font-mono font-bold text-[#0A0B0F] truncate">
                {resolvedDeploymentUrl || 'CodeHost Cloud Platform'}
              </p>
            </div>
          </div>
        </div>

        {/* Visitor Referral CTA Card */}
        {!isOwner && (
          <div className="bg-[#000000] text-white rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6 print:hidden border border-[#0052FF]/45 relative overflow-hidden">
            <div
              className="absolute inset-0 pointer-events-none opacity-45"
              style={{
                background: 'radial-gradient(60% 90% at 15% 0%, rgba(0, 82, 255, 0.28), transparent 70%)',
              }}
              aria-hidden="true"
            />
            <div className="relative z-10 space-y-2 text-center md:text-left">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#0052FF]/15 rounded-full text-xs font-bold text-[#93C5FD] border border-[#0052FF]/40">
                <Sparkles size={14} className="text-[#60A5FA]" />
                <span>Free Student &amp; Developer Cloud Hosting</span>
              </div>
              <h3 className="text-2xl font-black tracking-tight leading-tight">
                Want your own verified Cloud Deployment Certificate?
              </h3>
              <p className="text-sm text-slate-300 max-w-xl">
                Deploy your Node.js, Python, Go, or Docker app in 30 seconds via GitHub, ZIP, or AI MCP. Join with{' '}
                <strong className="text-white">{data.recipientName}</strong>&apos;s invite and get{' '}
                <strong className="text-[#60A5FA]">+25 free credits</strong> immediately.
              </p>
            </div>

            <Link
              href={referralSignupUrl}
              className="relative z-10 inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-[#0052FF] hover:bg-[#0040D6] text-white font-extrabold text-sm rounded-xl shadow-xs transition transform active:scale-[0.98] shrink-0 cursor-pointer"
            >
              <span>Deploy Free &amp; Claim 25 Credits</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        )}

        {/* Footer */}
        <div className="text-center text-xs text-slate-500 pt-2 print:hidden flex flex-col sm:flex-row items-center justify-between gap-2 max-w-[1060px] mx-auto">
          <p>© {new Date().getFullYear()} CodeHost Cloud Services. All rights reserved.</p>
          <p className="font-mono font-semibold text-slate-500">code-host.online</p>
        </div>
      </div>
    </div>
  );
}
