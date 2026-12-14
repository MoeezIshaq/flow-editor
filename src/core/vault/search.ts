import type { Note } from './parseNote';

export interface SearchHit { path: string; score: number }

/** Simple ranked search: every term must match somewhere; title > headings > body. `tag:x` filters. */
export function searchNotes(notes: Note[], bodies: Record<string, string>, query: string): SearchHit[] {
  const parts = query.toLowerCase().split(/\s+/).filter(Boolean);
  const tags = parts.filter((t) => t.startsWith('tag:')).map((t) => t.slice(4));
  const terms = parts.filter((t) => !t.startsWith('tag:'));
  const hits: SearchHit[] = [];
  for (const n of notes) {
    if (!tags.every((t) => n.tags.has(t))) continue;
    const title = n.title.toLowerCase();
    const heads = n.headings.map((h) => h.text.toLowerCase()).join('\n');
    const body = (bodies[n.path] ?? '').toLowerCase();
    let score = 0;
    let ok = true;
    for (const t of terms) {
      const s = (title.includes(t) ? 10 : 0) + (heads.includes(t) ? 4 : 0) + Math.min(5, body.split(t).length - 1);
      if (!s) { ok = false; break; }
      score += s;
    }
    if (ok && (terms.length || tags.length)) hits.push({ path: n.path, score });
  }
  return hits.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
}
