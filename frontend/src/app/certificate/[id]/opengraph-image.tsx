import { fetchCertificateForOg, renderCertificateOgImage } from '@/lib/certificate-og';

export const alt = 'CodeHost Official Cloud Deployment Certificate';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const runtime = 'nodejs';

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const cert = await fetchCertificateForOg(id);
  return renderCertificateOgImage(cert, id, size);
}
