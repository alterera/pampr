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
