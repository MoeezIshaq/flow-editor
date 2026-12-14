import { minimalEdit, applyEdit } from '../src/host/minimalEdit';

describe('minimal host edit', () => {
  it('returns null when text is equal', () => {
    expect(minimalEdit('same\n', 'same\n')).toBeNull();
  });

  it('replaces only the differing middle', () => {
    expect(minimalEdit('hello world\n', 'hello brave world\n')).toEqual({ start: 6, end: 6, text: 'brave ' });
  });

  it('never splits a CRLF pair or a surrogate pair', () => {
    const e = minimalEdit('a\r\nb', 'a\r\nc')!;
    expect(applyEdit('a\r\nb', e)).toBe('a\r\nc');
    const s = minimalEdit('x😀y', 'x😁y')!;
    expect(applyEdit('x😀y', s)).toBe('x😁y');
    expect(s.start).toBe(1);
    expect(s.end).toBe(3);
  });

  it('applying the edit always yields the new text (randomized)', () => {
    const alphabet = ['a', 'b', '\r\n', '\n', '😀', ' '];
    const rnd = () => Array.from({ length: Math.floor(Math.random() * 12) }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
    for (let i = 0; i < 500; i++) {
      const a = rnd();
      const b = rnd();
      const e = minimalEdit(a, b);
      expect(e ? applyEdit(a, e) : a).toBe(b);
    }
  });
});
