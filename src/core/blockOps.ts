import type { Editor } from '@tiptap/core';

/** Index of the top-level block containing the cursor. */
export function currentBlockIndex(editor: Editor): number {
  // A gap cursor after a trailing atom block reports index === childCount: clamp to the last block.
  return Math.min(editor.state.selection.$from.index(0), editor.state.doc.childCount - 1);
}

function range(editor: Editor, index: number) {
  const doc = editor.state.doc;
  let from = 0;
  for (let i = 0; i < index; i++) from += doc.child(i).nodeSize;
  return { from, to: from + doc.child(index).nodeSize };
}

export function duplicateBlock(editor: Editor): boolean {
  const i = currentBlockIndex(editor);
  const { to } = range(editor, i);
  editor.view.dispatch(editor.state.tr.insert(to, editor.state.doc.child(i)));
  return true;
}

export function deleteBlock(editor: Editor): boolean {
  const { from, to } = range(editor, currentBlockIndex(editor));
  editor.view.dispatch(editor.state.tr.delete(from, to));
  return true;
}

/** Moves the current block one step (-1 up, +1 down); the cursor stays inside the moved block. */
export function moveBlock(editor: Editor, dir: -1 | 1): boolean {
  const doc = editor.state.doc;
  const i = currentBlockIndex(editor);
  const j = i + dir;
  if (j < 0 || j >= doc.childCount) return false;
  const a = range(editor, Math.min(i, j));
  const b = range(editor, Math.max(i, j));
  const first = doc.child(Math.min(i, j)), second = doc.child(Math.max(i, j));
  const tr = editor.state.tr.replaceWith(a.from, b.to, [second, first]);
  const movedStart = dir === -1 ? a.from : a.from + second.nodeSize;
  editor.view.dispatch(tr);
  editor.commands.setTextSelection(movedStart + 1);
  return true;
}
