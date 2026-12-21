'use client';

import { ChevronDown, ChevronUp, Loader2, Play, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

/** Someone has seen it after this many seconds, or at the end of something shorter. */
const WATCHED_AFTER = 3;

export interface Reel {
  id: string;
  label: string;
  /** null = can't be played; `locked` says why. */
  url: string | null;
  posterUrl: string | null;
  /** On top of the video, at the bottom left. */
  info: ReactNode;
  /** The column of buttons on the right. */
  actions?: ReactNode;
  locked?: ReactNode;
}

interface Props {
  label: string;
  reels: Reel[];
  start?: number;
  /** Goes on to the next one at the end. Otherwise each one starts again. */
  advance?: boolean;
  onWatched?: (id: string) => void;
  /** A link ran out: load the list again. */
  onExpired?: () => void;
  className?: string;
}

/** Full-screen videos, one at a time: swipe, scroll, or use the arrow keys. Only the one on screen plays. */
export function SwipePlayer({ label, reels, start = 0, advance, onWatched, onExpired, className = '' }: Props) {
  const list = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(start);
  const [muted, setMuted] = useState(false);

  const go = useCallback((i: number, smooth = true) => {
    const el = list.current;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el?.scrollTo({ top: i * el.clientHeight, behavior: smooth && !calm ? 'smooth' : 'instant' });
  }, []);
  // Opens at the one they picked, and stays on the same one when the window changes size.
  const current = useRef(start);
  useLayoutEffect(() => {
    const el = list.current!;
    const resize = new ResizeObserver(() => go(current.current, false));
    resize.observe(el);
    return () => resize.disconnect();
  }, [go]);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      go(at + (e.key === 'ArrowDown' ? 1 : -1));
    }
    if (e.key === 'm') setMuted((m) => !m);
  }

  return (
    <div className={`relative flex justify-center gap-4 ${className}`} onKeyDown={onKeyDown}>
      <ul
        ref={list}
        aria-label={label}
        onScroll={(e) => {
          const i = Math.round(e.currentTarget.scrollTop / e.currentTarget.clientHeight);
          if (i !== at) setAt(i);
          current.current = i;
        }}
        className="no-scrollbar h-full w-full snap-y snap-mandatory overflow-y-auto overscroll-contain bg-black md:aspect-[9/16] md:w-auto md:max-w-full md:rounded-[1.75rem]"
      >
        {reels.map((r, i) => (
          <li key={r.id} aria-label={r.label} className="relative h-full snap-start snap-always overflow-hidden" inert={i !== at}>
            {Math.abs(i - at) <= 1 && (
              <Video
                reel={r}
                on={i === at}
                loop={!advance}
                muted={muted}
                onMuted={setMuted}
                onWatched={() => onWatched?.(r.id)}
                onEnd={() => advance && i < reels.length - 1 && go(i + 1)}
                onExpired={onExpired}
              />
            )}
          </li>
        ))}
      </ul>
      <div className="hidden flex-col justify-center gap-2 md:flex">
        <button type="button" onClick={() => go(at - 1)} disabled={at === 0} aria-label="Previous video" className="icon-btn border border-rule bg-card">
          <ChevronUp className="size-6" />
        </button>
        <button type="button" onClick={() => go(at + 1)} disabled={at >= reels.length - 1} aria-label="Next video" className="icon-btn border border-rule bg-card">
          <ChevronDown className="size-6" />
        </button>
      </div>
    </div>
  );
}

interface VideoProps {
  reel: Reel;
  on: boolean;
  loop: boolean;
  muted: boolean;
  onMuted: (muted: boolean) => void;
  onWatched: () => void;
  onEnd: () => void;
  onExpired?: () => void;
}

function Video({ reel, on, loop, muted, onMuted, onWatched, onEnd, onExpired }: VideoProps) {
  const video = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const seen = useRef(false);
  const { url } = reel;

  // Plays with sound if the browser lets it, and silently if it doesn't.
  useEffect(() => {
    const v = video.current;
    if (!v || !on) return;
    v.play().catch((e: unknown) => {
      if (!(e instanceof DOMException) || e.name !== 'NotAllowedError') return;
      if (v.muted) return setPaused(true);
      v.muted = true;
      onMuted(true);
      v.play().catch(() => setPaused(true));
    });
    return () => {
      v.pause();
      v.currentTime = 0;
    };
  }, [on, url, onMuted]);

  function toggle() {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => undefined);
    else v.pause();
  }
  function progress() {
    const v = video.current!;
    if (bar.current && v.duration) bar.current.style.scale = `${v.currentTime / v.duration} 1`;
    if (!seen.current && on && (v.currentTime >= WATCHED_AFTER || v.ended)) {
      seen.current = true;
      onWatched();
    }
  }

  return (
    <>
      {url ? (
        <>
          <video
            ref={video}
            src={url}
            poster={reel.posterUrl ?? undefined}
            muted={muted}
            loop={loop}
            playsInline
            preload={on ? 'auto' : 'metadata'}
            onClick={toggle}
            onPlay={() => setPaused(false)}
            onPause={() => on && !video.current?.ended && setPaused(true)}
            onPlaying={() => setWaiting(false)}
            onWaiting={() => setWaiting(true)}
            onTimeUpdate={progress}
            onEnded={() => {
              progress();
              onEnd();
            }}
            onError={onExpired}
            className="size-full cursor-pointer object-cover"
          />
          {waiting && !paused && on && <Loader2 className="pointer-events-none absolute inset-0 m-auto size-9 animate-spin text-white" aria-label="Loading" />}
          {/* The keyboard's way to pause; a tap anywhere does the same. */}
          <button
            type="button"
            onClick={toggle}
            aria-label={paused ? 'Play' : 'Pause'}
            className={`absolute inset-0 m-auto grid size-20 cursor-pointer place-items-center rounded-full bg-ink/55 text-white transition-opacity focus-visible:opacity-100 ${paused ? '' : 'pointer-events-none opacity-0'}`}
          >
            <Play className="ml-1 size-9 fill-current" />
          </button>
        </>
      ) : (
        <>
          {reel.posterUrl && <img src={reel.posterUrl} alt="" className="size-full object-cover brightness-[0.45]" />}
          <div className="absolute inset-0 grid place-items-center p-8 text-center">{reel.locked}</div>
        </>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end gap-3 bg-gradient-to-t from-ink/85 via-ink/40 to-transparent p-4 pb-[var(--reel-bottom,1.5rem)] pt-28">
        <div className="pointer-events-auto min-w-0 flex-1">{reel.info}</div>
        <div className="pointer-events-auto flex shrink-0 flex-col items-center gap-1 text-white">
          {url && (
            <button type="button" onClick={() => onMuted(!muted)} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} className="icon-btn">
              {muted ? <VolumeX className="size-6" /> : <Volume2 className="size-6" />}
            </button>
          )}
          {reel.actions}
        </div>
      </div>
      {url && (
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
          <div ref={bar} className="h-full origin-left bg-white" style={{ scale: '0 1' }} />
        </div>
      )}
    </>
  );
}
