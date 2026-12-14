import { AnyExtension, Editor, JSONContent } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import { FlowImage } from './extensions/image';
import { Alert } from './extensions/alert';
import { Frontmatter } from './extensions/frontmatter';
import { RawInlineHtml } from './extensions/rawInlineHtml';
import { syntaxExtensions } from './extensions/syntax';
import { Panels, Toc, FileCard } from './extensions/blocks';

interface Segment {
  raw: string; // original source for one top-level block, plus its trailing blank lines
  json: string; // the block as the parser saw it
}

/** Public seam: markdown in, editable rich document, markdown out. */
export interface DocumentSession {
  editor: Editor;
  serialize(): string;
}

export interface OpenOptions {
  resolveImageSrc?: (src: string) => string;
  /** Drag handles on images (the webview turns this on). */
  imageResize?: boolean;
  /** Drag column borders (the webview turns this on). */
  tableResize?: boolean;
  /** Replaces the default code block (the webview adds a mermaid-rendering one). */
  codeBlock?: AnyExtension;
  /** Replace core extensions by name (the webview adds node views this way). */
  overrides?: AnyExtension[];
  /** Additional extensions (the webview adds spell check this way). */
  extra?: AnyExtension[];
}

export const makeExtensions = (opts: OpenOptions = {}): AnyExtension[] => [...withOverrides(baseExtensions(opts), opts.overrides), ...(opts.extra ?? [])];

const withOverrides = (list: AnyExtension[], overrides: AnyExtension[] = []): AnyExtension[] =>
  list.map((e) => overrides.find((o) => o.name === e.name) ?? e);

const baseExtensions = (opts: OpenOptions): AnyExtension[] => [
  StarterKit.configure({ underline: false, link: { openOnClick: false }, ...(opts.codeBlock ? { codeBlock: false } : {}) }),
  ...(opts.codeBlock ? [opts.codeBlock] : []),
  Table.configure({ resizable: !!opts.tableResize }),
  TableRow,
  TableHeader,
  TableCell,
  TaskList,
  TaskItem.configure({ nested: true }),
  FlowImage.configure({ resolveSrc: opts.resolveImageSrc ?? ((s: string) => s), ...(opts.imageResize ? { resize: { enabled: true, directions: ['bottom-right', 'bottom-left', 'top-right', 'top-left'], minWidth: 40, minHeight: 40, alwaysPreserveAspectRatio: true } } : {}) } as any),
  Alert,
  Frontmatter,
  RawInlineHtml,
  ...syntaxExtensions,
  Panels,
  Toc,
  FileCard,
  Markdown,
];

export function openDocument(source: string, element: HTMLElement = document.createElement('div'), opts: OpenOptions = {}): DocumentSession {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const normalized = source.replace(/\r\n/g, '\n');
  const leadingBlank = /^\n*/.exec(normalized)![0]; // an empty first paragraph would break block alignment
  const markdown = normalized.slice(leadingBlank.length);
  const editor = new Editor({
    element,
    editorProps: { attributes: { class: 'markdown-editor' } },
    extensions: makeExtensions(opts),
    content: markdown,
    contentType: 'markdown',
  });
  const md = editor.markdown!;
  const trailing = /\n*$/.exec(markdown)![0];
  const loaded = editor.getJSON();
  const loadedJson = JSON.stringify(loaded);
  const baseline = buildSourceMap(md.instance, markdown, loaded, leadingBlank);

  return {
    editor,
    serialize() {
      const doc = editor.getJSON();
      if (JSON.stringify(doc) === loadedJson) return source;
      const blocks = (doc.content ?? []) as JSONContent[];
      const out = baseline ? stitch(baseline, blocks, (b) => md.serialize({ type: 'doc', content: [b] })) : md.serialize(doc);
      const body = baseline ? out.replace(/\n*$/, trailing) : out;
      return eol === '\n' ? body : body.replace(/\n/g, eol);
    },
  };
}

interface SourceMap { lead: string; segments: Segment[] }

/** Re-emits unchanged blocks from their original source and serializes only new/changed ones. */
function stitch(map: SourceMap, blocks: JSONContent[], serializeBlock: (b: JSONContent) => string): string {
  const keys = blocks.map((b) => JSON.stringify(b));
  const match = align(map.segments.map((s) => s.json), keys);
  let out = map.lead;
  let prevOrig = -2;
  blocks.forEach((block, i) => {
    const j = match[i];
    if (out && !out.endsWith('\n\n') && !(j >= 0 && j === prevOrig + 1)) out = out.replace(/\n*$/, '\n\n');
    out += j >= 0 ? map.segments[j].raw : serializeBlock(block) + '\n\n';
    prevOrig = j;
  });
  return out;
}

/** For each element of `b`, the index of its match in `a` (order-preserving) or -1. */
function align(a: string[], b: string[]): number[] {
  const res = new Array<number>(b.length).fill(-1);
  let lo = 0;
  while (lo < a.length && lo < b.length && a[lo] === b[lo]) { res[lo] = lo; lo++; }
  let ea = a.length, eb = b.length;
  while (ea > lo && eb > lo && a[ea - 1] === b[eb - 1]) { ea--; eb--; res[eb] = ea; }
  const n = ea - lo, m = eb - lo;
  if (n * m > 250_000 || !n || !m) return res;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let k = m - 1; k >= 0; k--)
      dp[i][k] = a[lo + i] === b[lo + k] ? dp[i + 1][k + 1] + 1 : Math.max(dp[i + 1][k], dp[i][k + 1]);
  let i = 0, k = 0;
  while (i < n && k < m) {
    if (a[lo + i] === b[lo + k]) { res[lo + k] = lo + i; i++; k++; }
    else if (dp[i + 1][k] >= dp[i][k + 1]) i++;
    else k++;
  }
  return res;
}

/** Pairs each top-level block with its original source; null when they cannot be aligned. */
function buildSourceMap(
  marked: { lexer(src: string): { type: string; raw: string }[] },
  markdown: string,
  doc: JSONContent,
  leadingBlank: string,
): SourceMap | null {
  const blocks = doc.content ?? [];
  let lead = '';
  const segments: string[] = [];
  for (const token of marked.lexer(markdown)) {
    const glue = token.type === 'space' || token.type === 'def';
    if (glue && segments.length) segments[segments.length - 1] += token.raw;
    else if (glue) lead += token.raw;
    else segments.push(token.raw);
  }
  if (segments.length !== blocks.length || lead + segments.join('') !== markdown) return null;
  return { lead: leadingBlank + lead, segments: segments.map((raw, i) => ({ raw, json: JSON.stringify(blocks[i]) })) };
}
