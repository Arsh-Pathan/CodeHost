import { permanentRedirect } from 'next/navigation';

export default function UptimePage() {
  permanentRedirect('/status');
}
