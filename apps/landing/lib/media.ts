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
  // Features
  featurePost: slot('rose', 'A post by Aanya: by the sea at dusk', '1080 × 1440', 'photo', { src: '/media/post-aanya.webp', position: '50% 8%' }),
  featureVideo: slot('amber', 'Tara walking out of the sea at sunset with a surfboard', '1080 × 1440', 'photo', { src: '/media/video-tara.webp' }),
  featurePhoto: slot('wine', 'Meera on her living room floor with a dog', '1080 × 1440', 'photo', { src: '/media/photo-meera.webp' }),
  // The companions in the app (apps/api/src/scripts/cast.ts), with the same portraits.
  aanya: slot('rose', 'Aanya, an AI companion from Mumbai', '1080 × 1440', 'photo', { src: '/media/aanya.webp' }),
  meera: slot('amber', 'Meera, an AI companion from Bengaluru', '1080 × 1440', 'photo', { src: '/media/meera.webp' }),
  zoya: slot('berry', 'Zoya, an AI companion from Delhi', '1080 × 1440', 'photo', { src: '/media/zoya.webp' }),
  tara: slot('coral', 'Tara, an AI companion from Goa', '1080 × 1440', 'photo', { src: '/media/tara.webp' }),
  riya: slot('plum', 'Riya, an AI companion from Kolkata', '1080 × 1440', 'photo', { src: '/media/riya.webp' }),
  ishita: slot('wine', 'Ishita, an AI companion from Jaipur', '1080 × 1440', 'photo', { src: '/media/ishita.webp' }),
  naina: slot('berry', 'Naina, an AI companion from Hyderabad', '1080 × 1440', 'photo', { src: '/media/naina.webp' }),
  kabir: slot('amber', 'Kabir, an AI companion from Mumbai', '1080 × 1440', 'photo', { src: '/media/kabir.webp' }),
  veer: slot('coral', 'Veer, an AI companion from Chandigarh', '1080 × 1440', 'photo', { src: '/media/veer.webp' }),
  arjun: slot('plum', 'Arjun, an AI companion from Kochi', '1080 × 1440', 'photo', { src: '/media/arjun.webp' }),
  nightChoose: slot('coral', 'Naina at the wheel of her car at night', '1080 × 1440', 'photo', { src: '/media/night-choose.webp', position: '50% 25%' }),
  nightTalk: slot('berry', 'Naina in bed with her phone and a biscuit', '1080 × 1440', 'photo', { src: '/media/night-talk.webp', position: '50% 30%' }),
  nightPhoto: slot('wine', 'Aanya taking a photo of herself in a taxi', '1080 × 1440', 'photo', { src: '/media/night-photo.webp', position: '50% 25%' }),
  about: slot('amber', 'Riya reading by lamplight in an old library', '1080 × 1440', 'photo', { src: '/media/riya.webp', position: '50% 46%' }),
} satisfies Record<string, MediaSlot>;

export type MediaKey = keyof typeof MEDIA;
