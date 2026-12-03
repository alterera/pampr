import { RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';

export type Side = 'me' | 'them';

const time = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

/** One row in the chat: optional text bubble, optional attachment, time under the last bubble of a run. */
export function MessageRow({
  side,
  text,
  at,
  showTime,
  grouped,
  failed,
  onRetry,
  retryDisabled,
  streaming,
  children,
}: {
  side: Side;
  text: string;
  at?: string;
  /** Last message of a run from the same sender. */
  showTime?: boolean;
  /** Previous message was from the same sender: tighter spacing. */
  grouped?: boolean;
  failed?: string;
  onRetry?: () => void;
  retryDisabled?: boolean;
  streaming?: boolean;
  children?: ReactNode;
}) {
  const mine = side === 'me';
  return (
    <div className={`flex flex-col gap-1 ${mine ? 'items-end' : 'items-start'} ${grouped ? 'mt-0.5' : 'mt-3'}`}>
      {text && (
        <div
          className={`max-w-[82%] whitespace-pre-wrap break-words px-4 py-2.5 text-[15px] leading-snug ${
            mine
              ? 'rounded-2xl rounded-br-md bg-gradient-to-br from-rose-500 to-fuchsia-500 text-white'
              : 'rounded-2xl rounded-bl-md bg-white/[0.08] text-zinc-100'
          } ${failed ? 'opacity-50' : ''}`}
        >
          {text}
          {streaming && <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse rounded-sm bg-zinc-400" />}
        </div>
      )}
      {children}
      {failed ? (
        <button onClick={onRetry} disabled={retryDisabled} className="flex items-center gap-1 text-xs text-red-300 hover:text-red-200 disabled:opacity-50">
          <RotateCcw className="size-3" /> {failed} Tap to retry
        </button>
      ) : (
        showTime && at && <span className="px-1 text-[11px] text-zinc-500">{time(at)}</span>
      )}
    </div>
  );
}

export function TypingDots({ name }: { name: string }) {
  return (
    <div className="mt-3 flex w-fit items-center gap-1 self-start rounded-2xl rounded-bl-md bg-white/[0.08] px-4 py-3" aria-label={`${name} is typing`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-1.5 animate-bounce rounded-full bg-zinc-300" style={{ animationDelay: `${i * 150}ms` }} />
      ))}
    </div>
  );
}
