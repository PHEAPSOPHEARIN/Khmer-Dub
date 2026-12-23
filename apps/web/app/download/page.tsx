import type { Metadata } from 'next';
import { Downloader } from '@/components/Downloader';

export const metadata: Metadata = { title: 'Download videos · Khmer Dub' };

export default function Page() {
  return <Downloader />;
}
