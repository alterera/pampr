/* eslint-disable @next/next/no-img-element -- media comes from Supabase Storage URLs (already Sharp-optimised) */
import Link from 'next/link';
import type { CompanionCard } from '@pampr/contracts';

/** Portrait card used by the trending rail: photo, name + age, a tag or bio snippet, online dot. */
export function CompanionTile({ c, priority = false }: { c: CompanionCard; priority?: boolean }) {
  const snippet = c.tags.slice(0, 2).join(' · ') || c.bio;
  return (
    <Link
      href={`/c/${c.id}`}
      className="group relative block aspect-[3/4] snap-start overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
    >
      {c.profilePhotoUrl ? (
        <img
          src={c.profilePhotoUrl}
          alt=""
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-rose-500 to-fuchsia-700" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
      {c.isOnline && <span className="absolute right-2 top-2 size-2.5 rounded-full bg-emerald-400 ring-2 ring-black/40" aria-label="Online" />}
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 p-2.5 sm:p-3">
        <p className="truncate text-sm font-semibold text-white sm:text-base">
          {c.name} <span className="font-normal text-zinc-300">{c.age}</span>
        </p>
        <p className="line-clamp-1 text-[11px] text-zinc-300 sm:text-xs">{snippet}</p>
      </div>
    </Link>
  );
}
