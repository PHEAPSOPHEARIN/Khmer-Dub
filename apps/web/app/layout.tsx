import type { Metadata } from 'next';
import { Figtree, Noto_Sans_Khmer, Noto_Sans_SC } from 'next/font/google';
import './globals.css';

const ui = Figtree({ subsets: ['latin'], variable: '--font-ui', display: 'swap' });
const khmer = Noto_Sans_Khmer({ subsets: ['khmer'], variable: '--font-km', display: 'swap' });
const chinese = Noto_Sans_SC({ subsets: ['latin'], variable: '--font-zh', display: 'swap', weight: ['400', '500'] });

export const metadata: Metadata = { title: 'Khmer Dub', description: 'Dub Chinese videos into Khmer in batches' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${khmer.variable} ${chinese.variable}`}>
      <body>{children}</body>
    </html>
  );
}
