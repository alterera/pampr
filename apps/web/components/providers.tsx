'use client';

import type { Me, MessageAllowance, PostView } from '@pampr/contracts';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, streamSse, type ApiOptions, type SseEvent } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { PremiumSheet } from './premium/premium-sheet';
import { ReportDialog, type ReportTarget } from './report-dialog';

/** The session as the API's httpOnly cookie says it is. */
type Status = 'loading' | 'in' | 'out' | 'offline';

/** A post the user tapped "Reply" on, waiting for the chat to open. */
export interface ReplyDraft {
  companionId: string;
  post: Pick<PostView, 'id' | 'caption' | 'previewUrl'> & { kind: 'POST' | 'STORY' };
}

interface AppCtx {
  status: Status;
  me: Me | null;
  refreshMe: () => Promise<Me | null>;
  /** Update part of `me` from an answer the server just gave. */
  patchMe: (part: Partial<Me>) => void;
  setAllowance: (messages: MessageAllowance) => void;
  signOut: () => Promise<void>;
  call: <T>(path: string, opts?: ApiOptions) => Promise<T>;
  /** POST that streams Server-Sent Events (chat replies). */
  stream: (path: string, body: unknown, onEvent: (e: SseEvent) => void, signal?: AbortSignal) => Promise<void>;
  toast: (message: string) => void;
  /** Offers Premium, with the reason on top. */
  openPremium: (reason?: string) => void;
  report: (target: ReportTarget) => void;
  toggleFollow: (companionId: string) => Promise<void>;
  reply: ReplyDraft | null;
  setReply: (draft: ReplyDraft | null) => void;
  /** Deals with an API error: opens Premium or the 18+ step when that's the answer, otherwise shows the message. */
  handleError: (e: unknown) => void;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside <Providers>');
  return v;
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.');

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>('loading');
  const [me, setMe] = useState<Me | null>(null);
  const [message, setMessage] = useState<{ text: string; n: number } | null>(null);
  const [premium, setPremium] = useState<{ reason?: string } | null>(null);
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const [reply, setReply] = useState<ReplyDraft | null>(null);
  const meRef = useRef<Me | null>(null);
  useEffect(() => {
    meRef.current = me;
  }, [me]);

  const toast = useCallback((text: string) => setMessage((m) => ({ text, n: (m?.n ?? 0) + 1 })), []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 3500);
    return () => clearTimeout(t);
  }, [message]);

  const refreshMe = useCallback(async () => {
    try {
      const m = await api<Me>('/me');
      setMe(m);
      setStatus('in');
      return m;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setMe(null);
        setStatus('out');
      } else {
        setStatus((s) => (s === 'in' ? s : 'offline'));
      }
      return null;
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refreshMe);
  }, [refreshMe]);

  const patchMe = useCallback((part: Partial<Me>) => setMe((m) => (m ? { ...m, ...part } : m)), []);
  const setAllowance = useCallback((messages: MessageAllowance) => patchMe({ messages }), [patchMe]);
  const openPremium = useCallback((reason?: string) => setPremium({ reason }), []);

  const signOut = useCallback(async () => {
    const { error } = await authClient.signOut();
    if (error) return toast('Couldn’t sign you out. Please try again.'); // still signed in on the server, so keep showing it
    setMe(null);
    setReply(null);
    setStatus('out');
  }, [toast]);

  const handleError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.code === 'PREMIUM_REQUIRED') return openPremium(e.message);
      if (e instanceof ApiError && e.code === 'AGE_CONFIRMATION_REQUIRED') return router.push('/welcome');
      if (e instanceof ApiError && e.status === 401) return void refreshMe();
      toast(errorText(e));
    },
    [openPremium, router, refreshMe, toast],
  );

  const toggleFollow = useCallback(
    async (id: string) => {
      const on = !meRef.current?.following.includes(id);
      const set = (follow: boolean) => setMe((m) => (m ? { ...m, following: follow ? [...m.following.filter((x) => x !== id), id] : m.following.filter((x) => x !== id) } : m));
      set(on);
      try {
        await api(`/companions/${id}/follow`, { method: on ? 'PUT' : 'DELETE' });
      } catch (e) {
        set(!on);
        handleError(e);
      }
    },
    [handleError],
  );

  const value = useMemo<AppCtx>(
    () => ({ status, me, refreshMe, patchMe, setAllowance, signOut, call: api, stream: streamSse, toast, openPremium, report: setReporting, toggleFollow, reply, setReply, handleError }),
    [status, me, refreshMe, patchMe, setAllowance, signOut, toast, openPremium, toggleFollow, reply, handleError],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {premium && <PremiumSheet reason={premium.reason} onClose={() => setPremium(null)} />}
      {reporting && <ReportDialog target={reporting} onClose={() => setReporting(null)} />}
      {/* Always there, so screen readers notice when the text changes. */}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-28 z-[70] flex justify-center md:bottom-8">
        {message && (
          <p key={message.n} className="pop rounded-full bg-white px-5 py-3 text-[0.9375rem] font-medium text-ink shadow-xl">
            {message.text}
          </p>
        )}
      </div>
    </Ctx.Provider>
  );
}
