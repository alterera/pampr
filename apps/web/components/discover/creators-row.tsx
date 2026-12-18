/* eslint-disable @next/next/no-img-element -- media comes from Supabase Storage URLs */
import Link from 'next/link';
import type { CompanionCard } from '@pampr/contracts';

/** "Chat with Pampr Creators": single-row snap rail of companions in the `creators` category. */
export function CreatorsRow({ companions }: { companions: CompanionCard[] }) {
  if (companions.length === 0) return null;
  return (
    <section aria-labelledby="creators-title" className="flex flex-col gap-4">
      <div className="mx-auto w-full max-w-5xl px-4">
        <h2 id="creators-title" className="text-xl font-bold text-white sm:text-2xl">
          Chat with Pampr Creators
        </h2>
      </div>
      <div className="no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto overscroll-x-contain px-4 lg:px-[max(1rem,calc((100%_-_64rem)/2_+_1rem))]">
        {companions.map((c) => (
          <Link
            key={c.id}
            href={`/c/${c.id}`}
            className="group flex w-[88px] shrink-0 snap-start flex-col items-center gap-2 outline-none sm:w-[112px]"
          >
            <span className="relative block size-[88px] rounded-full bg-gradient-to-tr from-rose-500 to-fuchsia-500 p-[2px] transition group-hover:scale-105 group-focus-visible:ring-2 group-focus-visible:ring-rose-400 sm:size-[112px]">
              {c.profilePhotoUrl ? (
                <img src={c.profilePhotoUrl} alt="" loading="lazy" decoding="async" className="size-full rounded-full border-2 border-zinc-950 bg-zinc-800 object-cover" />
              ) : (
                <span className="block size-full rounded-full border-2 border-zinc-950 bg-zinc-800" />
              )}
              {c.isOnline && <span className="absolute bottom-1 right-1 size-3.5 rounded-full border-2 border-zinc-950 bg-emerald-400" aria-label="Online" />}
            </span>
            <span className="w-full truncate text-center text-sm font-medium text-zinc-200">{c.name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
