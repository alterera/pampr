'use client';

import type { AdminCompanion } from '@pampr/contracts';
import { ArrowLeft, ArrowUpRight, Images, MessageCircle, Plus } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Avatar, Button, Empty, Segmented } from '@/components/ui';
import { CompanionProfileForm, PhotoUploader } from './companion-form';
import { Personality } from './personality';
import type { Place } from './place';
import { PostManager } from './posts';
import { Badge } from './ui';

const VIEWS = [
  { value: 'personality', label: 'Personality' },
  { value: 'profile', label: 'Profile' },
  { value: 'photos', label: 'Photos' },
  { value: 'posts', label: 'Posts' },
] as const;

/** A row of faces to choose from, where the page is about one companion at a time. */
export function CompanionPicker({ companions, value, onPick, photos }: { companions: AdminCompanion[] | null; value?: string; onPick: (id: string) => void; photos?: boolean }) {
  if (!companions) return <div className="wait h-24" />;
  return (
    <div role="group" aria-label="Companion" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      {companions.map((c) => {
        const on = c.id === value;
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(c.id)}
            className={`flex w-20 shrink-0 cursor-pointer flex-col items-center gap-1 rounded-2xl p-2 text-sm transition-colors ${on ? 'bg-card text-fg' : 'hover:bg-card'}`}
          >
            <span className={`rounded-full border-2 p-0.5 ${on ? 'border-red' : 'border-transparent'}`}>
              <Avatar src={c.profilePhotoUrl} name={c.name} className="size-12" />
            </span>
            <span className="max-w-full truncate font-medium">{c.name}</span>
            {photos && <span className="text-xs">{c._count?.media ?? 0} live</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Companions section: everyone, then one of them. */
export function Companions({ companions, who, view, go, reload }: { companions: AdminCompanion[] | null; who?: string; view?: string; go: (p: Place) => void; reload: () => Promise<void> }) {
  if (!companions) return <div className="wait h-96" />;

  if (who === 'new')
    return (
      <>
        <Header go={go} title="New companion" />
        <CompanionProfileForm
          onSaved={async (c) => {
            await reload();
            go({ section: 'companions', who: c.id });
          }}
        />
      </>
    );

  const c = companions.find((x) => x.id === who);
  if (c) return <Detail c={c} view={view} go={go} reload={reload} />;
  if (who)
    return (
      <Empty title="They’re not here" action={<Button onClick={() => go({ section: 'companions' })}>All companions</Button>}>
        This companion doesn’t exist any more.
      </Empty>
    );

  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
      {companions.map((x) => {
        const photos = x._count?.media ?? 0;
        return (
          <li key={x.id}>
            <button type="button" onClick={() => go({ section: 'companions', who: x.id })} className="group relative block aspect-[4/5] w-full cursor-pointer overflow-hidden rounded-[1.75rem] bg-ink-2 text-left">
              {x.profilePhotoUrl && (
                <img src={x.profilePhotoUrl} alt="" loading="lazy" className={`size-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03] ${x.isActive ? '' : 'opacity-40'}`} />
              )}
              <span className="absolute inset-x-0 bottom-0 flex flex-col gap-2 bg-linear-to-t from-ink via-ink/75 to-transparent p-4 pt-16">
                <span className="title-sm leading-tight">{x.name}</span>
                <span className="flex flex-wrap gap-1.5">
                  {!x.isActive && <Badge>Hidden</Badge>}
                  {!x.persona && <Badge tone="warn">Plain prompt</Badge>}
                  <Badge tone={photos ? 'plain' : 'warn'}>{photos ? `${photos} chat photos` : 'No chat photos'}</Badge>
                </span>
              </span>
            </button>
          </li>
        );
      })}
      <li>
        <button
          type="button"
          onClick={() => go({ section: 'companions', who: 'new' })}
          className="flex aspect-[4/5] w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-[1.75rem] border border-dashed border-rule font-medium text-fg transition-colors hover:bg-card"
        >
          <Plus className="size-7" strokeWidth={1.6} aria-hidden /> New companion
        </button>
      </li>
    </ul>
  );
}

function Detail({ c, view, go, reload }: { c: AdminCompanion; view?: string; go: (p: Place) => void; reload: () => Promise<void> }) {
  const current = VIEWS.find((v) => v.value === view)?.value ?? 'personality';
  const photos = c._count?.media ?? 0;
  return (
    <>
      <Header
        go={go}
        title={c.name}
        photo={c.profilePhotoUrl}
        sub={
          <>
            {c.age}, {c.city} {!c.isActive && <Badge>Hidden</Badge>} {!c.persona && <Badge tone="warn">Plain prompt</Badge>}
          </>
        }
      >
        <Button variant="plain" onClick={() => go({ section: 'media', who: c.id })}>
          <Images className="size-4" aria-hidden /> {photos ? `${photos} live in chat` : 'Add chat photos'}
        </Button>
        <Button variant="plain" onClick={() => go({ section: 'test', who: c.id })}>
          <MessageCircle className="size-4" aria-hidden /> Test chat
        </Button>
        {c.isActive && (
          <Link href={`/c/${c.id}`} className="icon-btn" aria-label={`See ${c.name} in the app`} title="See in the app">
            <ArrowUpRight className="size-5" />
          </Link>
        )}
      </Header>
      <Segmented label="What to edit" value={current} options={VIEWS} onChange={(v) => go({ section: 'companions', who: c.id, view: v })} />
      <div key={current} className="page-in flex flex-col gap-8">
        {current === 'personality' && <Personality key={c.id} companion={c} onSaved={reload} />}
        {current === 'profile' && <CompanionProfileForm key={c.id} existing={c} onSaved={reload} />}
        {current === 'photos' && <PhotoUploader key={c.id} companion={c} onSaved={reload} />}
        {current === 'posts' && <PostManager key={c.id} companion={c} onChanged={reload} />}
      </div>
    </>
  );
}

function Header({ go, title, sub, photo, children }: { go: (p: Place) => void; title: string; sub?: ReactNode; photo?: string | null; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => go({ section: 'companions' })} aria-label="All companions" className="icon-btn -ml-2">
        <ArrowLeft className="size-6" />
      </button>
      {photo !== undefined && <Avatar src={photo} name={title} className="size-14" />}
      <div className="min-w-0 flex-1">
        <h1 className="display-light text-[1.75rem] sm:text-[2rem]">{title}</h1>
        {sub && <p className="flex flex-wrap items-center gap-2">{sub}</p>}
      </div>
      <div className="flex items-center gap-1 empty:hidden max-sm:order-1 max-sm:basis-full">{children}</div>
    </header>
  );
}
