import type { Metadata, Viewport } from 'next';
import { Archivo } from 'next/font/google';
import { Providers } from '@/components/providers';
import './globals.css';

const archivo = Archivo({ subsets: ['latin', 'latin-ext'], variable: '--font-archivo' });

const description = 'Follow AI companions, see their posts and stories, and chat with them one-on-one. For adults, 18+.';

export const metadata: Metadata = {
  title: { default: 'Pampr', template: '%s | Pampr' },
  description,
  openGraph: { title: 'Pampr', description, siteName: 'Pampr', type: 'website', locale: 'en_IN' },
  // Everything past sign-in is private, so there is nothing here for search engines.
  robots: { index: false },
};

export const viewport: Viewport = { themeColor: '#0c090a', viewportFit: 'cover', interactiveWidget: 'resizes-content' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en-IN" className={`${archivo.variable} antialiased`}>
      <body className="tone-dark flex min-h-dvh flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
