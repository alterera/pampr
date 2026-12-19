'use client';

import { ChevronDown, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ButtonLink, Logo } from './ui';

interface MenuGroup {
  label: string;
  links: { href: string; label: string; note: string }[];
}

const GROUPS: MenuGroup[] = [
  {
    label: 'Explore',
    links: [
      { href: '/#mood', label: 'Choose a mood', note: 'Comfort, flirt, spoil or tease' },
      { href: '/#features', label: 'What you can do', note: 'Feed, stories, chat, photos and video' },
      { href: '/#companions', label: 'Companions', note: 'See who’s been expecting you' },
      { href: '/#night', label: 'One evening', note: 'How a night with Pampr unfolds' },
      { href: '/#reviews', label: 'Reviews', note: 'What they say the morning after' },
      { href: '/#privacy', label: 'Our promises', note: 'What stays between you two' },
    ],
  },
  {
    label: 'Company',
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

const navItem = 'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 text-[0.9375rem] font-medium text-white transition-colors duration-200 hover:bg-white/10';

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

  // The page behind the mobile menu must not scroll, and the menu must not outlive a resize.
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
        className={`fixed inset-x-3 top-3 z-50 mx-auto max-w-[80rem] text-white [--fg:#fff] transition-[translate] duration-500 ease-cut sm:inset-x-6 ${hidden && !menu && !mobile ? '-translate-y-[calc(100%+3.5rem)]' : 'translate-y-0'}`}
      >
        {/* A floating bar. The glass is a layer behind the content, so the menus below can be glass too. */}
        <div className="relative flex h-14 items-center justify-between pl-5 pr-1.5 lg:pl-6">
          <span aria-hidden="true" className="glass-thick !absolute inset-0 -z-10 rounded-full" />
          <div onClick={closeAll}>
            <Logo />
          </div>

          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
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
                  className={`${navItem} ${on ? 'bg-white/10' : ''}`}
                >
                  {g.label}
                  <ChevronDown aria-hidden="true" className={`size-4 transition-[rotate] duration-300 ease-cut ${on ? 'rotate-180' : ''}`} />
                </button>
              );
            })}
            {PLAIN.map((l) => (
              <Link key={l.href} href={l.href} onPointerEnter={hover(null)} onClick={closeAll} className={navItem}>
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center">
            <button
              ref={mobileToggle}
              type="button"
              aria-expanded={mobile}
              aria-controls="mobile-menu"
              aria-label={mobile ? 'Close menu' : 'Open menu'}
              onClick={() => setMobile(!mobile)}
              className="mr-1 inline-flex size-11 cursor-pointer items-center justify-center lg:hidden"
            >
              {mobile ? <X className="size-6" strokeWidth={1.75} /> : <Menu className="size-6" strokeWidth={1.75} />}
            </button>
            <ButtonLink href={signInHref}>Sign in</ButtonLink>
          </div>
        </div>

        {/* Dropdowns. The padding bridges the gap to the bar, so the mouse never leaves the header on its way down. */}
        {GROUPS.map((g) => {
          const on = menu === g.label;
          return (
            <div
              key={g.label}
              id={`menu-${g.label}`}
              inert={!on}
              className={`absolute inset-x-0 top-full mx-auto hidden max-w-[46rem] origin-top pt-2.5 transition-[opacity,scale,translate,visibility] duration-400 ease-cut lg:block ${on ? 'visible z-10 scale-100 opacity-100' : 'invisible z-0 -translate-y-2 scale-[0.97] opacity-0'}`}
            >
              <ul className="glass-thick grid grid-cols-2 gap-1 rounded-[1.75rem] p-2.5">
                {g.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} onClick={closeAll} className="block h-full rounded-[1.15rem] px-5 py-3.5 transition-colors duration-200 hover:bg-white/12 focus-visible:-outline-offset-2">
                      <span className="block font-medium">{l.label}</span>
                      <span className="mt-0.5 block text-[0.9375rem] text-white/75">{l.note}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}

        {/* Menu for phones and tablets. */}
        <nav
          id="mobile-menu"
          aria-label="Mobile"
          inert={!mobile}
          className={`absolute inset-x-0 top-full origin-top pt-2.5 transition-[opacity,scale,translate,visibility] duration-400 ease-cut lg:hidden ${mobile ? 'visible scale-100 opacity-100' : 'invisible -translate-y-2 scale-[0.97] opacity-0'}`}
        >
          <div className="glass-thick max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain rounded-[1.75rem] px-5 py-2">
            {GROUPS.map((g) => {
              const on = section === g.label;
              return (
                <div key={g.label} className="border-b border-white/14">
                  <button type="button" aria-expanded={on} aria-controls={`mobile-${g.label}`} onClick={() => setSection(on ? null : g.label)} className="flex min-h-14 w-full cursor-pointer items-center justify-between text-xl focus-visible:-outline-offset-2">
                    {g.label}
                    <ChevronDown aria-hidden="true" strokeWidth={1.75} className={`size-5 transition-[rotate] duration-300 ease-cut ${on ? 'rotate-180' : ''}`} />
                  </button>
                  <div id={`mobile-${g.label}`} inert={!on} className={`grid transition-[grid-template-rows] duration-400 ease-cut ${on ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                    <ul className="overflow-hidden">
                      {g.links.map((l) => (
                        <li key={l.href} className="last:pb-3">
                          <Link href={l.href} onClick={closeAll} className="flex min-h-12 items-center text-white/80 focus-visible:-outline-offset-2">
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
              <Link key={l.href} href={l.href} onClick={closeAll} className="flex min-h-14 items-center border-b border-white/14 text-xl last:border-0 focus-visible:-outline-offset-2">
                {l.label}
              </Link>
            ))}
          </div>
        </nav>
      </header>
      <div aria-hidden="true" className={`pointer-events-none fixed inset-0 z-40 bg-ink transition-opacity duration-300 ${menu || mobile ? 'opacity-45' : 'opacity-0'}`} />
    </>
  );
}
