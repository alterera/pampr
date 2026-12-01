'use client';
/* eslint-disable @next/next/no-img-element -- media comes from Supabase Storage URLs */

import { ArrowLeft, Coins, Crown, RotateCcw, Send } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { use, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { browser } from 'react-dom';
import { AppShell } from '@/components/app-shell';
import { useApp } from '@/components/providers';
import { ApiError } from '@/lib/api';
import type { ChatView, CompanionProfile } from '@/lib/types';

/** Real chat: history, streaming replies over SSE, 1 credit charged per successful reply. */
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
  /** Companion bubble still receiving tokens. */
  streaming?: boolean;
  /** User bubble whose reply failed (not charged). */
  failed?: string;
}

let seq = 0;
const nextKey = () => `m${++seq}`;

function Chat() {
  const { id } = useParams<{ id: string }>();
  const { call, stream, me, setBalance, openPurchase, requireAge, handleError } = useApp();
  const [c, setC] = useState<CompanionProfile | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    call<ChatView>(`/chat/${id}`)
      .then((v) => {
        setC(v.companion);
        setBalance(v.balance);
        setMsgs(v.messages.map((m) => ({ key: m.id, from: m.role === 'USER' ? 'me' : 'them', text: m.content })));
      })
      .catch((e: Error) => setError(e.message));
    return () => abortRef.current?.abort();
  }, [call, id, setBalance]);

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
        const mine: Msg = { key: nextKey(), from: 'me', text: content };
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
                setBalance((data as { balance: number }).balance);
                setMsgs((m) => m.map((x) => (x.key === replyKey ? { ...x, streaming: false } : x)));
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

  function retry(m: Msg) {
    setMsgs((all) => all.filter((x) => x.key !== m.key));
    send(m.text);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(text);
  }

  if (error) return <p className="rounded-xl bg-red-500/10 p-4 text-sm text-red-300">{error}</p>;
  if (!c) return <div className="h-96 animate-pulse rounded-3xl bg-white/5" />;

  const fresh = msgs.length === 0;

  return (
    <div className="mx-auto flex h-[calc(100dvh-7.5rem)] max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-zinc-900">
      <div className="flex items-center gap-3 border-b border-white/5 px-4 py-3">
        <Link href={`/c/${c.id}`} className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white" aria-label="Back">
          <ArrowLeft className="size-5" />
        </Link>
        <img src={c.profilePhotoUrl ?? ''} alt="" className="size-10 rounded-full bg-zinc-800 object-cover" />
        <div className="flex-1">
          <p className="font-semibold text-white">{c.name}</p>
          <p className="text-xs text-emerald-400">{typing ? 'typing…' : 'Online'}</p>
        </div>
        {me?.premium ? (
          <span className="flex items-center gap-1 text-xs font-medium text-amber-200">
            <Crown className="size-3.5" /> Unlimited
          </span>
        ) : (
          <span className="flex items-center gap-1 text-xs text-zinc-400">
            <Coins className="size-3.5 text-amber-400" /> {c.messageCost} / message
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4" aria-live="polite">
        <Bubble from="them" text={c.welcomeMessage} />
        {msgs.map((m) => (
          <div key={m.key} className={`flex flex-col gap-1 ${m.from === 'me' ? 'items-end' : 'items-start'}`}>
            <Bubble from={m.from} text={m.text} dim={Boolean(m.failed)} />
            {m.failed && (
              <button onClick={() => retry(m)} disabled={sending} className="flex items-center gap-1 text-xs text-red-300 hover:text-red-200 disabled:opacity-50">
                <RotateCcw className="size-3" /> {m.failed} Tap to retry
              </button>
            )}
          </div>
        ))}
        {typing && (
          <div className="flex w-fit items-center gap-1 self-start rounded-2xl rounded-bl-md bg-white/10 px-4 py-3" aria-label={`${c.name} is typing`}>
            {[0, 1, 2].map((i) => (
              <span key={i} className="size-1.5 animate-bounce rounded-full bg-zinc-300" style={{ animationDelay: `${i * 150}ms` }} />
            ))}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {fresh && (
        <div className="flex flex-wrap gap-2 px-4 pb-3">
          {c.icebreakers.map((ib) => (
            <button
              key={ib}
              onClick={() => send(ib)}
              disabled={sending}
              className="rounded-full border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-sm text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
            >
              {ib}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={onSubmit} className="flex items-center gap-2 border-t border-white/5 p-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1000}
          placeholder={sending ? `${c.name} is replying…` : `Message ${c.name}…`}
          className="flex-1 rounded-full border border-white/10 bg-white/5 px-4 py-2.5 text-sm outline-none placeholder:text-zinc-500 focus:border-rose-500"
        />
        <button disabled={!text.trim() || sending} className="rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 p-2.5 text-white disabled:opacity-40" aria-label="Send">
          <Send className="size-4" />
        </button>
      </form>
    </div>
  );
}

function Bubble({ from, text, dim }: { from: 'me' | 'them'; text: string; dim?: boolean }) {
  return (
    <div
      className={`max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm ${
        from === 'me' ? 'self-end rounded-br-md bg-gradient-to-r from-rose-500 to-fuchsia-500 text-white' : 'self-start rounded-bl-md bg-white/10 text-zinc-100'
      } ${dim ? 'opacity-50' : ''}`}
    >
      {text}
    </div>
  );
}
