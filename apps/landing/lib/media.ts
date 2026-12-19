/**
 * Every photo and video slot on the site. To fill one:
 *   1. put the file in apps/landing/public/media, e.g. hero.jpg
 *   2. add its path as the last argument of the slot below, e.g. { src: '/media/hero.jpg' }
 * Any size works: the photo is cropped to the frame and converted to a light format automatically.
 * If the crop cuts off a face, add `position`, e.g. { src: '/media/hero.jpg', position: '70% 20%' }
 * (across, then down). Until a slot is filled, a window-blinds placeholder with a small label is drawn.
 */
export interface MediaSlot {
  kind: 'photo' | 'video';
  /** Shown on the placeholder, so whoever makes the file knows what to export. */
  size: string;
  /** Describes the real picture to people who can't see it. */
  alt: string;
  src?: string;
  /** Which part of the photo stays visible when it's cropped (CSS object-position). */
  position?: string;
  /** Still frame for videos. */
  poster?: string;
  tone: 'rose' | 'plum' | 'amber' | 'wine' | 'coral' | 'berry';
}

const slot = (tone: MediaSlot['tone'], alt: string, size = '1200 × 1500', kind: MediaSlot['kind'] = 'photo', file: Pick<MediaSlot, 'src' | 'position' | 'poster'> = {}): MediaSlot => ({ kind, size, alt, tone, ...file });

export const MEDIA = {
  // The left edge is cut diagonally and a speech box covers the lower left: keep the face right of centre.
  // petals.tsx lets petals drift from the bouquet; if a new photo has none, remove <Petals> from hero.tsx.
  heroMain: slot('rose', 'A companion looking over her shoulder in warm evening light', '1600 × 1800', 'photo', {
    src: '/media/hero.png',
    position: '100% 0%', // never crop her head or the bouquet
  }),
  // Features: the first three should show the same character.
  featureFace: slot('rose', 'Aanya, smiling at the camera'),
  featureFaceDay: slot('coral', 'Aanya on a sunny balcony'),
  featureFaceNight: slot('berry', 'Aanya dressed for a night out'),
  featureVideo: slot('amber', 'A still from a video sent in a chat'),
  featurePhoto: slot('wine', 'A blurred private photo, waiting to be unlocked'),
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
