/** Which viewer a file gets, decided from its name and (for unknown extensions) its first bytes. */
export type FileKind = 'pdf' | 'image' | 'audio' | 'video' | 'docx' | 'zip' | 'text' | 'binary';

const EXT: Record<string, FileKind> = {
  pdf: 'pdf', docx: 'docx', zip: 'zip', jar: 'zip', vsix: 'zip', epub: 'zip', pptx: 'zip', odt: 'zip',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', bmp: 'image', ico: 'image', avif: 'image', svg: 'image',
  mp3: 'audio', wav: 'audio', ogg: 'audio', m4a: 'audio', flac: 'audio', aac: 'audio',
  mp4: 'video', webm: 'video', mov: 'video', m4v: 'video',
};

export const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', ico: 'image/x-icon', avif: 'image/avif', svg: 'image/svg+xml',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', flac: 'audio/flac', aac: 'audio/aac',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4',
};

export const extOf = (name: string): string => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');

/** True when the bytes look like text: no NUL and few control characters in the first 8 KB. */
export function looksLikeText(bytes: Uint8Array): boolean {
  const n = Math.min(bytes.length, 8192);
  let odd = 0;
  for (let i = 0; i < n; i++) {
    const b = bytes[i];
    if (b === 0) return false;
    if (b < 9 || (b > 13 && b < 32)) odd++;
  }
  return n === 0 || odd / n < 0.05;
}

export function classify(name: string, head: Uint8Array): FileKind {
  const known = EXT[extOf(name)];
  if (known) return known;
  return looksLikeText(head) ? 'text' : 'binary';
}

export function formatSize(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}

export interface HexRow { offset: string; hex: string; ascii: string }
/** Classic hex dump rows: 8-digit offset, 16 bytes of hex, printable ASCII. */
export function hexRows(bytes: Uint8Array, start = 0, count = 4096): HexRow[] {
  const rows: HexRow[] = [];
  for (let o = start; o < Math.min(bytes.length, start + count); o += 16) {
    const chunk = bytes.subarray(o, Math.min(o + 16, bytes.length));
    rows.push({
      offset: o.toString(16).padStart(8, '0'),
      hex: [...chunk].map((b) => b.toString(16).padStart(2, '0')).join(' '),
      ascii: [...chunk].map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join(''),
    });
  }
  return rows;
}
