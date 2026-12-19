'use client';

import { ArrowRight, ChevronDown, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ButtonLink, Logo } from './ui';

interface MenuGroup {
  label: string;
  title: string;
  links: { href: string; label: string; note: string }[];
}

const GROUPS: MenuGroup[] = [
  {
    label: 'Explore',
    title: 'Start with a feeling',
    links: [
      { href: '/#mood', label: 'Choose a mood', note: 'Comfort, flirt, spoil or tease' },
      { href: '/#features', label: 'What she can do', note: 'Characters, chat, photos and video' },
      { href: '/#companions', label: 'Companions', note: 'See who’s been expecting you' },
      { href: '/#night', label: 'One evening', note: 'How a night with Pampr unfolds' },
      { href: '/#reviews', label: 'Reviews', note: 'What they say the morning after' },
      { href: '/#privacy', label: 'Our promises', note: 'What stays between you two' },
    ],
  },
  {
    label: 'Company',
    title: 'The people behind it',
    links: [
      { href: '/about', label: 'About', note: 'Why we built Pampr' },
      { href: '/contact', label: 'Contact', note: 'Help, payments and grievances' },
      { href: '/privacy', label: 'Privacy policy', note: 'What happens to your data' },
      { href: '/terms', label: 'Terms of service', note: 'The house rules' },
    ],
  },
];

const PLAIN = [
  { href: '/#pricing', label: 'Pricing' },
  { href: '/#questions', label: 'Questions' },
];

const navItem = 'inline-flex min-h-11 items-center gap-1.5 px-4 text-[0.95rem] font-medium text-white';

/** Hides while the visitor scrolls down and comes back as soon as they scroll up. */
function useHideOnScroll() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = scrollY;
    const onScroll = () => {
      const y = scrollY;
      if (y < 96) setHidden(false);
      else if (Math.abs(y - last) < 6) return; // ignore jitter
      else setHidden(y > last);
      last = y;
    };
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, []);
  return [hidden, setHidden] as const;
}

