/**
 * Every photo and video slot on the site. To fill one, put the file in apps/landing/public/media
 * and set `src`, e.g. src: '/media/hero.webp'. The frame keeps its size, so the layout doesn't move.
 * Until then a silk placeholder with a small label is drawn.
 */
export interface MediaSlot {
  kind: 'photo' | 'video';
  /** Shown on the placeholder, so whoever makes the file knows what to export. */
  size: string;
  /** Describes the real picture to people who can't see it. */
  alt: string;
  src?: string;
  /** Still frame for videos. */
  poster?: string;
  tone: 'rose' | 'plum' | 'amber' | 'wine' | 'coral' | 'berry';
}

const slot = (tone: MediaSlot['tone'], alt: string, size = '1200 × 1500', kind: MediaSlot['kind'] = 'photo'): MediaSlot => ({ kind, size, alt, tone });

export const MEDIA = {
  heroMain: slot('rose', 'A companion looking over her shoulder in warm evening light'),
  heroSide: slot('amber', 'A close-up of a companion smiling'),
  aanya: slot('rose', 'Aanya, an AI companion from Mumbai'),
  meera: slot('amber', 'Meera, an AI companion from Bengaluru'),
  zoya: slot('berry', 'Zoya, an AI companion from Delhi'),
  tara: slot('coral', 'Tara, an AI companion from Goa'),
  riya: slot('plum', 'Riya, an AI companion from Kolkata'),
  ishita: slot('wine', 'Ishita, an AI companion from Jaipur'),
  nightChoose: slot('coral', 'Browsing companions on a phone', '1600 × 1200'),
  nightTalk: slot('berry', 'A late-night chat on a phone', '1600 × 1200', 'video'),
  nightUnlock: slot('wine', 'A private photo being revealed', '1600 × 1200'),
  about: slot('amber', 'A dim, inviting room at night', '1600 × 1200'),
} satisfies Record<string, MediaSlot>;

export type MediaKey = keyof typeof MEDIA;
