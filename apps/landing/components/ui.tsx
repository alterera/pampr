import Link from 'next/link';
import type { ReactNode } from 'react';

export function Logo() {
  return (
    <Link href="/" className="inline-flex min-h-11 items-center font-display text-[1.75rem] font-medium italic leading-none tracking-tight text-cream">
      pampr
    </Link>
  );
}

const BUTTON = {
  solid: 'bg-rose-hot text-white shadow-[0_12px_40px_-12px_rgb(216_31_79/0.7)] hover:bg-[#c01743]',
  line: 'border border-blush/30 text-cream hover:border-blush/60 hover:bg-blush/10',
};

/** A link that looks like a button. Pass an absolute URL for the app, or a path / #anchor for this site. */
export function ButtonLink({ href, variant = 'solid', className = '', children }: { href: string; variant?: keyof typeof BUTTON; className?: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className={`inline-flex min-h-12 items-center justify-center rounded-full px-7 text-base font-semibold transition-[background-color,border-color,scale] duration-200 active:scale-[0.98] ${BUTTON[variant]} ${className}`}
    >
      {children}
    </a>
  );
}
