import { NextRequest } from 'next/server';
import { fetchCertificateForOg, renderCertificateOgImage } from '@/lib/certificate-og';

export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const cert = await fetchCertificateForOg(id);
  return renderCertificateOgImage(cert, id);
}
