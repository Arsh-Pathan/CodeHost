import { ImageResponse } from 'next/og';

export const alt = 'CodeHost Official Cloud Deployment Certificate';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const runtime = 'nodejs';

async function getCertificate(id: string) {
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
        if (json.valid && json.certificate) {
          return json.certificate as {
            recipientName?: string;
            certNumber?: string;
            issuedAt?: string;
            projectName?: string;
          };
        }
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const cert = await getCertificate(id);

  if (!cert) {
    return new ImageResponse(
      (
        <div
          style={{
            width: '1200px',
            height: '630px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#FFFEFA',
            fontFamily: 'sans-serif',
            color: '#0B1F4B',
          }}
        >
          <div
            style={{
              fontSize: '20px',
              fontWeight: 800,
              color: '#64748B',
              letterSpacing: '3px',
              textTransform: 'uppercase',
              marginBottom: '12px',
            }}
          >
            CodeHost Verification Registry
          </div>
          <div style={{ fontSize: '42px', fontWeight: 900, color: '#0B1F4B' }}>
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

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          backgroundColor: '#E9EEF5',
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
            backgroundColor: '#FFFEFA',
            border: '2px solid #C59B38',
            padding: '30px 56px 26px 56px',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Inner Navy Hairline Frame */}
          <div
            style={{
              position: 'absolute',
              top: '12px',
              left: '12px',
              right: '12px',
              bottom: '12px',
              border: '1px solid rgba(11, 31, 75, 0.22)',
              display: 'flex',
            }}
          />

          {/* Top-Left Corner Navy/Gold Ribbon */}
          <svg
            width="165"
            height="165"
            viewBox="0 0 220 220"
            style={{ position: 'absolute', top: 0, left: 0 }}
          >
            <polygon points="0,0 205,0 0,205" fill="#0B1F4B" />
            <polygon points="0,0 165,0 0,165" fill="#14326E" />
            <polygon points="182,0 208,0 0,208 0,182" fill="#C59B38" />
          </svg>

          {/* Bottom-Right Corner Navy/Gold Ribbon */}
          <svg
            width="165"
            height="165"
            viewBox="0 0 220 220"
            style={{ position: 'absolute', bottom: 0, right: 0 }}
          >
            <polygon points="220,220 15,220 220,15" fill="#0B1F4B" />
            <polygon points="220,220 55,220 220,55" fill="#14326E" />
            <polygon points="38,220 12,220 220,12 220,38" fill="#C59B38" />
          </svg>

          {/* Subtle Central Rosette Watermark */}
          <svg
            width="380"
            height="380"
            viewBox="0 0 400 400"
            style={{ position: 'absolute', top: '105px', left: '384px', opacity: 0.05 }}
          >
            <circle cx="200" cy="200" r="170" fill="none" stroke="#0B1F4B" strokeWidth="1.5" />
            <circle cx="200" cy="200" r="135" fill="none" stroke="#C59B38" strokeWidth="1.5" />
            <circle cx="200" cy="200" r="95" fill="none" stroke="#0B1F4B" strokeWidth="1" />
          </svg>

          {/* Header */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
              <svg width="34" height="34" viewBox="0 0 1024 1024" strokeWidth="70" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="512,520 820,730 512,920 204,730" fill="#08245c" stroke="#08245c" />
                <polygon points="512,320 820,530 512,720 204,530" fill="#124bb3" stroke="#124bb3" />
                <polygon points="512,120 820,320 512,520 204,320" fill="#4d9dff" stroke="#4d9dff" />
              </svg>
              <span style={{ fontSize: '18px', fontWeight: 900, color: '#0B1F4B', letterSpacing: '4px' }}>
                CODEHOST
              </span>
            </div>

            <div
              style={{
                fontSize: '46px',
                fontWeight: 900,
                color: '#0B1F4B',
                letterSpacing: '6px',
                fontFamily: 'serif',
                lineHeight: 1.05,
              }}
            >
              CERTIFICATE
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '4px' }}>
              <div style={{ width: '48px', height: '1px', backgroundColor: '#C59B38' }} />
              <span style={{ fontSize: '12px', fontWeight: 800, color: '#9A7420', letterSpacing: '4px' }}>
                OF CLOUD DEPLOYMENT
              </span>
              <div style={{ width: '48px', height: '1px', backgroundColor: '#C59B38' }} />
            </div>
          </div>

          {/* Recipient Centerpiece */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '17px', fontStyle: 'italic', color: '#475569', fontFamily: 'serif', marginBottom: '4px' }}>
              This is to certify that
            </div>
            <div
              style={{
                fontSize: '50px',
                fontWeight: 900,
                color: '#0B1F4B',
                fontFamily: 'serif',
                textTransform: 'capitalize',
                lineHeight: 1.1,
              }}
            >
              {recipientName}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '8px', marginBottom: '10px' }}>
              <div style={{ width: '140px', height: '2px', backgroundColor: '#C59B38' }} />
              <div style={{ width: '8px', height: '8px', backgroundColor: '#C59B38', transform: 'rotate(45deg)' }} />
              <div style={{ width: '140px', height: '2px', backgroundColor: '#C59B38' }} />
            </div>
            <div
              style={{
                fontSize: '12px',
                fontWeight: 800,
                color: '#0B1F4B',
                backgroundColor: '#FAF5E6',
                border: '1px solid #C59B38',
                borderRadius: '999px',
                padding: '5px 18px',
                letterSpacing: '3px',
                marginBottom: '8px',
              }}
            >
              CERTIFIED CLOUD DEPLOYER
            </div>
            <div style={{ fontSize: '15px', color: '#475569', maxWidth: '760px', textAlign: 'center' }}>
              has successfully built and launched a live HTTPS-secured web application on CodeHost Cloud Infrastructure.
            </div>
          </div>

          {/* 3-Column Bottom Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              borderTop: '1px solid rgba(197, 155, 56, 0.4)',
              paddingTop: '14px',
            }}
          >
            {/* Left Signature */}
            <div style={{ display: 'flex', flexDirection: 'column', width: '280px' }}>
              <svg width="130" height="34" viewBox="0 0 210 56" fill="none">
                <path
                  d="M14 44 C20 22, 32 8, 37 12 C40 16, 27 37, 25 42 C24 44, 34 31, 44 30 C49 30, 46 39, 51 39 C57 39, 63 26, 69 27 C73 28, 69 39, 75 39 C82 39, 91 20, 96 14 C100 10, 91 39, 97 41 C102 42, 114 29, 124 28 C131 28, 128 38, 134 38 C142 38, 151 28, 160 29 C167 30, 164 37, 173 36 C183 35, 193 32, 200 33"
                  stroke="#0B1F4B"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <div style={{ width: '170px', height: '1px', backgroundColor: '#0B1F4B', marginBottom: '4px' }} />
              <span style={{ fontSize: '13px', fontWeight: 800, color: '#0B1F4B' }}>Arsh Pathan</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: '#64748B', letterSpacing: '1px' }}>
                FOUNDER, CODEHOST
              </span>
            </div>

            {/* Center Seal */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="86" height="86" viewBox="0 0 128 128">
                <circle cx="64" cy="64" r="50" fill="#C59B38" />
                <circle cx="64" cy="64" r="38" fill="#0B1F4B" stroke="#F3DC99" strokeWidth="2.5" />
                <g transform="translate(46, 36) scale(0.035)">
                  <polygon points="512,520 820,730 512,920 204,730" fill="#60A5FA" />
                  <polygon points="512,320 820,530 512,720 204,530" fill="#93C5FD" />
                  <polygon points="512,120 820,320 512,520 204,320" fill="#F3DC99" />
                </g>
              </svg>
            </div>

            {/* Right Ledger */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', width: '280px', paddingRight: '24px' }}>
              <span style={{ fontSize: '10px', fontWeight: 700, color: '#94A3B8', letterSpacing: '1.5px' }}>
                CERTIFICATE ID
              </span>
              <span style={{ fontSize: '15px', fontWeight: 900, color: '#0B1F4B', fontFamily: 'monospace', marginBottom: '4px' }}>
                {certNumber}
              </span>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                Issued {issuedDate} · Verified
              </span>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#1D4ED8', fontFamily: 'monospace', marginTop: '2px' }}>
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
