import type { CompanionCard as Companion, InterestedIn } from '@pampr/contracts';
import Link from 'next/link';

export const WHO: { value: InterestedIn; label: string }[] = [
  { value: 'WOMEN', label: 'Women' },
  { value: 'MEN', label: 'Men' },
  { value: 'EVERYONE', label: 'Everyone' },
];

export const matches = (c: Companion, who: InterestedIn) => who === 'EVERYONE' || c.gender.toLowerCase() === (who === 'WOMEN' ? 'female' : 'male');

/** A portrait with the name and what's going on between you. Opens the chat. */
export function CompanionCard({ c, eager }: { c: Companion; eager?: boolean }) {
  return (
    <Link href={`/c/${c.id}/chat`} className="group relative block aspect-[3/4] overflow-hidden rounded-[1.75rem] bg-card">
      {c.profilePhotoUrl && (
        <img src={c.profilePhotoUrl} alt="" loading={eager ? 'eager' : 'lazy'} className="size-full object-cover object-top transition-transform duration-700 ease-cut group-hover:scale-[1.04]" />
      )}
      <span className="absolute inset-x-0 bottom-0 flex flex-col bg-gradient-to-t from-ink/95 via-ink/70 to-transparent p-3.5 pt-20 sm:p-4 sm:pt-20">
        <span className="title-sm">{`${c.name}, ${c.age}`}</span>
        <span className="text-sm text-white/80">{c.city}</span>
        <span className="mt-1 line-clamp-4 text-[0.8125rem] leading-snug text-white sm:mt-1.5 sm:text-[0.9375rem]">{c.situation || c.bio}</span>
      </span>
    </Link>
  );
}
