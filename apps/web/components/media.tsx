'use client';

import type { ChatMediaUnlockResult, ChatMediaView, MediaKind } from '@pampr/contracts';
import { Flag, X } from 'lucide-react';
import { useState } from 'react';
import { Modal } from './modal';
import { useApp } from './providers';

/** Signed links run out after a while. When one fails, this asks for a fresh one, once. */
export function useFreshUrl(media: { id: string; url: string | null }) {
  const { call } = useApp();
  const [fresh, setFresh] = useState<{ from: string | null; url: string } | null>(null);
  const renewed = fresh?.from === media.url;
  return {
    url: renewed ? fresh.url : media.url,
    onError: () => {
      if (renewed) return;
      call<{ url: string }>(`/chat/media/${media.id}/url`)
        .then((r) => setFresh({ from: media.url, url: r.url }))
        .catch(() => undefined);
    },
  };
}

interface Viewable {
  id: string;
  type: MediaKind;
  caption: string;
  url: string | null;
}
type From = { id: string; name: string };

/** One photo or video, as large as the screen allows. */
export function MediaViewer({ media, from, onClose }: { media: Viewable; from: From; onClose: () => void }) {
  const { report } = useApp();
  const { url, onError } = useFreshUrl(media);
  const what = media.type === 'VIDEO' ? 'this video' : 'this photo';
  return (
    <Modal bare title={media.caption || `From ${from.name}`} onClose={onClose}>
      <div className="flex h-full flex-col">
        <div className="flex flex-row-reverse justify-between p-3">
          <button type="button" onClick={onClose} aria-label="Close" className="icon-btn">
            <X className="size-6" />
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              report({ companionId: from.id, mediaId: media.id, what });
            }}
            aria-label={`Report ${what}`}
            title="Report"
            className="icon-btn text-muted"
          >
            <Flag className="size-5" strokeWidth={1.8} />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center px-3">
          {media.type === 'VIDEO' ? (
            <video src={url ?? undefined} onError={onError} controls autoPlay playsInline className="max-h-full max-w-full rounded-3xl" />
          ) : (
            <img src={url ?? undefined} onError={onError} alt={media.caption || `Photo of ${from.name}`} className="max-h-full max-w-full rounded-3xl object-contain" />
          )}
        </div>
        <p className="px-6 py-5 text-center text-sm">Made with AI</p>
      </div>
    </Modal>
  );
}

/** Opens something a companion sent: shows it, spends the free try on it, or offers Premium. */
export function useOpenMedia(freeLeft: number, onOpened: (media: ChatMediaView, freeLeft: number) => void) {
  const { me, call, openPremium, handleError } = useApp();
  const [opening, setOpening] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ media: ChatMediaView; from: From } | null>(null);

  async function open(media: ChatMediaView, from: From) {
    if (media.unlocked) return setViewing({ media, from });
    if (!me?.premium && freeLeft < 1) return openPremium(`See every photo and video ${from.name} sends you.`);
    setOpening(media.id);
    try {
      const r = await call<ChatMediaUnlockResult>(`/chat/media/${media.id}/unlock`, { method: 'POST' });
      onOpened(r.media, r.freeMediaLeft);
      setViewing({ media: r.media, from });
    } catch (e) {
      handleError(e);
    } finally {
      setOpening(null);
    }
  }

  return { open, opening, viewer: viewing && <MediaViewer {...viewing} onClose={() => setViewing(null)} /> };
}
