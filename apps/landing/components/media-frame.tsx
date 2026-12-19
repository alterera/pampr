import Image from 'next/image';
import { MEDIA, type MediaKey, type MediaSlot } from '@/lib/media';

/** [wall in shadow, wall in light] */
const TONES: Record<MediaSlot['tone'], [string, string]> = {
  rose: ['#3d0411', '#f0274a'],
  plum: ['#1d0a24', '#9a3fb0'],
  amber: ['#2b0f06', '#f2703d'],
  wine: ['#1c0508', '#b3122f'],
  coral: ['#33090a', '#ff5a4d'],
  berry: ['#2a0420', '#d81b73'],
};

/** Street light through window blinds, in the slot's colours. Pure SVG, so it costs no download. */
function Blinds({ id, tone }: { id: string; tone: MediaSlot['tone'] }) {
  const [shadow, light] = TONES[tone];
  const seed = [...id].reduce((n, c) => n + c.charCodeAt(0), 0);
  const left = 40 + (seed % 60);
  const pane = (x: number, w: number) => `${x + 70},0 ${x + w + 70},0 ${x + w - 70},500 ${x - 70},500`;
  return (
    <svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 size-full">
      <defs>
        <clipPath id={`${id}-window`}>
          <polygon points={pane(left, 130)} />
          <polygon points={pane(left + 146, 130)} />
        </clipPath>
      </defs>
      <rect width="400" height="500" fill={shadow} />
      <g clipPath={`url(#${id}-window)`} fill={light}>
        {Array.from({ length: 15 }, (_, i) => {
          const y = i * 44 - 20;
          return <polygon key={i} points={`0,${y + 40} 400,${y - 30} 400,${y - 4} 0,${y + 66}`} opacity={1 - i * 0.045} />;
        })}
      </g>
    </svg>
  );
}

/** One slot from lib/media.ts. The parent sets the size and shape through className. */
export function MediaFrame({ slot, instance = 'a', sizes, priority = false, label = true, className = '' }: { slot: MediaKey; instance?: string; sizes: string; priority?: boolean; label?: boolean; className?: string }) {
  const media: MediaSlot = MEDIA[slot];
  return (
    <div className={`relative isolate overflow-hidden bg-ink-2 ${className}`}>
      {media.src && media.kind === 'photo' && <Image src={media.src} alt={media.alt} fill sizes={sizes} priority={priority} className="object-cover" style={{ objectPosition: media.position }} />}
      {media.src && media.kind === 'video' && <video src={media.src} poster={media.poster} aria-label={media.alt} controls muted playsInline preload="none" className="absolute inset-0 size-full object-cover" />}
      {!media.src && (
        <>
          <Blinds id={`blinds-${slot}-${instance}`} tone={media.tone} />
          {label && (
            <span className="absolute bottom-3 right-3 rounded-full bg-ink px-3 py-1.5 text-xs text-white">
              {media.kind === 'video' ? 'Video' : 'Photo'} {media.size}
            </span>
          )}
        </>
      )}
    </div>
  );
}
