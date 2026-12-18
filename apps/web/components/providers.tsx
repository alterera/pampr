'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, streamSse, type ApiOptions, type SseEvent } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import type { MediaAllowance, Me } from '@pampr/contracts';
import { AgeGateModal } from './age-gate-modal';
import { PurchaseModal } from './purchase-modal';

interface AppCtx {
  /** Signed in. The API's httpOnly cookie is the real session; this only mirrors it. */
  session: boolean;
  me: Me | null;
  loading: boolean;
  refreshMe: () => Promise<Me | null>;
  setBalance: (balance: number) => void;
  /** Premium chat-media allowance after an unlock (null = not Premium). */
  setMediaAllowance: (allowance: MediaAllowance | null) => void;
  signOut: () => Promise<void>;
  /** Authenticated API call (the browser sends the session cookie). */
  call: <T>(path: string, opts?: ApiOptions) => Promise<T>;
  /** Authenticated POST that streams Server-Sent Events (chat replies). */
  stream: (path: string, body: unknown, onEvent: (e: SseEvent) => void, signal?: AbortSignal) => Promise<void>;
  /** Runs fn after the user has confirmed 18+ (asks first if needed). */
  requireAge: (fn: () => void | Promise<void>) => void;
  openPurchase: (reason?: string) => void;
  /** Standard handling for API errors: opens the purchase / age modal when relevant. */
  handleError: (e: unknown, retry?: () => void | Promise<void>) => string | null;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside <Providers>');
  return v;
}

export function Providers({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [purchase, setPurchase] = useState<{ open: boolean; reason?: string }>({ open: false });
  const [ageOpen, setAgeOpen] = useState(false);
  const pendingAfterAge = useRef<null | (() => void | Promise<void>)>(null);

  const call = useCallback(<T,>(path: string, opts: ApiOptions = {}) => api<T>(path, opts), []);

  const stream = useCallback((path: string, body: unknown, onEvent: (e: SseEvent) => void, signal?: AbortSignal) => streamSse(path, body, onEvent, signal), []);

  const refreshMe = useCallback(async () => {
    try {
      const m = await call<Me>('/me');
      setMe(m);
      setSession(true);
      return m;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setMe(null);
        setSession(false);
      }
      return null;
    }
  }, [call]);

  useEffect(() => {
    let active = true;
    void Promise.resolve()
      .then(refreshMe)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshMe]);

  const signOut = useCallback(async () => {
    const { error } = await authClient.signOut();
    if (error) return; // still signed in on the server, so keep showing it
    setMe(null);
    setSession(false);
  }, []);

  const setBalance = useCallback((balance: number) => setMe((m) => (m ? { ...m, creditBalance: balance } : m)), []);
  const setMediaAllowance = useCallback((mediaAllowance: MediaAllowance | null) => setMe((m) => (m ? { ...m, mediaAllowance } : m)), []);
  const openPurchase = useCallback((reason?: string) => setPurchase({ open: true, reason }), []);

  const requireAge = useCallback(
    (fn: () => void | Promise<void>) => {
      if (me?.ageConfirmed) {
        void fn();
        return;
      }
      pendingAfterAge.current = fn;
      setAgeOpen(true);
    },
    [me?.ageConfirmed],
  );

  const handleError = useCallback(
    (e: unknown, retry?: () => void | Promise<void>) => {
      if (e instanceof ApiError) {
        if (e.code === 'INSUFFICIENT_CREDITS') {
          openPurchase(e.message);
          return null;
        }
        if (e.code === 'AGE_CONFIRMATION_REQUIRED') {
          pendingAfterAge.current = retry ?? null;
          setAgeOpen(true);
          return null;
        }
        return e.message;
      }
      return 'Something went wrong. Please try again.';
    },
    [openPurchase],
  );

  const value = useMemo<AppCtx>(
    () => ({ session, me, loading, refreshMe, setBalance, setMediaAllowance, signOut, call, stream, requireAge, openPurchase, handleError }),
    [session, me, loading, refreshMe, setBalance, setMediaAllowance, signOut, call, stream, requireAge, openPurchase, handleError],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <PurchaseModal open={purchase.open} reason={purchase.reason} onClose={() => setPurchase({ open: false })} />
      <AgeGateModal
        open={ageOpen}
        onCancel={() => {
          pendingAfterAge.current = null;
          setAgeOpen(false);
        }}
        onConfirmed={async () => {
          setAgeOpen(false);
          await refreshMe();
          const next = pendingAfterAge.current;
          pendingAfterAge.current = null;
          if (next) await next();
        }}
      />
    </Ctx.Provider>
  );
}
