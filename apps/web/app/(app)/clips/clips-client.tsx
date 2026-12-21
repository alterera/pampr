'use client';

import type { ClipView } from '@pampr/contracts';
import { Flag, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';
import { useApp } from '@/components/providers';
import { SwipePlayer } from '@/components/swipe-player';
import { AiTag, Avatar, ButtonLink, Empty, FullPageSpinner } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const OPENS: Record<ClipView['opens']['kind'], { label: string; href: (id: string) => string }> = {
  CHAT: { label: 'Chat', href: (id) => `/c/${id}/chat` },
  SERIES: { label: 'Watch the series', href: (id) => `/shorts/${id}` },
  PACK: { label: 'See private content', href: (id) => `/private/${id}` },
};

/** Discover: short videos of different characters, each with one thing to do next. */
export function Clips() {
  const { report } = useApp();
  const { data: clips, error, reload } = useLoad<ClipView[]>('/clips');
  const renewed = useRef(false);

  if (!clips)
    return error ? (
      <Empty page title="Couldn’t load Discover">
        {error}
      </Empty>
    ) : (
      <FullPageSpinner />
    );
  if (!clips.length)
    return (
      <Empty page title="Nothing to discover yet" action={<ButtonLink href="/">Meet everyone</ButtonLink>}>
        Short videos of the characters will be here soon.
      </Empty>
    );
  return (
    <div className="md:flex md:justify-center md:p-4">
      <h1 className="sr-only">Discover</h1>
      <SwipePlayer
        label="Clips"
        className="h-dvh w-full [--reel-bottom:6.5rem] md:h-[calc(100dvh-6rem)] md:[--reel-bottom:1.5rem]"
        onExpired={() => {
          if (renewed.current) return;
          renewed.current = true;
          reload();
        }}
        reels={clips.map((c) => {
          const next = OPENS[c.opens.kind];
          return {
            id: c.id,
            label: `${c.companion.name}: ${c.caption || 'clip'}`,
            url: c.url,
            posterUrl: c.posterUrl,
            info: (
              <div className="flex flex-col gap-3">
                <Link href={`/c/${c.companion.id}`} className="flex w-fit items-center gap-2.5 font-medium text-white">
                  <Avatar src={c.companion.profilePhotoUrl} name={c.companion.name} /> {c.companion.name} <AiTag />
                </Link>
                {c.caption && <p className="line-clamp-3 text-white">{c.caption}</p>}
                <ButtonLink href={next.href(c.opens.id)} className="w-fit">
                  {next.label}
                </ButtonLink>
              </div>
            ),
            actions: (
              <>
                {c.opens.kind !== 'CHAT' && (
                  <Link href={`/c/${c.companion.id}/chat`} aria-label={`Chat with ${c.companion.name}`} title="Chat" className="icon-btn">
                    <MessageCircle className="size-6" />
                  </Link>
                )}
                <button type="button" onClick={() => report({ companionId: c.companion.id, fileId: c.fileId, what: 'this video' })} aria-label="Report this video" title="Report" className="icon-btn">
                  <Flag className="size-5" />
                </button>
              </>
            ),
          };
        })}
      />
    </div>
  );
}
