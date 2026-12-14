/** Notes matching a partial wikilink: prefix matches first, then substring matches, each alphabetical. */
export function suggestNotes(names: string[], query: string, limit = 8): string[] {
  const q = query.trim().toLowerCase();
  const sorted = [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  if (!q) return sorted.slice(0, limit);
  const starts = sorted.filter((n) => n.toLowerCase().startsWith(q));
  const contains = sorted.filter((n) => !n.toLowerCase().startsWith(q) && n.toLowerCase().includes(q));
  return [...starts, ...contains].slice(0, limit);
}

/** The text typed after an unclosed `[[` at the end of `before`, or null. */
export function wikilinkQueryBefore(before: string): string | null {
  const m = /\[\[([^\]\n|#]*)$/.exec(before);
  return m ? m[1] : null;
}
