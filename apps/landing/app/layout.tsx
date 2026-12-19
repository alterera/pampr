import type { Metadata, Viewport } from 'next';
import { Bodoni_Moda, Figtree } from 'next/font/google';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { appHref, SITE_URL } from '@/lib/site';
import './globals.css';

const bodoni = Bodoni_Moda({ subsets: ['latin'], style: ['normal', 'italic'], axes: ['opsz'], variable: '--font-bodoni' });
const figtree = Figtree({ subsets: ['latin', 'latin-ext'], variable: '--font-figtree' });

const title = 'Pampr: AI companions who spoil you';
const description = 'Come here and be looked after. Chat one-on-one with AI companions who listen, flirt and take their time with you, in Hinglish, Hindi or English. 18+.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: title, template: '%s | Pampr' },
  description,
  openGraph: { title, description, siteName: 'Pampr', type: 'website', locale: 'en_IN' },
};

export const viewport: Viewport = { themeColor: '#1f0a12' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en-IN" data-scroll-behavior="smooth" className={`${bodoni.variable} ${figtree.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col text-blush">
        <a href="#main" className="sr-only z-[60] rounded-full bg-cream px-5 py-3 font-semibold text-wine-900 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
          Skip to content
        </a>
        <SiteHeader signInHref={appHref('/signin')} />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
