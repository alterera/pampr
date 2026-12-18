import { AtSign, Camera, Send } from 'lucide-react';
import { siteHref } from '@/lib/site';

// A constant on purpose: Next 16 forbids `new Date()` while prerendering static pages.
const COPYRIGHT_YEAR = 2026;

const LINKS = [
  { href: siteHref('/about'), label: 'About' },
  { href: siteHref('/terms'), label: 'Terms' },
  { href: siteHref('/privacy'), label: 'Privacy' },
  { href: siteHref('/contact'), label: 'Contact / Grievance' },
];

// Social handles are placeholders until the founder creates the accounts.
const SOCIALS = [
  { label: 'Instagram', icon: Camera },
  { label: 'X / Twitter', icon: AtSign },
  { label: 'Telegram', icon: Send },
];

export function SiteFooter() {
  return (
    <footer className="mt-4 border-t border-white/5 bg-zinc-950">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          <span className="bg-gradient-to-r from-rose-400 to-fuchsia-400 bg-clip-text text-xl font-extrabold tracking-tight text-transparent">pampr</span>
          <p className="max-w-xs text-sm text-zinc-400">AI companion & lifestyle content platform. For adults 18+.</p>
          <div className="mt-1 flex gap-2">
            {SOCIALS.map(({ label, icon: Icon }) => (
              <span key={label} title={`${label} (coming soon)`} aria-label={`${label} (coming soon)`} className="rounded-full border border-white/10 p-2 text-zinc-500">
                <Icon className="size-4" />
              </span>
            ))}
          </div>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:flex sm:gap-6">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="text-zinc-300 hover:text-white">
              {l.label}
            </a>
          ))}
        </nav>
      </div>
      <div className="border-t border-white/5">
        <p className="mx-auto max-w-5xl px-4 py-4 text-xs text-zinc-500">© {COPYRIGHT_YEAR} Pampr. All rights reserved. All characters are fictional AI personas and are 18+.</p>
      </div>
    </footer>
  );
}
