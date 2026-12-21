'use client';

import type { MyPhotos, PackCard as Pack } from '@pampr/contracts';
import { Loader2, Lock, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFreshUrl, useOpenMedia } from '@/components/media';
import { PackCard } from '@/components/product-cards';
import { errorText, useApp } from '@/components/providers';
import { Button, ButtonLink, Empty, Notice, PageTitle, Segmented } from '@/components/ui';
import { useLoad } from '@/components/use-load';

type Item = MyPhotos['items'][number];
const GRID = 'grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4';

const TABS = [
  { value: 'chat', label: 'From chats' },
  { value: 'private', label: 'Private content' },
] as const;

/** Everything that is yours: what companions sent you, and the packs you opened. */
export function Collection() {
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>('chat');
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-8 sm:px-8 md:pt-10">
      <PageTitle sub="What they sent you, and the private content you opened.">Collection</PageTitle>
      <Segmented label="Show" value={tab} options={TABS} onChange={setTab} />
      {tab === 'chat' ? <FromChats /> : <Packs />}
    </div>
  );
}

function Packs() {
  const { data, error } = useLoad<Pack[]>('/packs?mine=1');
  if (error) return <Notice>{error}</Notice>;
  if (!data) return <div className="wait h-72" role="status" aria-label="Loading private content" />;
  if (!data.length)
    return (
      <Empty title="Nothing opened yet" action={<ButtonLink href="/private">See private content</ButtonLink>}>
        Packs you open with tokens stay here for good.
      </Empty>
    );
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
      {data.map((p) => (
        <li key={p.id}>
          <PackCard p={p} />
        </li>
      ))}
    </ul>
  );
}

/** Everything companions have sent you, newest first. */
function FromChats() {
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
    <>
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
    </>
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
