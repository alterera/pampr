import type { CompanionCard as Companion, InterestedIn } from '@pampr/contracts';
import { Clapperboard, LockKeyhole, Radio, type LucideIcon } from 'lucide-react';
import Link from 'next/link';

export const WHO: { value: InterestedIn; label: string }[] = [
  { value: 'WOMEN', label: 'Women' },
  { value: 'MEN', label: 'Men' },
  { value: 'EVERYONE', label: 'Everyone' },
];

export const matches = (c: Companion, who: InterestedIn) => who === 'EVERYONE' || c.gender.toLowerCase() === (who === 'WOMEN' ? 'female' : 'male');

/** What else there is of them right now. The server decides, so a label is never wrong. */
export function offersOf({ offers }: Pick<Companion, 'offers'>): { href: string; label: string; icon: LucideIcon; live?: boolean }[] {
  return [
    ...(offers.live ? [{ href: `/live/${offers.live}`, label: 'Live', icon: Radio, live: true }] : []),
    ...(offers.series ? [{ href: `/shorts/${offers.series}`, label: 'Series', icon: Clapperboard }] : []),
    ...(offers.pack ? [{ href: `/private/${offers.pack}`, label: 'Private', icon: LockKeyhole }] : []),
  ];
}

/** A portrait with the name and what's going on between you. Opens the chat; the labels on top open the rest. */
export function CompanionCard({ c, eager }: { c: Companion; eager?: boolean }) {
  const offers = offersOf(c);
  return (
    <article className="group relative aspect-[3/4] overflow-hidden rounded-[1.75rem] bg-card">
      <Link href={`/c/${c.id}/chat`} className="absolute inset-0 rounded-[inherit]">
        {c.profilePhotoUrl && (
          <img src={c.profilePhotoUrl} alt="" loading={eager ? 'eager' : 'lazy'} className="size-full object-cover object-top transition-transform duration-700 ease-cut group-hover:scale-[1.04]" />
        )}
        <span className="absolute inset-x-0 bottom-0 flex flex-col bg-gradient-to-t from-ink/95 via-ink/70 to-transparent p-3.5 pt-20 sm:p-4 sm:pt-20">
          <span className="title-sm">{`${c.name}, ${c.age}`}</span>
          <span className="text-sm text-white/80">{c.city}</span>
          <span className="mt-1 line-clamp-3 text-[0.8125rem] leading-snug text-white sm:mt-1.5 sm:text-[0.9375rem]">{c.situation || c.bio}</span>
        </span>
      </Link>
      {offers.length > 0 && (
        <ul className="absolute left-1 top-1 flex flex-wrap sm:left-1.5 sm:top-1.5">
          {offers.map(({ href, label, icon: Icon, live }) => (
            <li key={label}>
              {/* The label is small; the area to touch isn't. */}
              <Link href={href} aria-label={`${label}: ${c.name}`} className="group/label flex min-h-11 items-center px-1">
                <span
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-white transition-[filter] group-hover/label:brightness-125 ${live ? 'bg-red' : 'bg-ink/75 backdrop-blur'}`}
                >
                  <Icon className="size-3.5" aria-hidden /> {label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
