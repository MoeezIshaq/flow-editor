import Image from '@tiptap/extension-image';

const IMG = /^<img\b([^>]*?)\/?>[ \t]*(?:\n|$)/i;
const decode = (v: string) => v.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const escAttr = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const attr = (s: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>/]+))`, 'i').exec(s);
  const v = m && (m[1] ?? m[2] ?? m[3]);
  return v === null || v === undefined ? undefined : decode(v);
};

/** Image with optional width/height. Plain `![alt](src)` unless resized, then `<img ... />`. */
export const FlowImage = Image.extend<{ resolveSrc: (src: string) => string }>({
  addOptions() {
    return { ...(this.parent?.() as object), resolveSrc: (src: string) => src } as any;
  },
  renderHTML({ HTMLAttributes }) {
    const src = HTMLAttributes.src ? this.options.resolveSrc(HTMLAttributes.src) : HTMLAttributes.src;
    return ['img', { ...HTMLAttributes, src }];
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      width: { default: null, parseHTML: (el) => (el.getAttribute('width') ? Number(el.getAttribute('width')) : null) },
      height: { default: null, parseHTML: (el) => (el.getAttribute('height') ? Number(el.getAttribute('height')) : null) },
    };
  },
  markdownTokenizer: {
    name: 'imgHtml',
    level: 'block',
    start: (src: string) => src.search(/^<img\b/im),
    tokenize(src) {
      const m = IMG.exec(src);
      if (!m) return undefined;
      return {
        type: 'imgHtml', raw: m[0], href: attr(m[1], 'src') ?? '', text: attr(m[1], 'alt') ?? '',
        width: attr(m[1], 'width'), height: attr(m[1], 'height'),
      } as any;
    },
  },
  parseMarkdown(token: any, h: any) {
    const n = (v: unknown) => (v ? Number(v) : null);
    return h.createNode('image', { src: token.href, alt: token.text || null, title: token.title || null, width: n(token.width), height: n(token.height) });
  },
  renderMarkdown(node: any) {
    const { src, alt, title, width, height } = node.attrs;
    if (width || height) {
      const parts = [`src="${escAttr(src)}"`, `alt="${escAttr(alt)}"`, width ? `width="${width}"` : '', height ? `height="${height}"` : ''].filter(Boolean);
      return `<img ${parts.join(' ')} />`;
    }
    const target = /[\s()]/.test(src) ? `<${src}>` : src;
    return `![${alt ?? ''}](${target}${title ? ` "${title}"` : ''})`;
  },
});
