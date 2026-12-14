import type { Editor } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';

export interface Hit { from: number; to: number }

export function findAll(doc: Node, query: string, opts: { caseSensitive?: boolean } = {}): Hit[] {
  if (!query) return [];
  const needle = opts.caseSensitive ? query : query.toLowerCase();
  const hits: Hit[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText) return;
    const text = opts.caseSensitive ? node.text! : node.text!.toLowerCase();
    for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + needle.length)) {
      hits.push({ from: pos + i, to: pos + i + needle.length });
    }
  });
  return hits;
}

export function replaceAll(editor: Editor, query: string, replacement: string, opts: { caseSensitive?: boolean } = {}): number {
  const hits = findAll(editor.state.doc, query, opts);
  const tr = editor.state.tr;
  for (const h of [...hits].reverse()) tr.insertText(replacement, h.from, h.to);
  editor.view.dispatch(tr);
  return hits.length;
}
