import Link from 'next/link';
import { BUSINESS_NAME, SUPPORT_EMAIL } from '@/lib/site';
import { Logo } from './ui';

// A constant on purpose, so static pages don't depend on the day they were built.
const COPYRIGHT_YEAR = 2026;

const GROUPS = [
  {
    title: 'Explore',
    links: [
      { href: '/#companions', label: 'Companions' },
      { href: '/#pricing', label: 'Pricing' },
      { href: '/#questions', label: 'Questions' },
    ],
  },
  {
    title: 'Pampr',
    links: [
      { href: '/about', label: 'About' },
      { href: '/contact', label: 'Contact and grievance' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/privacy', label: 'Privacy policy' },
      { href: '/terms', label: 'Terms of service' },
    ],
  },
];

/** Frosted glass that starts clear and gets thicker on the way down, so whatever the page ends with fades out behind it. */
export function SiteFooter() {
  return (
    <footer className="frost relative isolate text-muted">
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <i />
        <i />
        <i />
      </div>
      <div className="shell grid gap-12 py-14 sm:py-16 lg:grid-cols-[1.4fr_2fr]">
        <div className="flex flex-col items-start gap-3">
          <Logo />
          <p className="max-w-xs leading-relaxed ">AI companions who make tonight about you. For adults 18 and over.</p>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-link inline-flex min-h-11 items-center">
            {SUPPORT_EMAIL}
          </a>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <h2 className="font-medium text-fg">{g.title}</h2>
              <ul className="mt-2">
                {g.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="inline-flex min-h-11 items-center transition-colors hover:text-fg">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-rule">
        <p className="shell py-6 text-sm leading-relaxed ">© {COPYRIGHT_YEAR} {BUSINESS_NAME}. Every companion is a fictional AI character and is written as an adult.</p>
      </div>
    </footer>
  );
}
