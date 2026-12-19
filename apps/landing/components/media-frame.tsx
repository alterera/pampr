import Image from 'next/image';
import { MEDIA, type MediaKey, type MediaSlot } from '@/lib/media';

const TONES: Record<MediaSlot['tone'], [string, string, string]> = {
  rose: ['#e2667f', '#8f1f40', '#3a0c1c'],
  plum: ['#b0609f', '#5f1f55', '#260b25'],
  amber: ['#e8a46c', '#93452c', '#37140f'],
  wine: ['#b84a5f', '#641628', '#25070f'],
  coral: ['#f08b74', '#a83345', '#3d0f1b'],
  berry: ['#d04d86', '#751a4c', '#2b081d'],
};

/** Folds of silk, drawn in the slot's colours. Pure SVG, so it costs no download. */
function Silk({ id, tone }: { id: string; tone: MediaSlot['tone'] }) {
  const [light, mid, dark] = TONES[tone];
  const seed = [...id].reduce((n, c) => n + c.charCodeAt(0), 0) % 60;
  return (
    <svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 size-full">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="0.5" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset="0.5" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <filter id={`${id}-soft`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="15" />
        </filter>
      </defs>
      <rect width="400" height="500" fill={`url(#${id}-bg)`} />
      {/* Each fold is a dark valley with a lit ridge beside it, falling diagonally. */}
      <g filter={`url(#${id}-soft)`} fill="none" strokeLinecap="round">
        {Array.from({ length: 5 }, (_, i) => {
          const x = i * 125 - 150 + seed;
          const fold = `M${x + 190} -60 C ${x + 60 + seed} 120, ${x + 250 - seed} 290, ${x + 20} 580`;
          return (
            <g key={i}>
              <path d={fold} stroke={dark} strokeOpacity="0.75" strokeWidth={44 + ((i * 17 + seed) % 26)} />
              <path d={fold} transform="translate(46 6)" stroke={light} strokeOpacity="0.7" strokeWidth={20 + ((i * 11 + seed) % 14)} />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/** One slot from lib/media.ts. The parent sets the size and shape through className. */
export function MediaFrame({ slot, instance = 'a', sizes, priority = false, label = true, className = '' }: { slot: MediaKey; instance?: string; sizes: string; priority?: boolean; label?: boolean; className?: string }) {
  const media: MediaSlot = MEDIA[slot];
  return (
    <div className={`relative isolate overflow-hidden bg-wine-800 ${className}`}>
      {media.src && media.kind === 'photo' && <Image src={media.src} alt={media.alt} fill sizes={sizes} priority={priority} className="object-cover" />}
      {media.src && media.kind === 'video' && <video src={media.src} poster={media.poster} aria-label={media.alt} controls muted playsInline preload="none" className="absolute inset-0 size-full object-cover" />}
      {!media.src && (
        <>
          <Silk id={`silk-${slot}-${instance}`} tone={media.tone} />
          {label && (
            <span className="absolute inset-x-0 top-1/2 mx-auto w-fit -translate-y-1/2 rounded-full bg-wine-950/55 px-3 py-1 text-xs text-cream">
              {media.kind === 'video' ? 'Video' : 'Photo'} {media.size}
            </span>
          )}
        </>
      )}
    </div>
  );
}
