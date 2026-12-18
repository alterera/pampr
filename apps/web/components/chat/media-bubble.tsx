'use client';
/* eslint-disable @next/next/no-img-element -- previews come from Supabase Storage URLs */

import { Coins, Crown, Lock, Play } from 'lucide-react';
import type { ChatMediaView, MediaAllowance } from '@pampr/contracts';

/**
 * A photo/video the companion sent. Locked: blurred preview + one clear unlock button.
 * Unlocked: tap to open the viewer.
 */
export function MediaBubble({
  media,
  allowance,
  busy,
  onUnlock,
  onOpen,
}: {
  media: ChatMediaView;
  allowance: MediaAllowance | null;
  busy: boolean;
  onUnlock: () => void;
  onOpen: () => void;
}) {
  const video = media.type === 'VIDEO';
  const free = !media.unlocked && (allowance?.remaining ?? 0) > 0;
  const label = video ? 'video' : 'photo';

  return (
    <button
      type="button"
      onClick={media.unlocked ? onOpen : onUnlock}
      disabled={busy}
      aria-label={media.unlocked ? `Open ${label}` : `Unlock ${label}`}
      className="group relative w-56 overflow-hidden rounded-2xl rounded-bl-md border border-white/10 bg-zinc-800 text-left sm:w-64"
    >
      <div className="relative aspect-[4/5]">
        {media.previewUrl ? (
          <img src={media.previewUrl} alt="" className={`size-full object-cover transition duration-300 group-hover:scale-[1.03] ${media.unlocked ? '' : 'scale-105'}`} />
        ) : (
          <div className="size-full bg-gradient-to-br from-rose-900/60 via-zinc-800 to-fuchsia-900/60" />
        )}

        {media.unlocked ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black/10 opacity-90 transition group-hover:bg-black/25">
            <span className="rounded-full bg-black/50 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
              {video ? (
                <span className="flex items-center gap-1">
                  <Play className="size-3.5 fill-white" /> Play
                </span>
              ) : (
                'Tap to view'
              )}
            </span>
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/35 p-4 text-center text-white">
            <span className="rounded-full bg-black/50 p-3 backdrop-blur">
              {busy ? <span className="block size-5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Lock className="size-5" />}
            </span>
            <span className="text-sm font-medium drop-shadow">Private {label}</span>
            <span
              className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold shadow-lg ${
                free ? 'bg-gradient-to-r from-amber-200 to-amber-400 text-zinc-900' : 'bg-white text-zinc-900'
              }`}
            >
              {free ? (
                <>
                  <Crown className="size-4" /> Unlock free
                </>
              ) : (
                <>
                  Unlock · <Coins className="size-4 text-amber-500" /> {media.unlockPrice}
                </>
              )}
            </span>
            {free && <span className="text-[11px] text-white/80">{allowance!.remaining} Premium unlocks left this month</span>}
          </div>
        )}

        {video && (
          <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur">
            <Play className="size-3 fill-white" /> Video
          </span>
        )}
      </div>
      {media.caption && <p className="line-clamp-2 px-3 py-2 text-xs text-zinc-300">{media.caption}</p>}
    </button>
  );
}
