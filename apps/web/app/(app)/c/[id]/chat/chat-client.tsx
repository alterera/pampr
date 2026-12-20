'use client';

import type { ChatHistory, ChatMediaUnlockResult, ChatMediaView, ChatMessageView, ChatView, CompanionProfile, MessageAllowance } from '@pampr/contracts';
import { ArrowLeft, Flag, X } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Composer } from '@/components/chat/composer';
import { fromView, MediaMessage, Message, QuotedPost, Typing, type Msg } from '@/components/chat/message';
import { Modal } from '@/components/modal';
import { errorText, useApp } from '@/components/providers';
import { AiTag, Avatar, Button, ButtonLink, Empty, FullPageSpinner, Spinner } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { clock } from '@/lib/time';

const ASK_PHOTO = 'Send me a photo?';
/** Free users see how many messages are left once it gets close. */
const SHOW_LEFT_BELOW = 6;
let seq = 0;
const nextKey = () => `new-${++seq}`;

export function Chat() {
  const { id } = useParams<{ id: string }>();
  // Another companion starts with a clean screen.
  return <Conversation key={id} id={id} />;
}

function Conversation({ id }: { id: string }) {
  const { me, call, stream, refreshMe, setAllowance, openPremium, report, reply, setReply, handleError } = useApp();
  const [c, setC] = useState<CompanionProfile | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [freeLeft, setFreeLeft] = useState(0);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [unlocking, setUnlocking] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ media: ChatMediaView; url: string | null } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const quote = reply?.companionId === id ? reply.post : null;
  const premium = !!me?.premium;
  const { remaining, limit, resetsAt, includedLeft } = me!.messages;

  useEffect(() => {
    call<ChatView>(`/chat/${id}`)
      .then(async (v) => {
        setC(v.companion);
        setMsgs(v.messages.map(fromView));
        setHasMore(v.hasMore);
        setAllowance(v.allowance);
        setFreeLeft(v.freeMediaLeft);
        await call(`/chat/${id}/read`, { method: 'POST' });
        await refreshMe();
      })
      .catch((e: unknown) => setError(errorText(e)));
    return () => {
      abort.current?.abort();
      setSending(false);
      setTyping(false);
    };
  }, [call, id, refreshMe, setAllowance]);

  // Stay at the latest message. After loading earlier ones, stay where they were reading.
  const fromBottom = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight - (fromBottom.current ?? 0) });
    fromBottom.current = null;
  }, [msgs, typing, c, quote]);

  async function loadEarlier() {
    const first = msgs.find((m) => m.id);
    if (!first) return;
    setLoadingMore(true);
    try {
      const h = await call<ChatHistory>(`/chat/${id}/earlier?before=${first.id}`);
      const el = scroller.current!;
      fromBottom.current = el.scrollHeight - el.scrollTop;
      setMsgs((all) => [...h.messages.map(fromView), ...all]);
      setHasMore(h.hasMore);
    } catch (e) {
      handleError(e);
    } finally {
      setLoadingMore(false);
    }
  }

  async function send(raw: string, replyTo = quote) {
    const content = raw.trim();
    if (!content || sending) return;
    if (!premium && remaining < 1) return openPremium(`That’s your ${limit} free messages for today.`);
    const mine: Msg = { key: nextKey(), mine: true, text: content, at: new Date().toISOString(), replyTo };
    const key = nextKey();
    const upsert = (make: (old: Msg | undefined) => Msg) => setMsgs((all) => (all.some((m) => m.key === key) ? all.map((m) => (m.key === key ? make(m) : m)) : [...all, make(undefined)]));
    const fail = (message: string) => setMsgs((all) => all.filter((m) => m.key !== key).map((m) => (m.key === mine.key ? { ...m, failed: message } : m)));

    setMsgs((all) => [...all, mine]);
    setText('');
    setReply(null);
    setSending(true);
    const ac = new AbortController();
    abort.current = ac;
    try {
      await stream(
        `/chat/${id}/messages`,
        { content, clientMessageId: crypto.randomUUID(), replyToPostId: replyTo?.id },
        ({ event, data }) => {
          if (event === 'typing') setTyping(true);
          if (event === 'token') {
            setTyping(false);
            upsert((m) => ({ key, mine: false, text: (m?.text ?? '') + (data as { t: string }).t }));
          }
          if (event === 'done') {
            // The final message adds the photo, if one was sent, and covers replies that arrive in one piece.
            const d = data as { message: ChatMessageView; allowance: MessageAllowance };
            setTyping(false);
            setAllowance(d.allowance);
            upsert(() => ({ ...fromView(d.message), key }));
          }
          if (event === 'error') fail((data as { message: string }).message);
        },
        ac.signal,
      );
    } catch (e) {
      if (ac.signal.aborted) return;
      if (e instanceof ApiError && e.code === 'PREMIUM_REQUIRED') {
        // It was never sent, so hand the words back.
        setMsgs((all) => all.filter((m) => m.key !== mine.key));
        setText(content);
        handleError(e);
        void refreshMe();
      } else {
        fail(errorText(e));
      }
    } finally {
      if (!ac.signal.aborted) {
        setTyping(false);
        setSending(false);
      }
    }
  }

  async function view(media: ChatMediaView) {
    setViewing({ media, url: null });
    try {
      const { url } = await call<{ url: string }>(`/chat/media/${media.id}/url`);
      setViewing((v) => v && { media, url });
    } catch (e) {
      setViewing(null);
      handleError(e);
    }
  }

  async function unlock(media: ChatMediaView) {
    if (!premium && freeLeft < 1) return openPremium(`See every photo and video ${c!.name} sends you.`);
    setUnlocking(media.id);
    try {
      const r = await call<ChatMediaUnlockResult>(`/chat/media/${media.id}/unlock`, { method: 'POST' });
      setMsgs((all) => all.map((m) => (m.media?.id === media.id ? { ...m, media: r.media } : m)));
      setFreeLeft(r.freeMediaLeft);
      setViewing({ media: r.media, url: r.url });
    } catch (e) {
      handleError(e);
    } finally {
      setUnlocking(null);
    }
  }

  if (error)
    return (
      <Empty page title="This chat isn’t here" action={<ButtonLink href="/chats">Your chats</ButtonLink>}>
        {error}
      </Empty>
    );
  if (!c) return <FullPageSpinner />;

  const lastTheirs = msgs.findLast((m) => !m.mine && m.id);
  const out = remaining < 1 && !sending;

  return (
    <div className="mx-auto flex h-dvh w-full max-w-3xl flex-col">
      <h1 className="sr-only">Chat with {c.name}</h1>
      <header className="flex items-center gap-1 border-b border-rule px-2 py-2 sm:px-4">
        <Link href="/chats" aria-label="All chats" className="icon-btn">
          <ArrowLeft className="size-6" />
        </Link>
        <Link href={`/c/${c.id}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
          <Avatar src={c.profilePhotoUrl} name={c.name} />
          <span className="truncate text-[1.0625rem] font-medium text-fg">{c.name}</span>
          <AiTag />
        </Link>
        <button type="button" onClick={() => report({ companionId: c.id, messageId: lastTheirs?.id, what: 'this chat' })} aria-label="Report this chat" title="Report" className="icon-btn text-muted">
          <Flag className="size-5" strokeWidth={1.8} />
        </button>
      </header>

      <div ref={scroller} tabIndex={0} role="region" aria-label="Messages" className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pb-4 sm:px-6">
        <div className={`mt-auto flex flex-col items-center gap-1 pb-4 pt-10 text-center ${hasMore ? 'hidden' : ''}`}>
          <Avatar src={c.profilePhotoUrl} name={c.name} className="mb-3 size-24" />
          <p className="title-sm">{c.name}</p>
          <p>
            {c.age}, {c.city}
          </p>
          <p className="mt-2 max-w-xs text-sm">{c.name} is an AI character, not a real person.</p>
        </div>
        {hasMore && (
          <Button variant="plain" busy={loadingMore} onClick={() => void loadEarlier()} className="mx-auto mt-6">
            Earlier messages
          </Button>
        )}
        <ul className="flex flex-col" aria-live="polite" aria-relevant="additions">
          {!hasMore && <Message m={{ key: 'welcome', mine: false, text: c.welcomeMessage }} name={c.name} first last={msgs[0]?.mine !== false} />}
          {msgs.map((m, i) => (
            <Message
              key={m.key}
              m={m}
              name={c.name}
              first={i > 0 ? msgs[i - 1].mine !== m.mine : m.mine || hasMore}
              last={msgs[i + 1]?.mine !== m.mine}
              onRetry={() => {
                setMsgs((all) => all.filter((x) => x.key !== m.key));
                void send(m.text, m.replyTo ?? null);
              }}
              retryDisabled={sending}
              media={
                m.media && (
                  <MediaMessage
                    media={m.media}
                    name={c.name}
                    premium={premium}
                    freeLeft={freeLeft}
                    busy={unlocking === m.media.id}
                    onUnlock={() => void unlock(m.media!)}
                    onOpen={() => void view(m.media!)}
                  />
                )
              }
            />
          ))}
          {typing && <Typing name={c.name} />}
        </ul>
      </div>

      <footer className="flex flex-col gap-3 px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1 sm:px-4">
        {msgs.length === 0 && !quote && !out && (
          <div className="no-scrollbar -mx-2 flex gap-2 overflow-x-auto px-4 sm:-mx-4">
            {c.icebreakers.map((line) => (
              <button key={line} type="button" onClick={() => void send(line)} disabled={sending} className="btn shrink-0 border border-rule font-normal text-fg">
                {line}
              </button>
            ))}
          </div>
        )}
        {quote && !out && (
          <div className="flex items-center justify-between gap-2 pl-2">
            <QuotedPost quote={quote} name={c.name} />
            <button type="button" onClick={() => setReply(null)} aria-label="Don’t reply to this post" className="icon-btn">
              <X className="size-5" />
            </button>
          </div>
        )}
        {out ? (
          <div className="flex flex-col items-center gap-4 rounded-[1.75rem] bg-card p-5 text-center sm:flex-row sm:text-left">
            <p className="flex-1 text-fg">
              {includedLeft === 0
                ? `You’ve used all the messages in your Premium. ${limit} more at ${clock(resetsAt)}, or add time and keep going now.`
                : premium
                  ? `You two have talked a lot today. ${c.name} is back at ${clock(resetsAt)}.`
                  : `That’s your ${limit} free messages for today. More at ${clock(resetsAt)}, or keep going now.`}
            </p>
            {(!premium || includedLeft === 0) && <Button onClick={() => openPremium(`Keep talking to ${c.name}`)}>Keep going</Button>}
          </div>
        ) : (
          <>
            {premium && includedLeft !== null && (
              <p className="text-center text-sm">
                {includedLeft ? `${includedLeft.toLocaleString('en-IN')} messages left in your Premium.` : `Your Premium messages are used up. ${remaining} left today.`}{' '}
                <button type="button" onClick={() => openPremium('Add more time')} className="inline-link cursor-pointer">
                  Add more
                </button>
              </p>
            )}
            {!premium && remaining < SHOW_LEFT_BELOW && (
              <p className="text-center text-sm">
                {remaining} free {remaining === 1 ? 'message' : 'messages'} left today.{' '}
                <button type="button" onClick={() => openPremium()} className="inline-link cursor-pointer">
                  Go unlimited
                </button>
              </p>
            )}
            <Composer value={text} onChange={setText} onSend={(t) => void send(t)} onAskPhoto={() => void send(ASK_PHOTO)} disabled={sending} name={c.name} focus={!!quote} />
          </>
        )}
      </footer>

      {viewing && (
        <Modal bare title={viewing.media.caption || `From ${c.name}`} onClose={() => setViewing(null)}>
          <div className="flex h-full flex-col">
            <button type="button" onClick={() => setViewing(null)} aria-label="Close" className="icon-btn m-3 self-end">
              <X className="size-6" />
            </button>
            <div className="flex min-h-0 flex-1 items-center justify-center px-3">
              {!viewing.url ? (
                <Spinner className="size-8" />
              ) : viewing.media.type === 'VIDEO' ? (
                <video src={viewing.url} controls autoPlay playsInline className="max-h-full max-w-full rounded-3xl" />
              ) : (
                <img src={viewing.url} alt={viewing.media.caption} className="max-h-full max-w-full rounded-3xl object-contain" />
              )}
            </div>
            <p className="px-6 py-5 text-center text-sm">Made with AI</p>
          </div>
        </Modal>
      )}
    </div>
  );
}
