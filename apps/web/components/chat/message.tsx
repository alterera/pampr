import type { ChatMediaView, ChatMessageView } from '@pampr/contracts';
import { Crown, Loader2, Lock, Play, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { clock } from '@/lib/time';

type Quote = NonNullable<ChatMessageView['replyTo']>;

export interface Msg {
  key: string;
  /** The server's id, once it has one. */
  id?: string;
  mine: boolean;
  text: string;
  at?: string;
  media?: ChatMediaView | null;
  replyTo?: Quote | null;
  /** The reply to this message didn't come, so it doesn't count. */
  failed?: string;
}

export const fromView = (m: ChatMessageView): Msg => ({ key: m.id, id: m.id, mine: m.role === 'USER', text: m.content, at: m.createdAt, media: m.media, replyTo: m.replyTo });

/** One message, as in iMessage. Messages from the same person sit closer together, and the last one has the tail. */
export function Message({
  m,
  name,
  first,
  last,
  onRetry,
  retryDisabled,
  media,
}: {
  m: Msg;
  name: string;
  first: boolean;
  last: boolean;
  onRetry?: () => void;
  retryDisabled?: boolean;
  media?: ReactNode;
}) {
  // Companions text in short bursts: each line they write is a message of its own.
  const parts = m.mine ? [m.text].filter(Boolean) : m.text.split('\n').filter((t) => t.trim());
  return (
    <li className={`flex flex-col gap-1 ${m.mine ? 'items-end' : 'items-start'} ${first ? 'mt-4' : 'mt-1'}`}>
      {m.replyTo && <QuotedPost quote={m.replyTo} name={name} />}
      {parts.map((text, i) => (
        <div
          key={i}
          className={`bubble max-w-[80%] whitespace-pre-wrap break-words ${m.mine ? 'bubble-you' : ''} ${last && !media && i === parts.length - 1 ? '' : 'bubble-mid'} ${m.failed ? 'opacity-60' : ''}`}
        >
          {i === 0 && <span className="sr-only">{m.mine ? 'You: ' : `${name}: `}</span>}
          {text}
        </div>
      ))}
      {media}
      {m.failed ? (
        <button type="button" onClick={onRetry} disabled={retryDisabled} className="flex min-h-11 max-w-[80%] cursor-pointer items-center gap-2 text-left text-sm text-bad">
          <RotateCcw className="size-4 shrink-0" aria-hidden /> {m.failed} Tap to send again.
        </button>
      ) : (
        last && m.at && <time className="px-1 text-xs">{clock(m.at)}</time>
      )}
    </li>
  );
}

/** Which post or story a message answers. */
export function QuotedPost({ quote, name }: { quote: Quote; name: string }) {
  return (
    <div className="mb-0.5 flex max-w-[80%] items-center gap-3 rounded-2xl border border-rule p-1.5 pr-4 text-sm">
      {quote.previewUrl && <img src={quote.previewUrl} alt="" className="size-12 shrink-0 rounded-xl object-cover" />}
      <span className="min-w-0">
        <span className="block">
          {name}’s {quote.kind === 'STORY' ? 'story' : 'post'}
        </span>
        {quote.caption && <span className="block truncate text-fg">{quote.caption}</span>}
      </span>
    </div>
  );
}

/** A photo or video sent in chat. Blurred until it's opened. */
export function MediaMessage({
  media,
  name,
  premium,
  freeLeft,
  busy,
  onUnlock,
  onOpen,
}: {
  media: ChatMediaView;
  name: string;
  premium: boolean;
  freeLeft: number;
  busy: boolean;
  onUnlock: () => void;
  onOpen: () => void;
}) {
  const video = media.type === 'VIDEO';
  const what = video ? 'video' : 'photo';
  const needsPremium = !premium && freeLeft < 1;
  return (
    <button type="button" onClick={media.unlocked ? onOpen : onUnlock} disabled={busy} className="relative aspect-[4/5] w-60 max-w-[80%] cursor-pointer overflow-hidden rounded-[1.4rem] bg-card">
      {media.previewUrl && <img src={media.previewUrl} alt="" className="size-full scale-110 object-cover" />}
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink/35 p-4 text-center text-white">
        {busy ? (
          <Loader2 className="size-7 animate-spin" aria-hidden />
        ) : media.unlocked ? (
          video && <Play className="size-9 fill-white drop-shadow" aria-hidden />
        ) : (
          <Lock className="size-7 drop-shadow" aria-hidden />
        )}
        {media.unlocked ? (
          <span className="font-medium drop-shadow">{video ? 'Play video' : 'View photo'}</span>
        ) : (
          <>
            <span className="text-balance font-medium leading-snug drop-shadow">
              {name} sent you a private {what}
            </span>
            <span className={`btn ${needsPremium ? 'glass-red text-white' : 'bg-white text-ink'}`}>
              {needsPremium && <Crown className="size-4" aria-hidden />}
              {needsPremium ? 'See with Premium' : premium ? 'Open' : 'Open for free'}
            </span>
          </>
        )}
      </span>
    </button>
  );
}

export function Typing({ name }: { name: string }) {
  return (
    <li className="mt-4">
      <div className="bubble" role="status" aria-label={`${name} is typing`}>
        <span className="dots flex h-[1.32rem] items-center gap-1 text-muted">
          <i />
          <i />
          <i />
        </span>
      </div>
    </li>
  );
}
