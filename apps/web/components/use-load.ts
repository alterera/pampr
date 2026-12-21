'use client';

import { useCallback, useEffect, useState } from 'react';
import { errorText, useApp } from './providers';

/** Reads something from the API when the page opens, and again when the address changes or `reload` is called. */
export function useLoad<T>(path: string) {
  const { call } = useApp();
  const [got, setGot] = useState<{ path: string; data: T | null; error: string | null }>({ path, data: null, error: null });
  const [round, setRound] = useState(0);

  useEffect(() => {
    let gone = false;
    call<T>(path)
      .then((data) => !gone && setGot({ path, data, error: null }))
      .catch((e: unknown) => !gone && setGot((g) => ({ path, data: g.path === path ? g.data : null, error: errorText(e) })));
    return () => {
      gone = true;
    };
  }, [call, path, round]);

  const setData = useCallback((data: T) => setGot({ path, data, error: null }), [path]);
  const reload = useCallback(() => setRound((n) => n + 1), []);
  const mine = got.path === path;
  return { data: mine ? got.data : null, error: mine ? got.error : null, setData, reload };
}
