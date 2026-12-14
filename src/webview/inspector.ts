import metadata from '@vscode/codicons/dist/metadata.json';
import { documentStats } from '../core/stats';
import { outline } from '../core/outline';
import { CATEGORY_COLOURS, STATUSES, addTag, parseProps, previewText, removeProp, removeTag, setProp, statusTone } from '../core/frontmatterModel';
import { brokenLinks, infoLine, issuesFor, outgoingLinks, reviewCommentsIn } from '../core/panelData';
import { WebviewToHost } from '../shared/messages';
import { openMenu } from './components/menu';
import { openPopoverAt } from './components/popover';
import { ic } from './icons';
import { $, editor, el, post, S } from './state';

const TABS: [string, string, string][] = [['outline', 'list-tree', 'Outline'], ['props', 'symbol-property', 'Front matter'], ['links', 'link', 'Links'], ['graph', 'type-hierarchy', 'Local graph'], ['comments', 'comment', 'Comments']];
let active = 'outline';
let filter = '';
let collapsed = new Set<string>();

export function renderTabs(): void {
  const tabs = $('inspector-tabs');
  tabs.innerHTML = '';
  for (const [id, icon, label] of TABS) {
    const b = el('button', 'ui-tab');
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(id === active));
    b.title = label; b.dataset.tip = label;
    b.innerHTML = ic(icon) + (id === active ? `<span>${label}</span>` : '');
    b.onclick = () => { active = id; renderTabs(); refreshInspector(); };
    tabs.appendChild(b);
  }
  document.querySelectorAll<HTMLElement>('.inspector-pane').forEach((p) => p.classList.toggle('on', p.dataset.pane === active));
}

const open = (target: string) => post({ type: WebviewToHost.OPEN_LINK, target });
const linkTarget = (t: string) => (/\.(md|markdown)$/i.test(t) ? t : `[[${t}]]`);

function row(parts: { text: string; meta?: string; badges?: { text: string; cls: string }[]; click?: () => void }): HTMLElement {
  const r = el('div', 'inspector-row');
  const grow = el('span', 'grow', parts.text);
  grow.title = parts.text;
  r.appendChild(grow);
  if (parts.meta) r.appendChild(el('span', 'meta', parts.meta));
  for (const b of parts.badges ?? []) r.appendChild(el('span', `ui-badge ${b.cls}`, b.text));
  if (parts.click) r.onclick = parts.click;
  return r;
}

// ---------- Outline ----------
function outlinePane(md: string): void {
  const host = $('outline');
  host.innerHTML = '';
  const bar = el('div', 'inspector-toolbar');
  const input = el('input', 'ui-input');
  input.placeholder = 'Filter headings'; input.value = filter; input.setAttribute('aria-label', 'Filter headings');
  input.oninput = () => { filter = input.value; refreshInspector(); };
  const reveal = el('button', 'ui-icon-button sm'); reveal.title = 'Reveal current heading'; reveal.setAttribute('aria-label', 'Reveal current heading'); reveal.innerHTML = ic('target');
  reveal.onclick = () => host.querySelector('.inspector-outline-item.active')?.scrollIntoView({ block: 'center' });
  const clear = el('button', 'ui-icon-button sm'); clear.title = 'Clear filter'; clear.setAttribute('aria-label', 'Clear filter'); clear.innerHTML = ic('close');
  clear.onclick = () => { filter = ''; refreshInspector(); };
  bar.append(input, reveal, clear);
  host.appendChild(bar);

  const e = editor();
  const positions: number[] = [];
  e.state.doc.descendants((n, pos) => { if (n.type.name === 'heading') positions.push(pos); });
  const here = e.state.selection.from;
  const depth = S.settings?.tocMaxDepth ?? 3;
  const items = outline(md, depth);
  const cur = positions.reduce((acc, p, i) => (p <= here ? i : acc), 0);
  let shown = 0;
  outline(md, 6).forEach((it, i) => {
    if (it.level > depth) return;
    const text = it.text || 'Untitled heading';
    if (filter && !text.toLowerCase().includes(filter.toLowerCase())) return;
    shown++;
    const b = el('button', `inspector-outline-item${i === cur ? ' active' : ''}`, text);
    b.title = text; b.style.paddingLeft = `${16 + (it.level - 1) * 14}px`;
    b.onclick = () => positions[i] !== undefined && e.chain().focus().setTextSelection(positions[i] + 1).scrollIntoView().run();
    host.appendChild(b);
  });
  if (!shown) host.appendChild(el('div', 'ui-empty', items.length ? 'No matching headings.' : 'No headings yet.'));
}

