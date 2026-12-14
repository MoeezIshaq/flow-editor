/** Joins wrapped lines inside paragraphs and list items. Code, tables, headings, quotes and deliberate hard breaks are kept. */
export function removeHardLineBreaks(md: string): string {
  const lines = md.split('\n');
  const out: string[] = [];
  let fence: string | null = null;
  const structural = (l: string) => /^(\s*([-*+]|\d+[.)])\s|\s*#{1,6}\s|\s*>|\s*\||\s*(```|~~~)|\s*(---|\*\*\*|___)\s*$|\s*:::|\s*<)/.test(l);
  for (const line of lines) {
    const f = /^\s*(```|~~~)/.exec(line);
    if (f) fence = fence === null ? f[1] : fence === f[1] ? null : fence;
    const prev = out[out.length - 1];
    const canJoin =
      fence === null && !f && prev !== undefined && prev.trim() !== '' && line.trim() !== '' &&
      !structural(line) && !/( {2,}|\\)$/.test(prev) && !/^\s*(```|~~~)/.test(prev) && !/^\s*\|/.test(prev) && !/^\s*#{1,6}\s/.test(prev) && !/^\s*(---|\*\*\*|___)\s*$/.test(prev);
    if (canJoin) out[out.length - 1] = `${prev} ${line.trim()}`;
    else out.push(line);
  }
  return out.join('\n');
}
