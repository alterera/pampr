'use client';

import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, streamSse, type ApiOptions, type SseEvent } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { MediaAllowance, Me } from '@pampr/contracts';
import { AgeGateModal } from './age-gate-modal';
import { PurchaseModal } from './purchase-modal';

interface AppCtx {
  session: Session | null;
  me: Me | null;
  loading: boolean;
  refreshMe: () => Promise<Me | null>;
  setBalance: (balance: number) => void;
  /** Premium chat-media allowance after an unlock (null = not Premium). */
  setMediaAllowance: (allowance: MediaAllowance | null) => void;
  signOut: () => Promise<void>;
  /** Authenticated API call with the current Supabase access token. */
  call: <T>(path: string, opts?: Omit<ApiOptions, 'token'>) => Promise<T>;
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
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [purchase, setPurchase] = useState<{ open: boolean; reason?: string }>({ open: false });
  const [ageOpen, setAgeOpen] = useState(false);
  const pendingAfterAge = useRef<null | (() => void | Promise<void>)>(null);
  const tokenRef = useRef<string | null>(null);

  const call = useCallback(<T,>(path: string, opts: Omit<ApiOptions, 'token'> = {}) => api<T>(path, { ...opts, token: tokenRef.current }), []);

  const stream = useCallback(
    (path: string, body: unknown, onEvent: (e: SseEvent) => void, signal?: AbortSignal) => streamSse(path, body, tokenRef.current, onEvent, signal),
    [],
  );

  const refreshMe = useCallback(async () => {
    if (!tokenRef.current) {
      setMe(null);
      return null;
    }
    try {
      const m = await call<Me>('/me');
      setMe(m);
      return m;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) await supabase.auth.signOut();
      return null;
    }
  }, [call]);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      tokenRef.current = data.session?.access_token ?? null;
      setSession(data.session);
      await refreshMe();
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      tokenRef.current = s?.access_token ?? null;
      setSession(s);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') void refreshMe();
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [refreshMe]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setMe(null);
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
