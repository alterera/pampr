'use client';

import type { CompanionProfile, ProfilePhotos } from '@pampr/contracts';
import { ArrowLeft, Flag, Lock, MessageCircle, Play } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { offersOf } from '@/components/companion-card';
import { MediaViewer } from '@/components/media';
import { errorText, useApp } from '@/components/providers';
import { AiTag, ButtonLink, Empty } from '@/components/ui';

type Photo = ProfilePhotos['photos'][number];
const OFFER: Record<string, string> = { Live: 'Watch live', Series: 'Series', Private: 'Private content' };
const WHO_IS: Record<string, string> = { female: 'Who she is to you', male: 'Who he is to you' };

export function Profile() {
  const { id } = useParams<{ id: string }>();
  const { call, handleError, report } = useApp();
  const router = useRouter();
  const [c, setC] = useState<CompanionProfile | null>(null);
  const [gallery, setGallery] = useState<ProfilePhotos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Photo | null>(null);

  useEffect(() => {
    call<CompanionProfile>(`/companions/${id}`)
      .then(setC)
      .catch((e: unknown) => setError(errorText(e)));
    call<ProfilePhotos>(`/companions/${id}/photos`).then(setGallery).catch(handleError);
  }, [call, id, handleError]);

  if (error)
    return (
      <Empty page title="This profile isn’t here" action={<ButtonLink href="/">See everyone</ButtonLink>}>
        {error}
      </Empty>
    );
  if (!c)
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 pt-20 sm:px-8" role="status" aria-label="Loading profile">
        <div className="wait h-72" />
      </div>
    );

  const chat = `/c/${c.id}/chat`;
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-4 pt-2 sm:px-8 md:pt-6">
      <div className="-mx-2 -mb-6 flex items-center justify-between sm:-mx-3">
        <button type="button" onClick={() => (window.history.length > 1 ? router.back() : router.push('/'))} aria-label="Back" className="icon-btn">
          <ArrowLeft className="size-6" />
        </button>
        <button type="button" onClick={() => report({ companionId: c.id, what: `${c.name}’s profile` })} aria-label={`Report ${c.name}’s profile`} title="Report" className="icon-btn text-muted">
          <Flag className="size-5" />
        </button>
      </div>

      <section className="flex flex-col gap-6 sm:flex-row sm:items-end sm:gap-10">
        {c.profilePhotoUrl && (
          <img src={c.profilePhotoUrl} alt={`${c.name}, portrait`} className="aspect-[4/5] max-h-[52dvh] w-full rounded-[2rem] sm:max-h-none object-cover object-top sm:aspect-[3/4] sm:w-72" />
        )}
        <div className="flex flex-1 flex-col gap-5">
          <div>
            <h1 className="display-light flex items-center gap-3 text-[2.5rem] sm:text-[3rem]">
              {c.name} <AiTag />
            </h1>
            <p className="mt-1">
              {c.age}, {c.city}
            </p>
          </div>
          <p className="max-w-prose text-lg leading-relaxed text-fg">{c.situation || c.bio}</p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={chat} className="w-full sm:w-fit sm:px-8">
              <MessageCircle className="size-5" aria-hidden /> Message
            </ButtonLink>
            {offersOf(c).map(({ href, label, icon: Icon, live }) => (
              <ButtonLink key={label} href={href} variant="plain" className="max-sm:flex-1">
                <Icon className={`size-5 ${live ? 'text-bad' : ''}`} aria-hidden /> {OFFER[label]}
              </ButtonLink>
            ))}
          </div>
        </div>
      </section>

      <div className="grid gap-8 sm:grid-cols-2 sm:gap-10">
        {(c.relationship || c.story) && (
          <Part title={WHO_IS[c.gender.toLowerCase()] ?? 'Who they are to you'}>
            {c.relationship && <p className="text-lg text-fg">{c.relationship}</p>}
            {c.story && <p className="leading-relaxed">{c.story}</p>}
          </Part>
        )}
        <Part title="About">
          <p className="text-lg text-fg">{c.bio}</p>
          <p>Speaks {c.languages.join(', ')}.</p>
          {c.tags.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {c.tags.map((t) => (
                <li key={t} className="rounded-full border border-rule px-3 py-1 text-sm text-fg">
                  {t}
                </li>
              ))}
            </ul>
          )}
        </Part>
      </div>

      {(!gallery || gallery.photos.length > 0 || gallery.inChat > 0) && (
        <Part title="Photos">
          <ul className="grid grid-cols-3 gap-1.5 sm:gap-3">
            {!gallery && [0, 1, 2].map((i) => <li key={i} className="wait aspect-[4/5]" />)}
            {gallery?.photos.map((p) => (
              <li key={p.id}>
                <Tile photo={p} name={c.name} onOpen={() => setViewing(p)} />
              </li>
            ))}
            {!!gallery?.inChat && (
              <li>
                <Link href={chat} className="flex aspect-[4/5] flex-col items-center justify-center gap-2 rounded-2xl border border-rule p-2 text-center transition-colors hover:bg-card">
                  <Lock className="size-5 text-muted" aria-hidden />
                  <span className="text-sm leading-snug text-fg sm:text-base">{gallery.inChat} more, only in chat</span>
                </Link>
              </li>
            )}
          </ul>
        </Part>
      )}

      {viewing && <MediaViewer media={viewing} from={c} onClose={() => setViewing(null)} />}
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="title-sm">{title}</h2>
      {children}
    </section>
  );
}

function Tile({ photo, name, onOpen }: { photo: Photo; name: string; onOpen: () => void }) {
  const video = photo.type === 'VIDEO';
  const src = video ? photo.previewUrl : photo.url;
  return (
    <button type="button" onClick={onOpen} aria-label={photo.caption || `Photo of ${name}`} className="group relative block aspect-[4/5] w-full cursor-pointer overflow-hidden rounded-2xl bg-card">
      {src && <img src={src} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 ease-cut group-hover:scale-[1.04]" />}
      {video && <Play className="absolute inset-0 m-auto size-7 fill-white text-white drop-shadow" aria-hidden />}
    </button>
  );
}