// ---------- Front matter ----------
const frontmatterNode = () => (editor().state.doc.firstChild?.type.name === 'frontmatter' ? editor().state.doc.firstChild : null);
const writeYaml = (yaml: string) => {
  const e = editor();
  if (!frontmatterNode()) e.chain().insertContentAt(0, { type: 'frontmatter', attrs: { yaml } }).run();
  else e.view.dispatch(e.state.tr.setNodeMarkup(0, undefined, { yaml }));
};

function pickIcon(anchor: HTMLElement, done: (name: string) => void): void {
  const root = el('div', 'ui-table-picker');
  const search = el('input', 'ui-input'); search.placeholder = 'Search icons'; search.setAttribute('aria-label', 'Search icons');
  const grid = el('div', ''); grid.style.cssText = 'display:grid;grid-template-columns:repeat(8,30px);gap:2px;max-height:240px;overflow:auto;margin-top:8px';
  const names = Object.keys(metadata as Record<string, unknown>);
  const draw = () => {
    grid.innerHTML = '';
    const q = search.value.toLowerCase();
    for (const n of names.filter((x) => !q || x.includes(q)).slice(0, 160)) {
      const b = el('button', 'ui-icon-button'); b.title = n; b.setAttribute('aria-label', n); b.innerHTML = ic(n);
      b.onclick = () => { pop.close(); done(n); };
      grid.appendChild(b);
    }
  };
  search.oninput = draw;
  root.append(search, grid);
  const pop = openPopoverAt(anchor, root);
  draw();
  search.focus();
}

