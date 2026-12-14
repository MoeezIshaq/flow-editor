import { Toc } from '../core/extensions/blocks';

/** Renders the computed table of contents for a ```toc fence from the live document. */
export const TocView = Toc.extend({
  addNodeView() {
    return ({ node, editor }) => {
      const dom = document.createElement('nav');
      dom.className = 'toc';
      const draw = (level: number) => {
        const headings: { level: number; text: string }[] = [];
        editor.state.doc.descendants((n) => { if (n.type.name === 'heading' && n.attrs.level <= level) headings.push({ level: n.attrs.level, text: n.textContent }); });
        dom.innerHTML = '';
        for (const h of headings) {
          const a = document.createElement('div');
          a.textContent = h.text;
          a.style.paddingLeft = `${(h.level - 1) * 14}px`;
          dom.appendChild(a);
        }
        if (!headings.length) dom.textContent = 'Table of contents (no headings)';
      };
      draw(node.attrs.level);
      const onUpdate = () => draw(node.attrs.level);
      editor.on('update', onUpdate);
      return { dom, ignoreMutation: () => true, destroy: () => void editor.off('update', onUpdate) };
    };
  },
});
