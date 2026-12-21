'use client';

import type { AdminOverview } from '@pampr/contracts';
import { ArrowLeft, ChevronDown, Clapperboard, Cpu, Flag, LayoutDashboard, Menu, PanelLeft, Users, Wallet, X, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { hrefOf, type Section } from './place';

type Todo = AdminOverview['todo'];
interface Item {
  section: Section;
  label: string;
  count?: (t: Todo) => number;
}
interface Group {
  label: string;
  icon: LucideIcon;
  items: Item[];
}

/** A group with one item is a plain link. */
const GROUPS: Group[] = [
  { label: 'Overview', icon: LayoutDashboard, items: [{ section: 'overview', label: 'Overview' }] },
  {
    label: 'Companions',
    icon: Users,
    items: [
      { section: 'companions', label: 'Everyone' },
      { section: 'media', label: 'Photos and videos', count: (t) => t.mediaDrafts },
      { section: 'test', label: 'Test chat' },
    ],
  },
  {
    label: 'Content',
    icon: Clapperboard,
    items: [
      { section: 'home', label: 'Home page' },
      { section: 'series', label: 'Series' },
      { section: 'packs', label: 'Private content' },
      { section: 'clips', label: 'Discover clips' },
      { section: 'live', label: 'Live rooms' },
    ],
  },
  {
    label: 'Money',
    icon: Wallet,
    items: [
      { section: 'costs', label: 'Costs and profit' },
      { section: 'plans', label: 'Plans and limits' },
      { section: 'codes', label: 'Promo codes' },
      { section: 'members', label: 'Members' },
    ],
  },
  { label: 'Reports', icon: Flag, items: [{ section: 'reports', label: 'Reports', count: (t) => t.reports }] },
  { label: 'AI models', icon: Cpu, items: [{ section: 'ai', label: 'AI models' }] },
];

const KEY = 'pampr-admin-nav';
interface Saved {
  folded: boolean;
  closed: string[];
}
function read(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '') as Partial<Saved>;
    return { folded: v.folded === true, closed: Array.isArray(v.closed) ? v.closed : [] };
  } catch {
    return { folded: false, closed: [] };
  }
}

interface NavProps {
  section: Section;
  todo?: Todo;
  /** May stop the click, when there is unsaved work. */
  onLeave: (e: MouseEvent<HTMLAnchorElement>, href: string) => void;
}

/** The admin's own navigation: a sidebar that folds to icons, and a drawer on phones. */
export function AdminNav(props: NavProps) {
  const [saved, setSaved] = useState(read);
  const drawer = useRef<HTMLDialogElement>(null);
  const { folded } = saved;

  function save(next: Saved) {
    setSaved(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* Private browsing: it just isn't remembered. */
    }
  }
  // Picking something closes the drawer, also when it's the page they are on.
  const onLeave: NavProps['onLeave'] = (e, href) => {
    drawer.current?.close();
    props.onLeave(e, href);
  };
  useEffect(() => {
    const d = drawer.current;
    return () => d?.close();
  }, []);

  const waiting = props.todo ? Object.values(props.todo).some((n) => n > 0) : false;
  return (
    <>
      <header className="sticky top-0 z-40 flex h-16 items-center gap-2 border-b border-rule bg-ink px-3 lg:hidden">
        <button type="button" className="icon-btn relative" aria-label={waiting ? 'Menu, something is waiting' : 'Menu'} onClick={() => drawer.current?.showModal()}>
          <Menu className="size-6" aria-hidden />
          {waiting && <span aria-hidden className="absolute right-2 top-2 size-2 rounded-full bg-red" />}
        </button>
        <Wordmark />
      </header>
      <dialog
        ref={drawer}
        aria-label="Admin menu"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="drawer tone-dark m-0 h-dvh max-h-none w-72 max-w-[85vw] border-r border-rule bg-ink-2"
      >
        <div className="flex min-h-full flex-col gap-6 p-3">
          <div className="flex items-center justify-between pl-3">
            <Wordmark />
            <button type="button" className="icon-btn" aria-label="Close menu" onClick={() => drawer.current?.close()}>
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <Groups {...props} onLeave={onLeave} saved={{ ...saved, folded: false }} save={save} />
          <BackToApp onLeave={onLeave} />
        </div>
      </dialog>

      <aside
        className={`sticky top-0 hidden h-dvh shrink-0 flex-col gap-4 overflow-hidden border-r border-rule px-3 py-4 transition-[width] duration-200 ease-cut lg:flex ${folded ? 'w-[4.5rem]' : 'w-64'}`}
      >
        <div className="flex h-11 items-center">
          {!folded && (
            <span className="flex-1 pl-3">
              <Wordmark />
            </span>
          )}
          <button
            type="button"
            className="icon-btn text-muted"
            aria-expanded={!folded}
            aria-label={folded ? 'Widen the menu' : 'Fold the menu'}
            title={folded ? 'Widen the menu' : 'Fold the menu'}
            onClick={() => save({ ...saved, folded: !folded })}
          >
            <PanelLeft className="size-5" aria-hidden />
          </button>
        </div>
        <div className="no-scrollbar -mx-1 min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-1">
          <Groups {...props} saved={saved} save={save} />
        </div>
        <BackToApp onLeave={props.onLeave} folded={folded} />
      </aside>
    </>
  );
}

