'use client';

import type { CompanionProfile, FeedPage, FeedPost } from '@pampr/contracts';
import { ArrowLeft, Flag, Lock, MessageCircle, Play } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { FollowButton } from '@/components/follow-button';
import { Modal } from '@/components/modal';
import { PostCard } from '@/components/post/post-card';
import { useFreshUrl } from '@/components/post/post-media';
import { errorText, useApp } from '@/components/providers';
import { AiTag, Button, ButtonLink, Empty } from '@/components/ui';

export function Profile() {
  const { id } = useParams<{ id: string }>();
  const { call, handleError, report } = useApp();
  const router = useRouter();
  const [c, setC] = useState<CompanionProfile | null>(null);
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call<CompanionProfile>(`/companions/${id}`)
      .then(setC)
      .catch((e: unknown) => setError(errorText(e)));
    call<FeedPage>(`/companions/${id}/posts`)
      .then((p) => {
        setPosts(p.items);
        setCursor(p.nextCursor);
      })
      .catch(handleError);
  }, [call, id, handleError]);

  async function more() {
    setBusy(true);
    try {
      const p = await call<FeedPage>(`/companions/${id}/posts?cursor=${encodeURIComponent(cursor!)}`);
      setPosts((all) => [...(all ?? []), ...p.items]);
      setCursor(p.nextCursor);
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  }

  const update = useCallback((post: FeedPost) => setPosts((all) => all?.map((p) => (p.id === post.id ? post : p)) ?? all), []);
  const open = posts?.find((p) => p.id === openId);

  if (error)
    return (
      <Empty page title="This profile isn’t here" action={<ButtonLink href="/explore">Explore others</ButtonLink>}>
        {error}
      </Empty>
    );
  if (!c)
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 pt-20 sm:px-8" role="status" aria-label="Loading profile">
        <div className="wait h-72" />
      </div>
    );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 pt-2 sm:px-8 md:pt-6">
      <div className="flex items-center justify-between px-2 sm:-mx-3 sm:px-0">
        <button type="button" onClick={() => (window.history.length > 1 ? router.back() : router.push('/explore'))} aria-label="Back" className="icon-btn">
          <ArrowLeft className="size-6" />
        </button>
        <button type="button" onClick={() => report({ companionId: c.id, what: `${c.name}’s profile` })} aria-label={`Report ${c.name}’s profile`} title="Report" className="icon-btn text-muted">
          <Flag className="size-5" />
        </button>
      </div>

      <section className="flex flex-col gap-6 px-4 sm:flex-row sm:items-end sm:gap-10 sm:px-0">
        {c.profilePhotoUrl && <img src={c.profilePhotoUrl} alt={`${c.name}, portrait`} className="aspect-[4/5] w-full rounded-[2rem] object-cover object-top sm:aspect-[3/4] sm:w-72" />}
        <div className="flex flex-1 flex-col gap-5">
          <div>
            <h1 className="display-light flex items-center gap-3 text-[2.5rem] sm:text-[3rem]">
              {c.name} <AiTag />
            </h1>
            <p className="mt-1">
              {c.age}, {c.city}. Speaks {c.languages.join(', ')}.
            </p>
          </div>
          <p className="max-w-prose text-lg leading-relaxed text-fg">{c.bio}</p>
          <p className="text-[0.9375rem]">{c.tags.join('  ·  ')}</p>
          <p className="flex gap-6">
            <span>
              <strong className="font-semibold text-fg">{c.postCount ?? 0}</strong> posts
            </span>
            {c.followerCount !== null && (
              <span>
                <strong className="font-semibold text-fg">{c.followerCount.toLocaleString('en-IN')}</strong> followers
              </span>
            )}
          </p>
          <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
            <ButtonLink href={`/c/${c.id}/chat`}>
              <MessageCircle className="size-5" aria-hidden /> Message
            </ButtonLink>
            <FollowButton id={c.id} name={c.name} />
          </div>
        </div>
      </section>

      <section aria-label={`${c.name}’s posts`} className="flex flex-col items-center gap-6">
        <ul className="grid w-full grid-cols-3 gap-0.5 sm:gap-2">
          {!posts && Array.from({ length: 6 }, (_, i) => <li key={i} className="wait aspect-[4/5] rounded-none sm:rounded-2xl" />)}
          {posts?.map((p) => (
            <li key={p.id}>
              <Tile post={p} name={c.name} onOpen={() => setOpenId(p.id)} />
            </li>
          ))}
        </ul>
        {posts?.length === 0 && <Empty title="Nothing posted yet">Follow {c.name} and you’ll see the first one.</Empty>}
        {cursor && (
          <Button variant="glass" busy={busy} onClick={() => void more()}>
            More posts
          </Button>
        )}
      </section>

      {open && (
        <Modal title={`Post by ${c.name}`} onClose={() => setOpenId(null)}>
          <div className="-mx-5 sm:mx-0">
            <PostCard post={open} onChange={update} eager onNavigate={() => setOpenId(null)} />
          </div>
        </Modal>
      )}
    </div>
  );
}

function Tile({ post, name, onOpen }: { post: FeedPost; name: string; onOpen: () => void }) {
  const { url, onError } = useFreshUrl(post);
  const video = post.mediaType === 'VIDEO';
  const src = post.locked || video ? post.previewUrl : url;
  return (
    <button type="button" onClick={onOpen} aria-label={post.locked ? `Premium post by ${name}` : post.alt || post.caption || `Post by ${name}`} className="group relative block aspect-[4/5] w-full cursor-pointer overflow-hidden bg-card sm:rounded-2xl">
      {src && <img src={src} alt="" loading="lazy" onError={onError} className="size-full object-cover transition-transform duration-500 ease-cut group-hover:scale-[1.04]" />}
      {post.locked && <Lock className="absolute inset-0 m-auto size-6 text-white drop-shadow" aria-hidden />}
      {video && !post.locked && <Play className="absolute right-2 top-2 size-5 fill-white text-white drop-shadow" aria-hidden />}
    </button>
  );
}
