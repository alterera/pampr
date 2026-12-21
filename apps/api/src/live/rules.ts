import { z } from 'zod';
import { startOfIstDay } from '../subscriptions/entitlements.service.js';

/** What a room may be: switched on, or between two hours of the day in India. 22:00 to 02:00 runs past midnight. */
export function isLiveNow(room: { isOn: boolean; fromMinute: number | null; toMinute: number | null }, now = new Date()): boolean {
  if (room.isOn) return true;
  const { fromMinute: from, toMinute: to } = room;
  if (from === null || to === null) return false;
  const minute = Math.floor((now.getTime() - startOfIstDay(now).getTime()) / 60_000);
  return from < to ? minute >= from && minute < to : minute >= from || minute < to;
}

const LINK = /(https?:|www\.|\b[a-z0-9-]+\.(com|in|net|org|io|me|co|app|xyz|link|gg|ly|tv|info|online|site|shop)\b|\bt\.me\b|\bwa\.me\b)/i;
const HANDLE = /(^|\s)@\w{3,}/;
/** Eight digits or more, also when they are spread out: 98765 43210, 9-8-7-6… */
const NUMBER = /\d(?:[\s().+-]*\d){7,}/;

/** Rooms are public, so nothing that takes people elsewhere or gives away who someone is. */
export const givesContact = (text: string) => LINK.test(text) || HANDLE.test(text) || NUMBER.test(text);

/** Names that would look like us. */
const OURS = /pampr|admin|moderator|official|support/i;

export const nicknameSchema = z
  .string()
  .trim()
  .min(2, 'At least 2 characters')
  .max(20, 'At most 20 characters')
  .regex(/^[\p{L}\p{M}\p{N}_ ]+$/u, 'Only letters, numbers and spaces')
  .refine((n) => !NUMBER.test(n) && !OURS.test(n), 'Pick another name');

/** The companion always answers when their name comes up or someone asks something. */
export const isAsked = (text: string, name: string) => text.includes('?') || text.toLowerCase().includes(name.toLowerCase());

/** One short line: models like to write several, or to put their own name in front. */
export function cleanLine(text: string, name: string): string {
  const line =
    text
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean) ?? '';
  const bare = line.toLowerCase().startsWith(`${name.toLowerCase()}:`) ? line.slice(name.length + 1) : line;
  return bare
    .replace(/^["“]|["”]$/g, '')
    .trim()
    .slice(0, 300);
}
