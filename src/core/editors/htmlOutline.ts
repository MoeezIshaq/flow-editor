export interface HtmlHeading { level: number; text: string; id: string | null }

/** Headings of an html file in document order (scripts and styles ignored). Pure string scan, no DOM needed. */
export function htmlOutline(html: string): HtmlHeading[] {
  const body = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
  const out: HtmlHeading[] = [];
  for (const m of body.matchAll(/<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/gi)) {
    const id = /\bid\s*=\s*["']([^"']+)["']/i.exec(m[2])?.[1] ?? null;
    out.push({ level: Number(m[1]), text: m[3].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(), id });
  }
  return out;
}