/** `signInHref` comes from a server component, because lib/site.ts reads server-only settings. */
export function SiteHeader({ signInHref }: { signInHref: string }) {
  const [hidden, setHidden] = useHideOnScroll();
  const [menu, setMenu] = useState<string | null>(null); // desktop dropdown
  const [mobile, setMobile] = useState(false);
  const [section, setSection] = useState<string | null>(GROUPS[0].label); // open group in the mobile menu
  const header = useRef<HTMLElement>(null);
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const pinned = useRef(false); // opened by click or keyboard, not just by hovering
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);

  const openMenu = (label: string, pin: boolean) => {
    clearTimeout(closing.current);
    pinned.current = pin;
    setMenu(label);
  };
  const closeAll = () => {
    clearTimeout(closing.current);
    setMenu(null);
    setMobile(false);
  };

  useEffect(() => () => clearTimeout(closing.current), []);

  useEffect(() => {
    if (!menu && !mobile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (mobile) mobileToggle.current?.focus();
      else header.current?.querySelector<HTMLElement>(`[aria-controls="menu-${menu}"]`)?.focus();
      setMenu(null);
      setMobile(false);
    };
    const onDown = (e: Event) => {
      if (!header.current?.contains(e.target as Node)) setMenu(null);
    };
    addEventListener('keydown', onKey);
    addEventListener('pointerdown', onDown);
    return () => {
      removeEventListener('keydown', onKey);
      removeEventListener('pointerdown', onDown);
    };
  }, [menu, mobile]);

  // The page behind the full-screen mobile menu must not scroll, and the menu must not outlive a resize.
  useEffect(() => {
    if (!mobile) return;
    const wide = matchMedia('(min-width: 64rem)');
    const onWide = () => wide.matches && setMobile(false);
    wide.addEventListener('change', onWide);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      wide.removeEventListener('change', onWide);
      document.documentElement.style.overflow = '';
    };
  }, [mobile]);

  const hover = (label: string | null) => (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    if (label) openMenu(label, pinned.current && menu === label);
    else setMenu(null);
  };

  return (
    <>
      <header
        ref={header}
        onPointerEnter={() => clearTimeout(closing.current)}
        onPointerLeave={(e) => {
          // A short grace period, so cutting a corner with the mouse doesn't close the menu.
          if (e.pointerType === 'mouse') closing.current = setTimeout(() => setMenu(null), 180);
        }}
        onFocus={() => setHidden(false)}
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) closeAll();
        }}
        className={`tone-dark sticky top-0 z-50 border-b border-rule transition-[translate] duration-500 ease-cut ${hidden && !menu && !mobile ? '-translate-y-full' : 'translate-y-0'}`}
      >
        <div className="shell relative z-20 flex h-16 items-center justify-between gap-6 bg-ink lg:h-[4.5rem]">
          <div onClick={closeAll}>
            <Logo />
          </div>

          <nav aria-label="Main" className="hidden h-full items-center lg:flex">
            {GROUPS.map((g) => {
              const on = menu === g.label;
              return (
                <button
                  key={g.label}
                  type="button"
                  aria-expanded={on}
                  aria-controls={`menu-${g.label}`}
                  onPointerEnter={hover(g.label)}
                  onClick={() => (on && pinned.current ? setMenu(null) : openMenu(g.label, true))}
                  className={`${navItem} relative h-full cursor-pointer after:absolute after:inset-x-4 after:bottom-0 after:h-[3px] after:origin-left after:bg-red after:transition-[scale] after:duration-300 after:ease-cut ${on ? 'after:scale-x-100' : 'after:scale-x-0'}`}
                >
                  {g.label}
                  <ChevronDown aria-hidden="true" className={`size-4 transition-[rotate] duration-300 ease-cut ${on ? 'rotate-180' : ''}`} />
                </button>
              );
            })}
            {PLAIN.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onPointerEnter={hover(null)}
                onClick={closeAll}
                className={`${navItem} relative h-full after:absolute after:inset-x-4 after:bottom-0 after:h-[3px] after:origin-left after:scale-x-0 after:bg-red after:transition-[scale] after:duration-300 after:ease-cut hover:after:scale-x-100`}
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1 sm:gap-3">
            <ButtonLink href={signInHref} className="!min-h-11 !px-6 !text-[0.95rem]">
              Sign in
            </ButtonLink>
            <button
              ref={mobileToggle}
              type="button"
              aria-expanded={mobile}
              aria-controls="mobile-menu"
              aria-label={mobile ? 'Close menu' : 'Open menu'}
              onClick={() => setMobile(!mobile)}
              className="-mr-2.5 inline-flex size-11 cursor-pointer items-center justify-center text-white lg:hidden"
            >
              {mobile ? <X className="size-7" /> : <Menu className="size-7" />}
            </button>
          </div>
        </div>

        {/* Dropdowns: each unrolls from under the bar; the next one unrolls over the last. */}
        {GROUPS.map((g) => {
          const on = menu === g.label;
          return (
            <div
              key={g.label}
              id={`menu-${g.label}`}
              inert={!on}
              className={`absolute inset-x-0 top-full hidden border-b border-rule bg-ink transition-[clip-path,visibility] duration-450 ease-cut lg:block ${on ? 'visible z-10 [clip-path:inset(0_0_0_0)]' : 'invisible z-0 [clip-path:inset(0_0_100%_0)]'}`}
            >
              <div className="shell grid grid-cols-[1fr_2.4fr] gap-12 py-10">
                <p className="title-sm max-w-[9ch] !text-4xl">{g.title}</p>
                <ul className="grid grid-cols-2 border-l border-t border-rule">
                  {g.links.map((l, i) => (
                    <li
                      key={l.href}
                      style={{ transitionDelay: on ? `${80 + i * 40}ms` : '0ms' }}
                      className={`border-b border-r border-rule transition-[opacity,translate] duration-400 ease-cut ${on ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0'}`}
                    >
                      <Link href={l.href} onClick={closeAll} className="group flex h-full items-center justify-between gap-6 px-6 py-5 transition-colors duration-200 hover:bg-red focus-visible:bg-red focus-visible:-outline-offset-4">
                        <span>
                          <span className="block text-lg font-bold text-white">{l.label}</span>
                          <span className="mt-0.5 block text-[0.95rem] text-muted group-hover:text-white group-focus-visible:text-white">{l.note}</span>
                        </span>
                        <ArrowRight aria-hidden="true" className="size-5 shrink-0 -translate-x-2 text-white opacity-0 transition-[translate,opacity] duration-300 ease-cut group-hover:translate-x-0 group-hover:opacity-100" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })}

        {/* Full-screen menu for phones and tablets. */}
        <nav
          id="mobile-menu"
          aria-label="Mobile"
          inert={!mobile}
          className={`absolute inset-x-0 top-full flex h-[calc(100dvh-4rem)] flex-col overflow-y-auto overscroll-contain bg-ink transition-[clip-path,visibility] duration-500 ease-cut lg:hidden ${mobile ? 'visible [clip-path:inset(0_0_0_0)]' : 'invisible [clip-path:inset(0_0_100%_0)]'}`}
        >
          <div className="shell flex flex-1 flex-col pb-8">
            {GROUPS.map((g) => {
              const on = section === g.label;
              return (
                <div key={g.label} className="border-b border-rule">
                  <button type="button" aria-expanded={on} aria-controls={`mobile-${g.label}`} onClick={() => setSection(on ? null : g.label)} className="title-sm flex min-h-[4.5rem] w-full cursor-pointer items-center justify-between !text-4xl">
                    {g.label}
                    <ChevronDown aria-hidden="true" className={`size-7 text-red transition-[rotate] duration-300 ease-cut ${on ? 'rotate-180' : ''}`} />
                  </button>
                  <div id={`mobile-${g.label}`} inert={!on} className={`grid transition-[grid-template-rows] duration-400 ease-cut ${on ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                    <ul className="overflow-hidden">
                      {g.links.map((l) => (
                        <li key={l.href} className="last:pb-5">
                          <Link href={l.href} onClick={closeAll} className="flex min-h-12 items-center text-lg font-medium text-muted focus-visible:-outline-offset-4">
                            {l.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
            {PLAIN.map((l) => (
              <Link key={l.href} href={l.href} onClick={closeAll} className="title-sm flex min-h-[4.5rem] items-center border-b border-rule !text-4xl">
                {l.label}
              </Link>
            ))}
            <div className="mt-auto pt-8">
              <ButtonLink href={signInHref} className="w-full">
                Meet your companion
              </ButtonLink>
            </div>
          </div>
        </nav>
      </header>
      <div aria-hidden="true" className={`pointer-events-none fixed inset-0 z-40 hidden bg-ink transition-opacity duration-300 lg:block ${menu ? 'opacity-70' : 'opacity-0'}`} />
    </>
  );
}
