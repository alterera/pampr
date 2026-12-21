import { cleanLine, givesContact, isAsked, isLiveNow, nicknameSchema } from './rules.js';

/** A moment in India as a UTC date. */
const ist = (time: string) => new Date(`2026-10-01T${time}:00+05:30`);

describe('when a room is live', () => {
  const hours = (from: number, to: number) => ({ isOn: false, fromMinute: from * 60, toMinute: to * 60 });

  it('is live while it is switched on, whatever the hours', () => {
    expect(isLiveNow({ ...hours(10, 11), isOn: true }, ist('23:00'))).toBe(true);
    expect(isLiveNow({ isOn: false, fromMinute: null, toMinute: null }, ist('23:00'))).toBe(false);
  });

  it('follows the hours in India', () => {
    expect(isLiveNow(hours(20, 23), ist('19:59'))).toBe(false);
    expect(isLiveNow(hours(20, 23), ist('20:00'))).toBe(true);
    expect(isLiveNow(hours(20, 23), ist('23:00'))).toBe(false);
  });

  it('can run past midnight', () => {
    expect(isLiveNow(hours(22, 2), ist('23:30'))).toBe(true);
    expect(isLiveNow(hours(22, 2), ist('01:59'))).toBe(true);
    expect(isLiveNow(hours(22, 2), ist('02:00'))).toBe(false);
  });
});

describe('what may be written in a room', () => {
  it.each(['call me 98765 43210', '9-8-7-6-5-4-3-2-1-0', 'www.example.org', 'join t.me/raj', 'mysite.com', 'insta @raj_123', 'https://x.y'])('blocks "%s"', (text) =>
    expect(givesContact(text)).toBe(true),
  );
  it.each(['Hi Aanya!', 'kya kar rahi ho?', 'I am 25', 'see you at 10.30', 'so good...really'])('allows "%s"', (text) => expect(givesContact(text)).toBe(false));

  it('takes simple nicknames, and none that look like us or like a phone number', () => {
    for (const ok of ['Raj', 'राज', 'raj_99', 'Night Owl']) expect(nicknameSchema.safeParse(ok).success).toBe(true);
    for (const bad of ['R', 'a@b.com', '9876543210', 'Pampr Team', 'admin', 'x'.repeat(21)]) expect(nicknameSchema.safeParse(bad).success).toBe(false);
  });
});

describe('what the companion writes', () => {
  it('knows when it is asked', () => {
    expect(isAsked('aanya you look great', 'Aanya')).toBe(true);
    expect(isAsked('how are you?', 'Aanya')).toBe(true);
    expect(isAsked('lol', 'Aanya')).toBe(false);
  });

  it('keeps one line, without a name in front', () => {
    expect(cleanLine('\nAanya: Hi Raj, kaise ho?\nMeera: hello', 'Aanya')).toBe('Hi Raj, kaise ho?');
    expect(cleanLine('“Aa gaye finally”', 'Aanya')).toBe('Aa gaye finally');
    expect(cleanLine('  \n ', 'Aanya')).toBe('');
  });
});