const row = 'relative flex min-h-11 lg:min-h-10 w-full cursor-pointer items-center gap-3 whitespace-nowrap rounded-2xl px-3.5 text-left text-[0.9375rem] font-medium transition-colors';
const on = 'bg-white/12 text-fg';
const off = 'text-muted hover:bg-card hover:text-fg';

function Groups({ section, todo, onLeave, saved, save }: NavProps & { saved: Saved; save: (s: Saved) => void }) {
  const { folded, closed } = saved;
  const count = (i: Item) => (todo && i.count ? i.count(todo) : 0);
  return (
    <nav aria-label="Admin">
      <ul className="flex flex-col gap-0.5">
        {GROUPS.map(({ label, icon: Icon, items }) => {
          const here = items.some((i) => i.section === section);
          const total = items.reduce((n, i) => n + count(i), 0);
          const icon = (
            <span className="relative">
              <Icon className="size-5 shrink-0" strokeWidth={here ? 2.2 : 1.8} aria-hidden />
              {folded && total > 0 && <span aria-hidden className="absolute -right-1 -top-1 size-2 rounded-full bg-red" />}
            </span>
          );
          const text = <span className={`flex-1 transition-opacity duration-200 ${folded ? 'opacity-0' : ''}`}>{label}</span>;

          if (items.length === 1) {
            const href = hrefOf({ section: items[0].section });
            return (
              <li key={label}>
                <Link href={href} onClick={(e) => onLeave(e, href)} aria-current={here ? 'page' : undefined} title={folded ? label : undefined} className={`${row} ${here ? on : off}`}>
                  {icon}
                  {text}
                  {!folded && <Count n={total} />}
                </Link>
              </li>
            );
          }

          const open = !folded && !closed.includes(label);
          return (
            <li key={label}>
              <button
                type="button"
                aria-expanded={open}
                title={folded ? label : undefined}
                // Folded, it opens the menu at this group.
                onClick={() => save({ folded: false, closed: open ? [...closed, label] : closed.filter((x) => x !== label) })}
                className={`${row} ${here ? (open ? 'text-fg hover:bg-card' : on) : off}`}
              >
                {icon}
                {text}
                {!folded && !open && <Count n={total} />}
                {!folded && <ChevronDown className={`size-4 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden />}
              </button>
              <div inert={!open} className={`grid transition-[grid-template-rows,opacity] duration-200 ease-cut ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] opacity-0'}`}>
                <ul className="flex min-h-0 flex-col overflow-hidden pl-8">
                  {items.map((i) => {
                    const current = i.section === section;
                    const href = hrefOf({ section: i.section });
                    return (
                      <li key={i.section} className="last:pb-1">
                        <Link href={href} onClick={(e) => onLeave(e, href)} aria-current={current ? 'page' : undefined} className={`${row} ${current ? on : off}`}>
                          <span className="flex-1">{i.label}</span>
                          <Count n={count(i)} />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function BackToApp({ onLeave, folded }: Pick<NavProps, 'onLeave'> & { folded?: boolean }) {
  return (
    <Link href="/" onClick={(e) => onLeave(e, '/')} title={folded ? 'Back to the app' : undefined} className={`${row} ${off} mt-auto shrink-0`}>
      <ArrowLeft className="size-5 shrink-0" aria-hidden />
      <span className={`transition-opacity duration-200 ${folded ? 'opacity-0' : ''}`}>Back to the app</span>
    </Link>
  );
}

function Wordmark() {
  return (
    <span className="whitespace-nowrap text-xl font-semibold tracking-[-0.045em] text-fg">
      pampr <span className="font-normal text-muted">admin</span>
    </span>
  );
}

function Count({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="rounded-full bg-red px-2 text-[0.8125rem] tabular-nums text-white">
      {n > 99 ? '99+' : n}
      <span className="sr-only"> waiting</span>
    </span>
  );
}
