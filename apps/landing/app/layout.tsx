import type { Metadata, Viewport } from 'next';
import { Archivo } from 'next/font/google';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { appHref, SITE_URL } from '@/lib/site';
import './globals.css';

const archivo = Archivo({ subsets: ['latin', 'latin-ext'], axes: ['wdth'], variable: '--font-archivo' });

const title = 'Pampr: AI companions who spoil you';
const description = 'Come here and be looked after. Chat one-on-one with AI companions who listen, flirt and take their time with you, in Hinglish, Hindi or English. 18+.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: title, template: '%s | Pampr' },
  description,
  openGraph: { title, description, siteName: 'Pampr', type: 'website', locale: 'en_IN' },
};

export const viewport: Viewport = { themeColor: '#0c090a' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en-IN" data-scroll-behavior="smooth" className={`${archivo.variable} antialiased`}>
      <body className="tone-dark flex min-h-dvh flex-col">
        <a href="#main" className="sr-only z-[60] bg-white px-5 py-3 font-bold text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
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
