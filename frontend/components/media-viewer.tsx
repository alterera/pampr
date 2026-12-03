'use client';
/* eslint-disable @next/next/no-img-element -- media comes from short-lived Supabase signed URLs */

import { X } from 'lucide-react';
import { useEffect } from 'react';

export interface ViewerItem {
  type: 'IMAGE' | 'VIDEO';
  caption: string;
  /** null while the signed URL is loading. */
  url: string | null;
  note?: string;
}

/** Full-screen photo/video viewer shared by chat and profile posts. */
export function MediaViewer({ item, onClose }: { item: ViewerItem | null; onClose: () => void }) {
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [item, onClose]);

  if (!item) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label={item.caption || 'Media'} className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-sm" onClick={onClose}>
      <div className="flex justify-end p-3">
        <button onClick={onClose} aria-label="Close" className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20">
          <X className="size-5" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center px-2" onClick={(e) => e.stopPropagation()}>
        {!item.url ? (
          <div className="size-8 animate-spin rounded-full border-2 border-rose-500 border-t-transparent" />
        ) : item.type === 'VIDEO' ? (
          <video src={item.url} controls autoPlay playsInline className="max-h-full max-w-full rounded-xl" />
        ) : (
          <img src={item.url} alt={item.caption} className="max-h-full max-w-full rounded-xl object-contain" />
        )}
      </div>
      {(item.caption || item.note) && (
        <div className="mx-auto w-full max-w-2xl px-5 py-4 text-center" onClick={(e) => e.stopPropagation()}>
          {item.caption && <p className="text-sm text-zinc-100">{item.caption}</p>}
          {item.note && <p className="mt-1 text-xs text-zinc-500">{item.note}</p>}
        </div>
      )}
    </div>
  );
}
