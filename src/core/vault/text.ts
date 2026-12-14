/** Replaces code (fenced and inline) with spaces so scanners never see it; offsets are preserved. */
export function maskCode(text: string): string {
  return text
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length));
}

export function slugify(heading: string): string {
  return heading.trim().toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-');
}

export const stripDot = (p: string) => p.replace(/^\.\//, '');
export const isLocalMd = (t: string) => !/^[a-z][a-z0-9+.-]*:/i.test(t) && /\.(md|markdown)$/i.test(t);
