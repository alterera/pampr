'use client';
/* eslint-disable @next/next/no-img-element -- media comes from Supabase Storage URLs */

import { ArrowLeft, Coins, Lock, MapPin, MessageCircle, Unlock } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { use, useCallback, useEffect, useState } from 'react';
import { browser } from 'react-dom';
import { AppShell } from '@/components/app-shell';
import { MediaViewer, type ViewerItem } from '@/components/media-viewer';
import { useApp } from '@/components/providers';
import { Toast, useToast } from '@/components/toast';
import type { CompanionProfile, PostView, UnlockResult } from '@pampr/contracts';

export function ProfileClient() {
  use(browser('The profile depends on the signed-in session.'));
  return (
    <AppShell>
      <Profile />
    </AppShell>
  );
}

function Profile() {
  const { id } = useParams<{ id: string }>();
  const { call, requireAge, setBalance, handleError } = useApp();
  const [companion, setCompanion] = useState<CompanionProfile | null>(null);
  const [posts, setPosts] = useState<PostView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ViewerItem | null>(null);
  const [toast, setToast] = useToast();

  useEffect(() => {
    call<CompanionProfile>(`/companions/${id}`).then(setCompanion).catch((e: Error) => setError(e.message));
    call<PostView[]>(`/companions/${id}/posts`).then(setPosts).catch((e: Error) => setError(e.message));
  }, [call, id]);

  const unlock = useCallback(
    (post: PostView) => {
      const run = async () => {
        setUnlocking(post.id);
        try {
          const res = await call<UnlockResult>(`/posts/${post.id}/unlock`, { method: 'POST' });
          setPosts((ps) => ps?.map((p) => (p.id === post.id ? res.post : p)) ?? ps);
          setBalance(res.balance);
          setToast(res.alreadyUnlocked ? 'Already unlocked' : `Unlocked for ${res.charged} credits`);
          setViewer(postItem(res.post, res.post.mediaUrl));
        } catch (e) {
          const msg = handleError(e, run);
          if (msg) setToast(msg);
        } finally {
          setUnlocking(null);
        }
      };
      requireAge(run);
    },
    [call, requireAge, setBalance, handleError, setToast],
  );

  /** Signed URLs live 60s, so fetch a fresh one each time an unlocked post is opened. */
  const open = useCallback(
    async (post: PostView) => {
      if (post.visibility === 'FREE') return setViewer(postItem(post, post.mediaUrl));
      setViewer(postItem(post, null));
      try {
        const res = await call<{ mediaUrl: string }>(`/posts/${post.id}/media`);
        setViewer(postItem(post, res.mediaUrl));
      } catch (e) {
        setViewer(null);
        setToast(handleError(e));
      }
    },
    [call, handleError, setToast],
  );

  if (error) return <p className="rounded-xl bg-red-500/10 p-4 text-sm text-red-300">{error}</p>;
  if (!companion) return <div className="h-72 animate-pulse rounded-3xl bg-white/5" />;

  const free = posts?.filter((p) => p.visibility === 'FREE').length ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/" className="flex w-fit items-center gap-1 text-sm text-zinc-400 hover:text-white">
        <ArrowLeft className="size-4" /> Discover
      </Link>

      <section className="overflow-hidden rounded-3xl border border-white/10 bg-zinc-900">
        <div className="relative h-36 sm:h-48">
          {companion.coverPhotoUrl ? <img src={companion.coverPhotoUrl} alt="" className="size-full object-cover" /> : <div className="size-full bg-gradient-to-r from-rose-600 to-fuchsia-700" />}
        </div>
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="-mt-16 flex items-end gap-4 sm:-mt-20">
            <img
              src={companion.profilePhotoUrl ?? ''}
              alt={companion.name}
              className="size-24 rounded-full border-4 border-zinc-900 bg-zinc-800 object-cover sm:size-28"
            />
            <div className="pb-1">
              <h1 className="flex items-baseline gap-2 text-2xl font-bold text-white">
                {companion.name} <span className="text-lg font-normal text-zinc-400">{companion.age}</span>
                <span className="ml-1 size-2.5 rounded-full bg-emerald-400" title="Online" />
              </h1>
              <p className="flex items-center gap-1 text-sm text-zinc-400">
                <MapPin className="size-3.5" /> {companion.city} · {companion.languages.join(', ')}
              </p>
            </div>
          </div>
          <Link
            href={`/c/${companion.id}/chat`}
            className="flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 px-6 py-3 font-semibold text-white shadow-lg shadow-rose-500/20 hover:brightness-110"
          >
            <MessageCircle className="size-4" /> Chat Now
          </Link>
        </div>
        <div className="flex flex-col gap-3 px-5 pb-5">
          <p className="text-sm text-zinc-200">{companion.bio}</p>
          <div className="flex flex-wrap gap-1.5">
            {companion.tags.map((t) => (
              <span key={t} className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-zinc-300">
                {t}
              </span>
            ))}
          </div>
          <p className="text-xs text-zinc-500">
            {posts?.length ?? companion.postCount ?? 0} posts · {free} free
          </p>
        </div>
      </section>

      <section className="grid grid-cols-3 gap-1 sm:gap-2">
        {!posts && Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-lg bg-white/5" />)}
        {posts?.map((p) => (
          <button
            key={p.id}
            onClick={() => (p.locked ? unlock(p) : open(p))}
            disabled={unlocking === p.id}
            className="group relative aspect-[4/5] overflow-hidden rounded-lg bg-zinc-900"
            title={p.caption}
          >
            <img src={(p.locked ? p.previewUrl : p.visibility === 'FREE' ? p.mediaUrl : p.previewUrl) ?? ''} alt={p.caption} className={`size-full object-cover transition group-hover:scale-105 ${p.unlocked ? '' : ''}`} />
            {p.locked && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/30 text-white">
                <div className="rounded-full bg-black/50 p-2.5 backdrop-blur">{unlocking === p.id ? <div className="size-5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Lock className="size-5" />}</div>
                <span className="flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-zinc-900">
                  <Coins className="size-3" /> {p.unlockPrice}
                </span>
              </div>
            )}
            {p.unlocked && (
              <span className="absolute right-1.5 top-1.5 rounded-full bg-emerald-500/90 p-1 text-white" title="Unlocked">
                <Unlock className="size-3" />
              </span>
            )}
          </button>
        ))}
      </section>

      <MediaViewer item={viewer} onClose={() => setViewer(null)} />
      <Toast message={toast} />
    </div>
  );
}

function postItem(post: PostView, url: string | null): ViewerItem {
  return { type: post.mediaType, caption: post.caption, url, note: post.visibility !== 'FREE' ? 'Private link, expires in 60 seconds.' : undefined };
}
