'use client';

import { Bell, Clapperboard, Coins, Compass, Crown, Home, Images, LockKeyhole, LogOut, MessageCircle, Search, Settings, Shield, User, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { use, useEffect, useRef, useState, type ReactNode } from 'react';
import { browser } from 'react-dom';
import { useApp } from './providers';
import { SearchDialog } from './search-dialog';
import { btn, Button, Empty, FullPageSpinner } from './ui';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}
/** Phones show the first five in the bar at the bottom; Private content is in the profile menu there. */
const NAV: NavItem[] = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/clips', label: 'Discover', icon: Compass },
  { href: '/shorts', label: 'Shorts', icon: Clapperboard },
  { href: '/chats', label: 'Chat', icon: MessageCircle },
  { href: '/collection', label: 'Collection', icon: Images },
  { href: '/private', label: 'Private content', icon: LockKeyhole },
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

/** True after scrolling down, false again as soon as they scroll up. */
function useScrolledAway(path: string) {
  const [away, setAway] = useState({ path, on: false });
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8 && y > 0) return;
      setAway({ path, on: y > last && y > 96 });
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [path]);
  return away.path === path && away.on;
}

/** The app around every page: a header, a sidebar from tablets up, and a floating tab bar on phones. */
export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const away = useScrolledAway(path);
  // On a phone these need the whole screen. Discover keeps the tab bar.
  const room = /^\/(c\/[^/]+\/chat|live\/[^/]+)$/.test(path);
  const whole = room || path === '/clips';
  return (
    <SignedIn>
      <a href="#main" className="sr-only z-[60] rounded-full bg-white px-5 py-3 font-medium text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <Header away={away} className={whole ? 'max-md:hidden' : ''} />
      <Sidebar path={path} away={away} />
      <main id="main" className={`flex flex-1 flex-col md:pl-20 md:pt-16 xl:pl-60 ${whole ? '' : 'pb-32 pt-16 md:pb-16'}`}>
        {children}
      </main>
      {!room && <TabBar path={path} />}
    </SignedIn>
  );
}

const isActive = (href: string, path: string) => (href === '/' ? path === '/' : path.startsWith(href));

function Badge({ n, what }: { n: number; what: string }) {
  if (!n) return null;
  return (
    <span className="absolute -right-2.5 -top-1.5 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-red px-1 text-[0.6875rem] font-semibold leading-none text-white">
      {n > 9 ? '9+' : n}
      <span className="sr-only"> {what}</span>
    </span>
  );
}

