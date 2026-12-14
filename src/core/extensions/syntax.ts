import { Mark, Node } from '@tiptap/core';
import Highlight from '@tiptap/extension-highlight';
import Underline from '@tiptap/extension-underline';

const inlineMarkTokenizer = (name: string, re: RegExp, start: string) => ({
  name,
  level: 'inline' as const,
  start: (src: string) => src.indexOf(start),
  tokenize(src: string, _t: unknown, h: any) {
    const m = re.exec(src);
    return m ? ({ type: name, raw: m[0], tokens: h.inlineTokens(m[1]) } as any) : undefined;
  },
});

/** `<mark>text</mark>` only. `==text==` is intentionally NOT rendered (the linter flags it). */
export const FlowHighlight = Highlight.extend({
  renderMarkdown: (node: any, h: any) => `<mark>${h.renderChildren(node)}</mark>`,
  markdownTokenizer: inlineMarkTokenizer('highlight', /^<mark>([\s\S]*?)<\/mark>/, '<mark>'),
});

/** `++text++` */
export const FlowUnderline = Underline.extend({
  renderMarkdown: (node: any, h: any) => `++${h.renderChildren(node)}++`,
  parseMarkdown: (token: any, h: any) => h.applyMark('underline', h.parseInline(token.tokens || [])),
  markdownTokenizer: inlineMarkTokenizer('underline', /^\+\+(?!\s)([^+]*[^+\s])\+\+/, '++'),
});

/** `<span style="color: #E53935">text</span>` */
export const TextColor = Mark.create({
  name: 'textColor',
  addAttributes() {
    return { color: { default: null } };
  },
  parseHTML() {
    return [{ tag: 'span[style]', getAttrs: (el) => ((el as HTMLElement).style.color ? { color: (el as HTMLElement).style.color } : false) }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', { style: `color: ${HTMLAttributes.color}` }, 0];
  },
  markdownTokenizer: {
    name: 'textColor',
    level: 'inline',
    start: (src: string) => src.indexOf('<span style="color'),
    tokenize(src: string, _t: unknown, h: any) {
      const m = /^<span style="color:\s*([^";]+)">([\s\S]*?)<\/span>/.exec(src);
      return m ? ({ type: 'textColor', raw: m[0], color: m[1].trim(), tokens: h.inlineTokens(m[2]) } as any) : undefined;
    },
  },
  parseMarkdown: (token: any, h: any) => h.applyMark('textColor', h.parseInline(token.tokens || []), { color: token.color }),
  renderMarkdown: (node: any, h: any) => `<span style="color: ${node.attrs.color}">${h.renderChildren(node)}</span>`,
});
const inlineAtom = (opts: {
  name: string;
  attrs: Record<string, unknown>;
  re: RegExp;
  start: string | RegExp;
  fromMatch: (m: RegExpExecArray) => Record<string, unknown>;
  render: (a: any) => string;
  html: (a: any) => [string, Record<string, string>, string];
  priority?: number;
}) =>
  Node.create({
    name: opts.name,
    group: 'inline',
    inline: true,
    atom: true,
    selectable: true,
    addAttributes() {
      return Object.fromEntries(Object.entries(opts.attrs).map(([k, v]) => [k, { default: v }]));
    },
    parseHTML() {
      return [{ tag: `span[data-${opts.name}]` }];
    },
    renderHTML({ node }) {
      const [tag, attrs, text] = opts.html(node.attrs);
      return [tag, { [`data-${opts.name}`]: '', class: opts.name, ...attrs }, text];
    },
    markdownTokenizer: {
      name: opts.name,
      level: 'inline',
      start: (src: string) => src.search(opts.start),
      tokenize(src: string) {
        const m = opts.re.exec(src);
        return m ? ({ type: opts.name, raw: m[0], attrs: opts.fromMatch(m) } as any) : undefined;
      },
    },
    parseMarkdown: (token: any, h: any) => h.createNode(opts.name, token.attrs),
    renderMarkdown: (node: any) => opts.render(node.attrs),
  });

const link = (a: { target: string; label: string }) => (a.label ? `${a.target}|${a.label}` : a.target);
const parts = (m: RegExpExecArray) => ({ target: m[1].trim(), label: (m[2] ?? '').trim() });

export const Wikilink = inlineAtom({
  name: 'wikilink', attrs: { target: '', label: '' }, re: /^\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/, start: /\[\[/, fromMatch: parts,
  render: (a) => `[[${link(a)}]]`, html: (a) => ['span', { 'data-target': a.target }, a.label || a.target],
});

export const EmbedChip = inlineAtom({
  name: 'embedChip', attrs: { target: '', label: '' }, re: /^!\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/, start: /!\[\[/, fromMatch: parts,
  render: (a) => `![[${link(a)}]]`, html: (a) => ['span', { 'data-target': a.target }, `↪ ${a.label || a.target}`],
});

export const Hashtag = inlineAtom({
  name: 'hashtag', attrs: { tag: '' }, re: /^#([A-Za-z][\w-]*(?:\/[\w-]+)*)/, start: /#[A-Za-z]/, fromMatch: (m) => ({ tag: m[1] }),
  render: (a) => `#${a.tag}`, html: (a) => ['span', {}, `#${a.tag}`],
});

export const ReviewComment = inlineAtom({
  name: 'reviewComment', attrs: { text: '' }, re: /^%%(?!\s)([^%\n]*[^%\s])%%/, start: /%%/, fromMatch: (m) => ({ text: m[1] }),
  render: (a) => `%%${a.text}%%`, html: (a) => ['span', { title: a.text }, `💬 ${a.text}`],
});

/** `![[doc|label]]` alone on a line renders as a card. */
export const EmbedCard = Node.create({
  name: 'embedCard',
  group: 'block',
  atom: true,
  addAttributes() {
    return { target: { default: '' }, label: { default: '' } };
  },
  parseHTML() {
    return [{ tag: 'div[data-embedcard]' }];
  },
  renderHTML({ node }) {
    return ['div', { 'data-embedcard': '', class: 'embed-card', 'data-target': node.attrs.target }, `↪ ${node.attrs.label || node.attrs.target}`];
  },
  markdownTokenizer: {
    name: 'embedCard',
    level: 'block',
    start: (src: string) => src.search(/^!\[\[/m),
    tokenize(src: string) {
      const m = /^!\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\][ \t]*(?:\n|$)/.exec(src);
      return m ? ({ type: 'embedCard', raw: m[0], attrs: parts(m) } as any) : undefined;
    },
  },
  parseMarkdown: (token: any, h: any) => h.createNode('embedCard', token.attrs),
  renderMarkdown: (node: any) => `![[${link(node.attrs)}]]`,
});

export const syntaxExtensions = [FlowHighlight, FlowUnderline, TextColor, Wikilink, EmbedChip, EmbedCard, Hashtag, ReviewComment];
