export interface Stats { words: number; characters: number; readingMinutes: number }

/** Counts prose only: frontmatter and fenced code are ignored. */
export function documentStats(markdown: string): Stats {
  const prose = markdown
    .replace(/^---\n[\s\S]*?\n---[ \t]*(\n|$)/, '')
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, '')
    .trim();
  const words = prose ? prose.split(/\s+/).length : 0;
  return { words, characters: prose.replace(/\s+/g, ' ').length, readingMinutes: Math.max(1, Math.ceil(words / 200)) };
}
