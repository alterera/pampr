'use client';
/* eslint-disable @next/next/no-img-element -- media comes from Supabase Storage URLs */

import { ArrowLeft, Coins, Crown } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { use, useCallback, useEffect, useRef, useState } from 'react';
import { browser } from 'react-dom';
import { AppShell } from '@/components/app-shell';
import { Composer } from '@/components/chat/composer';
import { MediaBubble } from '@/components/chat/media-bubble';
import { MessageRow, TypingDots } from '@/components/chat/message-bubble';
import { MediaViewer, type ViewerItem } from '@/components/media-viewer';
import { useApp } from '@/components/providers';
import { Toast, useToast } from '@/components/toast';
import { ApiError } from '@/lib/api';
import type { ChatMediaUnlockResult, ChatMediaView, ChatMessageView, ChatView, CompanionProfile } from '@pampr/contracts';

/** Real chat: history, streaming replies over SSE, photos/videos the companion sends. */
export function ChatClient() {
  use(browser('Chat depends on the signed-in session.'));
  return (
    <AppShell>
      <Chat />
    </AppShell>
  );
}

interface Msg {
  key: string;
  from: 'me' | 'them';
  text: string;
  at?: string;
  media?: ChatMediaView | null;
  /** Companion bubble still receiving tokens. */
  streaming?: boolean;
  /** User bubble whose reply failed (not charged). */
  failed?: string;
}

const ASK_PHOTO = 'Send me a pic? 📸';
let seq = 0;
const nextKey = () => `m${++seq}`;
const fromView = (m: ChatMessageView): Msg => ({ key: m.id, from: m.role === 'USER' ? 'me' : 'them', text: m.content, at: m.createdAt, media: m.media });