/** Goes away while reading down a page and comes back on the way up. Focus inside brings it back too. */
function Header({ away, className }: { away: boolean; className: string }) {
  const { me } = useApp();
  const [searching, setSearching] = useState(false);
  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 flex h-16 items-center gap-2 border-b border-rule bg-ink/90 px-4 backdrop-blur-xl transition-transform duration-300 ease-cut focus-within:translate-y-0 sm:gap-3 sm:px-5 ${away ? '-translate-y-full' : ''} ${className}`}
    >
      <Link href="/" aria-label="Pampr, home" className="flex min-h-11 items-center text-2xl font-semibold tracking-[-0.045em] text-fg xl:w-52">
        pampr
      </Link>
      <button
        type="button"
        onClick={() => setSearching(true)}
        className="hidden h-11 max-w-md flex-1 cursor-pointer items-center gap-3 rounded-full border border-rule bg-card px-4 text-left transition-colors hover:border-white/30 md:flex"
      >
        <Search className="size-5" aria-hidden /> Search characters, series and more
      </button>
      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <button type="button" onClick={() => setSearching(true)} aria-label="Search" className="icon-btn md:hidden">
          <Search className="size-[1.375rem]" aria-hidden />
        </button>
        <Link href="/pricing" className={btn(me?.premium ? 'plain' : 'red', 'max-sm:px-3')}>
          <Crown className="size-[1.125rem]" aria-hidden />
          <span className={me?.premium ? 'max-sm:sr-only' : ''}>Premium</span>
        </Link>
        <Link
          href="/pricing#tokens"
          aria-label={`${me?.tokens ?? 0} tokens`}
          title="Tokens"
          className="flex min-h-11 items-center gap-1.5 rounded-full px-2 font-medium tabular-nums text-fg transition-colors hover:bg-card sm:px-3"
        >
          <Coins className="size-5 text-warn" strokeWidth={1.8} aria-hidden /> {(me?.tokens ?? 0).toLocaleString('en-IN')}
        </Link>
        <ProfileMenu />
      </div>
      {searching && <SearchDialog onClose={() => setSearching(false)} />}
    </header>
  );
}

/** The browser's own popover: it closes on Escape or a tap outside, and focus goes back to the button. */
function ProfileMenu() {
  const { me, signOut } = useApp();
  const menu = useRef<HTMLDivElement>(null);
  const close = () => menu.current?.hidePopover();
  const item = 'flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl px-3.5 text-left font-medium text-fg transition-colors hover:bg-white/10';
  const news = me?.notifications ?? 0;
  const items: (NavItem & { only?: string; count?: number })[] = [
    { href: '/private', label: 'Private content', icon: LockKeyhole, only: 'md:hidden' },
    { href: '/pricing', label: 'Subscription', icon: Crown },
    { href: '/notifications', label: 'Notifications', icon: Bell, count: news },
    { href: '/settings', label: 'Settings', icon: Settings },
    ...(me?.role === 'ADMIN' ? [{ href: '/admin', label: 'Admin', icon: Shield }] : []),
  ];
  return (
    <>
      <button type="button" popoverTarget="profile-menu" aria-label={news ? `Your menu, ${news} new` : 'Your menu'} className="icon-btn border border-rule bg-card">
        <span className="relative">
          <User className="size-[1.375rem]" aria-hidden />
          <Badge n={news} what="new notifications" />
        </span>
      </button>
      <div ref={menu} id="profile-menu" popover="auto" className="menu glass-thick fixed inset-auto right-4 top-[4.25rem] m-0 w-64 rounded-[1.5rem] p-2 text-muted">
        <p className="truncate px-3.5 pb-2 pt-1.5 text-sm">{me?.email}</p>
        <ul>
          {items.map(({ href, label, icon: Icon, only = '', count: n = 0 }) => (
            <li key={href} className={only}>
              <Link href={href} onClick={close} className={item}>
                <Icon className="size-5" strokeWidth={1.8} aria-hidden />
                <span className="flex-1">{label}</span>
                {n > 0 && <span className="rounded-full bg-red px-2 text-[0.8125rem] tabular-nums text-white">{n}</span>}
              </Link>
            </li>
          ))}
          <li className="mt-1 border-t border-rule pt-1">
            <button
              type="button"
              className={item}
              onClick={() => {
                close();
                void signOut();
              }}
            >
              <LogOut className="size-5" strokeWidth={1.8} aria-hidden /> Log out
            </button>
          </li>
        </ul>
      </div>
    </>
  );
}

function TabBar({ path }: { path: string }) {
  const { me } = useApp();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
      <ul className="glass-thick flex w-full max-w-md justify-between rounded-full p-1.5">
        {NAV.slice(0, 5).map(({ href, label, icon: Icon }) => {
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
                  {href === '/chats' && <Badge n={me?.unread ?? 0} what="unread" />}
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

function Sidebar({ path, away }: { path: string; away: boolean }) {
  const { me } = useApp();
  return (
    <nav aria-label="Main" className="fixed inset-y-0 left-0 z-30 hidden w-20 border-r border-rule px-3 pt-20 md:block xl:w-60 xl:px-4">
      <ul className={`flex flex-col gap-1 transition-transform duration-300 ease-cut ${away ? '-translate-y-14' : ''}`}>
        {NAV.map(({ href, label, icon: Icon }) => {
          const on = isActive(href, path);
          return (
            <li key={href}>
              <Link
                href={href}
                title={label}
                aria-current={on ? 'page' : undefined}
                className={`flex min-h-12 items-center justify-center gap-4 rounded-full px-3.5 font-medium transition-colors xl:justify-start ${on ? 'bg-card text-fg' : 'text-muted hover:bg-card hover:text-fg'}`}
              >
                <span className="relative">
                  <Icon className="size-6" strokeWidth={on ? 2.2 : 1.7} aria-hidden />
                  {href === '/chats' && <Badge n={me?.unread ?? 0} what="unread" />}
                </span>
                <span className="sr-only xl:not-sr-only">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
