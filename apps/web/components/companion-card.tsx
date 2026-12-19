import type { CompanionCard as Companion, InterestedIn } from '@pampr/contracts';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FollowButton } from './follow-button';
import { Avatar } from './ui';

export const WHO: { value: InterestedIn; label: string }[] = [
  { value: 'WOMEN', label: 'Women' },
  { value: 'MEN', label: 'Men' },
  { value: 'EVERYONE', label: 'Everyone' },
];

export const matches = (c: Companion, who: InterestedIn) => who === 'EVERYONE' || c.gender.toLowerCase() === (who === 'WOMEN' ? 'female' : 'male');

/** A portrait with the name on it. The link covers the card, and `children` (a button) sits on top. `plain` has no link. */
export function CompanionCard({ c, plain, children }: { c: Companion; plain?: boolean; children?: ReactNode }) {
  return (
    <div className="group relative aspect-[3/4] overflow-hidden rounded-[1.75rem] bg-card">
      {c.profilePhotoUrl && <img src={c.profilePhotoUrl} alt="" loading="lazy" className="size-full object-cover transition-transform duration-700 ease-cut group-hover:scale-[1.04]" />}
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-gradient-to-t from-ink/90 via-ink/60 to-transparent p-4 pt-20">
        <div>
          {plain ? (
            <p className="title-sm">{`${c.name}, ${c.age}`}</p>
          ) : (
            <Link href={`/c/${c.id}`} className="title-sm before:absolute before:inset-0 before:content-['']">
              {`${c.name}, ${c.age}`}
            </Link>
          )}
          <p className="text-sm text-white/80">{c.city}</p>
          <p className="mt-1 line-clamp-2 text-[0.9375rem] leading-snug text-white">{c.bio}</p>
        </div>
        {children && <div className="relative">{children}</div>}
      </div>
    </div>
  );
}

/** Small list of people to follow, for the side of Home and the end of the feed. */
export function Suggestions({ list }: { list: Companion[] }) {
  if (!list.length) return null;
  return (
    <section aria-labelledby="suggestions" className="flex flex-col gap-3">
      <h2 id="suggestions" className="font-medium text-fg">
        Meet someone new
      </h2>
      <ul className="flex flex-col gap-1">
        {list.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-1.5">
            <Link href={`/c/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar src={c.profilePhotoUrl} name={c.name} className="size-12" />
              <span className="min-w-0">
                <span className="block truncate font-medium text-fg">{c.name}</span>
                <span className="block truncate text-sm">{c.bio}</span>
              </span>
            </Link>
            <FollowButton id={c.id} name={c.name} />
          </li>
        ))}
      </ul>
    </section>
  );
}
