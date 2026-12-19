import { describe, expect, it } from 'vitest';
import { deniesMedia, fitScore, playsAlong, readMediaRequest, type Pickable } from './media-request.js';

describe('photo requests', () => {
  it.each([
    'send me an image', 'can i get your image', 'give me an image', 'nudes?', 'ek image do na', 'apni pic do', 'photo bhejo', 'image please', 'Send me a photo?',
    'mujhe dekhna hai tumhe, tumhe dekhna hai', 'i want to see you', 'ek aur photo dikhao', 'koi video hai kya?', 'pic', 'saree wali photo bhejo na', 'show me your body', 'do you have any pictures',
  ])('asks: %s', (t) => expect(readMediaRequest(t)).not.toBeNull());

  it.each([
    'nice photo', 'wow your pic is so hot', 'kaise ho?', 'see you tomorrow', 'i want to see you soon', 'send me your thoughts', 'maine aaj video banaya', 'i sent my photo', 'meri photo kaisi lagi?',
    'photo mat bhejo', "don't send photos", 'kal main tumhe pic bhejunga', 'show me the way',
  ])('does not ask: %s', (t) => expect(readMediaRequest(t)).toBeNull());

  it('knows video and explicit requests', () => {
    expect(readMediaRequest('ek video bhejo')).toMatchObject({ video: true, explicit: false });
    expect(readMediaRequest('send nudes')).toMatchObject({ video: false, explicit: true });
  });

  it('picks by words, type and moment', () => {
    const item = (caption: string, tags: string[] = [], type: Pickable['type'] = 'IMAGE'): Pickable => ({ caption, tags, type });
    const best = (text: string, items: Pickable[], intimate = false) => [...items].sort((a, b) => fitScore(b, readMediaRequest(text)!, text, intimate) - fitScore(a, readMediaRequest(text)!, text, intimate))[0].caption;
    const library = [item('gym selfie'), item('mirror selfie in a red saree'), item('on the bed', ['explicit']), item('dancing', [], 'VIDEO')];
    expect(best('saree wali photo bhejo', library)).toBe('mirror selfie in a red saree');
    expect(best('ek video bhejo', library)).toBe('dancing');
    expect(best('send nudes', library)).toBe('on the bed');
    expect(best('photo bhejo', library)).not.toBe('on the bed');
  });

  it('after a tease, short answers go along and a no does not', () => {
    expect(playsAlong('please')).toBe(true);
    expect(playsAlong('haan bhejo na')).toBe(true);
    expect(playsAlong('rehne do')).toBe(false);
  });

  it('spots old replies that deny photos', () => {
    expect(deniesMedia('Sorry, I can’t send photos here, only chat.')).toBe(true);
    expect(deniesMedia('Photo achhi lagi?')).toBe(false);
  });
});
