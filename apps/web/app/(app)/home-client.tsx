'use client';

import type { FeedPage, FeedPost, StoryGroup } from '@pampr/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { matches, Suggestions } from '@/components/companion-card';
import { PostCard } from '@/components/post/post-card';
import { StoriesRow } from '@/components/post/stories';
import { useApp } from '@/components/providers';
import { Button, ButtonLink, Empty, Spinner } from '@/components/ui';
import { useCompanions } from '@/components/use-companions';

/** Stories on top, then posts from the companions you follow. */
export function Home() {
  const { me, call, handleError } = useApp();
  const companions = useCompanions();
  const [stories, setStories] = useState<StoryGroup[]>([]);
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const loading = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const following = me!.following.length;

  const load = useCallback(
    async (after: string | null) => {
      if (loading.current) return;
      loading.current = true;
      setFailed(false);
      try {
        const page = await call<FeedPage>(after ? `/feed?cursor=${encodeURIComponent(after)}` : '/feed');
        setPosts((p) => (after && p ? [...p, ...page.items.filter((n) => !p.some((x) => x.id === n.id))] : page.items));
        setCursor(page.nextCursor);
      } catch (e) {
        setFailed(true);
        handleError(e);
      } finally {
        loading.current = false;
      }
    },
    [call, handleError],
  );

  // Runs when Home opens, and again when you come back after following or unfollowing someone.
  useEffect(() => {
    void Promise.resolve().then(() => load(null));
    call<StoryGroup[]>('/stories').then(setStories).catch(() => undefined);
  }, [load, call, following]);

  // The next page loads shortly before the end comes into view.
  useEffect(() => {
    if (!cursor || !end.current) return;
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && void load(cursor), { rootMargin: '800px' });
    seen.observe(end.current);
    return () => seen.disconnect();
  }, [cursor, load]);

  const updatePost = useCallback((post: FeedPost) => setPosts((all) => all?.map((p) => (p.id === post.id ? post : p)) ?? all), []);
  const suggested = (companions ?? []).filter((c) => matches(c, me!.interestedIn!) && !me!.following.includes(c.id)).slice(0, 5);

  return (
    <div className="mx-auto flex w-full max-w-[62rem] justify-center gap-16 lg:px-8">
      <h1 className="sr-only">Home</h1>
      <div className="flex w-full max-w-[29rem] flex-col gap-7 pt-4 md:pt-8">
        <p className="px-4 text-2xl font-semibold tracking-[-0.045em] text-fg md:hidden">pampr</p>
        <StoriesRow groups={stories} onChange={setStories} />
        {!posts && !failed && <FeedSkeleton />}
        {posts?.map((p, i) => <PostCard key={p.id} post={p} onChange={updatePost} eager={i === 0} />)}
        {failed && (
          <Empty
            title="Couldn’t load the feed"
            action={
              <Button variant="glass" onClick={() => void load(cursor)}>
                Try again
              </Button>
            }
          />
        )}
        {cursor && (
          <div ref={end} className="flex justify-center py-6">
            <Spinner />
          </div>
        )}
        {posts && !cursor && !failed && (
          <div className="flex flex-col gap-8 px-4 pb-6 sm:px-0">
            {posts.length ? (
              <p className="border-t border-rule pt-8 text-center">That’s everything for now. New posts come every day.</p>
            ) : (
              <Empty title="Your feed is waiting" action={<ButtonLink href="/explore">Find someone</ButtonLink>}>
                Follow a companion, and their posts and stories show up here.
              </Empty>
            )}
            <div className="lg:hidden">
              <Suggestions list={suggested} />
            </div>
          </div>
        )}
      </div>
      <aside className="sticky top-0 hidden h-fit w-80 pt-10 lg:block">
        <Suggestions list={suggested} />
      </aside>
    </div>
  );
}

function FeedSkeleton() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-label="Loading posts">
      <div className="mx-4 flex items-center gap-3 sm:mx-0">
        <span className="wait size-10 rounded-full" />
        <span className="wait h-4 w-28 rounded-full" />
      </div>
      <div className="wait aspect-[4/5]" />
    </div>
  );
}
