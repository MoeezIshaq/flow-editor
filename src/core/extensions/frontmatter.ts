import { Node } from '@tiptap/core';

const RE = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/;

/** YAML frontmatter at the very top of a document. Kept as raw YAML text. */
export const Frontmatter = Node.create({
  name: 'frontmatter',
  group: 'block',
  atom: true,
  addAttributes() {
    return { yaml: { default: '' } };
  },
  parseHTML() {
    return [{ tag: 'pre[data-frontmatter]', getAttrs: (el) => ({ yaml: (el as HTMLElement).textContent }) }];
  },
  renderHTML({ node }) {
    return ['pre', { 'data-frontmatter': '', class: 'frontmatter' }, node.attrs.yaml];
  },
  markdownTokenizer: {
    name: 'frontmatter',
    level: 'block',
    start: (src: string) => (src.startsWith('---\n') ? 0 : -1),
    tokenize(src, tokens) {
      if (tokens.length) return undefined; // only valid as the first block
      const m = RE.exec(src);
      return m ? ({ type: 'frontmatter', raw: m[0], yaml: m[1] } as any) : undefined;
    },
  },
  parseMarkdown: (token: any, h: any) => h.createNode('frontmatter', { yaml: token.yaml }),
  renderMarkdown: (node: any) => `---\n${node.attrs.yaml}\n---`,
});
