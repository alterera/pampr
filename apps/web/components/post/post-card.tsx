'use client';

import type { FeedPost, PostView } from '@pampr/contracts';
import { Flag, Heart, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { ago } from '@/lib/time';
import { useApp } from '../providers';
import { AiTag, Avatar } from '../ui';
import { PostMedia } from './post-media';

/** Likes straight away and puts it back if the server says no. The real count moves with it. */
export function useLike<T extends PostView>(onChange: (post: T) => void) {
  const { call, handleError } = useApp();
  return useCallback(
    async (post: T, on = !post.liked) => {
      if (on === post.liked) return;
      onChange({ ...post, liked: on, likeCount: post.likeCount === null ? null : post.likeCount + (on ? 1 : -1) });
      try {
        await call(`/posts/${post.id}/like`, { method: on ? 'PUT' : 'DELETE' });
      } catch (e) {
        onChange(post);
        handleError(e);
      }
    },
    [call, handleError, onChange],
  );
}

/** Opens the chat with this post attached, so the companion knows what the message is about. */
export function useReply() {
  const { setReply } = useApp();
  const router = useRouter();
  return (post: PostView, kind: 'POST' | 'STORY') => {
    setReply({ companionId: post.companionId, post: { id: post.id, caption: post.caption, previewUrl: post.previewUrl, kind } });
    router.push(`/c/${post.companionId}/chat`);
  };
}

export function PostCard({ post, onChange, eager, onNavigate }: { post: FeedPost; onChange: (post: FeedPost) => void; eager?: boolean; onNavigate?: () => void }) {
  const { report } = useApp();
  const like = useLike(onChange);
  const reply = useReply();
  const [burst, setBurst] = useState(0);
  const { companion } = post;

  return (
    <article className="flex flex-col gap-3" aria-label={`${companion.name}, ${ago(post.publishedAt)} ago`}>
      <header className="flex items-center gap-3 px-4 sm:px-0">
        <Link href={`/c/${companion.id}`} onClick={onNavigate} className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
          <Avatar src={companion.profilePhotoUrl} name={companion.name} />
          <span className="truncate font-medium text-fg">{companion.name}</span>
          <AiTag />
          <time dateTime={post.publishedAt} className="text-sm">
            {ago(post.publishedAt)}
          </time>
        </Link>
      </header>

      <div
        className="relative aspect-[4/5] overflow-hidden bg-card sm:rounded-[1.75rem]"
        onDoubleClick={() => {
          if (post.locked) return;
          setBurst((n) => n + 1);
          void like(post, true);
        }}
      >
        <PostMedia post={post} name={companion.name} eager={eager} />
        {burst > 0 && (
          <span key={burst} onAnimationEnd={() => setBurst(0)} className="heart-pop pointer-events-none absolute inset-0 grid place-items-center">
            <Heart className="size-24 fill-white text-white drop-shadow-xl" aria-hidden />
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 px-2 sm:-mx-2.5 sm:px-0">
        <button type="button" onClick={() => void like(post)} aria-pressed={post.liked} aria-label="Like" className={`icon-btn ${post.likeCount !== null ? 'w-auto gap-2 px-2.5' : ''}`}>
          <Heart key={String(post.liked)} className={`size-6 ${post.liked ? 'heart-pop fill-red text-red' : ''}`} strokeWidth={1.8} aria-hidden />
          {post.likeCount !== null && <span className="text-[0.9375rem] font-medium">{post.likeCount.toLocaleString('en-IN')}</span>}
        </button>
        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            reply(post, 'POST');
          }}
          className="icon-btn w-auto gap-2 px-2.5 text-[0.9375rem] font-medium"
        >
          <MessageCircle className="size-6" strokeWidth={1.8} aria-hidden /> Reply
        </button>
        <button type="button" onClick={() => report({ companionId: companion.id, postId: post.id, what: 'this post' })} aria-label="Report this post" title="Report" className="icon-btn ml-auto text-muted">
          <Flag className="size-5" strokeWidth={1.8} aria-hidden />
        </button>
      </div>
      {post.caption && (
        <p className="px-4 text-fg sm:px-0">
          <Link href={`/c/${companion.id}`} onClick={onNavigate} className="font-semibold">
            {companion.name}
          </Link>{' '}
          {post.caption}
        </p>
      )}
    </article>
  );
}
