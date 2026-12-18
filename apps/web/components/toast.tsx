'use client';

import { useCallback, useEffect, useState } from 'react';

/** Tiny auto-dismissing toast: `const [toast, show] = useToast()` then render `<Toast message={toast} />`. */
export function useToast(ms = 3000) {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), ms);
    return () => clearTimeout(t);
  }, [message, ms]);
  const show = useCallback((m: string | null) => setMessage(m), []);
  return [message, show] as const;
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="status" className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-white px-4 py-2 text-sm font-medium text-zinc-900 shadow-xl sm:bottom-8">
      {message}
    </div>
  );
}
