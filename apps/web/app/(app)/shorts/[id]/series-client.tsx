'use client';

import type { Episode, SeriesPage } from '@pampr/contracts';
import { ArrowLeft, Check, Flag, LockKeyhole, MessageCircle, Play, X } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useRef } from 'react';
import { Modal } from '@/components/modal';
import { useApp } from '@/components/providers';
import { SwipePlayer } from '@/components/swipe-player';
import { AiTag, Avatar, Button, ButtonLink, Empty, FullPageSpinner } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { count } from '@/lib/plans';
import { length } from '@/lib/time';

const nameOf = (e: Episode) => (e.title ? `${e.number}. ${e.title}` : `Episode ${e.number}`);

/** One series: who is in it, and its episodes. `?e=` is the episode that is open in the player. */
export function SeriesView() {
  const { id } = useParams<{ id: string }>();
  const { me, call, openPremium, report } = useApp();
  const { data: s, error, setData, reload } = useLoad<SeriesPage>(`/series/${id}`);
  const router = useRouter();
  const playing = useSearchParams().get('e');
  const renewed = useRef(false);

  if (!s)
    return error ? (
      <Empty page title="This series isn’t here" action={<ButtonLink href="/shorts">All shorts</ButtonLink>}>
        {error}
      </Empty>
    ) : (
      <FullPageSpinner />
    );

  const here = `/shorts/${id}`;
  const lead = s.cast[0];
  const next = s.episodes.find((e) => !e.watched && e.url) ?? s.episodes[0];
  const offer = () => openPremium(`Watch every episode of ${s.title}`);
  const play = (e: Episode) => (e.url ? router.push(`${here}?e=${e.id}`, { scroll: false }) : offer());

  function watched(episodeId: string) {
    call(`/episodes/${episodeId}/watched`, { method: 'POST' }).catch(() => undefined);
    setData({ ...s!, episodes: s!.episodes.map((e) => (e.id === episodeId ? { ...e, watched: true } : e)) });
  }

  const start = s.episodes.findIndex((e) => e.id === playing);
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 pt-3 sm:px-8 md:pt-6">
      <Link href="/shorts" className="-ml-1 flex min-h-11 w-fit items-center gap-2 pr-3 font-medium text-fg">
        <ArrowLeft className="size-5" aria-hidden /> All shorts
      </Link>
      <section className="flex flex-col gap-6 sm:flex-row sm:items-end sm:gap-10">
        {s.coverUrl && <img src={s.coverUrl} alt="" className="aspect-[4/5] max-h-[48dvh] w-full rounded-[2rem] object-cover object-[50%_20%] sm:aspect-[9/14] sm:max-h-none sm:w-64" />}
        <div className="flex flex-1 flex-col gap-5">
          <h1 className="display-light text-[2.25rem] sm:text-[3rem]">{s.title}</h1>
          {s.description && <p className="max-w-prose text-lg leading-relaxed text-fg">{s.description}</p>}
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {s.cast.map((c) => (
              <li key={c.id}>
                <Link href={`/c/${c.id}`} className="flex min-h-11 items-center gap-2.5 font-medium text-fg">
                  <Avatar src={c.profilePhotoUrl} name={c.name} className="size-9" /> {c.name} <AiTag />
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => play(next)} className="px-6">
              <Play className="size-4 fill-current" aria-hidden /> {next.number === 1 ? 'Watch episode 1' : `Continue with episode ${next.number}`}
            </Button>
            {lead && (
              <ButtonLink href={`/c/${lead.id}/chat`} variant="plain">
                <MessageCircle className="size-5" aria-hidden /> Chat with {lead.name}
              </ButtonLink>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="episodes" className="flex flex-col gap-4">
        <h2 id="episodes" className="title-sm">
          {count(s.episodeCount, 'episode')}
        </h2>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-4 lg:grid-cols-6">
          {s.episodes.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => play(e)} className="group flex w-full cursor-pointer flex-col gap-2 text-left">
                <span className="relative block aspect-[9/14] w-full overflow-hidden rounded-2xl bg-card">
                  {e.posterUrl && (
                    <img
                      src={e.posterUrl}
                      alt=""
                      loading="lazy"
                      className={`size-full object-cover transition-transform duration-500 ease-cut group-hover:scale-[1.04] ${e.url ? '' : 'brightness-50'}`}
                    />
                  )}
                  <span className="absolute inset-0 grid place-items-center text-white">
                    {e.url ? <Play className="size-7 fill-current drop-shadow" aria-hidden /> : <LockKeyhole className="size-7" aria-hidden />}
                  </span>
                  {e.seconds !== null && <span className="absolute bottom-1.5 right-1.5 rounded-md bg-ink/80 px-1.5 py-0.5 text-xs tabular-nums text-white">{length(e.seconds)}</span>}
                  {e.watched && (
                    <span className="absolute left-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-ink/80 text-ok">
                      <Check className="size-4" aria-label="Watched" />
                    </span>
                  )}
                </span>
                <span className="line-clamp-2 text-sm text-fg">
                  {nameOf(e)}
                  {!e.url && <span className="sr-only">, with Premium</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!me?.premium && s.episodes.length > 1 && <p>The first episode is free. The others come with Premium.</p>}
      </section>

      {start >= 0 && (
        <Modal bare title={`${s.title}, player`} onClose={() => router.replace(here, { scroll: false })}>
          <div className="relative h-dvh md:py-4">
            <button type="button" onClick={() => router.replace(here, { scroll: false })} aria-label="Close" className="icon-btn absolute left-3 top-3 z-10 bg-ink/50 text-white">
              <X className="size-6" />
            </button>
            <SwipePlayer
              label={`Episodes of ${s.title}`}
              className="h-full"
              start={start}
              advance
              onWatched={watched}
              onExpired={() => {
                if (renewed.current) return;
                renewed.current = true;
                reload();
              }}
              reels={s.episodes.map((e) => ({
                id: e.id,
                label: nameOf(e),
                url: e.url,
                posterUrl: e.posterUrl,
                info: (
                  <p className="text-white">
                    <span className="block text-sm text-white/85">{s.title}</span>
                    <span className="block text-lg font-medium">{nameOf(e)}</span>
                    <span className="text-xs text-white/85">Made with AI</span>
                  </p>
                ),
                actions: lead && (
                  <>
                    <Link href={`/c/${lead.id}/chat`} aria-label={`Chat with ${lead.name}`} title="Chat" className="icon-btn">
                      <MessageCircle className="size-6" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        router.replace(here, { scroll: false });
                        report({ companionId: lead.id, fileId: e.fileId, what: 'this episode' });
                      }}
                      aria-label="Report this episode"
                      title="Report"
                      className="icon-btn"
                    >
                      <Flag className="size-5" />
                    </button>
                  </>
                ),
                locked: (
                  <div className="flex flex-col items-center gap-4">
                    <LockKeyhole className="size-10 text-white" strokeWidth={1.6} aria-hidden />
                    <p className="title-sm">{nameOf(e)}</p>
                    <p className="text-white">Every episode opens with Premium.</p>
                    <Button
                      onClick={() => {
                        router.replace(here, { scroll: false });
                        offer();
                      }}
                    >
                      Go Premium
                    </Button>
                  </div>
                ),
              }))}
            />
          </div>
        </Modal>
      )}
    </div>
  );
}
