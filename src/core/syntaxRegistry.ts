import { ALERT_KINDS } from './extensions/alert';

/** Single source of truth for Flow's extended syntax: drives the linter and generated docs. */
export interface SyntaxEntry { id: string; name: string; example: string; note: string }

export const SYNTAX: SyntaxEntry[] = [
  { id: 'highlight', name: 'Highlight', example: '<mark>text</mark>', note: '`==text==` is not rendered and is flagged by the linter.' },
  { id: 'underline', name: 'Underline', example: '++text++', note: '' },
  { id: 'color', name: 'Text colour', example: '<span style="color: #E53935">text</span>', note: '' },
  { id: 'alert', name: 'Alerts', example: `> [!${ALERT_KINDS[0]}]`, note: `Kinds: ${ALERT_KINDS.join(', ')}.` },
  { id: 'panels', name: 'Panels', example: '::: panels', note: 'A one-row table whose cells are `:icon:<br>Title<br>Body`, closed by `:::`.' },
  { id: 'wikilink', name: 'Wikilink', example: '[[doc|label]]', note: '' },
  { id: 'embed', name: 'Embed', example: '![[doc|label]]', note: 'Alone on a line it is a card; inline it is a chip.' },
  { id: 'hashtag', name: 'Hashtag', example: '#team/platform', note: 'Must start with a letter.' },
  { id: 'filecard', name: 'File card', example: '![name](diagram.bpmn)', note: 'Alone in its paragraph; diagrams, html, sheets and pdf.' },
  { id: 'review', name: 'Review comment', example: '%%text%%', note: 'Escape with `\\%%`. Open comments must be addressed and deleted.' },
  { id: 'toc', name: 'Table of contents', example: '```toc', note: 'Optional `level: N`; the list is computed.' },
  { id: 'frontmatter', name: 'Frontmatter', example: '---', note: 'YAML at the very top.' },
];

export function syntaxDocs(): string {
  return ['# Flow markdown syntax', '', ...SYNTAX.flatMap((s) => [`## ${s.name}`, '', '```md', s.example, '```', '', s.note, ''])].join('\n');
}
