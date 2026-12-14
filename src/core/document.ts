import { Editor, JSONContent } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import Highlight from '@tiptap/extension-highlight';
import Image from '@tiptap/extension-image';
import { Alert } from './extensions/alert';
import { Frontmatter } from './extensions/frontmatter';
import { RawInlineHtml } from './extensions/rawInlineHtml';

interface Segment {
  raw: string; // original source for one top-level block, plus its trailing blank lines
  json: string; // the block as the parser saw it
}

/** Public seam: markdown in, editable rich document, markdown out. */
export interface DocumentSession {
  editor: Editor;
  serialize(): string;
}

export const extensions = [
  StarterKit,
  Table,
  TableRow,
  TableHeader,
  TableCell,
  TaskList,
  TaskItem.configure({ nested: true }),
  Highlight,
  Image,
  Alert,
  Frontmatter,
  RawInlineHtml,
  Markdown,
];

export function openDocument(source: string, element: HTMLElement = document.createElement('div')): DocumentSession {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const markdown = source.replace(/\r\n/g, '\n');
  const editor = new Editor({
    element,
    extensions,
    content: markdown,
    contentType: 'markdown',
  });
  const md = editor.markdown!;
  const trailing = /\n*$/.exec(markdown)![0];
  const loaded = editor.getJSON();
  const loadedJson = JSON.stringify(loaded);
  const baseline = buildSourceMap(md.instance, markdown, loaded);

  return {
    editor,
    serialize() {
      const doc = editor.getJSON();
      if (JSON.stringify(doc) === loadedJson) return source;
      const blocks = (doc.content ?? []) as JSONContent[];
      const out = baseline
        ? blocks
            .map((block, i) => {
              const seg = baseline[i];
              return seg && seg.json === JSON.stringify(block)
                ? seg.raw
                : md.serialize({ type: 'doc', content: [block] }) + '\n\n';
            })
            .join('')
            .replace(/\n*$/, trailing)
        : md.serialize(doc);
      return eol === '\n' ? out : out.replace(/\n/g, eol);
    },
  };
}

/** Pairs each top-level block with its original source; null when they cannot be aligned. */
function buildSourceMap(
  marked: { lexer(src: string): { type: string; raw: string }[] },
  markdown: string,
  doc: JSONContent,
): Segment[] | null {
  const blocks = doc.content ?? [];
  const segments: string[] = [];
  for (const token of marked.lexer(markdown)) {
    if (token.type === 'space' && segments.length) segments[segments.length - 1] += token.raw;
    else segments.push(token.raw);
  }
  if (segments.length !== blocks.length || segments.join('') !== markdown) return null;
  return segments.map((raw, i) => ({ raw, json: JSON.stringify(blocks[i]) }));
}
