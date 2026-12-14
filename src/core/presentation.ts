export type DividerType = 'hr' | 'h1' | 'h12' | 'none';

/** Splits a markdown document into slide sources. Frontmatter is dropped; code fences are respected. */
export function splitSlides(markdown: string, divider: DividerType): string[] {
  const body = markdown.replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---[ \t]*(\n|$)/, '');
  if (divider === 'none') return [body.trim()].filter(Boolean);
  const slides: string[][] = [[]];
  let fence: string | null = null;
  for (const line of body.split('\n')) {
    const f = /^(```|~~~)/.exec(line);
    if (f) fence = fence === null ? f[1] : fence === f[1] ? null : fence;
    const isDivider = fence === null && !f && (divider === 'hr' ? /^(---|\*\*\*|___)[ \t]*$/.test(line) : divider === 'h1' ? /^# /.test(line) : /^#{1,2} /.test(line));
    if (isDivider && divider === 'hr') slides.push([]);
    else {
      if (isDivider) slides.push([]);
      slides[slides.length - 1].push(line);
    }
  }
  return slides.map((s) => s.join('\n').trim()).filter(Boolean);
}
