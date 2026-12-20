'use client';

import { Crown, Home, Images, MessageCircle, Shield, User, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { use, useEffect, useRef, type ReactNode } from 'react';
import { browser } from 'react-dom';
import { useApp } from './providers';
import { Button, Empty, FullPageSpinner } from './ui';

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/chats', label: 'Chats', icon: MessageCircle },
  { href: '/photos', label: 'My photos', icon: Images },
  { href: '/settings', label: 'Profile', icon: User },
];
const REFRESH_AFTER_MS = 30_000;

/** Only for people who are signed in and set up. Sends the others to /signin or /welcome. */
export function SignedIn({ children }: { children: ReactNode }) {
  use(browser('The app depends on the signed-in session.'));
  const { status, me, refreshMe } = useApp();
  const router = useRouter();
  const path = usePathname();
  const isNew = !!me && (!me.ageConfirmed || !me.interestedIn);

  useEffect(() => {
    if (status === 'out') router.replace(path === '/' ? '/signin' : `/signin?next=${encodeURIComponent(path)}`);
    else if (isNew) router.replace('/welcome');
  }, [status, isNew, path, router]);

  // Keeps the unread count and today's messages right while moving around or coming back to the tab.
  const last = useRef(0);
  useEffect(() => {
    last.current ||= Date.now();
    const refresh = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last.current < REFRESH_AFTER_MS) return;
      last.current = Date.now();
      void refreshMe();
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [path, refreshMe]);

  if (status === 'offline')
    return (
      <Empty page title="Can’t reach Pampr" action={<Button onClick={() => void refreshMe()}>Try again</Button>}>
        Check your connection. If it’s fine, we’re probably back in a minute.
      </Empty>
    );
  if (!me || isNew) return <FullPageSpinner />;
  return children;
}

/** The app around every page: a floating tab bar on phones, a sidebar from tablets up. */
export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const inChat = /^\/c\/[^/]+\/chat$/.test(path);
  return (
    <SignedIn>
      <a href="#main" className="sr-only z-[60] rounded-full bg-white px-5 py-3 font-medium text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <Sidebar path={path} />
      <main id="main" className={`flex flex-1 flex-col md:pl-20 xl:pl-60 ${inChat ? '' : 'pb-32 md:pb-12'}`}>
        {children}
      </main>
      {!inChat && <TabBar path={path} />}
    </SignedIn>
  );
}

const isActive = (href: string, path: string) => (href === '/' ? path === '/' : path.startsWith(href));

function Unread({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="absolute -right-2.5 -top-1.5 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-red px-1 text-[0.6875rem] font-semibold leading-none text-white">
      {count > 9 ? '9+' : count}
      <span className="sr-only"> unread</span>
    </span>
  );
}

function TabBar({ path }: { path: string }) {
  const { me } = useApp();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden">
      <ul className="glass-thick flex w-full max-w-sm justify-between rounded-full p-1.5">
        {NAV.map(({ href, label, icon: Icon }) => {
          const on = isActive(href, path);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={on ? 'page' : undefined}
                className={`flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 rounded-full text-[0.6875rem] font-medium transition-colors ${on ? 'bg-white/15 text-fg' : 'text-muted'}`}
              >
                <span className="relative">
                  <Icon className="size-[1.375rem]" strokeWidth={on ? 2.3 : 1.8} aria-hidden />
                  {href === '/chats' && <Unread count={me?.unread ?? 0} />}
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Sidebar({ path }: { path: string }) {
  const { me } = useApp();
  const items = me?.role === 'ADMIN' ? [...NAV, { href: '/admin', label: 'Admin', icon: Shield }] : NAV;
  const row = 'flex min-h-12 items-center justify-center gap-4 rounded-full px-3.5 font-medium transition-colors xl:justify-start';
  return (
    <header className="fixed inset-y-0 left-0 z-40 hidden w-20 flex-col border-r border-rule px-3 py-5 md:flex xl:w-60 xl:px-4">
      <Link href="/" aria-label="Pampr, home" className="mb-8 flex min-h-11 items-center justify-center text-2xl font-semibold tracking-[-0.045em] text-fg xl:justify-start xl:px-3.5">
        <span className="xl:hidden">p</span>
        <span className="hidden xl:inline">pampr</span>
      </Link>
      <nav aria-label="Main">
        <ul className="flex flex-col gap-1">
          {items.map(({ href, label, icon: Icon }) => {
            const on = isActive(href, path);
            return (
              <li key={href}>
                <Link href={href} title={label} aria-current={on ? 'page' : undefined} className={`${row} ${on ? 'bg-card text-fg' : 'text-muted hover:bg-card hover:text-fg'}`}>
                  <span className="relative">
                    <Icon className="size-6" strokeWidth={on ? 2.2 : 1.7} aria-hidden />
                    {href === '/chats' && <Unread count={me?.unread ?? 0} />}
                  </span>
                  <span className="sr-only xl:not-sr-only">{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <Link href="/pricing" title="Premium" className={`mt-auto ${row} ${me?.premium ? 'border border-rule text-fg' : 'glass-red text-white'}`}>
        <Crown className="size-5" aria-hidden />
        <span className="sr-only xl:not-sr-only">{me?.premium ? 'You’re Premium' : 'Go Premium'}</span>
      </Link>
    </header>
  );
}
