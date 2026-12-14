export interface SlashItem { label: string; keywords: string; insert: string | { type: string; attrs?: Record<string, unknown> } }

/** Slash-menu entries. `insert` is markdown parsed into the document (or a node spec). */
export const SLASH_ITEMS: SlashItem[] = [
  { label: 'Paragraph', keywords: 'text p', insert: 'Text' },
  { label: 'Heading 1', keywords: 'h1 title', insert: '# ' },
  { label: 'Heading 2', keywords: 'h2', insert: '## ' },
  { label: 'Heading 3', keywords: 'h3', insert: '### ' },
  { label: 'Quote', keywords: 'blockquote', insert: '> quote\n' },
  { label: 'Bullet list', keywords: 'ul', insert: '* item\n' },
  { label: 'Numbered list', keywords: 'ol', insert: '1. item\n' },
  { label: 'Task list', keywords: 'todo checkbox', insert: '- [ ] task\n' },
  { label: 'Code block', keywords: 'fence', insert: '```\ncode\n```\n' },
  { label: 'Divider', keywords: 'hr rule', insert: '---\n' },
  { label: 'Table', keywords: 'grid', insert: '| a | b |\n| --- | --- |\n| 1 | 2 |\n' },
  { label: 'Alert: Note', keywords: 'callout', insert: '> [!NOTE]\n> text\n' },
  { label: 'Alert: Tip', keywords: 'callout', insert: '> [!TIP]\n> text\n' },
  { label: 'Alert: Important', keywords: 'callout', insert: '> [!IMPORTANT]\n> text\n' },
  { label: 'Alert: Warning', keywords: 'callout', insert: '> [!WARNING]\n> text\n' },
  { label: 'Alert: Caution', keywords: 'callout', insert: '> [!CAUTION]\n> text\n' },
  { label: 'Panels', keywords: 'cards columns', insert: '::: panels\n| :check:<br>Title<br>Body | :check:<br>Title<br>Body |\n| --- | --- |\n:::\n' },
  { label: 'Table of contents', keywords: 'toc', insert: '```toc\nlevel: 3\n```\n' },
  { label: 'Mermaid diagram', keywords: 'chart flow', insert: '```mermaid\ngraph TD;\n  A-->B;\n```\n' },
  { label: 'Vega-Lite chart', keywords: 'plot graph', insert: '```vega-lite\n{"data":{"values":[{"a":"A","b":1},{"a":"B","b":2}]},"mark":"bar","encoding":{"x":{"field":"a","type":"nominal"},"y":{"field":"b","type":"quantitative"}}}\n```\n' },
  { label: 'HTML comment', keywords: 'note hidden', insert: '<!-- note -->\n' },
  { label: 'Review comment', keywords: 'feedback', insert: '%%comment%%' },
  { label: 'Wiki link', keywords: 'link note', insert: '[[note]]' },
];

export function filterSlash(query: string): SlashItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return SLASH_ITEMS;
  const starts = SLASH_ITEMS.filter((i) => i.label.toLowerCase().startsWith(q));
  const rest = SLASH_ITEMS.filter((i) => !starts.includes(i) && (i.label.toLowerCase().includes(q) || i.keywords.includes(q)));
  return [...starts, ...rest];
}
