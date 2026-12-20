import { MediaTagFilter, stripMediaTags } from './media-tag.js';

function streamed(chunks: string[]) {
  const f = new MediaTagFilter();
  let out = '';
  for (const c of chunks) out += f.push(c);
  out += f.end();
  return { out, codes: f.codes };
}

describe('MediaTagFilter', () => {
  it('passes plain text through unchanged', () => {
    expect(stripMediaTags('Haan yaar, kya hua?')).toEqual({ text: 'Haan yaar, kya hua?', codes: [] });
  });

  it('removes a trailing [[SEND:m2]] tag and records it', () => {
    expect(stripMediaTags('Ye lo, sirf tumhare liye 😘 [[SEND:m2]]')).toEqual({ text: 'Ye lo, sirf tumhare liye 😘 ', codes: ['m2'] });
  });

  it('handles a tag split across many chunks', () => {
    const r = streamed(['Ye lo ', '[', '[SE', 'ND:', 'm', '1]', ']', ' 😉']);
    expect(r.out).toBe('Ye lo  😉');
    expect(r.codes).toEqual(['m1']);
  });

  it('accepts single-bracket and lowercase variants', () => {
    expect(stripMediaTags('ok [send: M3]').codes).toEqual(['m3']);
  });

  it('removes copies of the note about a sent photo, however it arrives', () => {
    expect(stripMediaTags('[photo: cross-legged on a yoga mat, morning sun]').text).toBe('');
    expect(stripMediaTags('Lo. [sent a photo: on the balcony with my camera, wind in my hair] Happy?').text).toBe('Lo.  Happy?');
    expect(streamed(['Dekho [se', 'nt a vid', 'eo: dancing in the kitchen at ', 'two in the morning', '] bas']).out).toBe('Dekho  bas');
    expect(streamed(['Dekho [photo: never clo', 'sed']).out).toBe('Dekho ');
    expect(stripMediaTags('[photographer mode on]').text).toBe('[photographer mode on]');
  });

  it('keeps ordinary bracketed text', () => {
    expect(streamed(['I am [', 'smiling] now']).out).toBe('I am [smiling] now');
    expect(stripMediaTags('[[not a tag]]').text).toBe('[[not a tag]]');
  });

  it('drops an unfinished tag at the end of the stream', () => {
    expect(streamed(['Sending ', '[[SEND:m'])).toEqual({ out: 'Sending ', codes: [] });
  });

  it('releases a long unclosed bracket as text', () => {
    const long = '[' + 'a'.repeat(40);
    expect(streamed([long, ' end']).out).toBe(long + ' end');
  });

  it('returns a lone [ at the end of the stream', () => {
    expect(streamed(['price [']).out).toBe('price [');
  });
});
