import { Node } from '@tiptap/core';

export const ALERT_KINDS = ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'] as const;
const OPEN = new RegExp(`^> \\[!(${ALERT_KINDS.join('|')})\\][ \\t]*(?:\\n|$)((?:>.*(?:\\n|$))*)`);

/** GitHub alert: `> [!NOTE]` followed by quoted lines. Degrades to a plain blockquote elsewhere. */
export const Alert = Node.create({
  name: 'alert',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return { kind: { default: 'NOTE' } };
  },
  parseHTML() {
    return [{ tag: 'div[data-alert]', getAttrs: (el) => ({ kind: (el as HTMLElement).dataset.alert }) }];
  },
  renderHTML({ node }) {
    return ['div', { 'data-alert': node.attrs.kind, class: `alert alert-${String(node.attrs.kind).toLowerCase()}` }, 0];
  },
  markdownTokenizer: {
    name: 'alert',
    level: 'block',
    start: (src: string) => src.search(/^> \[!/m),
    tokenize(src, _tokens, lexer) {
      const m = OPEN.exec(src);
      if (!m) return undefined;
      const body = m[2].split('\n').map((l) => l.replace(/^> ?/, '')).join('\n');
      return { type: 'alert', raw: m[0], kind: m[1], tokens: lexer.blockTokens(body) } as any;
    },
  },
  parseMarkdown(token: any, h: any) {
    return h.createNode('alert', { kind: token.kind }, (h.parseBlockChildren ?? h.parseChildren)(token.tokens || []));
  },
  renderMarkdown(node: any, h: any) {
    const inner = (node.content ?? [])
      .map((child: any, i: number) => (h.renderChild ? h.renderChild(child, i) : h.renderChildren([child])))
      .join('\n\n');
    const lines = inner.split('\n').map((l: string) => (l.trim() === '' ? '>' : `> ${l}`));
    return [`> [!${node.attrs.kind}]`, ...lines].join('\n');
  },
});
