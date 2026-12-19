'use client';

import type { PostView, StoryGroup } from '@pampr/contracts';
import { ChevronLeft, ChevronRight, Flag, Heart, MessageCircle, Pause, Play, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ago } from '@/lib/time';
import { Modal } from '../modal';
import { useApp } from '../providers';
import { AiTag, Avatar } from '../ui';
import { useLike, useReply } from './post-card';
import { PostMedia, useFreshUrl } from './post-media';

const PHOTO_MS = 6000;
const SEEN_KEY = 'pampr.stories.seen';

/** Newest story watched per companion. Only this browser needs to know. */
function readSeen(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

/** The row of rings on Home. A red ring means something new. */
export function StoriesRow({ groups, onChange }: { groups: StoryGroup[]; onChange: (groups: StoryGroup[]) => void }) {
  const [seen, setSeen] = useState(readSeen);
  const [open, setOpen] = useState<string | null>(null);

  const markSeen = useCallback((companionId: string, at: string) => {
    setSeen((s) => {
      if ((s[companionId] ?? '') >= at) return s;
      const next = { ...s, [companionId]: at };
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify(next));
      } catch {
        /* private mode: the ring just comes back next time */
      }
      return next;
    });
  }, []);

  if (!groups.length) return null;
  const isNew = (g: StoryGroup) => (seen[g.companion.id] ?? '') < g.stories.at(-1)!.publishedAt;
  const ordered = [...groups.filter(isNew), ...groups.filter((g) => !isNew(g))];

  return (
    <section aria-label="Stories">
      <ul className="no-scrollbar flex gap-4 overflow-x-auto px-4 py-1 sm:px-0.5">
        {ordered.map((g) => (
          <li key={g.companion.id}>
            <button type="button" onClick={() => setOpen(g.companion.id)} className="flex w-[4.5rem] cursor-pointer flex-col items-center gap-1.5">
              <span className={`rounded-full p-[3px] ${isNew(g) ? 'bg-red' : 'bg-white/25'}`}>
                <Avatar src={g.companion.profilePhotoUrl} name={g.companion.name} className="size-[3.75rem] border-[3px] border-ink" />
              </span>
              <span className={`w-full truncate text-center text-[0.8125rem] ${isNew(g) ? 'text-fg' : ''}`}>
                {g.companion.name}
                <span className="sr-only">{isNew(g) ? ', new story' : ', story watched'}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open && <StoryViewer groups={groups} startAt={open} seen={seen} onSeen={markSeen} onChange={onChange} onClose={() => setOpen(null)} />}
    </section>
  );
}

function StoryViewer({
  groups,
  startAt,
  seen,
  onSeen,
  onChange,
  onClose,
}: {
  groups: StoryGroup[];
  startAt: string;
  seen: Record<string, string>;
  onSeen: (companionId: string, at: string) => void;
  onChange: (groups: StoryGroup[]) => void;
  onClose: () => void;
}) {
  const { report } = useApp();
  const reply = useReply();
  // The order stays as it was when the viewer opened. Start at the first story they haven't watched.
  const firstNew = (g: StoryGroup) => Math.max(0, g.stories.findIndex((s) => s.publishedAt > (seen[g.companion.id] ?? '')));
  const [at, setAt] = useState(() => {
    const group = Math.max(0, groups.findIndex((g) => g.companion.id === startAt));
    return { group, story: firstNew(groups[group]) };
  });
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const { companion, stories } = groups[at.group];
  const story = stories[at.story];

  const update = useCallback(
    (post: PostView) => onChange(groups.map((g) => (g.companion.id === post.companionId ? { ...g, stories: g.stories.map((s) => (s.id === post.id ? post : s)) } : g))),
    [groups, onChange],
  );
  const like = useLike(update);

  useEffect(() => onSeen(companion.id, story.publishedAt), [companion.id, story.publishedAt, onSeen]);

  const step = (by: 1 | -1) => {
    const next = at.story + by;
    if (next >= 0 && next < stories.length) return setAt({ ...at, story: next });
    const group = at.group + by;
    if (group >= groups.length) return onClose();
    if (group < 0) return setAt({ group: 0, story: 0 });
    setAt({ group, story: by > 0 ? firstNew(groups[group]) : groups[group].stories.length - 1 });
  };

  // A story moves on by itself, except when it's locked or paused. Videos move on when they end.
  const auto = !paused && !story.locked && story.mediaType === 'IMAGE';

  return (
    <Modal bare title={`${companion.name}’s stories`} onClose={onClose}>
      <div
        className="mx-auto flex h-full max-w-[27rem] flex-col gap-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') step(1);
          if (e.key === 'ArrowLeft') step(-1);
        }}
      >
        <div className="flex gap-1 px-3" aria-hidden>
          {stories.map((s, i) => (
            <span key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
              {i < at.story && <span className="block h-full bg-white" />}
              {i === at.story && (
                <span
                  key={s.id}
                  className="story-bar block h-full origin-left bg-white"
                  style={{ animationDuration: `${PHOTO_MS}ms`, animationPlayState: auto ? 'running' : 'paused' }}
                  onAnimationEnd={() => step(1)}
                />
              )}
            </span>
          ))}
        </div>
        <header className="flex items-center gap-3 px-3">
          <Avatar src={companion.profilePhotoUrl} name={companion.name} className="size-9" />
          <span className="truncate font-medium text-fg">{companion.name}</span>
          <AiTag />
          <span className="text-sm">{ago(story.publishedAt)}</span>
          {story.visibility === 'PREMIUM' && <span className="rounded-full bg-ok px-2 py-0.5 text-xs font-semibold text-ink">Close Friends</span>}
          <span className="ml-auto flex">
            {story.mediaType === 'IMAGE' && !story.locked && (
              <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play' : 'Pause'} className="icon-btn">
                {paused ? <Play className="size-5" /> : <Pause className="size-5" />}
              </button>
            )}
            <button type="button" onClick={onClose} aria-label="Close stories" className="icon-btn">
              <X className="size-6" />
            </button>
          </span>
        </header>

        <div key={story.id} className="relative min-h-0 flex-1 overflow-hidden bg-card sm:rounded-[1.75rem]">
          {story.mediaType === 'VIDEO' && !story.locked ? <StoryVideo post={story} onEnded={() => step(1)} /> : <PostMedia post={story} name={companion.name} eager />}
          {/* Tap the left or right side, as in every stories app. Locked stories keep their button reachable. */}
          <button type="button" onClick={() => step(-1)} aria-label="Previous story" className="group absolute inset-y-0 left-0 flex w-1/4 cursor-pointer items-center justify-start p-2">
            <ChevronLeft className="size-8 text-white opacity-0 drop-shadow transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
          </button>
          <button type="button" onClick={() => step(1)} aria-label="Next story" className={`group absolute inset-y-0 right-0 flex cursor-pointer items-center justify-end p-2 ${story.locked ? 'w-1/5' : 'w-3/4'}`}>
            <ChevronRight className="size-8 text-white opacity-0 drop-shadow transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
          </button>
          {story.caption && (
            <p className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/80 to-transparent px-5 pb-5 pt-16 text-center text-lg font-medium leading-snug text-white">{story.caption}</p>
          )}
        </div>

        <div className="flex items-center gap-1 px-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              reply(story, 'STORY');
            }}
            className="btn flex-1 justify-start border border-rule text-fg"
          >
            <MessageCircle className="size-5" aria-hidden /> Reply to {companion.name}
          </button>
          <button type="button" onClick={() => void like(story)} aria-pressed={story.liked} aria-label="Like this story" className="icon-btn">
            <Heart className={`size-6 ${story.liked ? 'heart-pop fill-red text-red' : ''}`} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              report({ companionId: companion.id, postId: story.id, what: 'this story' });
            }}
            aria-label="Report this story"
            className="icon-btn text-muted"
          >
            <Flag className="size-5" strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </Modal>
  );
}

function StoryVideo({ post, onEnded }: { post: PostView; onEnded: () => void }) {
  const { url, onError } = useFreshUrl(post);
  return <video src={url ?? undefined} poster={post.previewUrl ?? undefined} autoPlay playsInline onEnded={onEnded} onError={onError} aria-label={post.alt} className="absolute inset-0 size-full object-cover" />;
}
