import Link from 'next/link';
import type { ReactNode } from 'react';

export function Logo() {
  return (
    <Link href="/" className="inline-flex min-h-11 items-center text-2xl font-semibold tracking-[-0.045em] text-fg">
      pampr
    </Link>
  );
}

const BUTTON = {
  red: 'glass-red text-white',
  glass: 'glass text-fg',
  white: 'bg-white text-ink',
};

/** A link that looks like a button; every button is the same height. Pass an absolute URL for the app, or a path / #anchor for this site. */
export function ButtonLink({ href, variant = 'red', className = '', children }: { href: string; variant?: keyof typeof BUTTON; className?: string; children: ReactNode }) {
  return (
    <a href={href} className={`btn ${BUTTON[variant]} ${className}`}>
      {children}
    </a>
  );
}

/** One message in a chat. `name` is read out to people who can't see which side it's on. */
export function Bubble({ from, name, className = '', children }: { from: 'her' | 'you'; name: string; className?: string; children: ReactNode }) {
  return (
    <div className={`bubble ${from === 'you' ? 'bubble-you self-end' : 'self-start'} ${className}`}>
      <span className="sr-only">{from === 'you' ? 'You: ' : `${name}: `}</span>
      {children}
    </div>
  );
}
