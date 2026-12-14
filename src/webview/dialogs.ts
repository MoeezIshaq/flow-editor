import { openDialog, field, input } from './components/dialog';
import { Combobox } from './components/combobox';
import { editor, el, S } from './state';
import { suggestNotes } from '../core/vault/suggest';
import { notify } from './components/notify';
import { hooks } from './commandRuns';
import { unlinkAt } from '../core/unlink';

function radios(name: string, options: [string, string][], value: string, on: (v: string) => void): HTMLElement {
  const g = el('div', 'ui-radiogroup');
  g.setAttribute('role', 'radiogroup');
  for (const [v, label] of options) {
    const l = el('label');
    const r = el('input'); r.type = 'radio'; r.name = name; r.value = v; r.checked = v === value;
    r.onchange = () => on(v);
    l.append(r, document.createTextNode(label));
    g.appendChild(l);
  }
  return g;
}

/** Insert/Edit link dialog (Cmd/Ctrl+K): link text, URL | File | Heading, target; Remove link far left (red) only when editing. */
export function openLinkDialog(startMode: 'url' | 'file' | 'heading' = 'url'): void {
  const e = editor();
  const editing = e.isActive('link');
  const attrs = e.getAttributes('link');
  const { from, to, empty } = e.state.selection;
  const selected = empty ? '' : e.state.doc.textBetween(from, to);
  let mode = startMode;
  let target = (attrs.href as string) ?? '';
  const text = input(selected, 'Link text');
  const headings: string[] = [];
  e.state.doc.descendants((n) => { if (n.type.name === 'heading') headings.push(n.textContent); });
  const targetHost = el('div');
  const labels = { url: 'URL', file: 'File', heading: 'Heading' } as const;

  let dlg: ReturnType<typeof openDialog>;
  const valid = () => !!target.trim();
  const drawTarget = () => {
    targetHost.innerHTML = '';
    if (mode === 'url') {
      const i = input(target, 'https://…');
      i.oninput = () => { target = i.value; dlg.setPrimaryEnabled(valid()); };
      targetHost.appendChild(field(labels.url, i));
    } else if (mode === 'file') {
      const cb = new Combobox({ placeholder: 'Search files', options: (q) => suggestNotes(S.noteNames, q, 10).map((n) => ({ value: `${n}.md`, label: n })), onPick: (v, l) => { target = v; if (!text.value) text.value = l; dlg.setPrimaryEnabled(valid()); }, value: target });
      targetHost.appendChild(field(labels.file, cb.el));
      const browse = el('button', 'ui-button ghost', 'Browse…');
      browse.onclick = () => notify({ tone: 'info', message: 'Type to search workspace notes.' });
      targetHost.appendChild(browse);
    } else {
      const sel = el('select', 'ui-select');
      sel.add(new Option('Choose a heading', ''));
      headings.forEach((h) => sel.add(new Option(h, `#${h.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-')}`)));
      sel.onchange = () => { target = sel.value; if (!text.value) text.value = sel.selectedOptions[0]?.text ?? ''; dlg.setPrimaryEnabled(valid()); };
      targetHost.appendChild(field(labels.heading, sel));
    }
  };

  dlg = openDialog({
    title: editing ? 'Edit link' : 'Insert link', size: 'md',
    body: (root) => {
      root.append(field('Link text', text), radios('linkmode', [['url', 'URL'], ['file', 'File'], ['heading', 'Heading']], mode, (v) => { mode = v as typeof mode; target = ''; drawTarget(); dlg.setPrimaryEnabled(false); }), targetHost);
      drawTarget();
    },
    destructive: editing ? { label: 'Remove link', run: () => { unlinkAt(e, e.state.selection.from); } } : undefined,
    primary: { label: editing ? 'Update link' : 'Insert link', disabled: !valid(), run: () => {
      if (!valid()) return false;
      const label = text.value || target;
      if (editing) e.chain().focus().extendMarkRange('link').setLink({ href: target }).run();
      else if (selected) e.chain().focus().setLink({ href: target }).run();
      else e.chain().focus().insertContent({ type: 'text', text: label, marks: [{ type: 'link', attrs: { href: target } }] }).run();
    } },
  });
}

export function openTableSizeDialog(): void {
  const cols = input('3'), rows = input('2');
  cols.type = rows.type = 'number'; cols.min = rows.min = '1'; cols.max = '50'; rows.max = '200';
  const header = el('input'); header.type = 'checkbox'; header.checked = true;
  openDialog({
    title: 'Table size', size: 'sm',
    body: (root) => {
      root.append(field('Columns', cols), field('Rows', rows));
      const l = el('label', 'ui-checkbox'); l.append(header, document.createTextNode('Header row'));
      root.appendChild(l);
    },
    primary: { label: 'Insert table', run: () => {
      const c = Math.max(1, Math.min(50, Math.round(Number(cols.value)))), r = Math.max(1, Math.min(200, Math.round(Number(rows.value))));
      if (!Number.isFinite(c) || !Number.isFinite(r)) return false;
      editor().chain().focus().insertTable({ rows: r, cols: c, withHeaderRow: header.checked }).run();
    } },
  });
}

export function openImageAltDialog(): void {
  const a = editor().getAttributes('image');
  const alt = input(String(a.alt ?? ''), 'Describe the image');
  openDialog({ title: 'Edit alt text', size: 'sm', body: (r) => r.appendChild(field('Alt text', alt, 'Shown when the image cannot load and read by screen readers.')),
    primary: { label: 'Save alt text', run: () => void editor().chain().focus().updateAttributes('image', { alt: alt.value }).run() } });
}

export function openAboutDialog(): void {
  openDialog({ title: 'About Flow Editor', size: 'sm', infoOnly: true, body: (root) => {
    for (const [k, v] of [['Version', '0.0.1'], ['Editor', 'TipTap / ProseMirror'], ['Files', 'Plain GitHub-Flavored Markdown']]) {
      const r = el('div'); r.style.cssText = 'display:flex;justify-content:space-between';
      r.append(el('span', 'ui-label', k), el('span', '', v));
      root.appendChild(r);
    }
  } });
}

hooks.openLinkDialog = openLinkDialog;
hooks.openTableSize = openTableSizeDialog;
hooks.editImageAlt = openImageAltDialog;
hooks.openAbout = openAboutDialog;
