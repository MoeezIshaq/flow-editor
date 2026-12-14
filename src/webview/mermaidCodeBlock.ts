import CodeBlock from '@tiptap/extension-code-block';
import mermaid from 'mermaid';
import { vegaLiteToSvg } from '../core/editors/vega';
import { ic } from './icons';
import { notify } from './components/notify';

export const CODE_LANGUAGES: [string, string][] = [['', 'Plain text'], ['javascript', 'JavaScript'], ['typescript', 'TypeScript'], ['python', 'Python'], ['bash', 'Bash'], ['json', 'JSON'], ['markdown', 'Markdown'], ['css', 'CSS'], ['html', 'HTML'], ['sql', 'SQL'], ['java', 'Java'], ['go', 'Go'], ['rust', 'Rust'], ['mermaid', 'Mermaid'], ['vega-lite', 'Vega-Lite']];

mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });
let seq = 0;

/** Code block that renders ```mermaid fences as diagrams; double-click the diagram to edit its source. */
export const MermaidCodeBlock = CodeBlock.extend({
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('div');
      dom.className = 'code-wrap-block';
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      pre.appendChild(code);
      const preview = document.createElement('div');
      preview.className = 'mermaid-preview';
      dom.append(pre, preview);

      let editing = false;
      // embed card toolbar: language, wrap, copy, turn into paragraph; diagrams get Open editor / Done
      const tb = document.createElement('div');
      tb.className = 'ui-embed-toolbar';
      const lang = document.createElement('select');
      lang.className = 'ui-select sm';
      lang.title = 'Language'; lang.setAttribute('aria-label', 'Language');
      for (const [v, l] of CODE_LANGUAGES) lang.add(new Option(l, v));
      lang.value = node.attrs.language ?? '';
      lang.onchange = () => { const at = getPos(); if (typeof at === 'number') editor.view.dispatch(editor.state.tr.setNodeMarkup(at, undefined, { ...node.attrs, language: lang.value || null })); };
      const mk = (icon: string, title: string, run: () => void) => { const b = document.createElement('button'); b.className = 'ui-icon-button sm'; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = ic(icon); b.onmousedown = (e) => e.preventDefault(); b.onclick = run; return b; };
      const wrapBtn = mk('word-wrap', 'Wrap long lines', () => { const on = dom.classList.toggle('wrap'); wrapBtn.setAttribute('aria-pressed', String(on)); });
      const copyBtn = mk('copy', 'Copy', () => void navigator.clipboard.writeText(node.textContent).then(() => notify({ tone: 'success', message: 'Copied' })));
      const toPara = mk('circle-slash', 'Turn into paragraph', () => { const at = getPos(); if (typeof at === 'number') editor.chain().focus().setNodeSelection(at).clearNodes().run(); });
      const editBtn = mk('edit', 'Open editor', () => { editing = !editing; editBtn.title = editing ? 'Done' : 'Open editor'; editBtn.innerHTML = editing ? `${ic('check')}<span>Done</span>` : ic('edit'); void render(node); });
      tb.append(lang, wrapBtn, copyBtn, toPara, editBtn);
      dom.style.position = 'relative';
      dom.appendChild(tb);

      const render = async (n: typeof node) => {
        const isMermaid = n.attrs.language === 'mermaid' || n.attrs.language === 'vega-lite';
        editBtn.style.display = isMermaid ? '' : 'none';
        lang.value = n.attrs.language ?? '';
        preview.style.display = isMermaid && !editing ? 'block' : 'none';
        pre.style.display = isMermaid && !editing ? 'none' : 'block';
        if (!isMermaid || editing) return;
        try {
          const svg = await renderDiagram(n.attrs.language, n.textContent, `m${++seq}`);
          preview.innerHTML = svg;
          preview.classList.remove('error');
        } catch (e) {
          preview.textContent = `Mermaid error: ${(e as Error).message.split('\n')[0]}`;
          preview.classList.add('error');
        }
      };
      preview.addEventListener('dblclick', () => {
        editing = true;
        void render(node);
        editor.commands.setTextSelection((getPos() as number) + 1);
      });
      void render(node);
      return {
        dom,
        contentDOM: code,
        // The rendered SVG lives outside contentDOM; without this ProseMirror re-reads it as an edit and loops forever.
        ignoreMutation: (m) => !code.contains(m.target),
        stopEvent: (e) => preview.contains(e.target as Node) || tb.contains(e.target as Node),
        update(n) {
          if (n.type !== node.type) return false;
          node = n;
          if (editing && !editor.isFocused) editing = false;
          void render(n);
          return true;
        },
      };
    };
  },
});

async function renderDiagram(lang: string, src: string, id: string): Promise<string> {
  if (lang === 'vega-lite') {
    const r = await vegaLiteToSvg(src);
    if (!r.ok) throw new Error(r.error);
    return r.svg;
  }
  return (await mermaid.render(id, src)).svg;
}

/** Renders diagram sources (mermaid, vega-lite) with the light scheme for exports. */
export async function renderDiagramsForExport(sources: { lang: string; src: string }[]): Promise<Record<string, string>> {
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });
  const out: Record<string, string> = {};
  for (const { lang, src } of sources) {
    if (out[src]) continue;
    try {
      out[src] = await renderDiagram(lang, src, `x${++seq}`);
    } catch {
      /* leave unrendered: export falls back to the source */
    }
  }
  return out;
}
