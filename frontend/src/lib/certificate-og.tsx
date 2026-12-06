import { ImageResponse } from 'next/og';
import {
  FOUNDER_SIGNATURE_PATH,
  FOUNDER_SIGNATURE_STROKE_WIDTH,
  FOUNDER_SIGNATURE_VIEWBOX,
} from '@/components/FounderSignature';

export interface OgCertificatePayload {
  recipientName?: string;
  certNumber?: string;
  issuedAt?: string;
  projectName?: string;
  framework?: string;
  liveUrl?: string;
}

export async function fetchCertificateForOg(id: string): Promise<OgCertificatePayload | null> {
  const candidateUrls = [
    process.env.NEXT_PUBLIC_API_URL
      ? `${process.env.NEXT_PUBLIC_API_URL}/certificates/verify/${encodeURIComponent(id)}`
      : null,
    `https://api.code-host.online/certificates/verify/${encodeURIComponent(id)}`,
    `http://localhost:4000/certificates/verify/${encodeURIComponent(id)}`,
  ].filter(Boolean) as string[];

  for (const url of candidateUrls) {
    try {
      const res = await fetch(url, {
        next: { revalidate: 3600 },
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.valid && json?.certificate) {
          return json.certificate as OgCertificatePayload;
        }
      }
    } catch {
      // Try next endpoint
    }
  }
  return null;
}

