'use client';

import type { AdminCompanion, AdminPost, PostKind, Visibility } from '@pampr/contracts';
import { CalendarPlus, ChevronLeft, ChevronRight, Plus, Save, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { Empty } from '@/components/ui';
import { Badge, Card, ConfirmButton, errMsg, Field, fromLocalInput, ghost, input, primary, toLocalInput } from './ui';

const DAY_MS = 86_400_000;

function KindSelect({ value, onChange }: { value: PostKind; onChange: (v: PostKind) => void }) {
  return (
    <select className={input} value={value} onChange={(e) => onChange(e.target.value as PostKind)}>
      <option value="POST">Post</option>
      <option value="STORY">Story (24 hours)</option>
    </select>
  );
}

function VisibilitySelect({ value, onChange, kind }: { value: Visibility; onChange: (v: Visibility) => void; kind: PostKind }) {
  return (
    <select className={input} aria-label="Who sees it" value={value} onChange={(e) => onChange(e.target.value as Visibility)}>
      <option value="FREE">Free for everyone</option>
      <option value="PREMIUM">{kind === 'STORY' ? 'Premium (Close Friends)' : 'Premium'}</option>
    </select>
  );
}

/** The fields every new post has, whether it's uploaded or comes from the library. */
export interface PostDraft {
  kind: PostKind;
  visibility: Visibility;
  caption: string;
  publishAt: string;
}
export const emptyDraft: PostDraft = { kind: 'POST', visibility: 'PREMIUM', caption: '', publishAt: '' };

export function PostFields({ draft, onChange }: { draft: PostDraft; onChange: (d: PostDraft) => void }) {
  const set = (part: Partial<PostDraft>) => onChange({ ...draft, ...part });
  return (
    <>
      <Field label="Type">
        <KindSelect value={draft.kind} onChange={(kind) => set({ kind })} />
      </Field>
      <Field label="Who sees it">
        <VisibilitySelect kind={draft.kind} value={draft.visibility} onChange={(visibility) => set({ visibility })} />
      </Field>
      <Field label="Caption">
        <input className={input} maxLength={2200} value={draft.caption} onChange={(e) => set({ caption: e.target.value })} />
      </Field>
      <Field label="Publish at" hint="Empty: right away.">
        <input className={input} type="datetime-local" value={draft.publishAt} onChange={(e) => set({ publishAt: e.target.value })} />
      </Field>
    </>
  );
}

/** Companions tab: upload a photo as a post or story, and edit what's there. */
export function PostManager({ companion, onChanged }: { companion: AdminCompanion; onChanged: () => void | Promise<void> }) {
  const { call } = useApp();
  const [posts, setPosts] = useState<AdminPost[] | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [description, setDescription] = useState('');
  const [draft, setDraft] = useState(emptyDraft);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(
    () =>
      call<AdminPost[]>(`/admin/companions/${companion.id}/posts`)
        .then(setPosts)
        .catch((e: unknown) => setMsg(errMsg(e))),
    [call, companion.id],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) return setMsg('Choose a photo first.');
    const formEl = e.currentTarget;
    setBusy(true);
    setMsg(null);
    const form = new FormData();
    form.append('file', file);
    form.append('kind', draft.kind);
    form.append('visibility', draft.visibility);
    form.append('caption', draft.caption);
    form.append('description', description);
    const at = fromLocalInput(draft.publishAt);
    if (at) form.append('publishAt', at);
    try {
      await call(`/admin/companions/${companion.id}/posts`, { form });
      setFile(null);
      setDescription('');
      setDraft(emptyDraft);
      formEl.reset();
      setAdding(false);
      await load();
      await onChanged();
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const list = posts?.filter((p) => p.kind === 'POST') ?? [];
  const free = list.length ? Math.round((list.filter((p) => p.visibility === 'FREE').length / list.length) * 100) : 0;

  return (
    <Card
      title="Posts and stories"
      hint={posts ? `${list.length} posts, ${free}% of them free. About 60% free works well.` : undefined}
      action={
        <button type="button" className={adding ? ghost : primary} aria-expanded={adding} onClick={() => setAdding((a) => !a)}>
          {!adding && <Plus className="size-4" aria-hidden />} {adding ? 'Cancel' : 'New post'}
        </button>
      }
    >
      <form onSubmit={submit} hidden={!adding} className="mb-6 grid gap-4 rounded-3xl border border-rule p-4 sm:grid-cols-2 [&[hidden]]:hidden">
        <Field label="Photo" hint="JPEG, PNG or WebP, up to 15 MB. For a video, add it in Chat media and post it from there.">
          <input className={input} type="file" accept="image/*" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
        <Field label="What it shows" hint={`Read aloud to blind users, and tells ${companion.name} what people are replying to.`}>
          <input className={input} required maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="sitting on a beach wall at dusk" />
        </Field>
        <PostFields draft={draft} onChange={setDraft} />
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button className={primary} disabled={busy}>
            <Upload className="size-4" /> {busy ? 'Uploading…' : draft.publishAt ? 'Schedule' : 'Publish'}
          </button>
          {msg && <span className="text-sm text-bad">{msg}</span>}
        </div>
      </form>
      <PostList
        posts={posts}
        onChange={(p) => setPosts((all) => all?.map((x) => (x.id === p.id ? p : x)) ?? all)}
        onRemoved={(id) => {
          setPosts((all) => all?.filter((x) => x.id !== id) ?? all);
          void onChanged();
        }}
      />
    </Card>
  );
}

function PostList({ posts, names, onChange, onRemoved }: { posts: AdminPost[] | null; names?: Map<string, string>; onChange: (p: AdminPost) => void; onRemoved: (id: string) => void }) {
  if (!posts) return <div className="wait h-40" />;
  if (!posts.length) return <Empty title="No posts yet">The first one shows up here.</Empty>;
  return (
    <ul className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
      {posts.map((p) => (
        <PostRow key={p.id} post={p} name={names?.get(p.companionId)} onChange={onChange} onRemoved={onRemoved} />
      ))}
    </ul>
  );
}

function PostRow({ post, name, onChange, onRemoved }: { post: AdminPost; name?: string; onChange: (p: AdminPost) => void; onRemoved: (id: string) => void }) {
  const { call } = useApp();
  const [caption, setCaption] = useState(post.caption);
  const [at, setAt] = useState(toLocalInput(post.publishAt));
  const [visibility, setVisibility] = useState(post.visibility);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = caption !== post.caption || at !== toLocalInput(post.publishAt) || visibility !== post.visibility;
  const state = !post.isApproved ? 'Waiting for approval' : new Date(post.publishAt) > new Date() ? 'Scheduled' : 'Published';

  async function save(part: { isApproved?: boolean } = {}) {
    setBusy(true);
    setMsg(null);
    try {
      const publishAt = fromLocalInput(at);
      onChange(await call<AdminPost>(`/admin/posts/${post.id}`, { method: 'PATCH', body: { ...(dirty ? { caption, visibility, ...(publishAt ? { publishAt } : {}) } : {}), ...part } }));
    } catch (e) {
      setMsg(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await call(`/admin/posts/${post.id}`, { method: 'DELETE' });
      onRemoved(post.id);
    } catch (e) {
      setMsg(errMsg(e));
      setBusy(false);
    }
  }

  const src = post.mediaType === 'VIDEO' ? post.previewUrl : (post.mediaUrl ?? post.previewUrl);
  return (
    <li className="flex gap-4 rounded-3xl border border-rule p-3">
      <a href={post.mediaUrl ?? undefined} target="_blank" rel="noreferrer" className="h-fit w-28 shrink-0 overflow-hidden rounded-2xl bg-card">
        {src && <img src={src} alt={post.caption || 'Post'} loading="lazy" className="aspect-[4/5] w-full object-cover" />}
      </a>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="text-sm">
          <span className="font-medium text-fg">{[name, post.kind === 'STORY' ? 'Story' : 'Post'].filter(Boolean).join(', ')}</span>{' '}
          <Badge tone={!post.isApproved ? 'warn' : state === 'Scheduled' ? 'plain' : 'ok'}>{state}</Badge>
          {post.likeCount > 0 && ` ${post.likeCount} likes`}
        </p>
        <textarea className={input} rows={2} maxLength={2200} aria-label="Caption" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="No caption" />
        <input className={input} type="datetime-local" aria-label="Publish at" value={at} onChange={(e) => setAt(e.target.value)} />
        <VisibilitySelect kind={post.kind} value={visibility} onChange={setVisibility} />
        <div className="flex flex-wrap items-center gap-2">
          <button className={post.isApproved ? ghost : primary} disabled={busy} onClick={() => void save({ isApproved: !post.isApproved })}>
            {post.isApproved ? 'Hide' : 'Approve'}
          </button>
          {dirty && (
            <button className={ghost} disabled={busy} onClick={() => void save()}>
              <Save className="size-4" /> Save
            </button>
          )}
          <span className="ml-auto">
            <ConfirmButton label="Delete post" confirm="Delete" disabled={busy} onConfirm={() => void remove()}>
              <Trash2 className="size-5" />
            </ConfirmButton>
          </span>
        </div>
        {msg && <p className="text-sm text-bad">{msg}</p>}
      </div>
    </li>
  );
}

/** Calendar tab: a week of posts from everyone. Draft the week, then approve it. */
export function Calendar({ companions }: { companions: AdminCompanion[] }) {
  const { call } = useApp();
  const [start, setStart] = useState(() => new Date(new Date().setHours(0, 0, 0, 0)).getTime());
  const [posts, setPosts] = useState<AdminPost[] | null>(null);
  const [who, setWho] = useState(companions[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(
    () =>
      call<AdminPost[]>(`/admin/posts?from=${new Date(start).toISOString()}&to=${new Date(start + 8 * DAY_MS).toISOString()}`)
        .then((list) => setPosts(list.reverse()))
        .catch((e: unknown) => setMsg(errMsg(e))),
    [call, start],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function plan() {
    setBusy(true);
    setMsg(null);
    try {
      const { created } = await call<{ created: number }>(`/admin/companions/${who}/plan-week`, { method: 'POST' });
      setMsg(created ? `${created} drafts added. Read them, then approve.` : 'Nothing new to plan. Add photos in Chat media first.');
      await load();
    } catch (e) {
      setMsg(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function approveAll() {
    setBusy(true);
    setMsg(null);
    try {
      for (const p of posts ?? []) if (!p.isApproved) await call(`/admin/posts/${p.id}`, { method: 'PATCH', body: { isApproved: true } });
    } catch (e) {
      setMsg(errMsg(e));
    } finally {
      await load();
      setBusy(false);
    }
  }

  const names = new Map(companions.map((c) => [c.id, c.name]));
  const waiting = posts?.filter((p) => !p.isApproved).length ?? 0;
  const days = Array.from({ length: 8 }, (_, i) => start + i * DAY_MS);
  const on = (day: number) => (posts ?? []).filter((p) => new Date(p.publishAt).toDateString() === new Date(day).toDateString());

  return (
    <>
      <Card title="Plan a week">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Companion" hint="Takes photos from Chat media that were never posted, and writes a caption for each.">
            <select className={input} value={who} onChange={(e) => setWho(e.target.value)}>
              {companions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <button className={primary} disabled={busy || !who} onClick={() => void plan()}>
            <CalendarPlus className="size-4" /> {busy ? 'Working…' : 'Draft the next 7 days'}
          </button>
        </div>
        {msg && <p className="mt-4 text-fg">{msg}</p>}
      </Card>
      <Card
        title={`${new Date(start).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })} and the week after`}
        action={
          <span className="flex items-center gap-1">
            {waiting > 0 && (
              <button className={ghost} disabled={busy} onClick={() => void approveAll()}>
                Approve all {waiting}
              </button>
            )}
            <button className="icon-btn" onClick={() => setStart((s) => s - 7 * DAY_MS)} aria-label="A week earlier">
              <ChevronLeft className="size-5" />
            </button>
            <button className="icon-btn" onClick={() => setStart((s) => s + 7 * DAY_MS)} aria-label="A week later">
              <ChevronRight className="size-5" />
            </button>
          </span>
        }
      >
        <div className="flex flex-col gap-7">
          {days.map((day) => (
            <section key={day} className="flex flex-col gap-3">
              <h3 className="font-medium text-fg">{new Date(day).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}</h3>
              {posts && !on(day).length ? (
                <p className="text-sm">Nothing planned.</p>
              ) : (
                <PostList
                  posts={posts && on(day)}
                  names={names}
                  onChange={(p) => setPosts((all) => all?.map((x) => (x.id === p.id ? p : x)) ?? all)}
                  onRemoved={(id) => setPosts((all) => all?.filter((x) => x.id !== id) ?? all)}
                />
              )}
            </section>
          ))}
        </div>
      </Card>
    </>
  );
}
