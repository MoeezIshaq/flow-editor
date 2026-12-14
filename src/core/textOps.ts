/** Joins wrapped lines inside paragraphs and list items. Frontmatter, code, math, tables, headings, quotes, definitions and deliberate hard breaks are kept. */
export function removeHardLineBreaks(md: string): string {
  const eol = md.includes('\r\n') ? '\r\n' : '\n';
  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  let fence: string | null = null;
  let inFront = lines[0] === '---';
  const structural = (l: string) =>
    /^(\s*([-*+]|\d+[.)])\s|\s*#{1,6}\s|\s*>|\s*\||\s*(```|~~~)|\s*(---|\*\*\*|___)\s*$|\s*:::|\s*<|\s*\[\^?[^\]]+\]:|(=+|-+)\s*$|( {4}|\t)|\s*\$\$)/.test(l);
  lines.forEach((line, idx) => {
    if (inFront) {
      out.push(line);
      if (idx > 0 && line === '---') inFront = false;
      return;
    }
    const f = /^\s*(```|~~~|\$\$)/.exec(line);
    if (f) fence = fence === null ? f[1] : fence === f[1] ? null : fence;
    const prev = out[out.length - 1];
    const canJoin =
      fence === null && !f && prev !== undefined && prev.trim() !== '' && line.trim() !== '' &&
      !structural(line) && !/( {2,}|\\)$/.test(prev) && !structural(prev.replace(/^\s*([-*+]|\d+[.)])\s.*$/, 'x')) ;
    if (canJoin) out[out.length - 1] = `${prev} ${line.trim()}`;
    else out.push(line);
  });
  return out.join(eol);
}
