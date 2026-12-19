'use client';

import type { PostView } from '@pampr/contracts';
import { Lock } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../providers';

/** Signed links run out after a while. When one fails, this asks for a fresh one, once. */
export function useFreshUrl(post: Pick<PostView, 'id' | 'mediaUrl'>) {
  const { call } = useApp();
  const [fresh, setFresh] = useState<{ from: string | null; url: string } | null>(null);
  const renewed = fresh?.from === post.mediaUrl;
  return {
    url: renewed ? fresh.url : post.mediaUrl,
    onError: () => {
      if (renewed) return;
      call<{ mediaUrl: string }>(`/posts/${post.id}/media`)
        .then((r) => setFresh({ from: post.mediaUrl, url: r.mediaUrl }))
        .catch(() => undefined);
    },
  };
}

/** The photo or video of a post, or its blurred preview with one way to open it. Fills its parent. */
export function PostMedia({ post, name, fit = 'cover', eager }: { post: PostView; name: string; fit?: 'cover' | 'contain'; eager?: boolean }) {
  const { openPremium } = useApp();
  const { url, onError } = useFreshUrl(post);
  const object = fit === 'cover' ? 'object-cover' : 'object-contain';

  if (post.locked)
    return (
      <div className="absolute inset-0">
        {post.previewUrl && <img src={post.previewUrl} alt="" loading={eager ? 'eager' : 'lazy'} className="size-full scale-110 object-cover" />}
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-ink/35 p-6 text-center">
          <Lock className="size-7 text-white drop-shadow" aria-hidden />
          <p className="max-w-[16rem] text-balance text-lg font-medium leading-snug text-white drop-shadow">{name} kept this one for Premium</p>
          <button type="button" onClick={() => openPremium(`See everything ${name} shares.`)} className="btn glass-red text-white">
            Open it
          </button>
        </div>
      </div>
    );
  if (post.mediaType === 'VIDEO')
    return <video src={url ?? undefined} poster={post.previewUrl ?? undefined} onError={onError} controls playsInline preload="none" aria-label={post.alt} className={`absolute inset-0 size-full ${object}`} />;
  return <img src={url ?? undefined} alt={post.alt || `Photo of ${name}`} onError={onError} loading={eager ? 'eager' : 'lazy'} decoding="async" className={`absolute inset-0 size-full ${object}`} />;
}
