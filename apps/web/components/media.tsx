'use client';

import type { ChatMediaUnlockResult, ChatMediaView, MediaKind } from '@pampr/contracts';
import { ChevronLeft, ChevronRight, Flag, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Modal } from './modal';
import { useApp } from './providers';

/** Signed links run out after a while. When one fails, this asks for a fresh one, once. `renew` is for files that aren't from a chat. */
export function useFreshUrl(media: { id: string; url: string | null }, renew?: () => Promise<string | null>) {
  const { call } = useApp();
  const [fresh, setFresh] = useState<{ from: string | null; url: string } | null>(null);
  const renewed = fresh?.from === media.url;
  return {
    url: renewed ? fresh.url : media.url,
    onError: () => {
      if (renewed) return;
      (renew ? renew() : call<{ url: string }>(`/chat/media/${media.id}/url`).then((r) => r.url)).then((url) => url && setFresh({ from: media.url, url })).catch(() => undefined);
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

interface ViewerProps {
  media: Viewable;
  from: From;
  onClose: () => void;
  /** Set for private content, which isn't chat media. */
  file?: { id: string; renew: () => Promise<string | null> };
  /** Shows arrows to the photo before and after. */
  onStep?: (by: 1 | -1) => void;
}

/** One photo or video, as large as the screen allows. */
export function MediaViewer({ media, from, onClose, file, onStep }: ViewerProps) {
  const { report } = useApp();
  const { url, onError } = useFreshUrl(media, file?.renew);
  useEffect(() => {
    if (!onStep) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onStep(1);
      if (e.key === 'ArrowLeft') onStep(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStep]);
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
              report({ companionId: from.id, ...(file ? { fileId: file.id } : { mediaId: media.id }), what });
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
        <div className="flex items-center justify-center gap-4 px-6 py-3 text-center text-sm">
          {onStep && (
            <button type="button" onClick={() => onStep(-1)} aria-label="Previous" className="icon-btn">
              <ChevronLeft className="size-6" />
            </button>
          )}
          <p className="min-h-11 max-w-md content-center">
            {media.caption && <span className="block text-fg">{media.caption}</span>}
            Made with AI
          </p>
          {onStep && (
            <button type="button" onClick={() => onStep(1)} aria-label="Next" className="icon-btn">
              <ChevronRight className="size-6" />
            </button>
          )}
        </div>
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
