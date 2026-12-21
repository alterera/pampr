'use client';

import type { LiveEvents, LiveMessageView, LiveReaction, LiveRoomView } from '@pampr/contracts';
import { ArrowLeft, Eye, Flag, MessageCircle, SendHorizontal, Volume2, VolumeX } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { NicknameDialog } from '@/components/nickname';
import { useApp } from '@/components/providers';
import { AiTag, Avatar, ButtonLink, Empty, FullPageSpinner } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { API_URL, ApiError } from '@/lib/api';

const REACTIONS: { emoji: LiveReaction; label: string }[] = [
  { emoji: '❤️', label: 'Heart' },
  { emoji: '🔥', label: 'Fire' },
  { emoji: '😍', label: 'In love' },
  { emoji: '😂', label: 'Laughing' },
  { emoji: '👏', label: 'Applause' },
];
const KEEP = 200;
const FLOATING = 24;

export function Room() {
  const { id } = useParams<{ id: string }>();
  return <LiveRoom key={id} id={id} />;
}

/** A recorded video that loops, and a public chat next to it (on top of it on phones). */
function LiveRoom({ id }: { id: string }) {
  const { me, call, openPremium, report, handleError } = useApp();
  const { data: room, error, setData, reload } = useLoad<LiveRoomView>(`/live/${id}`);
  const [closed, setClosed] = useState(false);
  const [muted, setMuted] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [naming, setNaming] = useState(false);
  const [floating, setFloating] = useState<{ key: number; emoji: string; left: number }[]>([]);
  const video = useRef<HTMLVideoElement>(null);
  const chat = useRef<HTMLUListElement>(null);
  const open = !!room;

  // What happens in the room, as it happens. The browser reconnects by itself; then the page loads what was missed.
  const latest = useRef(room);
  useEffect(() => {
    latest.current = room;
  }, [room]);
  useEffect(() => {
    if (!open || closed) return;
    const change = (f: (r: LiveRoomView) => LiveRoomView) => {
      if (!latest.current) return;
      latest.current = f(latest.current);
      setData(latest.current);
    };
    const source = new EventSource(`${API_URL}/live/${id}/events`, { withCredentials: true });
    let dropped = false;
    let n = 0;
    const on = <E extends keyof LiveEvents>(event: E, act: (data: LiveEvents[E]) => void) => source.addEventListener(event, (e) => act(JSON.parse((e as MessageEvent<string>).data) as LiveEvents[E]));
    on('message', (m) => change((r) => add(r, m)));
    on('gone', (g) => change((r) => ({ ...r, messages: r.messages.filter((m) => m.id !== g.id) })));
    on('viewers', ({ viewers }) => change((r) => ({ ...r, viewers })));
    on('react', ({ emoji }) => setFloating((all) => [...all.slice(1 - FLOATING), { key: ++n + Date.now(), emoji, left: Math.random() * 60 }]));
    on('closed', () => {
      source.close();
      setClosed(true);
    });
    source.onerror = () => {
      dropped = true;
    };
    source.onopen = () => {
      if (dropped) reload();
      dropped = false;
    };
    return () => source.close();
  }, [id, open, closed, setData, reload]);

  // Follows the newest line, unless they scrolled up to read.
  const following = useRef(true);
  const messages = room?.messages;
  useLayoutEffect(() => {
    const el = chat.current;
    if (el && following.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  useEffect(() => {
    const v = video.current;
    void v?.play().catch(() => undefined);
    return () => v?.pause();
  }, [open]);

  if (closed || (error && !room))
    return (
      <Empty
        page
        title={closed ? 'That’s it for now' : 'This room isn’t live'}
        action={<ButtonLink href={room ? `/c/${room.companion.id}/chat` : '/'}>{room ? `Chat with ${room.companion.name}` : 'See everyone'}</ButtonLink>}
      >
        {closed ? 'The room has closed. You can still talk in private.' : error}
      </Empty>
    );
  if (!room) return <FullPageSpinner />;
  const { companion: c } = room;

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const content = text.trim();
    if (!content || sending) return;
    if (!me?.nickname) return setNaming(true);
    setSending(true);
    try {
      const m = await call<LiveMessageView>(`/live/${id}/messages`, { body: { content } });
      setText('');
      following.current = true;
      if (latest.current) setData(add(latest.current, m));
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NICKNAME_REQUIRED') setNaming(true);
      else handleError(err);
    } finally {
      setSending(false);
    }
  }
  const react = (emoji: LiveReaction) => void call(`/live/${id}/react`, { body: { emoji } }).catch(handleError);

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-black md:h-[calc(100dvh-4rem)] md:flex-row md:gap-4 md:bg-transparent md:p-4">
      <h1 className="sr-only">
        {c.name}, live: {room.title}
      </h1>
      <div className="absolute inset-0 overflow-hidden md:relative md:inset-auto md:flex-1 md:rounded-[1.75rem] md:bg-black">
        <video ref={video} src={room.videoUrl} poster={room.posterUrl ?? undefined} muted={muted} loop playsInline autoPlay className="size-full object-cover md:object-contain" />
        <div className="absolute inset-x-0 top-0 flex items-center gap-2 bg-gradient-to-b from-ink/80 to-transparent p-3 pb-10 text-white">
          <Link href="/" aria-label="Leave the room" className="icon-btn">
            <ArrowLeft className="size-6" />
          </Link>
          <Link href={`/c/${c.id}`} className="flex min-w-0 items-center gap-2.5 font-medium">
            <Avatar src={c.profilePhotoUrl} name={c.name} />
            <span className="min-w-0">
              <span className="flex items-center gap-2">
                <span className="truncate">{c.name}</span> <AiTag />
              </span>
              <span className="block truncate text-sm font-normal text-white/85">{room.title}</span>
            </span>
          </Link>
          <span className="ml-auto rounded-full bg-red px-2.5 py-1 text-xs font-semibold">Live</span>
          <span className="flex items-center gap-1 text-sm tabular-nums" title="Watching now">
            <Eye className="size-4" aria-hidden /> {room.viewers}
            <span className="sr-only"> watching</span>
          </span>
          <button type="button" onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} className="icon-btn">
            {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </button>
        </div>
        <div aria-hidden className="pointer-events-none absolute bottom-40 right-4 h-72 w-28 md:bottom-6">
          {floating.map((f) => (
            <span key={f.key} className="float-up absolute bottom-0 text-3xl" style={{ left: `${f.left}%` }} onAnimationEnd={() => setFloating((all) => all.filter((x) => x.key !== f.key))}>
              {f.emoji}
            </span>
          ))}
        </div>
      </div>

      <section
        aria-label="Room chat"
        className="relative mt-auto flex max-h-[60dvh] flex-col gap-3 bg-gradient-to-t from-ink via-ink/75 to-transparent px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-12 md:mt-0 md:h-full md:max-h-none md:w-80 md:rounded-[1.75rem] md:bg-card md:from-transparent md:via-transparent md:p-4 lg:w-96"
      >
        <p className="px-1 text-xs text-white/85 md:text-sm md:text-muted">{c.name} is an AI character and the video is recorded. Everyone here can read this chat.</p>
        <ul
          ref={chat}
          role="log"
          aria-label="Messages"
          tabIndex={0}
          onScroll={(e) => {
            const el = e.currentTarget;
            following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
          }}
          className="no-scrollbar flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain"
        >
          {!room.messages.length && <li className="px-1 text-white/85">Say something to {c.name}.</li>}
          {room.messages.map((m) => (
            <li key={m.id} className="group/line flex items-start gap-1 rounded-xl px-1 py-0.5 text-[0.9375rem] leading-snug">
              <p className="min-w-0 flex-1 break-words text-white">
                <span className={`mr-1.5 font-semibold ${m.fromCompanion ? 'text-warn' : m.mine ? 'text-ok' : 'text-white/85'}`}>
                  {m.name}
                  {m.fromCompanion && <span className="ml-1 text-xs font-medium">AI</span>}
                </span>
                {m.content}
              </p>
              {!m.mine && (
                <button
                  type="button"
                  onClick={() => report({ companionId: c.id, liveMessageId: m.id, what: `this message from ${m.name}` })}
                  aria-label={`Report the message from ${m.name}`}
                  title="Report"
                  className="-my-1 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
                >
                  <Flag className="size-3.5" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
        <div role="group" aria-label="Send a reaction" className="flex justify-between gap-1">
          {REACTIONS.map(({ emoji, label }) => (
            <button
              key={emoji}
              type="button"
              onClick={() => react(emoji)}
              aria-label={label}
              className="grid h-11 flex-1 cursor-pointer place-items-center rounded-full bg-white/10 text-xl transition-transform active:scale-90"
            >
              {emoji}
            </button>
          ))}
        </div>
        {me?.premium ? (
          <form onSubmit={(e) => void send(e)} className="flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              aria-label="Write to the room"
              placeholder={me.nickname ? `Write as ${me.nickname}` : 'Write to the room'}
              autoComplete="off"
              className="field rounded-full"
            />
            <button disabled={!text.trim() || sending} aria-label="Send" className="icon-btn glass-red text-white">
              <SendHorizontal className="size-5" />
            </button>
          </form>
        ) : (
          <button type="button" onClick={() => openPremium('Write in every live room')} className="btn glass-red w-full text-white">
            Go Premium to write
          </button>
        )}
        <ButtonLink href={`/c/${c.id}/chat`} variant="plain" className="w-full">
          <MessageCircle className="size-5" aria-hidden /> Chat privately with {c.name}
        </ButtonLink>
      </section>

      {naming && <NicknameDialog onClose={() => setNaming(false)} />}
    </div>
  );
}

/** Your own line can arrive twice: as the answer to sending it and as an event. */
const add = (r: LiveRoomView, m: LiveMessageView): LiveRoomView => (r.messages.some((x) => x.id === m.id) ? r : { ...r, messages: [...r.messages, m].slice(-KEEP) });
