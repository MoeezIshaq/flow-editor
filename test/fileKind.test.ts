import { classify, formatSize, hexRows, looksLikeText } from '../src/core/files/kind';

const bytes = (s: string) => new Uint8Array(Buffer.from(s));

describe('file kinds', () => {
  it('classifies by extension first', () => {
    expect(classify('a.PDF', bytes(''))).toBe('pdf');
    expect(classify('a.docx', bytes(''))).toBe('docx');
    expect(classify('a.zip', bytes(''))).toBe('zip');
    expect(classify('a.png', bytes(''))).toBe('image');
    expect(classify('a.mp3', bytes(''))).toBe('audio');
    expect(classify('a.mp4', bytes(''))).toBe('video');
  });
  it('sniffs unknown files: text when printable, binary otherwise', () => {
    expect(classify('Makefile', bytes('all:\n\techo hi\n'))).toBe('text');
    expect(classify('thing.xyz', new Uint8Array([0, 1, 2, 3, 255, 0]))).toBe('binary');
    expect(looksLikeText(new Uint8Array([]))).toBe(true);
  });
  it('formats sizes', () => {
    expect([0, 1023, 1536, 5 * 1024 * 1024, 3 * 1024 ** 3].map(formatSize)).toEqual(['0 B', '1023 B', '1.5 KB', '5.0 MB', '3.0 GB']);
  });
  it('builds a hex dump with offsets and ASCII', () => {
    const rows = hexRows(bytes('Hello, hex dump!!\n'));
    expect(rows[0]).toEqual({ offset: '00000000', hex: '48 65 6c 6c 6f 2c 20 68 65 78 20 64 75 6d 70 21', ascii: 'Hello, hex dump!' });
    expect(rows[1].offset).toBe('00000010');
    expect(rows[1].ascii).toBe('!.');
  });
});