function Chat() {
  const { id } = useParams<{ id: string }>();
  const { call, stream, me, setBalance, setMediaAllowance, openPurchase, requireAge, handleError } = useApp();
  const [c, setC] = useState<CompanionProfile | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [unlocking, setUnlocking] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ViewerItem | null>(null);
  const [toast, showToast] = useToast();
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    call<ChatView>(`/chat/${id}`)
      .then((v) => {
        setC(v.companion);
        setBalance(v.balance);
        setMediaAllowance(v.mediaAllowance);
        setMsgs(v.messages.map(fromView));
      })
      .catch((e: Error) => setError(e.message));
    return () => abortRef.current?.abort();
  }, [call, id, setBalance, setMediaAllowance]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs, typing]);

  const send = useCallback(
    (body: string) => {
      const content = body.trim();
      if (!c || !content || sending) return;
      requireAge(async () => {
        // Premium = unlimited messages; the server makes the final call either way.
        if (!me?.premium && (me?.creditBalance ?? 0) < c.messageCost) {
          openPurchase(`Each message costs ${c.messageCost} credit. Top up to keep chatting with ${c.name}.`);
          return;
        }
        const mine: Msg = { key: nextKey(), from: 'me', text: content, at: new Date().toISOString() };
        const replyKey = nextKey();
        setMsgs((m) => [...m, mine]);
        setText('');
        setSending(true);
        const ac = new AbortController();
        abortRef.current = ac;

        let failure: { code: string; message: string } | null = null;
        const fail = (message: string) => {
          setMsgs((m) => m.filter((x) => x.key !== replyKey).map((x) => (x.key === mine.key ? { ...x, failed: message } : x)));
        };

        try {
          await stream(
            `/chat/${c.id}/messages`,
            { content, clientMessageId: crypto.randomUUID() },
            ({ event, data }) => {
              if (event === 'typing') setTyping(true);
              else if (event === 'token') {
                setTyping(false);
                const t = (data as { t: string }).t;
                setMsgs((m) =>
                  m.some((x) => x.key === replyKey)
                    ? m.map((x) => (x.key === replyKey ? { ...x, text: x.text + t } : x))
                    : [...m, { key: replyKey, from: 'them', text: t, streaming: true }],
                );
              } else if (event === 'done') {
                const d = data as { balance: number; message: ChatMessageView };
                setBalance(d.balance);
                setTyping(false);
                // Final message from the server (adds any photo/video; may arrive with no tokens at all).
                const final: Msg = { ...fromView(d.message), key: replyKey };
                setMsgs((m) => (m.some((x) => x.key === replyKey) ? m.map((x) => (x.key === replyKey ? final : x)) : [...m, final]));
              } else if (event === 'error') {
                failure = data as { code: string; message: string };
              }
            },
            ac.signal,
          );
          if (failure) {
            const f = failure as { code: string; message: string };
            fail(f.message);
            handleError(new ApiError(f.code, f.message, 0));
          }
        } catch (e) {
          if (ac.signal.aborted) return;
          const msg = handleError(e);
          fail(msg ?? (e instanceof ApiError ? e.message : 'Not sent.'));
        } finally {
          setTyping(false);
          setSending(false);
        }
      });
    },
    [c, sending, requireAge, me?.creditBalance, me?.premium, openPurchase, stream, setBalance, handleError],
  );

  const unlock = useCallback(
    (media: ChatMediaView) => {
      const run = async () => {
        setUnlocking(media.id);
        try {
          const res = await call<ChatMediaUnlockResult>(`/chat/media/${media.id}/unlock`, { method: 'POST' });
          setMsgs((m) => m.map((x) => (x.media?.id === media.id ? { ...x, media: res.media } : x)));
          setBalance(res.balance);
          setMediaAllowance(res.allowance);
          if (res.charged > 0) showToast(`Unlocked for ${res.charged} credits`);
          else if (res.allowance) showToast(`Unlocked with Premium · ${res.allowance.remaining} left`);
          setViewer({ type: res.media.type, caption: res.media.caption, url: res.url });
        } catch (e) {
          const msg = handleError(e, run);
          if (msg) showToast(msg);
        } finally {
          setUnlocking(null);
        }
      };
      requireAge(run);
    },
    [call, requireAge, setBalance, setMediaAllowance, handleError, showToast],
  );

  /** Signed URLs are short-lived, so fetch a fresh one each time. */
  const open = useCallback(
    async (media: ChatMediaView) => {
      setViewer({ type: media.type, caption: media.caption, url: null });
      try {
        const res = await call<{ url: string }>(`/chat/media/${media.id}/url`);
        setViewer({ type: media.type, caption: media.caption, url: res.url });
      } catch (e) {
        setViewer(null);
        showToast(handleError(e));
      }
    },
    [call, handleError, showToast],
  );

  if (error) return <p className="rounded-xl bg-red-500/10 p-4 text-sm text-red-300">{error}</p>;
  if (!c) return <div className="mx-auto h-[calc(100dvh-7.5rem)] max-w-2xl animate-pulse rounded-3xl bg-white/5" />;

  const fresh = msgs.length === 0;
  const allowance = me?.mediaAllowance ?? null;

  return (
    <div className="mx-auto flex h-[calc(100dvh-7.5rem)] max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-zinc-900">
      <header className="flex items-center gap-3 border-b border-white/5 px-3 py-2.5">
        <Link href={`/c/${c.id}`} className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white" aria-label="Back to profile">
          <ArrowLeft className="size-5" />
        </Link>
        <Link href={`/c/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3">
          <span className="relative shrink-0">
            <img src={c.profilePhotoUrl ?? ''} alt="" className="size-10 rounded-full bg-zinc-800 object-cover" />
            <span className="absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-zinc-900 bg-emerald-400" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-white">{c.name}</span>
            <span className={`block text-xs ${typing ? 'text-rose-300' : 'text-emerald-400'}`}>{typing ? 'typing…' : 'Online'}</span>
          </span>
        </Link>
        {me?.premium ? (
          <span className="flex shrink-0 items-center gap-1 rounded-full border border-amber-300/25 bg-amber-300/10 px-2.5 py-1 text-xs font-medium text-amber-200">
            <Crown className="size-3.5" /> Unlimited{allowance ? ` · ${allowance.remaining} media` : ''}
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-1 rounded-full border border-white/10 px-2.5 py-1 text-xs text-zinc-300">
            <Coins className="size-3.5 text-amber-400" /> {c.messageCost} / msg
          </span>
        )}
      </header>

      <div className="flex flex-1 flex-col overflow-y-auto px-3 pb-3 sm:px-4" aria-live="polite">
        <div className="mx-auto mb-2 mt-5 flex flex-col items-center gap-1 text-center">
          <img src={c.profilePhotoUrl ?? ''} alt="" className="size-16 rounded-full bg-zinc-800 object-cover" />
          <p className="font-semibold text-white">{c.name}</p>
          <p className="text-xs text-zinc-500">
            {c.age} · {c.city}
          </p>
        </div>
        <MessageRow side="them" text={c.welcomeMessage} />
        {msgs.map((m, i) => {
          const prev = msgs[i - 1];
          const next = msgs[i + 1];
          return (
            <MessageRow
              key={m.key}
              side={m.from}
              text={m.text}
              at={m.at}
              grouped={prev?.from === m.from}
              showTime={!m.streaming && next?.from !== m.from}
              failed={m.failed}
              onRetry={() => {
                setMsgs((all) => all.filter((x) => x.key !== m.key));
                send(m.text);
              }}
              retryDisabled={sending}
              streaming={m.streaming}
            >
              {m.media && <MediaBubble media={m.media} allowance={allowance} busy={unlocking === m.media.id} onUnlock={() => unlock(m.media!)} onOpen={() => open(m.media!)} />}
            </MessageRow>
          );
        })}
        {typing && <TypingDots name={c.name} />}
        <div ref={bottomRef} />
      </div>

      {fresh && (
        <div className="flex gap-2 overflow-x-auto px-3 pb-3 [scrollbar-width:none]">
          {c.icebreakers.map((ib) => (
            <button
              key={ib}
              onClick={() => send(ib)}
              disabled={sending}
              className="shrink-0 rounded-full border border-rose-500/40 bg-rose-500/10 px-3.5 py-1.5 text-sm text-rose-100 transition hover:bg-rose-500/20 disabled:opacity-50"
            >
              {ib}
            </button>
          ))}
        </div>
      )}

      <Composer
        value={text}
        onChange={setText}
        onSend={send}
        onAskPhoto={() => send(ASK_PHOTO)}
        disabled={sending}
        placeholder={sending ? `${c.name} is replying…` : `Message ${c.name}…`}
      />

      <MediaViewer item={viewer} onClose={() => setViewer(null)} />
      <Toast message={toast} />
    </div>
  );
}
