'use client';

import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ButtonLink, Logo } from './ui';

const LINKS = [
  { href: '/#companions', label: 'Companions' },
  { href: '/#night', label: 'How it feels' },
  { href: '/#pricing', label: 'Pricing' },
  { href: '/about', label: 'About' },
];

/** `signInHref` comes from a server component, because lib/site.ts reads server-only settings. */
export function SiteHeader({ signInHref }: { signInHref: string }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className={`sticky top-0 z-50 border-b border-blush/10 backdrop-blur-lg ${open ? 'bg-wine-900' : 'bg-wine-900/75'}`}>
      <div className="shell flex h-16 items-center justify-between gap-4 sm:h-20">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex min-h-11 items-center rounded-full px-4 text-[0.95rem] text-blush transition-colors hover:text-cream">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <ButtonLink href={signInHref} variant="line" className="!min-h-11 !px-5 !text-[0.95rem]">
            Sign in
          </ButtonLink>
          <button
            ref={toggle}
            type="button"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen(!open)}
            className="inline-flex size-11 items-center justify-center rounded-full text-cream transition-colors hover:bg-blush/10 md:hidden"
          >
            {open ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </div>
      <nav id="mobile-menu" aria-label="Mobile" hidden={!open} className="border-t border-blush/10 bg-wine-900 md:hidden">
        <ul className="shell flex flex-col py-4">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} onClick={() => setOpen(false)} className="flex min-h-14 items-center font-display text-2xl text-cream">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