export function renderCertificateOgImage(
  cert: OgCertificatePayload | null,
  id: string,
  size = { width: 1200, height: 630 }
) {
  if (!cert) {
    return new ImageResponse(
      (
        <div
          style={{
            width: `${size.width}px`,
            height: `${size.height}px`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#02050D',
            fontFamily: 'sans-serif',
            color: '#FFFFFF',
          }}
        >
          <div
            style={{
              fontSize: '18px',
              fontWeight: 800,
              color: '#4D88FF',
              letterSpacing: '4px',
              textTransform: 'uppercase',
              marginBottom: '12px',
            }}
          >
            CodeHost Verification Registry
          </div>
          <div style={{ fontSize: '42px', fontWeight: 900, color: '#FFFFFF' }}>
            Certificate Not Found
          </div>
        </div>
      ),
      size
    );
  }

  const recipientName = cert.recipientName || 'Cloud Developer';
  const certNumber =
    cert.certNumber ||
    (id.length > 12 ? `${id.slice(0, 4).toUpperCase()}-${id.slice(-4).toUpperCase()}` : id.toUpperCase());
  const issuedDate = cert.issuedAt
    ? new Date(cert.issuedAt).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Verified';
  const deploymentHost = cert.liveUrl
    ? cert.liveUrl.replace(/^https?:\/\//, '')
    : cert.projectName
    ? `${cert.projectName.toLowerCase()}.code-host.online`
    : null;

  const sparkleCoords = [
    { top: '44px', left: '74px', size: 17, fill: '#FFFFFF' },
    { top: '60px', left: '1074px', size: 19, fill: '#60A5FA' },
    { top: '185px', left: '96px', size: 14, fill: '#93C5FD' },
    { top: '205px', left: '1026px', size: 15, fill: '#FFFFFF' },
    { top: '420px', left: '435px', size: 14, fill: '#FFFFFF' },
    { top: '405px', left: '720px', size: 15, fill: '#93C5FD' },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: `${size.width}px`,
          height: `${size.height}px`,
          display: 'flex',
          backgroundColor: '#F4F6FA',
          padding: '20px 26px',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            backgroundColor: '#02050D',
            borderRadius: '18px',
            border: '2px solid #0052FF',
            padding: '28px 54px 24px 54px',
            position: 'relative',
            overflow: 'hidden',
            color: '#FFFFFF',
          }}
        >
          {/* Radial Cobalt Top Glow */}
          <div
            style={{
              position: 'absolute',
              top: '-110px',
              left: '170px',
              width: '800px',
              height: '280px',
              background: 'radial-gradient(ellipse at center, rgba(0, 82, 255, 0.34), transparent 72%)',
              display: 'flex',
            }}
          />

          {/* Inner Silver Hairline Frame */}
          <div
            style={{
              position: 'absolute',
              top: '14px',
              left: '14px',
              right: '14px',
              bottom: '14px',
              borderRadius: '12px',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              display: 'flex',
            }}
          />

          {/* Corner Cobalt Foil Brackets */}
          <svg width="46" height="46" viewBox="0 0 56 56" fill="none" style={{ position: 'absolute', top: '16px', left: '16px' }}>
            <path d="M3 38V7C3 4.79086 4.79086 3 7 3H38" stroke="#0052FF" strokeWidth="3" />
            <rect x="7" y="7" width="6" height="6" rx="1" fill="#FFFFFF" />
          </svg>
          <svg width="46" height="46" viewBox="0 0 56 56" fill="none" style={{ position: 'absolute', top: '16px', right: '16px', transform: 'rotate(90deg)' }}>
            <path d="M3 38V7C3 4.79086 4.79086 3 7 3H38" stroke="#0052FF" strokeWidth="3" />
            <rect x="7" y="7" width="6" height="6" rx="1" fill="#FFFFFF" />
          </svg>
          <svg width="46" height="46" viewBox="0 0 56 56" fill="none" style={{ position: 'absolute', bottom: '16px', left: '16px', transform: 'rotate(-90deg)' }}>
            <path d="M3 38V7C3 4.79086 4.79086 3 7 3H38" stroke="#0052FF" strokeWidth="3" />
            <rect x="7" y="7" width="6" height="6" rx="1" fill="#FFFFFF" />
          </svg>
          <svg width="46" height="46" viewBox="0 0 56 56" fill="none" style={{ position: 'absolute', bottom: '16px', right: '16px', transform: 'rotate(180deg)' }}>
            <path d="M3 38V7C3 4.79086 4.79086 3 7 3H38" stroke="#0052FF" strokeWidth="3" />
            <rect x="7" y="7" width="6" height="6" rx="1" fill="#FFFFFF" />
          </svg>

          {/* Subtle Central Rosette Watermark */}
          <svg
            width="360"
            height="360"
            viewBox="0 0 400 400"
            style={{ position: 'absolute', top: '115px', left: '394px', opacity: 0.09 }}
          >
            <circle cx="200" cy="200" r="175" fill="none" stroke="#4D88FF" strokeWidth="1.5" strokeDasharray="4 4" />
            <circle cx="200" cy="200" r="138" fill="none" stroke="#FFFFFF" strokeWidth="1.2" />
            <circle cx="200" cy="200" r="95" fill="none" stroke="#4D88FF" strokeWidth="1" />
          </svg>

          {/* Diamond Glitter Sparkles */}
          {sparkleCoords.map((sp, i) => (
            <svg
              key={i}
              width={sp.size}
              height={sp.size}
              viewBox="0 0 24 24"
              style={{ position: 'absolute', top: sp.top, left: sp.left, opacity: 0.85 }}
            >
              <path d="M12 0 L14.5 9.5 L24 12 L14.5 14.5 L12 24 L9.5 14.5 L0 12 L9.5 9.5 Z" fill={sp.fill} />
            </svg>
          ))}

          {/* Header */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
              <svg width="32" height="32" viewBox="0 0 1024 1024" strokeWidth="70" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="512,520 820,730 512,920 204,730" fill="#124bb3" stroke="#124bb3" />
                <polygon points="512,320 820,530 512,720 204,530" fill="#4d88ff" stroke="#4d88ff" />
                <polygon points="512,120 820,320 512,520 204,320" fill="#ffffff" stroke="#ffffff" />
              </svg>
              <span style={{ fontSize: '20px', fontWeight: 900, color: '#FFFFFF', letterSpacing: '1.5px' }}>
                CodeHost
              </span>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#93C5FD', letterSpacing: '3px', marginLeft: '6px' }}>
                CLOUD AUTHORITY
              </span>
            </div>

            <div
              style={{
                fontSize: '46px',
                fontWeight: 900,
                color: '#FFFFFF',
                letterSpacing: '7px',
                fontFamily: 'serif',
                lineHeight: 1.05,
              }}
            >
              CERTIFICATE
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginTop: '6px' }}>
              <div style={{ width: '56px', height: '1.5px', backgroundColor: '#0052FF' }} />
              <span style={{ fontSize: '12px', fontWeight: 800, color: '#85ADFF', letterSpacing: '4px' }}>
                OF CLOUD DEPLOYMENT
              </span>
              <div style={{ width: '56px', height: '1.5px', backgroundColor: '#0052FF' }} />
            </div>
          </div>

          {/* Centerpiece Recipient */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
            <div style={{ fontSize: '17px', fontStyle: 'italic', color: '#CBD5E1', fontFamily: 'serif', marginBottom: '4px' }}>
              This is proudly presented to
            </div>
            <div
              style={{
                fontSize: '52px',
                fontWeight: 900,
                color: '#FFFFFF',
                fontFamily: 'serif',
                textTransform: 'capitalize',
                lineHeight: 1.1,
              }}
            >
              {recipientName}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '8px', marginBottom: '12px' }}>
              <div style={{ width: '150px', height: '2px', backgroundColor: '#4D88FF' }} />
              <div style={{ width: '8px', height: '8px', backgroundColor: '#0052FF', transform: 'rotate(45deg)' }} />
              <div style={{ width: '150px', height: '2px', backgroundColor: '#4D88FF' }} />
            </div>
            <div
              style={{
                fontSize: '12px',
                fontWeight: 800,
                color: '#DCE8FF',
                backgroundColor: 'rgba(0, 82, 255, 0.2)',
                border: '1px solid rgba(0, 82, 255, 0.75)',
                borderRadius: '999px',
                padding: '6px 20px',
                letterSpacing: '3px',
                marginBottom: '8px',
              }}
            >
              CERTIFIED CLOUD DEPLOYER
            </div>
            <div style={{ fontSize: '14.5px', color: '#CBD5E1', maxWidth: '760px', textAlign: 'center' }}>
              {deploymentHost
                ? `Verified live HTTPS production deployment at ${deploymentHost} on CodeHost Cloud Infrastructure.`
                : 'Built and launched a live HTTPS-secured web application on CodeHost Cloud Infrastructure.'}
            </div>
          </div>

          {/* Bottom Authority Footer */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              borderTop: '1px solid rgba(255, 255, 255, 0.16)',
              paddingTop: '12px',
            }}
          >
            {/* Signature */}
            <div style={{ display: 'flex', flexDirection: 'column', width: '280px' }}>
              <svg width="118" height="66" viewBox={FOUNDER_SIGNATURE_VIEWBOX} fill="none" style={{ marginBottom: '-4px' }}>
                <path
                  d={FOUNDER_SIGNATURE_PATH}
                  stroke="#FFFFFF"
                  strokeWidth={FOUNDER_SIGNATURE_STROKE_WIDTH}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <div style={{ width: '175px', height: '1px', backgroundColor: 'rgba(255,255,255,0.35)', marginBottom: '5px' }} />
              <span style={{ fontSize: '13px', fontWeight: 800, color: '#FFFFFF' }}>Arsh Pathan</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: '#94A3B8', letterSpacing: '1px' }}>
                FOUNDER, CODEHOST
              </span>
            </div>

            {/* Center Seal */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="84" height="84" viewBox="0 0 128 128">
                <circle cx="64" cy="64" r="52" fill="#0052FF" />
                <circle cx="64" cy="64" r="44" fill="#050812" stroke="#DCE8FF" strokeWidth="1.5" />
                <circle cx="64" cy="64" r="32" fill="#0A0B0F" stroke="#60A5FA" strokeWidth="1.5" />
                <g transform="translate(46, 36) scale(0.035)">
                  <polygon points="512,520 820,730 512,920 204,730" fill="#1D4ED8" />
                  <polygon points="512,320 820,530 512,720 204,530" fill="#4D88FF" />
                  <polygon points="512,120 820,320 512,520 204,320" fill="#FFFFFF" />
                </g>
              </svg>
            </div>

            {/* Right Ledger */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', width: '280px' }}>
              <span style={{ fontSize: '10px', fontWeight: 700, color: '#94A3B8', letterSpacing: '1.5px' }}>
                CERTIFICATE ID
              </span>
              <span style={{ fontSize: '15px', fontWeight: 900, color: '#FFFFFF', fontFamily: 'monospace', marginBottom: '4px' }}>
                {certNumber}
              </span>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#34D399' }}>
                Issued {issuedDate} · Verified
              </span>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#60A5FA', fontFamily: 'monospace', marginTop: '2px' }}>
                code-host.online
              </span>
            </div>
          </div>
        </div>
      </div>
    ),
    size
  );
}
