import type { Editor } from '@tiptap/core';

/** Replaces the link at `pos` (a markdown link mark or a wikilink/embed atom) with its plain text. */
export function unlinkAt(editor: Editor, pos: number): boolean {
  const { doc } = editor.state;
  const node = doc.nodeAt(pos);
  if (node && (node.type.name === 'wikilink' || node.type.name === 'embedChip')) {
    const text = node.attrs.label || node.attrs.target;
    editor.view.dispatch(editor.state.tr.replaceWith(pos, pos + node.nodeSize, editor.state.schema.text(text)));
    return true;
  }
  const $pos = doc.resolve(Math.min(pos, doc.content.size));
  const hasLink = ($pos.nodeAfter?.marks ?? []).concat($pos.nodeBefore?.marks ?? []).some((m) => m.type.name === 'link');
  if (!hasLink) return false;
  return editor.chain().setTextSelection(pos).extendMarkRange('link').unsetLink().run();
}
