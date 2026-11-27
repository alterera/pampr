'use client';

import { Coins, LogOut, Shield } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useApp } from './providers';

/**
 * Authenticated app chrome: redirects to /signin when signed out.
 * `fullBleed` lets a page (Discover) lay out its own full-width sections and footer.
 */
export function AppShell({ children, fullBleed = false }: { children: ReactNode; fullBleed?: boolean }) {
  const { session, me, loading, signOut, openPurchase } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !session) router.replace('/signin');
  }, [loading, session, router]);

  if (loading || !session) return <FullPageSpinner />;

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-40 border-b border-white/5 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link href="/discover" className="bg-gradient-to-r from-rose-400 to-fuchsia-400 bg-clip-text text-xl font-extrabold tracking-tight text-transparent">
            pampr
          </Link>
          <div className="flex items-center gap-2">
            {me?.role === 'ADMIN' && (
              <Link href="/admin" className="flex items-center gap-1 rounded-full px-3 py-1.5 text-sm text-zinc-300 hover:bg-white/10">
                <Shield className="size-4" /> Admin
              </Link>
            )}
            <button
              onClick={() => openPurchase()}
              className="flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-sm font-semibold text-amber-300 hover:bg-amber-400/20"
              title="Your credits"
            >
              <Coins className="size-4" />
              {me ? me.creditBalance.toLocaleString('en-IN') : '…'}
            </button>
            <button
              onClick={async () => {
                await signOut();
                router.replace('/signin');
              }}
              className="rounded-full p-2 text-zinc-400 hover:bg-white/10 hover:text-white"
              title={me ? `Sign out (${me.email})` : 'Sign out'}
              aria-label="Sign out"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </header>
      <main className={fullBleed ? 'w-full flex-1' : 'mx-auto w-full max-w-5xl flex-1 px-4 py-6'}>{children}</main>
    </div>
  );
}

export function FullPageSpinner() {
  return (
    <div className="flex min-h-[60vh] flex-1 items-center justify-center">
      <div className="size-8 animate-spin rounded-full border-2 border-rose-500 border-t-transparent" />
    </div>
  );
}
