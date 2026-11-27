import { Coins, Heart, MessageCircle, Sparkles } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { appHref, SITE_URL } from '@/lib/site';

/**
 * Public landing page (placeholder; final design comes later).
 * Static and fast: no sign-in, no API calls. The dashboard is a separate app (frontend/) on its own domain.
 * Sign-in / sign-up live on the dashboard domain (NEXT_PUBLIC_APP_URL, e.g. app.givoraworld.com).
 */

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Pampr — AI Companions & Lifestyle Content',
  description: 'Meet AI companions with real personalities. Explore their world and chat one-on-one in Hinglish, Hindi or English.',
  openGraph: {
    title: 'Pampr — AI Companions & Lifestyle Content',
    description: 'Meet AI companions with real personalities. Explore their world and chat one-on-one.',
    url: SITE_URL,
    siteName: 'Pampr',
    type: 'website',
  },
};

const STEPS = [
  { icon: Heart, title: 'Discover', text: 'Browse AI companions from Mumbai, Bengaluru, Delhi and beyond, each with their own story.' },
  { icon: Sparkles, title: 'Explore', text: 'See their photo posts. Some are free, and exclusive ones unlock forever with credits.' },
  { icon: MessageCircle, title: 'Chat', text: 'Talk one-on-one, any time, in the language you’re comfortable with.' },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-40 border-b border-white/5 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link href="/" className="bg-gradient-to-r from-rose-400 to-fuchsia-400 bg-clip-text text-xl font-extrabold tracking-tight text-transparent">
            pampr
          </Link>
          <a href={appHref('/signin')} className="rounded-full border border-white/15 px-4 py-1.5 text-sm font-medium text-white hover:bg-white/10">
            Sign in
          </a>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-gradient-to-br from-rose-600/30 via-fuchsia-600/20 to-transparent blur-3xl" />
          <div className="relative mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 pb-16 pt-20 text-center sm:pt-28">
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-300">AI Companion & Lifestyle Content Platform</span>
            <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-6xl">
              Someone to talk to,{' '}
              <span className="bg-gradient-to-r from-rose-400 to-fuchsia-400 bg-clip-text text-transparent">whenever you want.</span>
            </h1>
            <p className="max-w-xl text-base text-zinc-300 sm:text-lg">Meet AI companions with real personalities. Follow their world and chat one-on-one in Hinglish, Hindi or English.</p>
            <div className="flex flex-col items-center gap-3 sm:flex-row">
              <a
                href={appHref('/signin')}
                className="rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 px-7 py-3 font-semibold text-white shadow-lg shadow-rose-500/20 transition hover:brightness-110"
              >
                Get started
              </a>
              <a href="#how-it-works" className="rounded-full px-5 py-3 text-sm font-medium text-zinc-300 hover:text-white">
                How it works
              </a>
            </div>
            <p className="text-xs text-zinc-500">For adults 18+. All companions are fictional AI characters.</p>
          </div>
        </section>

        <section id="how-it-works" className="mx-auto grid max-w-5xl scroll-mt-20 gap-4 px-4 pb-16 sm:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex flex-col gap-3 rounded-3xl border border-white/10 bg-white/[0.03] p-6">
              <Icon className="size-6 text-rose-400" />
              <h2 className="text-lg font-semibold text-white">{title}</h2>
              <p className="text-sm leading-relaxed text-zinc-400">{text}</p>
            </div>
          ))}
        </section>

        <section className="mx-auto max-w-5xl px-4 pb-20">
          <div className="flex flex-col items-center gap-4 rounded-3xl bg-gradient-to-br from-rose-600 via-fuchsia-700 to-indigo-900 p-8 text-center sm:p-12">
            <Coins className="size-10 text-amber-300" />
            <h2 className="text-2xl font-bold text-white sm:text-3xl">No subscriptions. Credits that never expire.</h2>
            <p className="max-w-lg text-sm text-white/80 sm:text-base">Start free and browse. Packs start at ₹69 with UPI. 1 credit per message, charged only after you get a reply.</p>
            <a href={appHref('/signin')} className="mt-2 rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-zinc-900 hover:bg-zinc-100">
              Create your free account
            </a>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