function frontMatterPane(): void {
  const host = $('props');
  host.innerHTML = '';
  const yaml = frontmatterNode()?.attrs.yaml ?? '';
  const parsed = parseProps(yaml);
  if (!parsed.ok) {
    const err = el('div', 'ui-inline-error'); err.innerHTML = ic('error'); err.appendChild(el('span', '', `Invalid YAML: ${parsed.error}`));
    host.appendChild(err);
    const ta = el('textarea', 'ui-textarea'); ta.value = yaml; ta.style.cssText = 'margin:8px 16px;width:calc(100% - 32px);font-family:var(--font-mono)';
    ta.oninput = () => writeYaml(ta.value);
    host.appendChild(ta);
    return;
  }
  const p = parsed.props;
  const prow = (label: string, ctl: HTMLElement) => { const r = el('div', 'inspector-prop'); r.append(el('label', '', label), ctl); host.appendChild(r); };

  const status = el('button', `status-pill ${statusTone(String(p.status ?? ''))}`);
  status.textContent = String(p.status ?? 'Set status');
  status.onclick = () => openMenu(status, [...STATUSES.map((s) => ({ label: s, radio: true, checked: p.status === s, run: () => writeYaml(setProp(yaml, 'status', s)) })), { type: 'sep' as const }, { label: 'Clear status', icon: 'close', danger: true, run: () => writeYaml(removeProp(yaml, 'status')) }]);
  prow('Status', status);

  const iconBtn = el('button', 'ui-icon-button'); iconBtn.title = 'Choose icon'; iconBtn.setAttribute('aria-label', 'Choose icon'); iconBtn.innerHTML = ic(String(p.icon ?? 'add'));
  iconBtn.onclick = () => pickIcon(iconBtn, (n) => writeYaml(setProp(yaml, 'icon', n)));
  prow('Icon', iconBtn);

  const title = el('input', 'ui-input'); title.value = String(p.title ?? ''); title.setAttribute('aria-label', 'Title');
  title.onchange = () => writeYaml(setProp(yaml, 'title', title.value));
  prow('Title', title);

  const desc = el('textarea', 'ui-textarea'); desc.value = String(p.description ?? ''); desc.title = previewText(desc.value); desc.setAttribute('aria-label', 'Description');
  desc.onchange = () => writeYaml(setProp(yaml, 'description', desc.value));
  prow('Description', desc);

  const cat = el('button', 'status-pill blue'); cat.textContent = String(p.category ?? 'Set category');
  cat.onclick = () => openMenu(cat, [...CATEGORY_COLOURS.map((c) => ({ label: c, radio: true, checked: p.category === c, run: () => writeYaml(setProp(yaml, 'category', c)) }))], { className: 'two-col' });
  prow('Category', cat);

  const core = new Set(['status', 'icon', 'title', 'description', 'category', 'tags']);
  for (const [k, v] of Object.entries(p)) {
    if (core.has(k)) continue;
    const inp = el('input', 'ui-input'); inp.value = typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''); inp.setAttribute('aria-label', k);
    inp.onchange = () => writeYaml(setProp(yaml, k, inp.value));
    const wrap = el('div', ''); wrap.style.cssText = 'display:flex;gap:4px';
    const del = el('button', 'ui-icon-button sm danger'); del.title = `Remove ${k}`; del.setAttribute('aria-label', `Remove ${k}`); del.innerHTML = ic('trash');
    del.onclick = () => writeYaml(removeProp(yaml, k));
    wrap.append(inp, del); inp.style.flex = '1';
    prow(k, wrap);
  }

  const chips = el('div', 'tag-chips');
  for (const t of Array.isArray(p.tags) ? p.tags : []) {
    const chip = el('span', 'ui-chip', String(t));
    const x = el('button', 'ui-icon-button sm'); x.title = `Remove tag ${t}`; x.setAttribute('aria-label', `Remove tag ${t}`); x.innerHTML = ic('close', 12);
    x.onclick = () => writeYaml(removeTag(yaml, String(t)));
    chip.appendChild(x); chips.appendChild(chip);
  }
  const addTagInput = el('input', 'ui-input'); addTagInput.placeholder = 'Add tag'; addTagInput.setAttribute('aria-label', 'Add tag'); addTagInput.style.width = '90px';
  addTagInput.onkeydown = (ev) => { if (ev.key === 'Enter' && addTagInput.value.trim()) writeYaml(addTag(yaml, addTagInput.value.trim().replace(/^#/, ''))); };
  chips.appendChild(addTagInput);
  prow('Tags', chips);

  const add = el('button', 'ui-button ghost'); add.innerHTML = `${ic('add')}<span>Add property</span>`; add.style.margin = '8px 16px';
  add.onclick = () => { const k = `property${Object.keys(p).length + 1}`; writeYaml(setProp(yaml, k, '')); };
  host.appendChild(add);
}

// ---------- Links, issues ----------
function group(host: HTMLElement, id: string, label: string, count: number, rows: HTMLElement[], emptyText: string): void {
  const head = el('div', 'inspector-group-head');
  const open = !collapsed.has(id);
  head.innerHTML = `${ic(open ? 'chevron-down' : 'chevron-right')}<span>${label}</span>`;
  head.appendChild(el('span', 'ui-badge', String(count)));
  head.onclick = () => { open ? collapsed.add(id) : collapsed.delete(id); refreshInspector(); };
  host.appendChild(head);
  if (!open) return;
  if (!rows.length) host.appendChild(el('div', 'inspector-row', emptyText)).classList.add('meta');
  rows.forEach((r) => host.appendChild(r));
}

function linksPane(md: string): void {
  const host = $('links');
  host.innerHTML = '';
  const bar = el('div', 'inspector-toolbar');
  bar.append(el('span', 'grow', 'Links in this note'));
  (bar.firstChild as HTMLElement).style.flex = '1';
  const refresh = el('button', 'ui-icon-button sm'); refresh.title = 'Refresh'; refresh.setAttribute('aria-label', 'Refresh'); refresh.innerHTML = ic('refresh');
  refresh.onclick = () => refreshInspector();
  bar.appendChild(refresh);
  host.appendChild(bar);
  const out = outgoingLinks(md);
  const broken = new Set(brokenLinks(md, S.noteNames).map((b) => b.target));
  group(host, 'out', 'Outgoing', out.length, out.map((l) => row({ text: l.target, meta: l.heading ? `#${l.heading}` : undefined,
    badges: [...(broken.has(l.target) ? [{ text: 'Broken', cls: 'danger' }] : []), ...(l.count > 1 ? [{ text: `×${l.count}`, cls: '' }] : [])], click: () => open(linkTarget(l.target)) })), 'No outgoing links.');
  group(host, 'in', 'Incoming', S.backlinks.length, S.backlinks.map((p) => row({ text: p.split('/').pop()!.replace(/\.(md|markdown)$/i, ''), meta: p, click: () => open(`[[${p.replace(/\.(md|markdown)$/i, '')}]]`) })), 'No backlinks.');
  group(host, 'broken', 'Broken', broken.size, [...broken].map((t) => row({ text: t, badges: [{ text: 'Broken', cls: 'danger' }], click: () => open(linkTarget(t)) })), 'No broken links.');
  const check = el('div', 'inspector-toolbar'); check.style.marginTop = '8px';
  const run = el('button', 'ui-button'); run.innerHTML = `${ic('checklist')}<span>Check this document</span>`;
  const results = el('div', '');
  run.onclick = () => {
    results.innerHTML = '';
    const issues = issuesFor(md, S.noteNames);
    if (!issues.length) results.appendChild(el('div', 'ui-empty', 'No issues found.'));
    issues.forEach((i) => results.appendChild(row({ text: i.message, meta: `Line ${i.line + 1}` })));
  };
  check.appendChild(run);
  host.append(check, results);
}

// ---------- Local graph ----------
function graphPane(md: string): void {
  const host = $('graphpane');
  host.innerHTML = '';
  const out = outgoingLinks(md).map((l) => ({ id: l.target, dir: 'out' }));
  const inc = S.backlinks.map((p) => ({ id: p.replace(/\.(md|markdown)$/i, ''), dir: 'in' }));
  const nodes = [...out, ...inc.filter((n) => !out.some((o) => o.id === n.id))];
  if (!nodes.length) return void host.appendChild(el('div', 'ui-empty', 'This note has no linked neighbours yet.'));
  const W = 308, H = 260, cx = W / 2, cy = H / 2, r = 96;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', String(W)); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Local link graph');
  svg.style.margin = '8px 16px';
  nodes.forEach((n, i) => {
    const a = (i / nodes.length) * Math.PI * 2 - Math.PI / 2;
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', String(cx)); line.setAttribute('y1', String(cy)); line.setAttribute('x2', String(x)); line.setAttribute('y2', String(y)); line.setAttribute('stroke', 'var(--color-border-strong)');
    const g = document.createElementNS(ns, 'g'); g.style.cursor = 'pointer';
    const c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', String(x)); c.setAttribute('cy', String(y)); c.setAttribute('r', '7'); c.setAttribute('fill', n.dir === 'in' ? 'var(--color-success)' : 'var(--color-accent)');
    const t = document.createElementNS(ns, 'text'); t.setAttribute('x', String(x)); t.setAttribute('y', String(y + 20)); t.setAttribute('text-anchor', 'middle'); t.setAttribute('font-size', '10'); t.setAttribute('fill', 'var(--color-fg)');
    t.textContent = n.id.length > 16 ? `${n.id.slice(0, 15)}…` : n.id;
    g.append(c, t); g.onclick = () => open(`[[${n.id}]]`);
    svg.append(line, g);
  });
  const centre = document.createElementNS(ns, 'circle'); centre.setAttribute('cx', String(cx)); centre.setAttribute('cy', String(cy)); centre.setAttribute('r', '10'); centre.setAttribute('fill', 'var(--color-fg)');
  svg.appendChild(centre);
  host.appendChild(svg);
  const legend = el('div', 'inspector-row meta'); legend.textContent = 'Blue links out, green links in. Click a node to open it.';
  host.appendChild(legend);
}

// ---------- Comments ----------
function commentsPane(md: string): void {
  const host = $('comments');
  host.innerHTML = '';
  const list = reviewCommentsIn(md);
  if (!list.length) return void host.appendChild(el('div', 'ui-empty', 'No open review comments.'));
  const e = editor();
  const find = (text: string) => { let at = -1; e.state.doc.descendants((n, pos) => { if (at < 0 && n.type.name === 'reviewComment' && n.attrs.text === text) at = pos; }); return at; };
  for (const c of list) {
    const r = row({ text: c.text, meta: `Line ${c.line + 1}`, click: () => { const at = find(c.text); if (at >= 0) e.chain().focus().setNodeSelection(at).scrollIntoView().run(); } });
    const del = el('button', 'ui-icon-button sm danger'); del.title = 'Resolve and delete comment'; del.setAttribute('aria-label', 'Resolve and delete comment'); del.innerHTML = ic('trash');
    del.onclick = (ev) => { ev.stopPropagation(); const at = find(c.text); if (at >= 0) e.chain().focus().setNodeSelection(at).deleteSelection().run(); };
    r.appendChild(del);
    host.appendChild(r);
  }
}

export function refreshInspector(): void {
  if (!S.session) return;
  const md = S.session.serialize();
  $('info').textContent = infoLine(S.updatedAt, documentStats(md));
  outlinePane(md); frontMatterPane(); linksPane(md); graphPane(md); commentsPane(md);
}

$('inspector-close').onclick = () => { $('inspector').classList.add('closed'); };
