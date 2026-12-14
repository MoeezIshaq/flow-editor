import { Node } from '@tiptap/core';

// Tags with first-class support elsewhere are excluded so this only preserves "everything else".
const HANDLED = 'mark|span|br|img|u';
const RE = new RegExp(`^(?:\\\\%%|<!--[\\s\\S]*?-->|</?(?!(?:${HANDLED})\\b)[a-zA-Z][\\w-]*(?:\\s[^<>]*)?/?>)`, 'i');

/** Inline HTML we do not understand (comments, <kbd>, <sup> ...), kept verbatim. */
export const RawInlineHtml = Node.create({
  name: 'rawInlineHtml',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes() {
    return { html: { default: '' } };
  },
  parseHTML() {
    return [{ tag: 'span[data-raw-html]', getAttrs: (el) => ({ html: (el as HTMLElement).dataset.rawHtml }) }];
  },
  renderHTML({ node }) {
    const isComment = String(node.attrs.html).startsWith('<!--');
    return ['span', { 'data-raw-html': node.attrs.html, class: isComment ? 'html-comment' : 'raw-html', title: node.attrs.html }, isComment ? '💬' : node.attrs.html];
  },
  markdownTokenizer: {
    name: 'rawInlineHtml',
    level: 'inline',
    start: (src: string) => src.search(/<[!/a-zA-Z]|\\%%/),
    tokenize(src) {
      const m = RE.exec(src);
      return m ? ({ type: 'rawInlineHtml', raw: m[0], html: m[0] } as any) : undefined;
    },
  },
  parseMarkdown: (token: any, h: any) => h.createNode('rawInlineHtml', { html: token.html }),
  renderMarkdown: (node: any) => node.attrs.html,
});
