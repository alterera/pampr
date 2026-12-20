'use client';

import type { MyPhotos } from '@pampr/contracts';
import { Loader2, Lock, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFreshUrl, useOpenMedia } from '@/components/media';
import { errorText, useApp } from '@/components/providers';
import { Button, ButtonLink, Empty, Notice, PageTitle } from '@/components/ui';

type Item = MyPhotos['items'][number];
const GRID = 'grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4';

/** Everything companions have sent you, newest first. */
export function Photos() {
  const { call, handleError } = useApp();
  const [items, setItems] = useState<Item[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [freeLeft, setFreeLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call<MyPhotos>('/chat/photos')
      .then((r) => {
        setItems(r.items);
        setCursor(r.nextCursor);
        setFreeLeft(r.freeMediaLeft);
      })
      .catch((e: unknown) => setError(errorText(e)));
  }, [call]);

  const { open, opening, viewer } = useOpenMedia(freeLeft, (media, left) => {
    setFreeLeft(left);
    setItems((all) => all?.map((i) => (i.media.id === media.id ? { ...i, media } : i)) ?? all);
  });

  async function more() {
    setBusy(true);
    try {
      const r = await call<MyPhotos>(`/chat/photos?before=${cursor}`);
      setItems((all) => [...(all ?? []), ...r.items]);
      setCursor(r.nextCursor);
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-8 sm:px-8 md:pt-12">
      <PageTitle sub="Everything they’ve sent you, in one place.">My photos</PageTitle>
      {error && <Notice>{error}</Notice>}
      {!items && !error && (
        <div className={GRID} role="status" aria-label="Loading photos">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="wait aspect-[4/5]" />
          ))}
        </div>
      )}
      {items?.length === 0 && (
        <Empty title="Nothing here yet" action={<ButtonLink href="/">Find someone to ask</ButtonLink>}>
          Ask for a photo in any chat. Whatever they send you is kept here.
        </Empty>
      )}
      {items && items.length > 0 && (
        <ul className={GRID}>
          {items.map((i) => (
            <li key={i.id}>
              <Tile item={i} busy={opening === i.media.id} onOpen={() => void open(i.media, i.companion)} />
            </li>
          ))}
        </ul>
      )}
      {cursor && (
        <Button variant="glass" busy={busy} onClick={() => void more()} className="mx-auto">
          Show more
        </Button>
      )}
      {viewer}
    </div>
  );
}

function Tile({ item: { companion, media }, busy, onOpen }: { item: Item; busy: boolean; onOpen: () => void }) {
  const { url, onError } = useFreshUrl(media);
  const video = media.type === 'VIDEO';
  const src = media.unlocked && !video ? url : media.previewUrl;
  const Icon = busy ? Loader2 : media.unlocked ? Play : Lock;
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={busy}
      aria-label={`${media.unlocked ? 'Open' : 'Unlock'} ${video ? 'video' : 'photo'} from ${companion.name}`}
      className="group relative block aspect-[4/5] w-full cursor-pointer overflow-hidden rounded-[1.4rem] bg-card"
    >
      {src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={media.unlocked && !video ? onError : undefined}
          className="size-full object-cover transition-transform duration-500 ease-cut group-hover:scale-[1.04]"
        />
      )}
      {(busy || video || !media.unlocked) && <Icon className={`absolute inset-0 m-auto size-7 text-white drop-shadow ${busy ? 'animate-spin' : ''}`} aria-hidden />}
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/80 to-transparent px-3 pb-2.5 pt-10 text-left text-sm font-medium text-white">{companion.name}</span>
    </button>
  );
}
