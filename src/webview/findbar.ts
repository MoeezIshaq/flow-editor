import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { findAll, replaceAll } from '../core/find';
import { notify } from './components/notify';
import { $, editor, S } from './state';

const key = new PluginKey<{ q: string; active: number }>('flowFind');

/** All matches highlighted; the active one emphasised. */
export const FindHighlight = Extension.create({
  name: 'findHighlight',
  addProseMirrorPlugins() {
    return [new Plugin({
      key,
      state: { init: () => ({ q: '', active: -1 }), apply: (tr, v) => tr.getMeta(key) ?? v },
      props: {
        decorations(state) {
          const v = key.getState(state)!;
          if (!v.q) return null;
          return DecorationSet.create(state.doc, findAll(state.doc, v.q).map((h, i) => Decoration.inline(h.from, h.to, { class: `search-hit${i === v.active ? ' active' : ''}` })));
        },
      },
    })];
  },
});

let active = -1;
const setState = (q: string, a: number) => { active = a; const e = editor(); e.view.dispatch(e.state.tr.setMeta(key, { q, active: a })); };
const query = () => $<HTMLInputElement>('find-q').value;

function update(step: 0 | 1 | -1): void {
  const e = editor();
  const hits = findAll(e.state.doc, query());
  const count = $('find-count');
  if (!hits.length) { setState(query(), -1); count.textContent = query() ? 'No results' : ''; return; }
  const next = step === 0 ? Math.max(0, Math.min(active, hits.length - 1)) : (active + step + hits.length) % hits.length;
  setState(query(), next);
  count.textContent = `${next + 1} of ${hits.length}`;
  const h = hits[next];
  e.chain().setTextSelection({ from: h.from, to: h.to }).scrollIntoView().run();
}

export function openFindBar(): void {
  const bar = $('find');
  bar.classList.add('open');
  const q = $<HTMLInputElement>('find-q');
  const sel = S.session && !editor().state.selection.empty ? editor().state.doc.textBetween(editor().state.selection.from, editor().state.selection.to) : '';
  if (sel && !sel.includes('\n')) q.value = sel;
  q.focus(); q.select();
  active = -1;
  update(0);
}

export function closeFindBar(): void {
  $('find').classList.remove('open');
  if (S.session) setState('', -1);
  S.session?.editor.commands.focus();
}

export function wireFindBar(): void {
  const q = $<HTMLInputElement>('find-q');
  q.oninput = () => { active = -1; update(0); };
  q.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); update(e.shiftKey ? -1 : 1); } };
  $('find-next').onclick = () => update(1);
  $('find-prev').onclick = () => update(-1);
  $('find-close').onclick = closeFindBar;
  $('find-toggle').onclick = () => $('find').classList.toggle('replace');
  $('find-all').onclick = () => {
    const n = replaceAll(editor(), q.value, $<HTMLInputElement>('find-r').value);
    notify({ tone: 'success', message: `${n} replaced` });
    active = -1; update(0);
  };
  $('find').addEventListener('keydown', (e) => { if (e.key === 'Escape') closeFindBar(); });
}
