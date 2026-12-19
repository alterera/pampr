import Link from 'next/link';
import type { ReactNode } from 'react';

export function Logo() {
  return (
    <Link href="/" className="display inline-flex min-h-11 items-center text-[1.9rem] !leading-none">
      pampr
    </Link>
  );
}

const BUTTON = {
  solid: 'bg-red text-white [--fill:var(--color-white)] hover:text-ink',
  line: 'border-2 border-fg text-fg [--fill:var(--fg)] hover:text-surface',
  white: 'bg-white text-ink [--fill:var(--color-ink)] hover:text-white',
};

/** A link that looks like a button. Pass an absolute URL for the app, or a path / #anchor for this site. */
export function ButtonLink({ href, variant = 'solid', className = '', children }: { href: string; variant?: keyof typeof BUTTON; className?: string; children: ReactNode }) {
  return (
    <a href={href} className={`fill-hover inline-flex min-h-13 items-center justify-center px-7 text-base font-bold ${BUTTON[variant]} ${className}`}>
      {children}
    </a>
  );
}
