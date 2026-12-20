import type { ChatMediaView, ChatMessageView } from '@pampr/contracts';
import { Crown, Loader2, Lock, Play, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { clock } from '@/lib/time';
import { useFreshUrl } from '../media';

export interface Msg {
  key: string;
  /** The server's id, once it has one. */
  id?: string;
  mine: boolean;
  text: string;
  at?: string;
  media?: ChatMediaView | null;
  /** The reply to this message didn't come, so it doesn't count. */
  failed?: string;
}

export const fromView = (m: ChatMessageView): Msg => ({ key: m.id, id: m.id, mine: m.role === 'USER', text: m.content, at: m.createdAt, media: m.media });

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

/** A photo or video sent in chat. Blurred until it's opened. */
export function MediaMessage({ media, name, premium, freeLeft, busy, onOpen }: { media: ChatMediaView; name: string; premium: boolean; freeLeft: number; busy: boolean; onOpen: () => void }) {
  const { url, onError } = useFreshUrl(media);
  const video = media.type === 'VIDEO';
  const what = video ? 'video' : 'photo';
  const box = 'relative aspect-[4/5] w-60 max-w-[80%] cursor-pointer overflow-hidden rounded-[1.4rem] bg-card';

  if (media.unlocked && !video)
    return (
      <button type="button" onClick={onOpen} aria-label={`Open the photo ${name} sent`} className={box}>
        <img src={url ?? undefined} alt={media.caption} onError={onError} className="size-full object-cover" />
      </button>
    );
  const needsPremium = !premium && freeLeft < 1;
  return (
    <button type="button" onClick={onOpen} disabled={busy} className={box}>
      {media.previewUrl && <img src={media.previewUrl} alt="" className="size-full scale-110 object-cover" />}
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink/35 p-4 text-center text-white">
        {busy ? (
          <Loader2 className="size-7 animate-spin" aria-hidden />
        ) : media.unlocked ? (
          <Play className="size-9 fill-white drop-shadow" aria-hidden />
        ) : (
          <Lock className="size-7 drop-shadow" aria-hidden />
        )}
        {media.unlocked ? (
          <span className="font-medium drop-shadow">Play video</span>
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
