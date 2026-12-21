import type { LiveCard as Live, PackCard as Pack, SeriesCard as Series } from '@pampr/contracts';
import { Check, Clapperboard, Coins, Image as Photo, LockKeyhole, Radio, Video } from 'lucide-react';
import Link from 'next/link';
import { count } from '@/lib/plans';

const COVER = 'size-full object-cover transition-transform duration-700 ease-cut group-hover:scale-[1.04]';
const SHADE = 'absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-gradient-to-t from-ink/95 via-ink/70 to-transparent p-3.5 pt-16';

/** How many photos and videos are inside. */
export function Counts({ photos, videos, className = '' }: Pick<Pack, 'photos' | 'videos'> & { className?: string }) {
  return (
    <span className={`flex flex-wrap items-center gap-x-3 text-sm ${className}`}>
      {photos > 0 && (
        <span className="flex items-center gap-1.5">
          <Photo className="size-4" aria-hidden /> {count(photos, 'photo')}
        </span>
      )}
      {videos > 0 && (
        <span className="flex items-center gap-1.5">
          <Video className="size-4" aria-hidden /> {count(videos, 'video')}
        </span>
      )}
    </span>
  );
}

/** Private content: blurred until it's theirs. */
export function PackCard({ p }: { p: Pack }) {
  return (
    <Link href={`/private/${p.id}`} className="group relative block aspect-[3/4] overflow-hidden rounded-[1.75rem] bg-card">
      {p.coverUrl && <img src={p.coverUrl} alt="" loading="lazy" className={`${COVER} ${p.owned ? 'object-top' : 'scale-110'}`} />}
      {!p.owned && <LockKeyhole className="absolute inset-x-0 top-[34%] mx-auto size-9 text-white drop-shadow-lg" strokeWidth={1.6} aria-hidden />}
      <span className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-ink/80 px-3 py-1 text-sm font-semibold tabular-nums text-white">
        {p.owned ? (
          <>
            <Check className="size-4 text-ok" aria-hidden /> Yours
          </>
        ) : (
          <>
            <Coins className="size-4 text-warn" aria-hidden /> {p.priceTokens}
            <span className="sr-only"> tokens</span>
          </>
        )}
      </span>
      <span className={SHADE}>
        <span className="title-sm line-clamp-2">{p.title}</span>
        <span className="text-sm text-white/85">{p.companion.name}</span>
        <Counts photos={p.photos} videos={p.videos} className="mt-1 text-white" />
      </span>
    </Link>
  );
}

/** A series of shorts. `rank` is its place in the top 10. */
export function SeriesCard({ s, rank }: { s: Series; rank?: number }) {
  return (
    <Link href={`/shorts/${s.id}`} className="group relative block aspect-[9/14] overflow-hidden rounded-[1.75rem] bg-card">
      {s.coverUrl && <img src={s.coverUrl} alt="" loading="lazy" className={COVER} />}
      {rank && (
        <span className="absolute left-3.5 top-1.5 text-[3.25rem] font-semibold leading-none tracking-[-0.06em] text-white drop-shadow-[0_2px_10px_rgb(0_0_0/0.7)]">
          <span className="sr-only">Number </span>
          {rank}
        </span>
      )}
      <span className={SHADE}>
        <span className="title-sm line-clamp-2">{s.title}</span>
        <span className="truncate text-sm text-white/85">{s.cast.map((c) => c.name).join(', ')}</span>
        <span className="mt-1 flex items-center gap-1.5 text-sm text-white">
          <Clapperboard className="size-4" aria-hidden /> {count(s.episodeCount, 'episode')}
        </span>
      </span>
    </Link>
  );
}

export function LiveCard({ l }: { l: Live }) {
  return (
    <Link href={`/live/${l.id}`} className="group relative block aspect-[3/4] overflow-hidden rounded-[1.75rem] bg-card">
      {(l.posterUrl ?? l.companion.profilePhotoUrl) && <img src={l.posterUrl ?? l.companion.profilePhotoUrl} alt="" loading="lazy" className={COVER} />}
      <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-red px-3 py-1 text-sm font-semibold text-white">
        <Radio className="size-4" aria-hidden /> Live
      </span>
      <span className={SHADE}>
        <span className="title-sm">{l.companion.name}</span>
        <span className="text-sm text-white/85">{l.title}</span>
        {l.viewers > 0 && <span className="text-sm text-white">{l.viewers} watching</span>}
      </span>
    </Link>
  );
}
